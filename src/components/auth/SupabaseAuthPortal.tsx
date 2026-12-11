import React, { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { UserAccount } from '../../types';
import { LOGO_IMAGE_PATH } from '../../data/scoutData';

type PortalProps = {
  open: boolean;
  onComplete: (user: UserAccount) => void;
  onLogout?: () => void;
};

type PortalMode = 'login' | 'register' | 'reset';

export function computeScoutAge(birthDateStr: string) {
  if (!birthDateStr) return null;
  const birth = new Date(birthDateStr + 'T00:00:00');
  if (isNaN(birth.getTime())) return null;
  const now = new Date();
  let years = now.getFullYear() - birth.getFullYear();
  let months = now.getMonth() - birth.getMonth();
  let days = now.getDate() - birth.getDate();
  if (days < 0) { months--; days += new Date(now.getFullYear(), now.getMonth(), 0).getDate(); }
  if (months < 0) { years--; months += 12; }
  const is21OrOlder = now >= new Date(birth.getFullYear() + 21, birth.getMonth(), birth.getDate());
  return {
    years, months, days, is21OrOlder,
    status: is21OrOlder ? 'purna_ambalan' : 'anggota_ambalan',
    statusLabel: is21OrOlder ? 'Purna Ambalan' : 'Anggota Ambalan',
    tingkat: is21OrOlder ? 'Purna Ambalan' : 'Calon Penegak',
    jabatan: is21OrOlder ? 'Purna Ambalan' : 'Calon Penegak',
    ageString: years + ' tahun ' + months + ' bulan'
  };
}

export const SupabaseAuthPortal: React.FC<PortalProps> = ({ open, onComplete, onLogout }) => {
  const [mode, setMode] = useState<PortalMode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [placeOfBirth, setPlaceOfBirth] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [gender, setGender] = useState<'Putra' | 'Putri'>('Putra');
  const [address, setAddress] = useState('');
  const [gudep, setGudep] = useState<'10-035' | '10-036'>('10-035');
  const [sangga, setSangga] = useState<'Perintis' | 'Penegas' | 'Pendobrak' | 'Pencoba' | 'Pelaksana'>('Perintis');
  const [newPassword, setNewPassword] = useState('');
  const [recoveryMode, setRecoveryMode] = useState(false);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [pendingStatus, setPendingStatus] = useState<string | null>(null);

  const loadProfile = async () => {
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) return;
    const { data: profile, error: profileError } = await supabase
      .from('member_profiles').select('*').eq('id', user.id).maybeSingle();
    if (profileError) throw profileError;
    if (!profile) throw new Error('Profil anggota belum terbentuk. Hubungi Admin Utama.');

    if (profile.member_status !== 'active') {
      setPendingStatus(profile.member_status);
      return;
    }

    const { data: directory } = await supabase.from('public_members').select('*').eq('uid', user.id).maybeSingle();
    const extra = profile.profile_data || {};
    const account: UserAccount = {
      ...extra,
      nomorWA: extra.nomorWhatsApp || extra.nomorWA || '',
      uid: user.id,
      username: user.email?.split('@')[0] || user.id,
      email: user.email || '',
      nama: directory?.nama || profile.full_name || user.email?.split('@')[0] || 'Anggota',
      role: profile.role === 'admin' ? 'admin' : profile.role === 'dewan' ? 'dewan' : 'anggota',
      isDewan: directory?.is_dewan === true,
      dewanJabatan: directory?.dewan_jabatan || '',
      gudep: directory?.gudep || extra.gudep || '10-035',
      satuan: directory?.satuan || extra.satuan || 'Putra',
      tingkat: directory?.tingkat || extra.tingkat || 'Calon Bantara',
      sangga: directory?.sangga || extra.sangga || 'Perintis',
      jabatan: directory?.jabatan || extra.jabatan || 'Anggota Sangga',
      nomorKta: profile.nia || '',
      foto: directory?.foto || profile.profile_data?.foto || '',
      createdAt: profile.created_at || ''
    };
    setPendingStatus(null);
    onComplete(account);
  };

  useEffect(() => {
    if (!open) return;
    let mounted = true;
    const run = async () => {
      try { await loadProfile(); }
      catch (reason: any) { if (mounted) setError(reason?.message || 'Gagal memuat profil anggota.'); }
    };
    void run();
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') {
        window.setTimeout(() => { if (mounted) void run(); }, 0);
      }
      if (event === 'SIGNED_OUT' && mounted) setPendingStatus(null);
      if (event === 'PASSWORD_RECOVERY' && mounted) setRecoveryMode(true);
    });
    return () => { mounted = false; subscription.unsubscribe(); };
  }, [open]);

  const handleLogin = async (event: React.FormEvent) => {
    event.preventDefault(); setLoading(true); setError(''); setMessage('');
    try {
      const { error: signInError } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
      if (signInError) throw signInError;
      await loadProfile();
    } catch (reason: any) {
      setError(reason?.message || 'Login gagal. Periksa email dan kata sandi.');
    } finally { setLoading(false); }
  };

  const handleRegister = async (event: React.FormEvent) => {
    event.preventDefault(); setLoading(true); setError(''); setMessage('');
    if (password.length < 8) { setError('Kata sandi minimal 8 karakter.'); setLoading(false); return; }
    try {
      const { data, error: signUpError } = await supabase.auth.signUp({
        email: email.trim().toLowerCase(),
        password,
        options: {
          data: {
            full_name: fullName.trim(),
            nomorWhatsApp: phone.trim(),
            tempatLahir: placeOfBirth.trim(),
            tanggalLahir: birthDate,
            ttl: [placeOfBirth.trim(), birthDate].filter(Boolean).join(', '),
            gender,
            alamat: address.trim(),
            gudep,
            satuan: gudep === '10-036' ? 'Putri' : 'Putra',
            sangga,
            member_type: computeScoutAge(birthDate)?.status || 'anggota_ambalan',
            tingkat: computeScoutAge(birthDate)?.tingkat || 'Calon Bantara'
          },
          emailRedirectTo: import.meta.env.VITE_SUPABASE_AUTH_REDIRECT_URL || 'https://amdstudio27.github.io/Pettalopo-Mobile/'
        }
      });
      if (signUpError) throw signUpError;
      if (!data.session) {
        setMessage('Pendaftaran diterima. Periksa email untuk verifikasi sebelum masuk. Setelah verifikasi, akun anggota menunggu persetujuan Admin Utama.');
      } else {
        await loadProfile();
      }
    } catch (reason: any) {
      setError(reason?.message || 'Pendaftaran gagal. Periksa kembali data Anda.');
    } finally { setLoading(false); }
  };

  const handleReset = async (event: React.FormEvent) => {
    event.preventDefault(); setLoading(true); setError(''); setMessage('');
    try {
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
        redirectTo: import.meta.env.VITE_SUPABASE_AUTH_REDIRECT_URL || 'https://amdstudio27.github.io/Pettalopo-Mobile/'
      });
      if (resetError) throw resetError;
      setMessage('Jika alamat email terdaftar, instruksi pemulihan kata sandi akan dikirim ke email tersebut.');
    } catch (reason: any) { setError(reason?.message || 'Permintaan pemulihan gagal.'); }
    finally { setLoading(false); }
  };

  const handleUpdatePassword = async (event: React.FormEvent) => {
    event.preventDefault(); setLoading(true); setError(''); setMessage('');
    try {
      if (newPassword.length < 8) throw new Error('Kata sandi minimal 8 karakter.');
      const { error: updateError } = await supabase.auth.updateUser({ password: newPassword });
      if (updateError) throw updateError;
      setRecoveryMode(false); setMode('login'); setMessage('Kata sandi berhasil diperbarui. Silakan masuk kembali.');
      await supabase.auth.signOut();
    } catch (reason: any) { setError(reason?.message || 'Gagal memperbarui kata sandi.'); }
    finally { setLoading(false); }
  };

  const logout = async () => {
    await supabase.auth.signOut();
    setPendingStatus(null);
    onLogout?.();
  };

  if (!open) return null;

  const statusMessage = pendingStatus === 'pending'
    ? 'Pendaftaran Anda sedang menunggu persetujuan Admin Utama.'
    : pendingStatus === 'rejected'
      ? 'Pendaftaran Anda belum disetujui. Hubungi Admin Utama untuk informasi lebih lanjut.'
      : pendingStatus === 'suspended'
        ? 'Akun Anda ditangguhkan. Hubungi Admin Utama.'
        : 'Akun Anda belum aktif. Hubungi Admin Utama.';

  return (
    <div className="fixed inset-0 z-[100] overflow-y-auto bg-white flex items-center justify-center p-5">
      <div className="w-full max-w-sm">
        <div className="flex flex-col items-center text-center mb-7">
          <img src={LOGO_IMAGE_PATH} alt="Logo Pettalopo" className="w-20 h-20 object-contain mb-3" />
          <h1 className="text-xl font-black text-slate-900">Pettalopo Mobile</h1>
          <p className="text-xs text-slate-500 mt-1">Ambalan La Surullah Petta Lopo · Gudep 10-035 / 10-036</p>
        </div>

        {pendingStatus ? (
          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-center">
            <h2 className="font-bold text-slate-900 mb-2">Status Keanggotaan</h2>
            <p className="text-sm text-slate-700">{statusMessage}</p>
            <button onClick={logout} className="mt-5 w-full rounded-xl bg-slate-900 py-3 text-sm font-bold text-white">Keluar</button>
          </div>
        ) : recoveryMode ? (
          <form onSubmit={handleUpdatePassword} className="space-y-3">
            <h2 className="font-bold text-slate-900">Buat Kata Sandi Baru</h2>
            <input type="password" value={newPassword} onChange={e => setNewPassword(e.target.value)} minLength={8} required placeholder="Kata sandi baru" className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm" />
            <button disabled={loading} className="w-full rounded-xl bg-[#e51c24] py-3 text-sm font-bold text-white disabled:opacity-60">{loading ? 'Menyimpan...' : 'Simpan Kata Sandi'}</button>
          </form>
        ) : (
          <>
            <div className="flex rounded-xl bg-slate-100 p-1 mb-4">
              <button type="button" onClick={() => { setMode('login'); setError(''); setMessage(''); }} className={`flex-1 rounded-lg py-2 text-xs font-bold ${mode === 'login' ? 'bg-white text-[#e51c24] shadow-sm' : 'text-slate-500'}`}>Masuk</button>
              <button type="button" onClick={() => { setMode('register'); setError(''); setMessage(''); }} className={`flex-1 rounded-lg py-2 text-xs font-bold ${mode === 'register' ? 'bg-white text-[#e51c24] shadow-sm' : 'text-slate-500'}`}>Daftar</button>
            </div>
            <form onSubmit={mode === 'login' ? handleLogin : mode === 'register' ? handleRegister : handleReset} className="space-y-3">
              {mode === 'register' && <>
                <input value={fullName} onChange={e => setFullName(e.target.value)} required placeholder="Nama lengkap" className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm" />
                <input type="tel" value={phone} onChange={e => setPhone(e.target.value)} required placeholder="Nomor WhatsApp aktif" className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm" />
                <div className="grid grid-cols-2 gap-2">
                  <input value={placeOfBirth} onChange={e => setPlaceOfBirth(e.target.value)} required placeholder="Tempat lahir" className="min-w-0 rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm" />
                  <input type="date" value={birthDate} onChange={e => setBirthDate(e.target.value)} required aria-label="Tanggal lahir" className="min-w-0 rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm" />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <select value={gender} onChange={e => setGender(e.target.value as 'Putra' | 'Putri')} className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm"><option value="Putra">Putra</option><option value="Putri">Putri</option></select>
                  <select value={gudep} onChange={e => setGudep(e.target.value as '10-035' | '10-036')} className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm"><option value="10-035">Gudep 10-035</option><option value="10-036">Gudep 10-036</option></select>
                </div>
                <select value={sangga} onChange={e => setSangga(e.target.value as typeof sangga)} className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm">{['Perintis','Penegas','Pendobrak','Pencoba','Pelaksana'].map(value => <option key={value}>{value}</option>)}</select>
                <textarea value={address} onChange={e => setAddress(e.target.value)} required placeholder="Alamat domisili lengkap" rows={2} className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm" />
              </>}
              <input type="email" value={email} onChange={e => setEmail(e.target.value)} required placeholder="Alamat email" autoComplete="email" className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm" />
              {mode !== 'reset' && <input type="password" value={password} onChange={e => setPassword(e.target.value)} required minLength={8} placeholder="Kata sandi (minimal 8 karakter)" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm" />}
              {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">{error}</p>}
              {message && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800">{message}</p>}
              <button disabled={loading} className="w-full rounded-xl bg-[#e51c24] py-3.5 text-sm font-bold text-white disabled:opacity-60">{loading ? 'Memproses...' : mode === 'login' ? 'Masuk ke Pettalopo' : mode === 'register' ? 'Daftar sebagai Anggota' : 'Kirim Tautan Pemulihan'}</button>
            </form>
            {mode === 'login' && <button type="button" onClick={() => { setMode('reset'); setError(''); setMessage(''); }} className="mt-3 w-full text-center text-xs font-semibold text-slate-500 underline">Lupa kata sandi?</button>}
            {mode === 'reset' && <button type="button" onClick={() => setMode('login')} className="mt-3 w-full text-center text-xs font-semibold text-slate-500 underline">Kembali ke login</button>}
          </>
        )}
        <p className="mt-5 text-center text-[11px] leading-relaxed text-slate-400">Pendaftaran anggota memerlukan verifikasi email dan persetujuan Admin Utama. NIA diberikan setelah disetujui. Akses aplikasi diberikan setelah akun disetujui.</p>
      </div>
    </div>
  );
};
