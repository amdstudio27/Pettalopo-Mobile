import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (status: number, body: Record<string, unknown>) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
const rateBuckets = new Map<string, { count: number; startedAt: number }>();

async function hashToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return Array.from(new Uint8Array(digest)).map((byte) => byte.toString(16).padStart(2, "0")).join("");
}
function createToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  let binary = "";
  bytes.forEach((byte) => { binary += String.fromCharCode(byte); });
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}
function normalizePhone(value: string): string {
  const digits = value.replace(/\D/g, "");
  if (digits.startsWith("62")) return "0" + digits.slice(2);
  if (digits.startsWith("8")) return "0" + digits;
  return digits;
}
function allowSubmission(request: Request, sessionId: string): boolean {
  const forwarded = request.headers.get("cf-connecting-ip") || request.headers.get("x-forwarded-for") || "unknown";
  const key = sessionId + ":" + forwarded.split(",")[0].trim();
  const now = Date.now();
  const current = rateBuckets.get(key);
  if (!current || now - current.startedAt >= 60_000) {
    rateBuckets.set(key, { count: 1, startedAt: now });
    return true;
  }
  current.count += 1;
  return current.count <= 8;
}

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return json(405, { error: "Metode tidak diizinkan." });
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !anonKey || !serviceRoleKey) return json(500, { error: "Konfigurasi layanan presensi belum lengkap." });

  let body: Record<string, unknown>;
  try { body = await request.json(); } catch { return json(400, { error: "Permintaan tidak valid." }); }
  const action = String(body.action || "");
  const adminClient = createClient(supabaseUrl, serviceRoleKey, { auth: { persistSession: false, autoRefreshToken: false } });

  if (action === "create" || action === "close") {
    const authorization = request.headers.get("Authorization");
    if (!authorization?.startsWith("Bearer ")) return json(401, { error: "Silakan masuk sebagai pengelola." });
    const callerClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authorization } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: callerData, error: callerError } = await callerClient.auth.getUser();
    const caller = callerData.user;
    if (callerError || !caller) return json(401, { error: "Sesi pengelola tidak valid." });
    const { data: profile, error: profileError } = await adminClient.from("member_profiles")
      .select("id,role,member_status").eq("id", caller.id).maybeSingle();
    if (profileError || !profile || profile.member_status !== "active" || !["admin", "dewan"].includes(profile.role)) {
      return json(403, { error: "Hanya Admin atau Dewan aktif yang dapat mengelola QR presensi tamu." });
    }
    const sessionId = String(body.sessionId || "");
    if (!sessionId || sessionId.length > 200) return json(400, { error: "Sesi presensi tidak valid." });
    if (action === "close") {
      const { error } = await adminClient.from("attendance_guest_access")
        .update({ is_active: false, closed_at: new Date().toISOString() }).eq("session_id", sessionId);
      if (error) return json(500, { error: "QR tamu gagal dinonaktifkan." });
      return json(200, { success: true });
    }
    const { data: session, error: sessionError } = await adminClient.from("attendance_sessions")
      .select("id,payload,is_open").eq("id", sessionId).maybeSingle();
    if (sessionError || !session) return json(404, { error: "Sesi presensi tidak ditemukan." });
    if (!session.is_open) return json(409, { error: "Presensi kegiatan sudah ditutup." });
    const token = createToken();
    const tokenHash = await hashToken(token);
    const { error } = await adminClient.from("attendance_guest_access").upsert({
      session_id: sessionId, token_hash: tokenHash, is_active: true, created_by: caller.id,
      created_at: new Date().toISOString(), closed_at: null,
    }, { onConflict: "session_id" });
    if (error) return json(500, { error: "QR tamu gagal dibuat." });
    return json(200, { success: true, token });
  }

  if (action !== "details" && action !== "submit") return json(400, { error: "Aksi tidak dikenal." });
  const token = String(body.token || "");
  if (token.length < 32 || token.length > 100) return json(400, { error: "QR Code tidak valid." });
  const tokenHash = await hashToken(token);
  const { data: access, error: accessError } = await adminClient.from("attendance_guest_access")
    .select("session_id,is_active").eq("token_hash", tokenHash).maybeSingle();
  if (accessError || !access || !access.is_active) return json(410, { error: "QR Code tidak aktif atau tidak valid." });
  const { data: session, error: sessionError } = await adminClient.from("attendance_sessions")
    .select("id,payload,is_open").eq("id", access.session_id).maybeSingle();
  if (sessionError || !session || !session.is_open) {
    await adminClient.from("attendance_guest_access").update({ is_active: false, closed_at: new Date().toISOString() }).eq("session_id", access.session_id);
    return json(410, { error: "Presensi kegiatan telah ditutup." });
  }
  const payload = (session.payload || {}) as Record<string, unknown>;
  if (action === "details") {
    return json(200, { session: { title: String(payload.title || "Kegiatan Ambalan"), date: String(payload.date || "-") } });
  }

  const fullName = String(body.fullName || "").trim();
  const position = String(body.position || "").trim();
  const phone = String(body.phone || "").trim();
  const satuan = String(body.satuan || "");
  const normalizedPhone = normalizePhone(phone);
  if (!fullName || fullName.length > 120 || !position || position.length > 100) {
    return json(400, { error: "Nama lengkap dan jabatan wajib diisi dengan benar." });
  }
  if (satuan !== "Putra" && satuan !== "Putri") return json(400, { error: "Pilih satuan Putra atau Putri." });
  if (!/^\d{9,15}$/.test(phone.replace(/\D/g, "")) || !/^\d{9,15}$/.test(normalizedPhone)) {
    return json(400, { error: "Nomor HP tidak valid." });
  }
  if (!allowSubmission(request, session.id)) return json(429, { error: "Terlalu banyak percobaan. Silakan tunggu satu menit." });
  const { data: saved, error: insertError } = await adminClient.from("attendance_guest_records").insert({
    session_id: session.id, full_name: fullName, position, phone, phone_normalized: normalizedPhone, satuan,
  }).select("created_at").single();
  if (insertError?.code === "23505") return json(409, { error: "Nomor HP ini sudah digunakan untuk presensi pada sesi yang sama." });
  if (insertError || !saved) return json(500, { error: "Presensi gagal disimpan. Silakan coba kembali." });
  return json(200, { success: true, createdAt: saved.created_at });
});
