import { supabase } from '../lib/supabase';
import { formatTitleCaseName } from '../utils/formatTitleCaseName';
import {
  ProgramKerjaItem, AttendanceSession, AttendanceRecord, UserAccount,
  ChatMessage, ActiveKegiatanSession, KegiatanEvaluation, AmbalanNotificationItem
} from '../types';

// Setiap pelanggan memakai channel sendiri agar `.on()` tidak dipanggil pada channel yang sudah subscribe.
const liveChannel = (name: string) => supabase.channel(`${name}-${Date.now()}-${Math.random().toString(36).slice(2)}`);

const mapMember = (row: any): UserAccount => ({
  uid: row.uid,
  username: row.email?.split('@')[0] || row.uid,
  email: row.email || '',
  nama: row.nama || row.nama_lengkap || 'Anggota Ambalan',
  role: row.role === 'admin' ? 'admin' : row.role === 'dewan' || row.is_dewan ? 'dewan' : row.role === 'pembina' ? 'pembina' : 'anggota',
  isDewan: row.is_dewan === true,
  dewanJabatan: row.dewan_jabatan || '',
  gudep: row.gudep || '10-035',
  satuan: row.satuan || 'Putra',
  tingkat: row.tingkat || 'Calon Bantara',
  sangga: row.sangga || 'Perintis',
  jabatan: row.jabatan || 'Anggota Sangga',
  nomorKta: row.nia || '',
  foto: row.foto || row.foto_url || '',
  createdAt: row.created_at || ''
});

export const DEFAULT_ADMIN_ACCOUNT: UserAccount = {
  uid: '',
  username: '',
  email: '',
  nama: 'Tamu Ambalan',
  role: 'anggota',
  gudep: '10-035',
  satuan: 'Putra',
  tingkat: 'Calon Bantara',
  sangga: 'Perintis',
  jabatan: 'Anggota Sangga',
  nomorKta: '',
  createdAt: ''
};
export const DEFAULT_SEED_MEMBERS: UserAccount[] = [];
export const DEFAULT_INITIAL_CHATS: ChatMessage[] = [];

export async function seedDefaultMembers(): Promise<void> { return; }
export async function seedDefaultChats(): Promise<void> { return; }

export function subscribeToActiveSession(callback: (session: AttendanceSession | null) => void, onError?: (err: unknown) => void) {
  const load = async () => {
    const { data, error } = await supabase.from('attendance_sessions').select('id,payload,is_open').eq('is_open', true).limit(1).maybeSingle();
    if (error) { onError?.(error); return callback(null); }
    callback(data ? { ...(data.payload as AttendanceSession), id: data.id, isOpen: data.is_open } : null);
  };
  void load();
  const channel = liveChannel('attendance-sessions').on('postgres_changes', { event: '*', schema: 'public', table: 'attendance_sessions' }, load).subscribe();
  return () => { void supabase.removeChannel(channel); };
}

export async function toggleAttendanceSession(sessionId: string, isOpen: boolean, sessionData?: Partial<AttendanceSession>): Promise<void> {
  const { data: current } = await supabase.from('attendance_sessions').select('payload').eq('id', sessionId).maybeSingle();
  const payload = { ...(current?.payload || {}), ...sessionData, id: sessionId, isOpen,
    ...(isOpen ? { openedAt: new Date().toISOString() } : { closedAt: new Date().toISOString() }) };
  const { error } = await supabase.from('attendance_sessions').upsert({
    id: sessionId, payload, is_open: isOpen, opened_by: (await supabase.auth.getUser()).data.user?.id || null
  });
  if (error) throw error;
}

export function subscribeToSessionRecords(sessionId: string, callback: (records: AttendanceRecord[]) => void, onError?: (err: unknown) => void) {
  let active = true;
  let loaded = false;
  const pending: any[] = [];
  const records = new Map<string, AttendanceRecord>();
  const emit = () => { if (active) callback([...records.values()]); };
  const applyChange = (change: any) => {
    const row = change.eventType === 'DELETE' ? change.old : change.new;
    if (!row?.id) return;
    if (change.eventType === 'DELETE') records.delete(row.id);
    else records.set(row.id, { ...(row.payload as AttendanceRecord), id: row.id, createdAt: row.created_at });
    emit();
  };
  const channel = liveChannel('attendance-records-' + sessionId)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'attendance_records', filter: 'session_id=eq.' + sessionId }, (change) => {
      if (!loaded) pending.push(change);
      else applyChange(change);
    })
    .subscribe();
  const load = async () => {
    const { data, error } = await supabase.from('attendance_records').select('id,payload,created_at').eq('session_id', sessionId);
    if (error) { onError?.(error); loaded = true; pending.splice(0).forEach(applyChange); return; }
    (data || []).forEach((row) => records.set(row.id, { ...(row.payload as AttendanceRecord), id: row.id, createdAt: row.created_at }));
    loaded = true;
    emit();
    pending.splice(0).forEach(applyChange);
  };
  void load();
  return () => { active = false; void supabase.removeChannel(channel); };
}

