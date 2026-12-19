import React, { useState, useEffect } from 'react';
import { ArrowLeft, ShieldCheck, Mail, KeyRound, LogOut, LoaderCircle, CheckCircle2, AlertCircle, Trash2, RefreshCw, Search } from 'lucide-react';
import { supabase } from '../../lib/supabase';

type ManagedMember = {
  id: string;
  email: string;
  full_name: string;
  member_status: string;
  role: string;
  admin_level?: 'utama' | 'kedua' | null;
  created_at: string;
  member_type?: string;
  profile_data?: Record<string, any>;
};

type Props = {
  email: string;
  userId: string;
  isAdmin: boolean;
  isPrimaryAdmin: boolean;
  mode?: 'security' | 'users';
  onBack: () => void;
  onLogout: () => void | Promise<void>;
};

export const KeamananAkunView: React.FC<Props> = ({ email, userId, isAdmin, isPrimaryAdmin, mode = 'security', onBack, onLogout }) => {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [resetLoading, setResetLoading] = useState(false);
  const [managedUsers, setManagedUsers] = useState<ManagedMember[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [usersLoading, setUsersLoading] = useState(false);
  const [deletingUserId, setDeletingUserId] = useState<string | null>(null);
  const [approvingMemberId, setApprovingMemberId] = useState<string | null>(null);
  const [usersError, setUsersError] = useState('');
  const [usersMessage, setUsersMessage] = useState('');
  const [selectedAdminTwoId, setSelectedAdminTwoId] = useState('');
  const [adminTwoLoading, setAdminTwoLoading] = useState(false);

  const loadManagedUsers = async () => {
    if (!isAdmin) return;
    setUsersLoading(true);
    setUsersError('');
    setUsersMessage('');
    try {
      const { data, error: queryError } = await supabase
        .from('member_profiles')
        .select('id,email,full_name,member_status,role,admin_level,member_type,profile_data,created_at')
        .order('created_at', { ascending: false });
      if (queryError) throw queryError;
      setManagedUsers((data || []) as ManagedMember[]);
      const currentAdminTwo = (data || []).find((item: any) => item.admin_level === 'kedua');
      setSelectedAdminTwoId(currentAdminTwo?.id || '');
    } catch (reason: any) {
      setUsersError(reason?.message || 'Daftar akun gagal dimuat.');
    } finally {
      setUsersLoading(false);
    }
  };

  useEffect(() => {
    if (mode === 'users' && isAdmin) void loadManagedUsers();
  }, [mode, isAdmin]);

  const filteredManagedUsers = managedUsers.filter((member) =>
    String(member.full_name || '').toLocaleLowerCase('id').includes(searchQuery.trim().toLocaleLowerCase('id'))
  );

  const handleSetAdminTwo = async () => {
    if (!isPrimaryAdmin || !selectedAdminTwoId) return;
    setAdminTwoLoading(true);
    setUsersError('');
    setUsersMessage('');
    try {
      const { error: rpcError } = await supabase.rpc('set_admin_two', { p_user_id: selectedAdminTwoId });
      if (rpcError) throw rpcError;
      await loadManagedUsers();
      setUsersMessage('Admin 2 berhasil ditetapkan.');
    } catch (reason: any) {
      setUsersError(reason?.message || 'Penetapan Admin 2 gagal.');
    } finally {
      setAdminTwoLoading(false);
    }
  };

  const handleRevokeAdminTwo = async () => {
    if (!isPrimaryAdmin) return;
    if (!window.confirm('Cabut jabatan Admin 2? Akun akan kembali ke peran sebelum ditetapkan sebagai Admin 2.')) return;
    setAdminTwoLoading(true);
    setUsersError('');
    setUsersMessage('');
    try {
      const { error: rpcError } = await supabase.rpc('revoke_admin_two');
      if (rpcError) throw rpcError;
      setSelectedAdminTwoId('');
      await loadManagedUsers();
      setUsersMessage('Jabatan Admin 2 berhasil dicabut.');
    } catch (reason: any) {
      setUsersError(reason?.message || 'Pencabutan Admin 2 gagal.');
    } finally {
      setAdminTwoLoading(false);
    }
  };

  const handleApproveManagedUser = async (member: ManagedMember) => {
    if (!isAdmin || member.member_status !== 'pending') return;
    setApprovingMemberId(member.id);
    setUsersError('');
    setUsersMessage('');
    try {
      const { data: adminData, error: adminError } = await supabase.auth.getUser();
      if (adminError) throw adminError;
      if (!adminData.user?.id || adminData.user.id !== userId) throw new Error('Sesi Admin tidak valid.');
      const { data, error: updateError } = await supabase
        .from('member_profiles')
        .update({
          member_status: 'active',
          approved_at: new Date().toISOString(),
          approved_by: userId
        })
        .eq('id', member.id)
        .eq('member_status', 'pending')
        .select('id')
        .maybeSingle();
      if (updateError) throw updateError;
      if (!data) throw new Error('Status pendaftar berubah atau persetujuan tidak diizinkan. Muat ulang daftar.');
      setManagedUsers((current) => current.map((item) => item.id === member.id ? { ...item, member_status: 'active' } : item));
      setUsersMessage(`Pendaftaran ${member.email} disetujui. Akun dapat digunakan untuk masuk.`);
    } catch (reason: any) {
      setUsersError(reason?.message || 'Persetujuan gagal disimpan.');
    } finally {
      setApprovingMemberId(null);
    }
  };

  const handleManagedRoleChange = async (member: ManagedMember, nextRole: 'member' | 'dewan' | 'pembina') => {
    if (!isAdmin || member.id === userId || member.role === 'admin' || member.role === nextRole) return;
    setUsersError('');
    setUsersMessage('');
    try {
      const { data: adminData, error: adminError } = await supabase.auth.getUser();
      if (adminError) throw adminError;
      if (!adminData.user?.id || adminData.user.id !== userId) throw new Error('Sesi Admin tidak valid.');
      const { data, error: updateError } = await supabase
        .from('member_profiles')
        .update({ role: nextRole })
        .eq('id', member.id)
        .neq('role', 'admin')
        .select('id')
        .maybeSingle();
      if (updateError) throw updateError;
      if (!data) throw new Error('Perubahan role tidak tersimpan. Muat ulang daftar akun.');
      const roleLabel = nextRole === 'pembina' ? 'Pembina' : nextRole === 'dewan' ? 'Dewan' : 'Anggota';
      setManagedUsers((current) => current.map((item) => item.id === member.id ? { ...item, role: nextRole } : item));
      setUsersMessage(`Role ${member.email} diubah menjadi ${roleLabel}.`);
    } catch (reason: any) {
      setUsersError(reason?.message || 'Role akun gagal diubah.');
    }
  };

  const handleDeleteManagedUser = async (member: ManagedMember) => {
    if (!isPrimaryAdmin || member.id === userId || member.role === 'admin') return;
    const confirmed = window.confirm(
      `Hapus akun ${member.email}? Akun tidak dapat digunakan lagi, tetapi riwayat presensi, evaluasi, dan chat tetap dipertahankan. Email yang sama dapat mendaftar kembali.`
    );
    if (!confirmed) return;

    setDeletingUserId(member.id);
    setUsersError('');
    setUsersMessage('');
    try {
      const { data, error: invokeError } = await supabase.functions.invoke('admin-delete-user', {
        body: { userId: member.id }
      });
      if (invokeError) throw invokeError;
      if (data?.error) throw new Error(data.error);
      setManagedUsers((current) => current.filter((item) => item.id !== member.id));
      setUsersMessage(`Akun ${member.email} berhasil dihapus. Riwayat tetap tersimpan.`);
    } catch (reason: any) {
      setUsersError(reason?.message || 'Akun gagal dihapus.');
    } finally {
      setDeletingUserId(null);
    }
  };

  const handleForgotPassword = async () => {
    setError('');
    setMessage('');
    if (!email) { setError('Alamat email akun tidak ditemukan.'); return; }
    setResetLoading(true);
    try {
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: import.meta.env.VITE_SUPABASE_AUTH_REDIRECT_URL || 'https://amdstudio27.github.io/Pettalopo-Mobile/'
      });
      if (resetError) throw resetError;
      setMessage('Jika alamat email terdaftar, tautan pemulihan kata sandi akan dikirim ke email tersebut.');
    } catch (reason: any) {
      setError(reason?.message || 'Tautan pemulihan gagal dikirim.');
    } finally { setResetLoading(false); }
  };

  const handleChangePassword = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setMessage('');
    setError('');

    if (newPassword.length < 8) {
      setError('Kata sandi baru minimal 8 karakter.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Konfirmasi kata sandi baru tidak sama.');
      return;
    }
    if (newPassword === currentPassword) {
      setError('Kata sandi baru harus berbeda dari kata sandi lama.');
      return;
    }

    setLoading(true);
    try {
      const { data: current, error: currentError } = await supabase.auth.getUser();
      if (currentError) throw currentError;
      if (!current.user || current.user.id !== userId) {
        throw new Error('Sesi akun tidak valid. Silakan masuk kembali.');
      }
      if (!email || !current.user.email) {
        throw new Error('Alamat email akun tidak ditemukan.');
      }

      // Re-authenticate with the existing password before changing it.
      const { data: verified, error: verifyError } = await supabase.auth.signInWithPassword({
        email: current.user.email,
        password: currentPassword
      });
      if (verifyError) throw verifyError;
      if (!verified.user || verified.user.id !== userId) {
        throw new Error('Verifikasi akun gagal. Periksa kembali kata sandi lama.');
      }

      const { error: updateError } = await supabase.auth.updateUser({ password: newPassword });
      if (updateError) throw updateError;

      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setMessage('Kata sandi berhasil diubah. Gunakan kata sandi baru saat masuk berikutnya.');
    } catch (reason: any) {
      const raw = String(reason?.message || '');
      const code = String(reason?.code || '').toLowerCase();
      if (code === 'invalid_credentials' || /invalid login credentials/i.test(raw)) {
        setError('Kata sandi lama tidak sesuai. Kata sandi belum diubah.');
      } else if (/weak password|password.*(weak|short)/i.test(raw)) {
        setError('Kata sandi baru belum memenuhi ketentuan keamanan. Gunakan minimal 8 karakter.');
      } else {
        setError(raw || 'Kata sandi gagal diubah. Silakan coba kembali.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-[480px] space-y-5 pb-8">
      <header className="pettalopo-page-topbar pettalopo-security-topbar -mx-4 flex items-center gap-3 px-4">
        <button type="button" onClick={onBack} aria-label="Kembali" className="grid h-10 w-10 place-items-center text-slate-700">
          <ArrowLeft size={21} />
        </button>
        <div className="min-w-0">
          <h1 className="text-sm font-extrabold text-slate-900">{mode === 'users' ? 'Kelola User' : 'Keamanan dan Akun'}</h1>
          <p className="text-[11px] text-slate-500">{mode === 'users' ? 'Daftar akun dan pengelolaan anggota' : 'Email dan kata sandi akun'}</p>
        </div>
      </header>

      {mode === 'users' && isAdmin && (
        <div className="-mt-2 w-full px-1">
          <label htmlFor="managed-user-search" className="sr-only">Cari nama anggota</label>
          <div className="relative w-full">
            <Search size={18} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              id="managed-user-search"
              type="search"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="Cari nama anggota..."
              className="h-11 w-full rounded-xl border border-slate-200 bg-white pl-10 pr-4 text-sm text-slate-800 outline-none transition focus:border-red-400 focus:ring-2 focus:ring-red-100"
            />
          </div>
        </div>
      )}

      {mode === 'security' && (
      <section className="space-y-3">
        <div className="flex items-center gap-3 border-b border-slate-100 py-3">
          <span className="grid h-10 w-10 place-items-center rounded-full bg-slate-100 text-slate-600"><Mail size={18} /></span>
          <div className="min-w-0 flex-1">
            <p className="text-[11px] text-slate-500">Alamat email</p>
            <p className="break-all text-sm font-semibold text-slate-900">{email || 'Email tidak tersedia'}</p>
          </div>
        </div>
        <div className="flex items-center gap-3 border-b border-slate-100 py-3">
          <span className="grid h-10 w-10 place-items-center rounded-full bg-slate-100 text-slate-600"><KeyRound size={18} /></span>
          <div className="min-w-0 flex-1">
            <p className="text-[11px] text-slate-500">Kata sandi</p>
            <p className="text-sm font-semibold tracking-[0.2em] text-slate-900" aria-label="Kata sandi tersamarkan">••••</p>
          </div>
        </div>
      </section>
      )}

      {mode === 'users' && isAdmin && (
        <section className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
          <div className="space-y-3">

              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold text-slate-700">Daftar akun terdaftar</p>
                <button type="button" onClick={() => void loadManagedUsers()} disabled={usersLoading} className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-2.5 py-2 text-[11px] font-semibold text-slate-700 disabled:opacity-50">
                  <RefreshCw size={13} className={usersLoading ? 'animate-spin' : ''} /> Muat ulang
                </button>
              </div>
              {usersError && <p role="alert" className="rounded-lg bg-red-50 p-2.5 text-xs text-red-700">{usersError}</p>}
              {usersMessage && <p role="status" className="rounded-lg bg-green-50 p-2.5 text-xs text-green-700">{usersMessage}</p>}
              {isPrimaryAdmin && (
                <div className="rounded-xl border border-red-200 bg-red-50/50 p-3 space-y-2">
                  <div>
                    <p className="text-xs font-bold text-slate-800">Pengaturan Admin 2</p>
                    <p className="mt-0.5 text-[10px] leading-relaxed text-slate-600">Admin Utama dapat memilih satu akun aktif. Penetapan baru otomatis menggantikan Admin 2 sebelumnya.</p>
                  </div>
                  <select
                    value={selectedAdminTwoId}
                    onChange={(event) => setSelectedAdminTwoId(event.target.value)}
                    disabled={usersLoading || adminTwoLoading}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800"
                  >
                    <option value="">Pilih anggota aktif</option>
                    {managedUsers.filter((member) => member.member_status === 'active' && (member.role !== 'admin' || member.admin_level === 'kedua')).map((member) => (
                      <option key={member.id} value={member.id}>{member.full_name || member.email} {member.admin_level === 'kedua' ? '(Admin 2 saat ini)' : ''}</option>
                    ))}
                  </select>
                  <div className="grid grid-cols-2 gap-2">
                    <button type="button" onClick={() => void handleSetAdminTwo()} disabled={!selectedAdminTwoId || adminTwoLoading} className="rounded-lg bg-[#e51c24] px-3 py-2 text-[11px] font-bold text-white disabled:opacity-50">
                      {adminTwoLoading ? 'Menyimpan...' : 'Tetapkan Admin 2'}
                    </button>
                    <button type="button" onClick={() => void handleRevokeAdminTwo()} disabled={!managedUsers.some((member) => member.admin_level === 'kedua') || adminTwoLoading} className="rounded-lg border border-red-300 bg-white px-3 py-2 text-[11px] font-bold text-red-700 disabled:opacity-50">
                      Cabut Admin 2
                    </button>
                  </div>
                </div>
              )}
              {usersLoading ? (
                <p className="py-5 text-center text-xs text-slate-500">Memuat daftar akun...</p>
              ) : managedUsers.length === 0 ? (
                <p className="py-5 text-center text-xs text-slate-500">Belum ada akun yang dapat ditampilkan.</p>
              ) : filteredManagedUsers.length === 0 ? (
                <p className="py-5 text-center text-xs text-slate-500">Nama anggota tidak ditemukan.</p>
              ) : (
                <div className="space-y-2">
                  {filteredManagedUsers.map((member) => (
                    <article key={member.id} className="rounded-xl border border-slate-200 p-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-bold text-slate-900">{member.full_name || 'Nama belum diisi'}</p>
                          <p className="mt-0.5 break-all text-[11px] text-slate-500">{member.email}</p>
                          <p className="mt-1 text-[10px] text-slate-500">
                            {member.role === 'admin' ? (member.admin_level === 'utama' ? 'Admin Utama' : member.admin_level === 'kedua' ? 'Admin 2' : 'Admin') : member.role === 'dewan' ? 'Dewan' : member.role === 'pembina' ? 'Pembina' : 'Anggota'}
                            {' • '}
                            {member.member_status === 'active' ? 'Aktif' : member.member_status === 'pending' ? 'Menunggu persetujuan' : member.member_status === 'rejected' ? 'Ditolak' : member.member_status === 'suspended' ? 'Ditangguhkan' : 'Tidak aktif'}
                          </p>
                          {isAdmin && member.role !== 'admin' && member.id !== userId && (
                            <label className="mt-2 flex items-center gap-2 text-[10px] font-semibold text-slate-600">
                              Peran akun
                              <select
                                value={member.role === 'dewan' ? 'dewan' : member.role === 'pembina' ? 'pembina' : 'member'}
                                onChange={(event) => void handleManagedRoleChange(member, event.target.value as 'member' | 'dewan' | 'pembina')}
                                className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-[11px] text-slate-800"
                              >
                                <option value="member">Anggota</option>
                                <option value="dewan">Dewan</option>
                                <option value="pembina">Pembina</option>
                              </select>
                            </label>
                          )}
                          {member.member_status === 'pending' && (
                            <div className="mt-2 grid grid-cols-2 gap-1 text-[10px] text-slate-500">
                              <span>WhatsApp: {member.profile_data?.nomorWhatsApp || member.profile_data?.nomorWA || '-'}</span>
                              <span>Jenis: {member.member_type === 'purna_ambalan' ? 'Purna Ambalan' : 'Anggota Ambalan'}</span>
                              <span>Tempat lahir: {member.profile_data?.tempatLahir || '-'}</span>
                              <span>Tanggal lahir: {member.profile_data?.tanggalLahir || '-'}</span>
                              <span>Gudep: {member.profile_data?.gudep || '-'}</span>
                              <span>Satuan: {member.profile_data?.satuan || '-'}</span>
                              <span>Sangga: {member.profile_data?.sangga || '-'}</span>
                              <span className="col-span-2">Alamat: {member.profile_data?.alamat || '-'}</span>
                            </div>
                          )}
                          {member.member_status === 'pending' && (
                            <button
                              type="button"
                              disabled={approvingMemberId !== null}
                              onClick={() => void handleApproveManagedUser(member)}
                              className="mt-2 w-full rounded-xl bg-emerald-600 px-3 py-2.5 text-[11px] font-bold text-white disabled:opacity-50"
                            >
                              {approvingMemberId === member.id ? 'Menyetujui...' : 'Setujui Pendaftaran'}
                            </button>
                          )}
                        </div>
                        {member.role !== 'admin' && member.id !== userId && (
                          <button
                            type="button"
                            disabled={deletingUserId !== null}
                            onClick={() => void handleDeleteManagedUser(member)}
                            className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-red-200 px-2.5 py-2 text-[10px] font-bold text-red-700 disabled:opacity-50"
                          >
                            {deletingUserId === member.id ? <LoaderCircle size={13} className="animate-spin" /> : <Trash2 size={13} />}
                            Hapus
                          </button>
                        )}
                      </div>
                    </article>
                  ))}
                </div>
              )}
          </div>
        </section>
      )}

      {mode === 'security' && (
      <>
      <section className="space-y-3">
        <div>
          <h2 className="text-sm font-extrabold text-slate-900">Ubah Kata Sandi</h2>
          <p className="mt-1 text-xs leading-relaxed text-slate-500">Masukkan kata sandi lama untuk memverifikasi akun, lalu buat kata sandi baru.</p>
        </div>
        <form onSubmit={handleChangePassword} className="space-y-3">
          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-slate-700">Kata sandi lama</span>
            <input type="password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} autoComplete="current-password" required className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-900 outline-none focus:border-[#c8202b]" placeholder="Masukkan kata sandi lama" />
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-slate-700">Kata sandi baru</span>
            <input type="password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} autoComplete="new-password" minLength={8} required className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-900 outline-none focus:border-[#c8202b]" placeholder="Minimal 8 karakter" />
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-slate-700">Konfirmasi kata sandi baru</span>
            <input type="password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} autoComplete="new-password" minLength={8} required className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-900 outline-none focus:border-[#c8202b]" placeholder="Ulangi kata sandi baru" />
          </label>

          {error && <p role="alert" className="flex items-start gap-2 rounded-lg bg-red-50 p-3 text-xs leading-relaxed text-red-700"><AlertCircle size={15} className="mt-0.5 shrink-0" />{error}</p>}
          {message && <p role="status" className="flex items-start gap-2 rounded-lg bg-green-50 p-3 text-xs leading-relaxed text-green-700"><CheckCircle2 size={15} className="mt-0.5 shrink-0" />{message}</p>}

          <button type="submit" disabled={loading} className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#c8202b] px-4 py-3.5 text-sm font-bold text-white disabled:opacity-60">
            {loading ? <><LoaderCircle size={17} className="animate-spin" />Memverifikasi dan menyimpan...</> : 'Simpan Kata Sandi Baru'}
          </button>
          <button type="button" onClick={handleForgotPassword} disabled={resetLoading} className="w-full py-2 text-xs font-semibold text-[#c8202b] underline disabled:opacity-50">{resetLoading ? 'Mengirim tautan...' : 'Lupa kata sandi? Kirim tautan pemulihan ke email'}</button>
        </form>
      </section>

      <div className="border-t border-slate-100 pt-4">
        <button type="button" onClick={() => void onLogout()} className="flex w-full items-center justify-center gap-2 rounded-xl border border-red-200 px-4 py-3 text-sm font-bold text-[#c8202b]">
          <LogOut size={17} />Keluar dari Akun
        </button>
      </div>
      <p className="flex items-center gap-2 text-[10px] leading-relaxed text-slate-400"><ShieldCheck size={14} />Kata sandi tidak ditampilkan dan tidak disimpan di perangkat.</p>
      </>
      )}
    </div>
  );
};
