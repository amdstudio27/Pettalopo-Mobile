import React, { useState } from 'react';
import { UserAccount, ActiveKegiatanSession, KegiatanEvaluation, AttendanceRecord } from '../../types';
import { recordAttendanceAsPresent, saveKegiatanEvaluation } from '../../services/supabaseService';

interface PresensiKegiatanModalProps {
  isOpen: boolean;
  onClose: () => void;
  activeKegiatan: ActiveKegiatanSession;
  currentUser: UserAccount;
  onSuccess?: (evaluation: KegiatanEvaluation) => void;
}

export const PresensiKegiatanModal: React.FC<PresensiKegiatanModalProps> = ({
  isOpen,
  onClose,
  activeKegiatan,
  currentUser,
  onSuccess
}) => {
  const [attendanceStatus, setAttendanceStatus] = useState<AttendanceRecord['status']>('Hadir');
  const [rating, setRating] = useState<number>(5);
  const [sifatEvaluasi, setSifatEvaluasi] = useState<'biasa' | 'rahasia'>('biasa');
  const [yangDipertahankan, setYangDipertahankan] = useState('');
  const [yangDiperbaiki, setYangDiperbaiki] = useState('');
  const [masukan, setMasukan] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [successMessage, setSuccessMessage] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!yangDipertahankan.trim() || !yangDiperbaiki.trim()) {
      setErrorMessage('Dua kolom evaluasi wajib diisi.');
      return;
    }
    if (rating < 1 || rating > 5) {
      setErrorMessage('Rating kegiatan wajib dipilih.');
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
        status: attendanceStatus,
        metode: 'manual',
        timestamp: nowTime,
        submittedBy: 'self'
      });

      const evaluationRecord: KegiatanEvaluation = {
        id: `eval_${activeKegiatan.kegiatanId}_${Date.now()}`,
        kegiatanId: activeKegiatan.kegiatanId,
        kegiatanNama: activeKegiatan.kegiatanNama,
        kegiatanTipe: activeKegiatan.tipe,
        memberUid: currentUser.uid || currentUser.username,
        memberName: currentUser.nama,
        sifatEvaluasi,
        satuan: currentUser.satuan || 'Putra',
        sangga: currentUser.sangga || 'Perintis',
        tingkat: currentUser.tingkat || 'Penegak Bantara',
        statusKehadiran: attendanceStatus,
        rating,
        kelebihan: yangDipertahankan.trim(),
        kekurangan: yangDiperbaiki.trim(),
        masukan: masukan.trim(),
        submittedAt: nowTime + ' WITA',
        timestamp: now.getTime()
      };

      await saveKegiatanEvaluation(evaluationRecord);
      setIsSubmitting(false);
      setSuccessMessage(true);
      setTimeout(() => {
        setSuccessMessage(false);
        onSuccess?.(evaluationRecord);
        onClose();
      }, 900);
    } catch (err) {
      console.error('Gagal menyimpan presensi dan evaluasi:', err);
      setIsSubmitting(false);
      setErrorMessage('Presensi gagal dikirim. Periksa koneksi lalu coba kembali.');
    }
  };

  const getRatingLabel = (val: number) => {
    switch (val) {
      case 1: return 'Tidak bagus';
      case 2: return 'Kurang bagus';
      case 3: return 'Cukup bagus';
      case 4: return 'Bagus';
      case 5: return 'Sangat bagus';
      default: return '';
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
          <button type="button" onClick={onClose} className="p-1 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 text-xs font-bold">✕</button>
        </div>

        {successMessage ? (
          <div className="py-8 text-center space-y-2">
            <span className="text-4xl block">✓</span>
            <h4 className="text-sm font-black text-slate-900">Presensi berhasil dikirim</h4>
            <p className="text-xs text-slate-600">Kehadiran dan evaluasi tersimpan. Kegiatan dipindahkan ke Kegiatan Selesai.</p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4 overflow-y-auto pr-1 text-xs">
            {errorMessage && <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-red-700 font-medium">⚠️ {errorMessage}</div>}

            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">Status kehadiran *</label>
              <select required value={attendanceStatus} onChange={(e) => setAttendanceStatus(e.target.value as AttendanceRecord['status'])} className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800">
                <option value="Hadir">Hadir</option>
                <option value="Sakit">Sakit</option>
                <option value="Izin">Izin</option>
              </select>
            </div>

            <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200 space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-[11px] font-bold text-slate-800">Rating Kegiatan *</label>
                <span className="text-[10px] font-extrabold text-[#e51c24] bg-red-50 px-2 py-0.5 rounded-md border border-red-200">{getRatingLabel(rating)}</span>
              </div>
              <div className="flex items-center justify-center gap-2 py-1">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button key={star} type="button" onClick={() => setRating(star)} className="text-2xl transition-transform active:scale-125 hover:scale-110 focus:outline-none" title={`${star} Bintang`} aria-label={`Beri rating ${star} dari 5`}>
                    {star <= rating ? '⭐' : '☆'}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">Yang perlu dipertahankan *</label>
              <textarea rows={3} required value={yangDipertahankan} onChange={(e) => setYangDipertahankan(e.target.value)} placeholder="Hal baik dari kegiatan yang perlu dipertahankan..." className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:border-red-500" />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">Yang perlu diperbaiki *</label>
              <textarea rows={3} required value={yangDiperbaiki} onChange={(e) => setYangDiperbaiki(e.target.value)} placeholder="Hal yang perlu diperbaiki pada kegiatan berikutnya..." className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:border-red-500" />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">Masukan / unek-unek (opsional)</label>
              <textarea rows={2} value={masukan} onChange={(e) => setMasukan(e.target.value)} placeholder="Tuliskan masukan tambahan jika ada..." className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:border-red-500" />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-2">Sifat evaluasi *</label>
              <div className="grid grid-cols-2 gap-2">
                <button type="button" onClick={() => setSifatEvaluasi('biasa')} className={`rounded-xl border p-3 text-xs font-bold ${sifatEvaluasi === 'biasa' ? 'border-red-500 bg-red-50 text-red-700' : 'border-slate-200 bg-white text-slate-600'}`}>Biasa (nama ditampilkan)</button>
                <button type="button" onClick={() => setSifatEvaluasi('rahasia')} className={`rounded-xl border p-3 text-xs font-bold ${sifatEvaluasi === 'rahasia' ? 'border-red-500 bg-red-50 text-red-700' : 'border-slate-200 bg-white text-slate-600'}`}>Rahasia (anonim)</button>
              </div>
            </div>

            <button type="submit" disabled={isSubmitting || !yangDipertahankan.trim() || !yangDiperbaiki.trim()} className="w-full py-3 rounded-xl bg-[#e51c24] hover:bg-red-700 text-white font-black text-xs transition-colors flex items-center justify-center gap-2 shadow-xs disabled:opacity-50">
              <span>{isSubmitting ? 'Menyimpan...' : 'Kirim'}</span>
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