export async function recordAttendance(record: Omit<AttendanceRecord, 'id'>, customId?: string): Promise<string> {
  const userId = record.userId || (await supabase.auth.getUser()).data.user?.id;
  if (!record.sessionId || !userId) throw new Error('Sesi presensi dan akun anggota wajib tersedia.');
  const id = customId || record.sessionId+'_'+userId;
  const payload = { ...record, userId, id, timestamp: record.timestamp || new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) };
  const { error } = await supabase.from('attendance_records').insert({ id, session_id: record.sessionId, user_id: userId, payload });
  if (error) throw error;
  return id;
}

export async function recordAttendanceAsPresent(record: Omit<AttendanceRecord, 'id'>, attendanceCode = ''): Promise<string> {
  if (!record.sessionId) throw new Error('Sesi presensi wajib tersedia.');
  const { data, error } = await supabase.functions.invoke('guest-attendance', {
    body: {
      action: 'member-submit',
      sessionId: record.sessionId,
      code: attendanceCode
    }
  });
  if (error || !data?.success) throw new Error(data?.error || error?.message || 'Presensi gagal dikirim.');
  return String(data.id || (record.sessionId + '_' + record.userId));
}

export async function seedDefaultProgramKerja(items: ProgramKerjaItem[]): Promise<void> {
  const { error } = await supabase.from('program_kerja').upsert(items.map(item => ({ id: item.id, payload: item })));
  if (error) throw error;
}

export function subscribeToProgramKerja(callback: (list: ProgramKerjaItem[]) => void, onError?: (err: unknown) => void) {
  const load = async () => {
    const { data, error } = await supabase.from('program_kerja').select('id,payload');
    if (error) { onError?.(error); return; }
    const items = (data || []).map(row => ({ ...(row.payload as ProgramKerjaItem), id: row.id }));
    // Database is the source of truth; an empty result must remain empty.
    callback(items);
  };
  void load();
  const channel = liveChannel('program-kerja').on('postgres_changes', { event: '*', schema: 'public', table: 'program_kerja' }, load).subscribe();
  return () => { void supabase.removeChannel(channel); };
}

export async function saveProgramKerjaItem(item: ProgramKerjaItem): Promise<void> {
  const { error } = await supabase.from('program_kerja').upsert({ id: item.id, payload: item });
  if (error) throw error;
}
export async function deleteProgramKerjaItem(id: string): Promise<void> {
  const { error } = await supabase.from('program_kerja').delete().eq('id', id);
  if (error) throw error;
}

export async function syncUserProfile(user: UserAccount): Promise<void> {
  if (!user.uid) return;
  const safe = {
    uid: user.uid, nama: formatTitleCaseName(user.nama || ''), nama_lengkap: formatTitleCaseName(user.nama || ''), role: user.role === 'dewan' ? 'dewan' : user.role === 'admin' ? 'admin' : 'anggota',
    gudep: user.gudep || '', satuan: user.satuan || '', tingkat: user.tingkat || '',
    sangga: user.sangga || '', jabatan: user.jabatan || '',
    foto: user.foto || '', foto_url: user.foto || ''
  };
  const { error } = await supabase.from('public_members').upsert(safe);
  if (error) throw error;
  const { error: profileError } = await supabase.from('member_profiles').update({
    profile_data: { ...user, nama: formatTitleCaseName(user.nama || '') }, full_name: formatTitleCaseName(user.nama || '')
  }).eq('id', user.uid);
  if (profileError) throw profileError;
}

export async function registerAmbalanUser(_userData: Omit<UserAccount, 'uid'> & { uid?: string }): Promise<UserAccount> {
  throw new Error('Pendaftaran menggunakan email dan kata sandi melalui Supabase Auth.');
}
export async function deleteUserAccount(_uid: string): Promise<void> {
  throw new Error('Penghapusan akun Auth harus dilakukan melalui proses admin server yang aman.');
}

