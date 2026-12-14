import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (status: number, body: Record<string, unknown>) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (request.method !== "POST") return json(405, { error: "Method not allowed." });

  const authorization = request.headers.get("Authorization");
  if (!authorization?.startsWith("Bearer ")) {
    return json(401, { error: "Sesi Admin tidak ditemukan." });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    return json(500, { error: "Konfigurasi layanan pengelolaan akun belum lengkap." });
  }

  const callerClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: callerData, error: callerError } = await callerClient.auth.getUser();
  const caller = callerData.user;
  if (callerError || !caller) return json(401, { error: "Sesi Admin tidak valid." });

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: adminProfile, error: adminProfileError } = await adminClient
    .from("member_profiles")
    .select("id,email,role,member_status")
    .eq("id", caller.id)
    .maybeSingle();

  if (
    adminProfileError ||
    !adminProfile ||
    caller.email?.toLowerCase() !== "amirmadda10@gmail.com" ||
    adminProfile.email?.toLowerCase() !== "amirmadda10@gmail.com" ||
    adminProfile.role !== "admin" ||
    adminProfile.member_status !== "active"
  ) {
    return json(403, { error: "Hanya Admin Utama yang dapat menghapus akun." });
  }

  let body: { userId?: string };
  try {
    body = await request.json();
  } catch {
    return json(400, { error: "Permintaan tidak valid." });
  }

  const targetId = String(body.userId || "");
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(targetId)) {
    return json(400, { error: "Identitas akun tidak valid." });
  }
  if (targetId === caller.id) return json(403, { error: "Admin Utama tidak dapat menghapus akunnya sendiri." });

  const { data: targetProfile, error: targetError } = await adminClient
    .from("member_profiles")
    .select("id,email,role")
    .eq("id", targetId)
    .maybeSingle();

  if (targetError) return json(500, { error: "Data akun gagal diperiksa." });
  if (!targetProfile) return json(404, { error: "Akun tidak ditemukan." });
  if (targetProfile.role === "admin" || targetProfile.email?.toLowerCase() === "amirmadda10@gmail.com") {
    return json(403, { error: "Akun Admin Utama tidak dapat dihapus." });
  }

  const { error: deleteError } = await adminClient.auth.admin.deleteUser(targetId);
  if (deleteError) return json(500, { error: deleteError.message || "Akun gagal dihapus." });

  return json(200, {
    success: true,
    message: "Akun berhasil dihapus. Riwayat presensi, evaluasi, dan chat tetap dipertahankan.",
  });
});
