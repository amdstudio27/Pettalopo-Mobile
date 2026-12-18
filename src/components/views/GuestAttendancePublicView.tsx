import React, { useEffect, useState } from 'react';
import { CheckCircle2, Clock3, ShieldAlert } from 'lucide-react';
import { supabase } from '../../lib/supabase';

interface GuestSessionDetails { title: string; date: string; requiresCode?: boolean; }
type PageState = 'loading' | 'code' | 'ready' | 'invalid' | 'success';

export const GuestAttendancePublicView: React.FC<{ token: string }> = ({ token }) => {
  const [pageState, setPageState] = useState<PageState>('loading');
  const [session, setSession] = useState<GuestSessionDetails | null>(null);
  const [draft] = useState(() => {
    try {
      const stored = window.sessionStorage.getItem(`guest-attendance-draft:${token}`);
      return stored ? JSON.parse(stored) as {
        fullName?: string;
        position?: string;
        customPosition?: string;
        phone?: string;
        satuan?: 'Putra' | 'Putri' | '';
      } : null;
    } catch {
      return null;
    }
  });
  const [fullName, setFullName] = useState(draft?.fullName ?? '');
  const [position, setPosition] = useState(draft?.position ?? '');
  const [customPosition, setCustomPosition] = useState(draft?.customPosition ?? '');
  const positionOptions = ['Pembina', 'Pembantu Pembina', 'Dewan Ambalan', 'Anggota', 'Purna', 'Tamu/Undangan', 'Lainnya'];
  const [phone, setPhone] = useState(draft?.phone ?? '');
  const [satuan, setSatuan] = useState<'Putra' | 'Putri' | ''>(draft?.satuan ?? '');
  const [submittedAt, setSubmittedAt] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [attendanceCode, setAttendanceCode] = useState('');
  const [isVerifyingCode, setIsVerifyingCode] = useState(false);

  useEffect(() => {
    try {
      window.sessionStorage.setItem(`guest-attendance-draft:${token}`, JSON.stringify({
        fullName, position, customPosition, phone, satuan
      }));
    } catch (error) {
      console.warn('Could not save guest attendance draft:', error);
    }
  }, [token, fullName, position, customPosition, phone, satuan]);

  useEffect(() => {
    let active = true;
    void supabase.functions.invoke('guest-attendance', { body: { action: 'details', token } })
      .then(({ data, error }) => {
        if (!active) return;
        if (error || !data?.session) { setPageState('invalid'); return; }
        const details = data.session as GuestSessionDetails;
        setSession(details);
        setPageState(details.requiresCode ? 'code' : 'ready');
      }).catch(() => { if (active) setPageState('invalid'); });
    return () => { active = false; };
  }, [token]);

  const handleVerifyCode = async (event: React.FormEvent) => {
    event.preventDefault();
    if (attendanceCode.trim().length < 4) {
      setErrorMessage('Masukkan kode presensi minimal 4 karakter.');
      return;
    }
    setIsVerifyingCode(true);
    setErrorMessage('');
    try {
      const { data, error } = await supabase.functions.invoke('guest-attendance', {
        body: { action: 'verify', token, code: attendanceCode.trim() }
      });
      if (error || !data?.success) throw new Error(data?.error || error?.message || 'Kode presensi salah.');
      setPageState('ready');
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Kode presensi tidak valid.');
    } finally {
      setIsVerifyingCode(false);
    }
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const finalPosition = position === 'Lainnya' ? customPosition.trim() : position.trim();
    if (!fullName.trim() || !finalPosition || !phone.trim() || !satuan) {
      setErrorMessage('Lengkapi nama, jabatan, nomor HP, dan satuan.');
      return;
    }
    setIsSubmitting(true);
    setErrorMessage('');
    try {
      const { data, error } = await supabase.functions.invoke('guest-attendance', {
        body: { action: 'submit', token, code: attendanceCode.trim(), fullName: fullName.trim(), position: finalPosition, phone: phone.trim(), satuan }
      });
      if (error) throw new Error(data?.error || error.message || 'Presensi gagal dikirim.');
      if (!data?.success) throw new Error(data?.error || 'Presensi gagal dikirim.');
      window.sessionStorage.removeItem(`guest-attendance-draft:${token}`);
      setSubmittedAt(String(data.createdAt || ''));
      setPageState('success');
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Presensi gagal dikirim. Coba kembali.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const formattedSubmittedAt = submittedAt
    ? new Date(submittedAt).toLocaleString('id-ID', { dateStyle: 'full', timeStyle: 'medium', timeZone: 'Asia/Makassar' }) + ' WITA'
    : 'Waktu server tercatat';

  return (
    <main
      className="h-dvh min-h-0 overflow-y-auto overscroll-y-auto bg-slate-100 px-4 py-6 font-sans"
      style={{ WebkitOverflowScrolling: 'touch', touchAction: 'pan-y' }}
    >
      <section className="mx-auto w-full max-w-md overflow-hidden rounded-3xl bg-white shadow-lg">
        <header className="bg-[#E51C24] px-5 py-5 text-center text-white">
          <h1 className="text-lg font-black tracking-wide">PETTALOPO MOBILE</h1>
          <p className="mt-1 text-[10px] font-bold tracking-[0.2em]">PRESENSI TAMU</p>
        </header>
        {pageState === 'loading' && <div className="px-6 py-14 text-center text-sm text-slate-500">Memeriksa sesi presensi...</div>}
        {pageState === 'invalid' && (
          <div className="space-y-3 px-6 py-12 text-center">
            <ShieldAlert className="mx-auto h-12 w-12 text-red-600" />
            <h2 className="text-base font-black text-slate-900">Presensi tidak tersedia</h2>
            <p className="text-sm text-slate-500">QR Code tidak valid, sudah ditutup, atau sesi presensi telah berakhir.</p>
          </div>
        )}
        {pageState === 'code' && session && (
          <form onSubmit={handleVerifyCode} className="space-y-4 p-5">
            <div className="text-center">
              <h2 className="text-lg font-black text-slate-900">Kode Presensi</h2>
              <p className="mt-1 text-xs text-slate-500">{session.title}</p>
              <p className="mt-2 text-sm text-slate-600">Masukkan kode dari pembuat presensi sebelum mengisi data kehadiran.</p>
            </div>
            <input required minLength={4} maxLength={80} autoComplete="off" value={attendanceCode} onChange={(event) => setAttendanceCode(event.target.value)} placeholder="Masukkan kode presensi" className="w-full rounded-xl border border-slate-200 bg-white p-3 text-sm outline-none focus:border-red-500" />
            {errorMessage && <p role="alert" className="rounded-xl bg-red-50 p-3 text-xs text-red-700">{errorMessage}</p>}
            <button type="submit" disabled={isVerifyingCode || attendanceCode.trim().length < 4} className="w-full rounded-xl bg-[#E51C24] px-4 py-3.5 text-sm font-black text-white disabled:opacity-50">
              {isVerifyingCode ? 'Memeriksa...' : 'Lanjutkan'}
            </button>
          </form>
        )}
        {pageState === 'ready' && session && (
          <form onSubmit={handleSubmit} className="space-y-4 p-5">
            <div className="text-center">
              <h2 className="text-lg font-black text-slate-900">Formulir Presensi</h2>
              <p className="mt-1 text-xs text-slate-500">Ambalan La Surullah Petta Lopo</p>
            </div>
            <div className="rounded-2xl bg-slate-50 p-4">
              <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">Informasi Kegiatan</p>
              <p className="mt-2 text-sm font-black text-slate-900">{session.title}</p>
              <p className="mt-1 text-xs text-slate-600">{session.date}</p>
            </div>
            <div className="space-y-3">
              <label className="block text-xs font-bold text-slate-700">Nama lengkap
                <input required maxLength={120} autoComplete="name" value={fullName} onChange={(event) => setFullName(event.target.value)} placeholder="Masukkan nama lengkap" className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white p-3 text-sm font-normal outline-none focus:border-red-500" />
              </label>
              <label className="block text-xs font-bold text-slate-700">Jabatan
                <select required value={position} onChange={(event) => setPosition(event.target.value)} className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white p-3 text-sm font-normal outline-none focus:border-red-500">
                  <option value="">Pilih jabatan</option>
                  {positionOptions.map((option) => <option key={option} value={option}>{option}</option>)}
                </select>
              </label>
              {position === 'Lainnya' && (
                <label className="block text-xs font-bold text-slate-700">Tuliskan jabatan
                  <input required maxLength={80} value={customPosition} onChange={(event) => setCustomPosition(event.target.value)} placeholder="Masukkan jabatan lainnya" className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white p-3 text-sm font-normal outline-none focus:border-red-500" />
                </label>
              )}
              <label className="block text-xs font-bold text-slate-700">Nomor HP
                <input required type="tel" inputMode="tel" autoComplete="tel" maxLength={20} value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="Contoh: 081234567890" className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white p-3 text-sm font-normal outline-none focus:border-red-500" />
              </label>
              <label className="block text-xs font-bold text-slate-700">Satuan
                <select required value={satuan} onChange={(event) => setSatuan(event.target.value as 'Putra' | 'Putri' | '')} className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white p-3 text-sm font-normal outline-none focus:border-red-500">
                  <option value="">Pilih satuan</option>
                  <option value="Putra">Putra</option>
                  <option value="Putri">Putri</option>
                </select>
              </label>
            </div>
            <div className="flex items-center gap-2 rounded-xl bg-slate-50 p-3 text-xs text-slate-600">
              <Clock3 className="h-4 w-4 shrink-0" /> Waktu absensi dicatat otomatis oleh server saat dikirim.
            </div>
            {errorMessage && <p role="alert" className="rounded-xl bg-red-50 p-3 text-xs text-red-700">{errorMessage}</p>}
            <button type="submit" disabled={isSubmitting} className="w-full rounded-xl bg-[#E51C24] px-4 py-3.5 text-sm font-black text-white disabled:opacity-50">
              {isSubmitting ? 'Mengirim presensi...' : 'Isi Presensi'}
            </button>
            <p className="text-center text-[10px] leading-relaxed text-slate-400">Data digunakan untuk administrasi presensi kegiatan.</p>
          </form>
        )}
        {pageState === 'success' && (
          <div className="space-y-3 px-6 py-12 text-center">
            <CheckCircle2 className="mx-auto h-14 w-14 text-green-600" />
            <h2 className="text-lg font-black text-slate-900">Presensi Berhasil</h2>
            <p className="text-sm text-slate-600">Terima kasih. Anda tercatat hadir dalam kegiatan ini.</p>
            <div className="rounded-xl bg-slate-50 p-3 text-xs text-slate-600">
              <p className="font-bold">Waktu absensi</p><p className="mt-1">{formattedSubmittedAt}</p>
            </div>
          </div>
        )}
        <footer className="bg-slate-50 px-4 py-3 text-center text-[10px] text-slate-400">SIMPATIK • Pettalopo Mobile</footer>
      </section>
    </main>
  );
};