export async function fetchUserProfile(uid: string): Promise<UserAccount | null> {
  const { data: profile, error } = await supabase.from('member_profiles').select('*').eq('id', uid).maybeSingle();
  if (error) throw error;
  if (!profile) return null;
  const { data: directory } = await supabase.from('public_members').select('*').eq('uid', uid).maybeSingle();
  return { ...mapMember({ ...(directory || {}), uid, email: profile.email, nia: profile.nia, created_at: profile.created_at }),
    ...(profile.profile_data || {}), uid, email: profile.email, nama: directory?.nama || profile.full_name,
    role: profile.role === 'admin' ? 'admin' : profile.role === 'dewan' ? 'dewan' : profile.role === 'pembina' ? 'pembina' : 'anggota',
    adminLevel: profile.admin_level === 'utama' || profile.admin_level === 'kedua' ? profile.admin_level : null,
    nomorKta: profile.nia || ''
  };
}

export function subscribeToAllMembers(callback: (members: UserAccount[]) => void, onError?: (err: unknown) => void) {
  let active = true;
  let loaded = false;
  let isPrimaryAdmin = false;
  const pending: any[] = [];
  const members = new Map<string, any>();
  const emit = () => {
    if (!active) return;
    callback([...members.values()].sort((a, b) => String(a.nama || a.nama_lengkap || '').localeCompare(String(b.nama || b.nama_lengkap || ''), 'id')).map(mapMember));
  };
  const applyChange = async (change: any) => {
    const row = change.eventType === 'DELETE' ? change.old : change.new;
    const uid = row?.uid;
    if (!uid) return;
    if (change.eventType === 'DELETE') {
      members.delete(uid);
      emit();
      return;
    }
    if (isPrimaryAdmin) {
      const { data: profile, error } = await supabase.from('member_profiles').select('member_status').eq('id', uid).maybeSingle();
      if (error) { onError?.(error); return; }
      if (profile?.member_status !== 'active') {
        members.delete(uid);
        emit();
        return;
      }
    }
    members.set(uid, row);
    emit();
  };
  const channel = liveChannel('public-members')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'public_members' }, (change) => {
      if (!loaded) pending.push(change);
      else void applyChange(change);
    })
    .subscribe();
  const load = async () => {
    const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
    if (sessionError) { onError?.(sessionError); loaded = true; pending.splice(0).forEach((change) => void applyChange(change)); return; }
    isPrimaryAdmin = sessionData.session?.user.email?.toLowerCase() === 'amirmadda10@gmail.com';
    const { data, error } = await supabase.from('public_members')
      .select('uid,nama,nama_lengkap,gudep,satuan,tingkat,sangga,jabatan,foto,foto_url,role,is_dewan,dewan_jabatan,nia,updated_at')
      .order('nama');
    if (error) { onError?.(error); loaded = true; pending.splice(0).forEach((change) => void applyChange(change)); return; }
    let visible = data || [];
    if (isPrimaryAdmin) {
      const { data: activeProfiles, error: profileError } = await supabase.from('member_profiles').select('id').eq('member_status', 'active');
      if (profileError) { onError?.(profileError); loaded = true; pending.splice(0).forEach((change) => void applyChange(change)); return; }
      const activeIds = new Set((activeProfiles || []).map((row) => row.id));
      visible = visible.filter((row) => activeIds.has(row.uid));
    }
    members.clear();
    visible.forEach((row) => members.set(row.uid, row));
    loaded = true;
    emit();
    pending.splice(0).forEach((change) => void applyChange(change));
  };
  void load();
  return () => { active = false; void supabase.removeChannel(channel); };
}

export function subscribeToAmbalanChats(callback: (messages: ChatMessage[]) => void, onError?: (err: unknown) => void) {
  const load = async () => {
    const { data, error } = await supabase.from('ambalan_chats').select('id,payload').order('created_at_number');
    if (error) { onError?.(error); return; }
    callback((data || []).map(row => ({ ...(row.payload as ChatMessage), id: row.id })));
  };
  void load();
  const channel = liveChannel('ambalan-chats').on('postgres_changes', { event: '*', schema: 'public', table: 'ambalan_chats' }, load).subscribe();
  return () => { void supabase.removeChannel(channel); };
}

