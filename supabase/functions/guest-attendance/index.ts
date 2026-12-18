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
async function hashCode(code: string, pepper: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(pepper), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(code.trim().toLocaleLowerCase("id-ID")));
  return Array.from(new Uint8Array(signature)).map((byte) => byte.toString(16).padStart(2, "0")).join("");
}
function toBase64(bytes: Uint8Array): string {
  let binary = "";
  bytes.forEach((byte) => { binary += String.fromCharCode(byte); });
  return btoa(binary);
}
function fromBase64(value: string): Uint8Array {
  return Uint8Array.from(atob(value), (character) => character.charCodeAt(0));
}
async function getCodeEncryptionKey(secret: string, usage: KeyUsage[]): Promise<CryptoKey> {
  const material = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), "HKDF", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({
    name: "HKDF", hash: "SHA-256",
    salt: new TextEncoder().encode("pettalopo-attendance-code-v1"),
    info: new TextEncoder().encode("attendance-session-code"),
  }, material, { name: "AES-GCM", length: 256 }, false, usage);
}
async function encryptCode(code: string, secret: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await getCodeEncryptionKey(secret, ["encrypt"]);
  const ciphertext = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(code));
  return `${toBase64(iv)}.${toBase64(new Uint8Array(ciphertext))}`;
}
async function decryptCode(value: string, secret: string): Promise<string> {
  const [ivValue, ciphertextValue] = value.split(".");
  if (!ivValue || !ciphertextValue) throw new Error("Encrypted attendance code is malformed.");
  const key = await getCodeEncryptionKey(secret, ["decrypt"]);
  const plaintext = await crypto.subtle.decrypt({ name: "AES-GCM", iv: fromBase64(ivValue) }, key, fromBase64(ciphertextValue));
  return new TextDecoder().decode(plaintext);
}
async function verifySessionCode(adminClient: any, sessionId: string, code: string, pepper: string): Promise<boolean> {
  const { data: session, error: sessionError } = await adminClient.from("attendance_sessions")
    .select("payload,is_open").eq("id", sessionId).maybeSingle();
  if (sessionError || !session || !session.is_open) return false;
  const payload = (session.payload || {}) as Record<string, unknown>;
  if (payload.requiresCode !== true) return true;
  if (code.trim().length < 4) return false;
  const { data: saved, error } = await adminClient.from("attendance_session_codes")
    .select("code_hash").eq("session_id", sessionId).maybeSingle();
  if (error || !saved?.code_hash) return false;
  return (await hashCode(code, pepper)) === saved.code_hash;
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

  if (action === "set-code" || action === "get-code" || action === "member-verify-code" || action === "member-submit") {
    const authorization = request.headers.get("Authorization");
    if (!authorization?.startsWith("Bearer ")) return json(401, { error: "Silakan masuk terlebih dahulu." });
    const callerClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authorization } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: callerData, error: callerError } = await callerClient.auth.getUser();
    const caller = callerData.user;
    if (callerError || !caller) return json(401, { error: "Sesi akun tidak valid." });
    const { data: profile, error: profileError } = await adminClient.from("member_profiles")
      .select("id,role,member_status,member_type,profile_data,full_name").eq("id", caller.id).maybeSingle();
    if (profileError || !profile || profile.member_status !== "active") {
      return json(403, { error: "Akun anggota belum aktif." });
    }
    const sessionId = String(body.sessionId || "");
    if (!sessionId || sessionId.length > 200) return json(400, { error: "Sesi presensi tidak valid." });
    const { data: session, error: sessionError } = await adminClient.from("attendance_sessions")
      .select("id,payload,is_open,opened_by").eq("id", sessionId).maybeSingle();
    if (sessionError || !session || (action !== "get-code" && !session.is_open)) return json(410, { error: "Presensi kegiatan sudah ditutup atau tidak ditemukan." });
    const payload = (session.payload || {}) as Record<string, unknown>;

    if (action === "get-code") {
      if (!["admin", "dewan", "pembina"].includes(profile.role)) {
        return json(403, { error: "Hanya Admin, Dewan, atau Pembina aktif yang dapat melihat kode presensi." });
      }
      if (payload.requiresCode !== true) return json(404, { error: "Sesi ini tidak menggunakan kode presensi." });
      const { data: savedCode, error: codeError } = await adminClient.from("attendance_session_codes")
        .select("code_ciphertext").eq("session_id", sessionId).maybeSingle();
      if (codeError) return json(500, { error: "Kode presensi gagal dimuat." });
      if (!savedCode?.code_ciphertext) return json(409, { error: "Kode sesi lama tidak dapat ditampilkan. Atur ulang kode presensi untuk sesi ini." });
      try {
        return json(200, { success: true, code: await decryptCode(savedCode.code_ciphertext, serviceRoleKey) });
      } catch (error) {
        console.error("Gagal mendekripsi kode presensi:", error);
        return json(500, { error: "Kode presensi tidak dapat dibuka. Hubungi administrator aplikasi." });
      }
    }

    if (action === "set-code") {
      if (!["admin", "dewan"].includes(profile.role) || session.opened_by !== caller.id) {
        return json(403, { error: "Hanya pembuat sesi yang dapat mengatur kode presensi." });
      }
      const enabled = body.enabled === true;
      if (enabled) {
        const code = String(body.code || "").trim();
        if (code.length < 4 || code.length > 80 || payload.requiresCode !== true) {
          return json(400, { error: "Kode wajib minimal 4 karakter dan pengaturan sesi harus aktif." });
        }
        const { error } = await adminClient.from("attendance_session_codes").upsert({
          session_id: sessionId, code_hash: await hashCode(code, serviceRoleKey), code_ciphertext: await encryptCode(code, serviceRoleKey), created_by: caller.id, updated_at: new Date().toISOString()
        }, { onConflict: "session_id" });
        if (error) return json(500, { error: "Kode presensi gagal disimpan." });
      } else {
        const { error } = await adminClient.from("attendance_session_codes").delete().eq("session_id", sessionId);
        if (error) return json(500, { error: "Pengaturan kode presensi gagal diperbarui." });
      }
      return json(200, { success: true });
    }

    if (action !== "set-code" && !allowSubmission(request, sessionId)) {
      return json(429, { error: "Terlalu banyak percobaan kode. Silakan tunggu satu menit." });
    }
    const code = String(body.code || "");
    if (payload.requiresCode === true && !(await verifySessionCode(adminClient, sessionId, code, serviceRoleKey))) {
      return json(403, { error: "Kode presensi salah atau belum diatur." });
    }
    if (action === "member-verify-code") return json(200, { success: true });

    const memberData = (profile.profile_data || {}) as Record<string, unknown>;
    const memberName = String(memberData.nama || profile.full_name || "").trim();
    const gudep = String(memberData.gudep || "").trim();
    const sangga = String(memberData.sangga || "").trim();
    if (!memberName || !gudep || !sangga) return json(409, { error: "Lengkapi profil anggota sebelum mengisi presensi." });
    const id = sessionId + "_" + caller.id;
    const timestamp = new Date().toLocaleTimeString("id-ID", { timeZone: "Asia/Makassar", hour: "2-digit", minute: "2-digit" });
    const dewanJabatan = String(memberData.dewanJabatan || memberData.jabatan || "").trim();
    const memberPosition = profile.role === "admin" ? "Admin Pettalopo Mobile"
      : profile.role === "pembina" ? "Pembina"
      : profile.role === "dewan" ? (dewanJabatan || "Dewan Ambalan")
      : profile.member_type === "purna_ambalan" ? "Purna" : "Anggota";
    const attendancePayload = {
      id, sessionId, userId: caller.id, date: String(payload.date || "-"),
      sangga, gudep, memberName, jabatan: memberPosition, status: "Hadir", metode: "manual",
      submittedBy: "self", timestamp
    };
    const { error: insertError } = await adminClient.from("attendance_records").insert({
      id, session_id: sessionId, user_id: caller.id, payload: attendancePayload
    });
    if (insertError?.code === "23505") {
      const { data: existing, error: lookupError } = await adminClient.from("attendance_records")
        .select("id").eq("id", id).eq("user_id", caller.id).maybeSingle();
      if (!lookupError && existing) return json(200, { success: true, id });
    }
    if (insertError) return json(500, { error: "Presensi gagal disimpan. Silakan coba kembali." });
    return json(200, { success: true, id });
  }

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

  if (action !== "details" && action !== "submit" && action !== "verify") return json(400, { error: "Aksi tidak dikenal." });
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
    return json(200, { session: { title: String(payload.title || "Kegiatan Ambalan"), date: String(payload.date || "-"), requiresCode: payload.requiresCode === true } });
  }
  if (!allowSubmission(request, session.id)) return json(429, { error: "Terlalu banyak percobaan kode. Silakan tunggu satu menit." });
  const guestCode = String(body.code || "");
  if (payload.requiresCode === true && !(await verifySessionCode(adminClient, session.id, guestCode, serviceRoleKey))) {
    return json(403, { error: "Kode presensi salah atau belum diatur." });
  }
  if (action === "verify") return json(200, { success: true });

  const fullName = String(body.fullName || "").trim();
  const position = String(body.position || "").trim();
  const phone = String(body.phone || "").trim();
  const satuan = String(body.satuan || "");
  const normalizedPhone = normalizePhone(phone);
  const allowedPositions = ["Pembina", "Pembantu Pembina", "Dewan Ambalan", "Anggota", "Purna", "Tamu/Undangan"];
  if (!fullName || fullName.length > 120 || !allowedPositions.includes(position)) {
    return json(400, { error: "Nama lengkap dan jabatan wajib dipilih dengan benar." });
  }
  if (satuan !== "Putra" && satuan !== "Putri") return json(400, { error: "Pilih satuan Putra atau Putri." });
  if (!/^\d{9,15}$/.test(phone.replace(/\D/g, "")) || !/^\d{9,15}$/.test(normalizedPhone)) {
    return json(400, { error: "Nomor HP tidak valid." });
  }
  const { data: saved, error: insertError } = await adminClient.from("attendance_guest_records").insert({
    session_id: session.id, full_name: fullName, position, phone, phone_normalized: normalizedPhone, satuan,
  }).select("created_at").single();
  if (insertError?.code === "23505") return json(409, { error: "Nomor HP ini sudah digunakan untuk presensi pada sesi yang sama." });
  if (insertError || !saved) return json(500, { error: "Presensi gagal disimpan. Silakan coba kembali." });
  return json(200, { success: true, createdAt: saved.created_at });
});
