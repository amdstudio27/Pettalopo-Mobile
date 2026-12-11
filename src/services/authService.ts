import { supabase } from '../lib/supabase';
import { UserProfile, UserStatus, UserPeran, AdminEmailRecord } from '../types/auth';

export const PRIMARY_ADMIN_EMAIL = 'amirmadda10@gmail.com';

export function normalizeSandi(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}
export function isPrimaryAdminEmail(email?: string | null): boolean {
  return !!email && email.trim().toLowerCase() === PRIMARY_ADMIN_EMAIL;
}

export async function signInWithEmail(email: string, password: string) {
  const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
  if (error) throw error;
  return data.user;
}
export async function signUpWithEmail(email: string, password: string, fullName: string) {
  const { data, error } = await supabase.auth.signUp({
    email: email.trim().toLowerCase(),
    password,
    options: { data: { full_name: fullName.trim() }, emailRedirectTo: import.meta.env.VITE_SUPABASE_AUTH_REDIRECT_URL || 'https://amdstudio27.github.io/Pettalopo-Mobile/' }
  });
  if (error) throw error;
  return data;
}
export async function requestPasswordReset(email: string) {
  const { error } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
    redirectTo: import.meta.env.VITE_SUPABASE_AUTH_REDIRECT_URL || 'https://amdstudio27.github.io/Pettalopo-Mobile/'
  });
  if (error) throw error;
}
export async function signOutAmbalan(): Promise<void> {
  const { error } = await supabase.auth.signOut();
  if (error) throw error;
}

export async function fetchUserProfile(uid: string): Promise<UserProfile | null> {
  const { data, error } = await supabase.from('member_profiles').select('*').eq('id', uid).maybeSingle();
  if (error) throw error;
  if (!data) return null;
  return {
    uid: data.id,
    namaLengkap: data.full_name || '',
    status: data.member_type as UserStatus,
    peran: data.role === 'admin' ? 'admin' : data.role === 'dewan' ? 'dewan' : 'anggota',
    email: data.email,
    fotoUrl: data.profile_data?.foto || '',
    onboardingSelesai: data.member_status === 'active',
    nonaktif: data.member_status === 'inactive' || data.member_status === 'suspended',
    createdAt: data.created_at,
    updatedAt: data.updated_at
  };
}

export async function getSandiAmbalan(): Promise<string> {
  return '';
}
export async function verifySandiAmbalan(_inputSandi: string): Promise<boolean> {
  return false;
}

export async function registerMemberProfile(params: {
  uid: string; namaLengkap: string; email: string; fotoUrl?: string;
  status: UserStatus; inputSandi?: string;
}): Promise<UserProfile> {
  const { data, error } = await supabase.from('member_profiles').update({
    full_name: params.namaLengkap.trim(),
    member_type: params.status,
    profile_data: { foto: params.fotoUrl || '' }
  }).eq('id', params.uid).select('*').single();
  if (error) throw error;
  return {
    uid: data.id, namaLengkap: data.full_name, status: data.member_type,
    peran: 'anggota', email: data.email, fotoUrl: params.fotoUrl || '',
    onboardingSelesai: data.member_status === 'active', createdAt: data.created_at, updatedAt: data.updated_at
  };
}

export async function registerAdminProfile(params: {
  uid: string; namaLengkap: string; email: string; fotoUrl?: string;
}): Promise<UserProfile> {
  if (!isPrimaryAdminEmail(params.email)) throw new Error('Hanya akun Admin Utama yang dapat menggunakan jalur ini.');
  const profile = await fetchUserProfile(params.uid);
  if (!profile || profile.peran !== 'admin') throw new Error('Akun belum ditetapkan sebagai Admin Utama oleh database.');
  return profile;
}

export async function completeUserOnboarding(uid: string): Promise<void> {
  const { data, error: readError } = await supabase.from('member_profiles').select('profile_data').eq('id', uid).single();
  if (readError) throw readError;
  const { error } = await supabase.from('member_profiles').update({
    profile_data: { ...(data.profile_data || {}), onboardingSelesai: true }
  }).eq('id', uid);
  if (error) throw error;
}

export async function updateSandiAmbalan(_newSandi: string, _adminUid: string): Promise<void> {
  throw new Error('Sandi bersama sudah tidak digunakan. Anggota memakai email dan kata sandi masing-masing.');
}

export function subscribeAllUsers(callback: (users: UserProfile[]) => void) {
  const load = async () => {
    const { data, error } = await supabase.from('member_profiles').select('*').order('created_at', { ascending: false });
    if (error) { console.error('Gagal memuat anggota:', error); return; }
    callback((data || []).map(row => ({
      uid: row.id, namaLengkap: row.full_name, status: row.member_type,
      peran: row.role === 'admin' ? 'admin' : row.role === 'dewan' ? 'dewan' : 'anggota',
      email: row.email, fotoUrl: row.profile_data?.foto || '',
      onboardingSelesai: row.member_status === 'active',
      nonaktif: ['inactive','suspended'].includes(row.member_status),
      createdAt: row.created_at, updatedAt: row.updated_at
    })));
  };
  void load();
  const channel = supabase.channel('admin-member-profiles').on('postgres_changes', { event: '*', schema: 'public', table: 'member_profiles' }, load).subscribe();
  return () => { void supabase.removeChannel(channel); };
}

export async function updateUserPeran(uid: string, peran: UserPeran): Promise<void> {
  const role = peran === 'admin' ? 'member' : peran;
  const { error } = await supabase.from('member_profiles').update({ role }).eq('id', uid);
  if (error) throw error;
  const { error: publicError } = await supabase.from('public_members').update({
    role: role === 'dewan' ? 'dewan' : 'anggota', is_dewan: role === 'dewan'
  }).eq('uid', uid);
  if (publicError) throw publicError;
}

export async function toggleUserDisabled(uid: string, nonaktif: boolean): Promise<void> {
  const { error } = await supabase.from('member_profiles').update({ member_status: nonaktif ? 'inactive' : 'active' }).eq('id', uid);
  if (error) throw error;
}

export async function approveMember(uid: string, nia: string): Promise<void> {
  const { data: user } = await supabase.auth.getUser();
  if (!user.user || user.user.email?.toLowerCase() !== PRIMARY_ADMIN_EMAIL) throw new Error('Hanya Admin Utama yang dapat menyetujui anggota.');
  const { error } = await supabase.from('member_profiles').update({
    member_status: 'active', nia: nia.trim(), approved_at: new Date().toISOString(), approved_by: user.user.id
  }).eq('id', uid);
  if (error) throw error;
  const { error: directoryError } = await supabase.from('public_members').update({ nia: nia.trim() }).eq('uid', uid);
  if (directoryError) throw directoryError;
}

export async function rejectMember(uid: string): Promise<void> {
  const { error } = await supabase.from('member_profiles').update({ member_status: 'rejected' }).eq('id', uid);
  if (error) throw error;
}

export function subscribeAdminEmails(callback: (admins: AdminEmailRecord[]) => void) {
  callback([{ email: PRIMARY_ADMIN_EMAIL, addedBy: 'system' }]);
  return () => {};
}
export async function addAdminEmail(_email: string, _adminUid: string): Promise<void> {
  throw new Error('Peran Admin Utama bersifat tunggal dan tidak dapat ditambahkan dari aplikasi.');
}