export async function sendAmbalanChatMessage(message: ChatMessage): Promise<void> {
  const userId = (await supabase.auth.getUser()).data.user?.id;
  if (!userId) throw new Error('Silakan masuk terlebih dahulu.');
  const { error } = await supabase.from('ambalan_chats').insert({ id: message.id, sender_id: userId, payload: message, created_at_number: message.createdAtNumber || Date.now() });
  if (error) throw error;
}
export async function updateAmbalanChatList(chatId: string, updatedListItems: import('../types').ChatListItem[], bumpToBottom = true): Promise<void> {
  const { data, error: readError } = await supabase.from('ambalan_chats').select('payload').eq('id', chatId).single();
  if (readError) throw readError;
  const payload = { ...(data.payload as ChatMessage), listItems: updatedListItems, timestamp: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }), ...(bumpToBottom ? { createdAtNumber: Date.now() } : {}) };
  const { error } = await supabase.from('ambalan_chats').update({ payload, created_at_number: payload.createdAtNumber }).eq('id', chatId);
  if (error) throw error;
}

export function subscribeToActiveKegiatanSession(callback: (session: ActiveKegiatanSession | null) => void) {
  const load = async () => {
    const { data, error } = await supabase.from('active_kegiatan').select('payload').eq('id', 'current_session').maybeSingle();
    if (error) {
      const saved = localStorage.getItem('pettalopo_active_kegiatan');
      callback(saved ? JSON.parse(saved) : null); return;
    }
    callback(data?.payload as ActiveKegiatanSession || null);
  };
  void load();
  const channel = liveChannel('active-kegiatan').on('postgres_changes', { event: '*', schema: 'public', table: 'active_kegiatan', filter: 'id=eq.current_session' }, load).subscribe();
  return () => { void supabase.removeChannel(channel); };
}
export async function saveActiveKegiatanSession(session: ActiveKegiatanSession): Promise<void> {
  localStorage.setItem('pettalopo_active_kegiatan', JSON.stringify(session));
  const { error } = await supabase.from('active_kegiatan').upsert({ id: 'current_session', payload: session });
  if (error) throw error;
}
export async function stopActiveKegiatanSession(): Promise<void> {
  localStorage.removeItem('pettalopo_active_kegiatan');
  const { error } = await supabase.from('active_kegiatan').delete().eq('id', 'current_session');
  if (error) throw error;
}

async function kegiatanEvaluationId(kegiatanId: string, userId: string): Promise<string> {
  const input = new TextEncoder().encode(`${userId}:${kegiatanId}`);
  const digest = await crypto.subtle.digest('SHA-256', input);
  const hash = Array.from(new Uint8Array(digest)).map((byte) => byte.toString(16).padStart(2, '0')).join('');
  return `eval_${hash}`;
}

export async function hasSubmittedKegiatanEvaluation(kegiatanId: string): Promise<boolean> {
  const userId = (await supabase.auth.getUser()).data.user?.id;
  if (!userId) throw new Error('Silakan masuk terlebih dahulu.');
  const id = await kegiatanEvaluationId(kegiatanId, userId);
  const { data, error } = await supabase.from('kegiatan_evaluations').select('id').eq('id', id).maybeSingle();
  if (error) throw error;
  return !!data;
}

