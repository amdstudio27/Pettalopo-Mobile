import React, { useEffect, useState } from 'react';
import { UserAccount, ActiveKegiatanSession, KegiatanEvaluation } from '../../types';
import { recordAttendanceAsPresent, saveKegiatanEvaluation } from '../../services/supabaseService';
import { supabase } from '../../lib/supabase';

interface PresensiKegiatanModalProps {
  isOpen: boolean;
  onClose: () => void;
  activeKegiatan: ActiveKegiatanSession;
  currentUser: UserAccount;
  onSuccess?: (evaluation?: KegiatanEvaluation) => void;
  collectRating?: boolean;
  collectEvaluation?: boolean;
}

export const PresensiKegiatanModal: React.FC<PresensiKegiatanModalProps> = ({
  isOpen,
  onClose,
  activeKegiatan,
  currentUser,
  onSuccess,
  collectRating = true,
  collectEvaluation = true
}) => {
  const [rating, setRating] = useState<number>(0);
  const [evaluationText, setEvaluationText] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [successMessage, setSuccessMessage] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [attendanceCode, setAttendanceCode] = useState('');
  const [isCodeVerified, setIsCodeVerified] = useState(!activeKegiatan.requiresCode);
  const [isVerifyingCode, setIsVerifyingCode] = useState(false);

  useEffect(() => {
    setAttendanceCode('');
    setIsCodeVerified(!activeKegiatan.requiresCode);
    setErrorMessage('');
  }, [isOpen, activeKegiatan.kegiatanId, activeKegiatan.requiresCode]);

  if (!isOpen) return null;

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
        body: { action: 'member-verify-code', sessionId: activeKegiatan.kegiatanId, code: attendanceCode.trim() }
      });
      if (error || !data?.success) throw new Error(data?.error || error?.message || 'Kode presensi salah.');
      setIsCodeVerified(true);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Kode presensi tidak valid.');
    } finally {
      setIsVerifyingCode(false);
    }
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (collectRating && (rating < 1 || rating > 5)) {
      setErrorMessage('Pilih rating kegiatan terlebih dahulu.');
      return;
    }
    if (collectEvaluation && !evaluationText.trim()) {
      setErrorMessage('Evaluasi kegiatan wajib diisi.');
      return;
    }

    setErrorMessage('');
    setIsSubmitting(true);
    try {
      const now = new Date();
      const nowTime = now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
      await recordAttendanceAsPresent({
        sessionId: activeKegiatan.kegiatanId,
        userId: currentUser.uid,
        date: activeKegiatan.waktuPelaksanaan,
        sangga: currentUser.sangga,
        gudep: currentUser.gudep,
        memberName: currentUser.nama,
        status: 'Hadir',
        metode: 'manual',
        timestamp: nowTime,
        submittedBy: 'self'
      }, attendanceCode.trim());

      let evaluationRecord: KegiatanEvaluation | undefined;
      if (collectRating) {
        evaluationRecord = {
          id: `eval_${activeKegiatan.kegiatanId}_${Date.now()}`,
          kegiatanId: activeKegiatan.kegiatanId,
          kegiatanNama: activeKegiatan.kegiatanNama,
          kegiatanTipe: activeKegiatan.tipe,
          memberUid: currentUser.uid || currentUser.username,
          memberName: currentUser.nama,
          sifatEvaluasi: 'biasa',
          satuan: currentUser.satuan || 'Putra',
          sangga: currentUser.sangga || 'Perintis',
          tingkat: currentUser.tingkat || 'Penegak Bantara',
          statusKehadiran: 'Hadir',
          rating,
          kelebihan: '',
          kekurangan: '',
          masukan: collectEvaluation ? evaluationText.trim() : '',
          submittedAt: nowTime + ' WITA',
          timestamp: now.getTime()
        };
        await saveKegiatanEvaluation(evaluationRecord);
      }
      setIsSubmitting(false);
      setSuccessMessage(true);
      setTimeout(() => {
        setSuccessMessage(false);
        onSuccess?.(evaluationRecord);
        onClose();
      }, 900);
    } catch (error) {
      console.error('Gagal menyimpan presensi dan evaluasi:', error);
      setIsSubmitting(false);
      setErrorMessage('Presensi gagal dikirim. Periksa koneksi lalu coba kembali.');
    }
  };

  const getRatingLabel = (value: number) => {
    switch (value) {
      case 1: return 'Tidak bagus';
      case 2: return 'Kurang bagus';
      case 3: return 'Cukup bagus';
      case 4: return 'Bagus';
      case 5: return 'Sangat bagus';
      default: return 'Pilih rating';
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3.5 bg-slate-950/60 backdrop-blur-xs font-sans overflow-y-auto">
      <div className="bg-white w-full max-w-md rounded-3xl p-5 shadow-2xl border border-red-200 space-y-4 my-auto animate-in zoom-in-95 duration-150 max-h-[92vh] flex flex-col">
        <div className="flex items-start justify-between pb-3 border-b border-slate-100 shrink-0">
          <div>
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-red-600 animate-pulse" />
              <span className="text-[10px] font-black uppercase text-[#e51c24] font-mono tracking-wider">Presensi Kegiatan</span>
            </div>
            <h3 className="text-base font-black text-slate-900 mt-0.5 leading-tight">Isi Presensi</h3>
            <p className="text-xs text-slate-500 font-medium truncate mt-0.5">{activeKegiatan.kegiatanNama}</p>
            <p className="text-[11px] text-slate-500 mt-1">{activeKegiatan.waktuPelaksanaan}</p>
          </div>
          <button type="button" onClick={onClose} className="p-1 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 text-xs font-bold" aria-label="Tutup">✕</button>
        </div>

        {successMessage ? (
          <div className="py-8 text-center space-y-2">
            <span className="text-4xl block">✓</span>
            <h4 className="text-sm font-black text-slate-900">Presensi berhasil dikirim</h4>
            <p className="text-xs text-slate-600">{collectEvaluation ? 'Rating dan evaluasi tersimpan.' : collectRating ? 'Rating tersimpan.' : 'Kehadiran berhasil dicatat.'}</p>
          </div>
        ) : (
          {!isCodeVerified ? (
            <form onSubmit={handleVerifyCode} className="space-y-4 text-xs">
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-amber-800">
                Presensi ini menggunakan kode. Masukkan kode dari pembuat presensi untuk membuka formulir.
              </div>
              <label className="block text-[11px] font-bold text-slate-700">Kode Presensi
                <input required minLength={4} maxLength={80} autoComplete="off" value={attendanceCode} onChange={(event) => setAttendanceCode(event.target.value)} placeholder="Masukkan kode presensi" className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white p-3 text-sm font-normal outline-none focus:border-red-500" />
              </label>
              {errorMessage && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-2.5 text-red-700">{errorMessage}</div>}
              <button type="submit" disabled={isVerifyingCode || attendanceCode.trim().length < 4} className="w-full rounded-xl bg-[#e51c24] px-4 py-3 text-xs font-black text-white disabled:opacity-50">
                {isVerifyingCode ? 'Memeriksa...' : 'Periksa Kode'}
              </button>
            </form>
          ) : (
          <form onSubmit={handleSubmit} className="space-y-4 overflow-y-auto pr-1 text-xs">
            {errorMessage && <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-red-700 font-medium">⚠️ {errorMessage}</div>}

            {collectRating && (
            <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200 space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-[11px] font-bold text-slate-800">Rating Kegiatan *</label>
                <span className="text-[10px] font-extrabold text-[#e51c24] bg-red-50 px-2 py-0.5 rounded-md border border-red-200">{getRatingLabel(rating)}</span>
              </div>
              <div className="flex items-center justify-center gap-2 py-1">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button key={star} type="button" onClick={() => setRating(star)} className="text-2xl transition-transform active:scale-125 hover:scale-110 focus:outline-none" title={`${star} Bintang`} aria-label={`Beri rating ${star} dari 5`}>
                    {star <= rating ? '★' : '☆'}
                  </button>
                ))}
              </div>
            </div>

            )}
            {collectEvaluation && (
            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">Evaluasi Kegiatan *</label>
              <textarea rows={5} required value={evaluationText} onChange={(event) => setEvaluationText(event.target.value)} placeholder="Tuliskan evaluasi, saran, atau hal yang perlu diperbaiki dari kegiatan..." className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:border-red-500" />
            </div>
            )}

            <button type="submit" disabled={isSubmitting || (collectRating && rating === 0) || (collectEvaluation && !evaluationText.trim())} className="w-full py-3 rounded-xl bg-[#e51c24] hover:bg-red-700 text-white font-black text-xs transition-colors flex items-center justify-center gap-2 shadow-xs disabled:opacity-50">
              <span>{isSubmitting ? 'Menyimpan...' : 'Kirim Presensi'}</span>
            </button>
          </form>
          )}
        )}
      </div>
    </div>
  );
};