export async function saveKegiatanEvaluation(evalData: KegiatanEvaluation): Promise<void> {
  const userId = (await supabase.auth.getUser()).data.user?.id;
  if (!userId) throw new Error('Silakan masuk terlebih dahulu.');
  const evaluationId = await kegiatanEvaluationId(evalData.kegiatanId, userId);
  const safePayload: KegiatanEvaluation = {
    ...evalData,
    id: evaluationId,
    memberUid: undefined,
    ...(evalData.sifatEvaluasi === 'rahasia' ? {
      memberName: undefined,
      satuan: undefined,
      sangga: undefined,
      tingkat: undefined,
      submittedAt: undefined,
      timestamp: undefined
    } : {})
  };
  const { error } = await supabase.from('kegiatan_evaluations').insert({
    id: evaluationId, user_id: userId, payload: safePayload,
    evaluation_timestamp: evalData.timestamp || Date.now()
  });
  if (error) {
    // Izinkan pemulihan ketika penyimpanan sebelumnya berhasil tetapi respons terputus,
    // tanpa mengubah evaluasi yang sudah dikirim.
    if (error.code === '23505') {
      const { data: existing, error: lookupError } = await supabase
        .from('kegiatan_evaluations')
        .select('id,payload')
        .eq('id', evaluationId)
        .eq('user_id', userId)
        .maybeSingle();
      if (!lookupError && existing) {
        const saved = localStorage.getItem('pettalopo_evaluations_list');
        const current: KegiatanEvaluation[] = saved ? JSON.parse(saved) : [];
        localStorage.setItem('pettalopo_evaluations_list', JSON.stringify([
          existing.payload as KegiatanEvaluation,
          ...current.filter((item) => item.id !== evaluationId)
        ]));
        return;
      }
    }
    throw error;
  }
  const saved = localStorage.getItem('pettalopo_evaluations_list');
  const current: KegiatanEvaluation[] = saved ? JSON.parse(saved) : [];
  localStorage.setItem('pettalopo_evaluations_list', JSON.stringify([safePayload, ...current.filter((item) => item.id !== evaluationId)]));
}
export function subscribeToKegiatanEvaluations(callback: (evals: KegiatanEvaluation[]) => void) {
  let active = true;
  let loaded = false;
  const pending: any[] = [];
  const evaluations = new Map<string, KegiatanEvaluation>();
  const emit = () => { if (active) callback([...evaluations.values()]); };
  const applyChange = (change: any) => {
    const row = change.eventType === 'DELETE' ? change.old : change.new;
    if (!row?.id) return;
    if (change.eventType === 'DELETE') evaluations.delete(row.id);
    else evaluations.set(row.id, { ...(row.payload as KegiatanEvaluation), id: row.id });
    emit();
  };
  const channel = liveChannel('kegiatan-evaluations')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'kegiatan_evaluations' }, (change) => {
      if (!loaded) pending.push(change);
      else applyChange(change);
    })
    .subscribe();
  const load = async () => {
    const { data, error } = await supabase.from('kegiatan_evaluations').select('id,payload').order('evaluation_timestamp', { ascending: false });
    if (error) { loaded = true; pending.splice(0).forEach(applyChange); return; }
    (data || []).forEach((row) => evaluations.set(row.id, { ...(row.payload as KegiatanEvaluation), id: row.id }));
    loaded = true;
    emit();
    localStorage.setItem('pettalopo_evaluations_list', JSON.stringify([...evaluations.values()]));
    pending.splice(0).forEach(applyChange);
  };
  void load();
  return () => { active = false; void supabase.removeChannel(channel); };
}

export function subscribeToAmbalanNotifications(userId: string, callback: (items: AmbalanNotificationItem[]) => void) {
  if (!userId) { callback([]); return () => undefined; }
  const load = async () => {
    const { data, error } = await supabase
      .from('ambalan_notifications')
      .select('id,payload,created_at_number,read_at')
      .eq('recipient_id', userId)
      .order('created_at_number', { ascending: false });
    if (error) { callback([]); return; }
    callback((data || []).map((row) => {
      const payload = row.payload as AmbalanNotificationItem;
      return {
        ...payload,
        id: row.id,
        unread: !row.read_at,
        createdAtNumber: row.created_at_number,
        time: row.created_at_number
          ? new Date(Number(row.created_at_number)).toLocaleString('id-ID', { timeZone: 'Asia/Makassar', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) + ' WITA'
          : payload.time
      };
    }));
  };
  void load();
  const channel = liveChannel('ambalan-notifications-' + userId)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'ambalan_notifications', filter: 'recipient_id=eq.' + userId }, load)
    .subscribe();
  return () => { void supabase.removeChannel(channel); };
}

export async function markAmbalanNotificationsRead(userId: string, notificationId?: string): Promise<void> {
  if (!userId) return;
  let query = supabase.from('ambalan_notifications').update({ read_at: new Date().toISOString() }).eq('recipient_id', userId).is('read_at', null);
  if (notificationId) query = query.eq('id', notificationId);
  const { error } = await query;
  if (error) throw error;
}

export function subscribeToAttendanceSessions(callback: (sessions: AttendanceSession[]) => void) {
  let active = true;
  let loaded = false;
  const pending: any[] = [];
  const sessions = new Map<string, AttendanceSession>();
  const emit = () => { if (active) callback([...sessions.values()]); };
  const applyChange = (change: any) => {
    const row = change.eventType === 'DELETE' ? change.old : change.new;
    if (!row?.id) return;
    if (change.eventType === 'DELETE') sessions.delete(row.id);
    else sessions.set(row.id, {
      ...(row.payload as AttendanceSession),
      id: row.id,
      isOpen: row.is_open,
      openedBy: row.opened_by || ''
    });
    emit();
  };
  const channel = liveChannel('attendance-sessions-history')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'attendance_sessions' }, (change) => {
      if (!loaded) pending.push(change);
      else applyChange(change);
    })
    .subscribe();
  const load = async () => {
    const { data, error } = await supabase.from('attendance_sessions')
      .select('id,payload,is_open,opened_by').order('updated_at', { ascending: false });
    if (error) { loaded = true; pending.splice(0).forEach(applyChange); return; }
    (data || []).forEach((row) => sessions.set(row.id, {
      ...(row.payload as AttendanceSession),
      id: row.id,
      isOpen: row.is_open,
      openedBy: row.opened_by || ''
    }));
    loaded = true;
    emit();
    pending.splice(0).forEach(applyChange);
  };
  void load();
  return () => { active = false; void supabase.removeChannel(channel); };
}

export function subscribeToMyAttendanceRecords(userId: string, callback: (records: AttendanceRecord[]) => void) {
  let active = true;
  let loaded = false;
  let channel: ReturnType<typeof liveChannel> | null = null;
  const pending: any[] = [];
  const records = new Map<string, AttendanceRecord>();
  const emit = () => { if (active) callback([...records.values()]); };
  const applyChange = (change: any) => {
    const row = change.eventType === 'DELETE' ? change.old : change.new;
    if (!row?.id) return;
    if (change.eventType === 'DELETE') records.delete(row.id);
    else records.set(row.id, { ...(row.payload as AttendanceRecord), id: row.id, sessionId: row.session_id, userId: row.user_id });
    emit();
  };
  const initialize = async () => {
    const { data: sessionData } = await supabase.auth.getSession();
    if (!active) return;
    const effectiveUserId = sessionData.session?.user.id || userId;
    if (!effectiveUserId) { if (active) callback([]); return; }
    channel = liveChannel('my-attendance-records')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'attendance_records', filter: 'user_id=eq.' + effectiveUserId }, (change) => {
        if (!loaded) pending.push(change);
        else applyChange(change);
      })
      .subscribe();
    const { data, error } = await supabase.from('attendance_records')
      .select('id,session_id,user_id,payload').eq('user_id', effectiveUserId).order('created_at', { ascending: false });
    if (!active) return;
    if (error) { console.error('Gagal memuat riwayat presensi anggota:', error); loaded = true; pending.splice(0).forEach(applyChange); return; }
    (data || []).forEach((row) => records.set(row.id, {
      ...(row.payload as AttendanceRecord), id: row.id, sessionId: row.session_id, userId: row.user_id
    }));
    loaded = true;
    emit();
    pending.splice(0).forEach(applyChange);
  };
  void initialize();
  return () => { active = false; if (channel) void supabase.removeChannel(channel); };
}

export function subscribeToMyKegiatanEvaluations(userId: string, callback: (evaluations: KegiatanEvaluation[]) => void) {
  let active = true;
  let loaded = false;
  let channel: ReturnType<typeof liveChannel> | null = null;
  const pending: any[] = [];
  const evaluations = new Map<string, KegiatanEvaluation>();
  const emit = () => { if (active) callback([...evaluations.values()]); };
  const applyChange = (change: any) => {
    const row = change.eventType === 'DELETE' ? change.old : change.new;
    if (!row?.id) return;
    if (change.eventType === 'DELETE') evaluations.delete(row.id);
    else evaluations.set(row.id, { ...(row.payload as KegiatanEvaluation), id: row.id });
    emit();
  };
  const initialize = async () => {
    const { data: sessionData } = await supabase.auth.getSession();
    if (!active) return;
    const effectiveUserId = sessionData.session?.user.id || userId;
    if (!effectiveUserId) { if (active) callback([]); return; }
    channel = liveChannel('my-kegiatan-evaluations')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'kegiatan_evaluations', filter: 'user_id=eq.' + effectiveUserId }, (change) => {
        if (!loaded) pending.push(change);
        else applyChange(change);
      })
      .subscribe();
    const { data, error } = await supabase.from('kegiatan_evaluations')
      .select('id,payload').eq('user_id', effectiveUserId).order('evaluation_timestamp', { ascending: false });
    if (!active) return;
    if (error) { console.error('Gagal memuat evaluasi kegiatan anggota:', error); loaded = true; pending.splice(0).forEach(applyChange); return; }
    (data || []).forEach((row) => {
      const payload = (row.payload || {}) as KegiatanEvaluation;
      evaluations.set(row.id, { ...payload, id: row.id, kegiatanId: String(payload.kegiatanId || '').trim() });
    });
    loaded = true;
    emit();
    pending.splice(0).forEach(applyChange);
  };
  void initialize();
  return () => { active = false; if (channel) void supabase.removeChannel(channel); };
}

export async function activateAdhocAttendanceSession(input: { id: string; title: string; date: string; collectRating?: boolean; collectEvaluation?: boolean; requiresCode?: boolean }): Promise<AttendanceSession> {
  const { data: authData, error: authError } = await supabase.auth.getUser();
  if (authError) throw authError;
  const userId = authData.user?.id;
  if (!userId) throw new Error('Silakan masuk terlebih dahulu.');
  const session: AttendanceSession = {
    id: input.id,
    title: input.title,
    date: input.date,
    isOpen: true,
    openedAt: new Date().toISOString(),
    openedBy: userId,
    tipe: 'Kegiatan',
    collectRating: input.collectRating !== false,
    collectEvaluation: input.collectRating !== false && input.collectEvaluation !== false,
    requiresCode: input.requiresCode === true
  };
  const { error } = await supabase.from('attendance_sessions').upsert({
    id: session.id,
    payload: session,
    is_open: true,
    opened_by: userId
  });
  if (error) throw error;
  return session;
}

export async function updateAttendanceSession(session: AttendanceSession): Promise<void> {
  const { data, error } = await supabase.from('attendance_sessions')
    .update({ payload: session, is_open: session.isOpen })
    .eq('id', session.id)
    .select('id')
    .single();
  if (error) throw error;
  if (!data) throw new Error('Presensi tidak ditemukan atau tidak dapat diubah.');
}

export async function deleteAttendanceSession(sessionId: string): Promise<void> {
  const { data, error } = await supabase.from('attendance_sessions')
    .delete()
    .eq('id', sessionId)
    .select('id')
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error('Presensi tidak ditemukan atau hak akses tidak mencukupi.');
}

export async function activateAttendanceSessionForProgramKerja(item: ProgramKerjaItem, requiresCode = false): Promise<AttendanceSession> {
  const { data: authData, error: authError } = await supabase.auth.getUser();
  if (authError) throw authError;
  const userId = authData.user?.id;
  if (!userId) throw new Error('Silakan masuk terlebih dahulu.');

  const { data: existing, error: existingError } = await supabase
    .from('attendance_sessions')
    .select('id,payload,is_open,opened_by')
    .eq('id', item.id)
    .maybeSingle();
  if (existingError) throw existingError;
  if (existing?.is_open) {
    return {
      ...(existing.payload as AttendanceSession),
      id: existing.id,
      isOpen: true,
      openedBy: existing.opened_by || ''
    };
  }

  const now = new Date().toISOString();

  const session: AttendanceSession = {
    id: item.id,
    title: item.nama,
    date: item.waktuPelaksanaan,
    isOpen: true,
    openedAt: now,
    openedBy: userId,
    tipe: item.tipe === 'Latihan Rutin' ? 'Latihan Rutin' : 'Kegiatan',
    lokasiPangkalan: item.tempat || '',
    requiresCode
  };
  const { error } = await supabase.from('attendance_sessions').upsert({
    id: item.id,
    payload: session,
    is_open: true,
    opened_by: userId
  });
  if (error) throw error;
  return session;
}


export async function setAttendanceSessionCode(sessionId: string, code: string | null): Promise<void> {
  const { data, error } = await supabase.functions.invoke('guest-attendance', {
    body: { action: 'set-code', sessionId, enabled: Boolean(code), code: code || '' }
  });
  if (error || !data?.success) throw new Error(data?.error || error?.message || 'Kode presensi gagal disimpan.');
}


export async function getAttendanceSessionCode(sessionId: string): Promise<string> {
  const { data, error } = await supabase.functions.invoke('guest-attendance', {
    body: { action: 'get-code', sessionId }
  });
  if (error || !data?.success || typeof data.code !== 'string') {
    throw new Error(data?.error || error?.message || 'Kode presensi gagal ditampilkan.');
  }
  return data.code;
}
