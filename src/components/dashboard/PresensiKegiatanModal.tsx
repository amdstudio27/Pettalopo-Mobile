import React, { useState } from 'react';
import { UserAccount, ActiveKegiatanSession, KegiatanEvaluation } from '../../types';
import { saveKegiatanEvaluation } from '../../services/supabaseService';

interface PresensiKegiatanModalProps {
  isOpen: boolean;
  onClose: () => void;
  activeKegiatan: ActiveKegiatanSession;
  allMembers: UserAccount[];
  currentUser: UserAccount;
  statusKehadiran?: 'Hadir' | 'Izin' | 'Sakit' | 'Alpa';
  onSuccess?: () => void;
}

export const PresensiKegiatanModal: React.FC<PresensiKegiatanModalProps> = ({
  isOpen,
  onClose,
  activeKegiatan,
  allMembers,
  currentUser,
  statusKehadiran = 'Hadir',
  onSuccess
}) => {
  if (!isOpen) return null;

  // Selected member
  const [sifatEvaluasi, setSifatEvaluasi] = useState<'biasa' | 'rahasia'>('biasa');
  const [rating, setRating] = useState<number>(5);
  const [kelebihan, setKelebihan] = useState<string>('');
  const [kekurangan, setKekurangan] = useState<string>('');
  const [masukan, setMasukan] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [successMessage, setSuccessMessage] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');


  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!kelebihan.trim()) {
      setErrorMessage('Kolom Hal Positif yang Perlu Dipertahankan wajib diisi.');
      return;
    }
    if (!kekurangan.trim()) {
      setErrorMessage('Kolom Hal yang Perlu Ditingkatkan wajib diisi.');
      return;
    }

    setErrorMessage('');
    setIsSubmitting(true);

    try {
      const evaluationRecord: KegiatanEvaluation = {
        id: `eval_${activeKegiatan.kegiatanId}_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`,
        kegiatanId: activeKegiatan.kegiatanId,
        kegiatanNama: activeKegiatan.kegiatanNama,
        kegiatanTipe: activeKegiatan.tipe,
        ...(sifatEvaluasi === 'biasa' ? { memberUid: currentUser.uid || currentUser.username, memberName: currentUser.nama } : {}),
        sifatEvaluasi,
        satuan: currentUser.satuan || 'Putra',
        sangga: currentUser.sangga || 'Perintis',
        tingkat: currentUser.tingkat || 'Penegak Bantara',
        statusKehadiran: 'Hadir',
        rating,
        kelebihan: kelebihan.trim(),
        kekurangan: kekurangan.trim(),
        masukan: masukan.trim(),
        submittedAt: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) + ' WITA',
        timestamp: Date.now()
      };

      await saveKegiatanEvaluation(evaluationRecord);

      setIsSubmitting(false);
      setSuccessMessage(true);

      setTimeout(() => {
        setSuccessMessage(false);
        if (onSuccess) onSuccess();
        onClose();
      }, 1800);
    } catch (err) {
      console.error('Gagal menyimpan presensi dan evaluasi:', err);
      setIsSubmitting(false);
      setErrorMessage('Terjadi kendala saat menyimpan. Mohon coba kembali.');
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
        
        {/* Modal Header */}
        <div className="flex items-start justify-between pb-3 border-b border-slate-100 shrink-0">
          <div>
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-red-600 animate-pulse" />
              <span className="text-[10px] font-black uppercase text-[#e51c24] font-mono tracking-wider">
                Kegiatan Sedang Berlangsung
              </span>
            </div>
            <h3 className="text-base font-black text-slate-900 mt-0.5 leading-tight">
              Presensi & Evaluasi Kegiatan
            </h3>
            <p className="text-xs text-slate-500 font-medium truncate mt-0.5">
              {activeKegiatan.kegiatanNama}
            </p>
          </div>

          <button
            onClick={onClose}
            className="p-1 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 text-xs font-bold"
          >
            ✕
          </button>
        </div>

        {successMessage ? (
          <div className="py-8 text-center space-y-2">
            <span className="text-4xl block">✅</span>
            <h4 className="text-sm font-black text-slate-900">
              Presensi & Evaluasi Tersimpan!
            </h4>
            <p className="text-xs text-slate-600">
              Terima kasih atas partisipasi dan masukan evaluasi Anda. Data telah masuk ke rekap laporan ambalan.
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-3.5 overflow-y-auto pr-1 text-xs">
            
            {errorMessage && (
              <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-red-700 font-medium">
                ⚠️ {errorMessage}
              </div>
            )}

            {/* Identitas evaluasi */}
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
              <p className="text-[11px] font-bold text-slate-700">Pengisi: {currentUser.nama}</p>
              <label className="block text-[11px] font-bold text-slate-700">Sifat Evaluasi <span className="text-red-600">*</span></label>
              <div className="grid grid-cols-2 gap-2">
                <button type="button" onClick={() => setSifatEvaluasi('biasa')} className={`rounded-lg border px-3 py-2 text-xs font-bold ${sifatEvaluasi === 'biasa' ? 'border-[#e51c24] bg-red-50 text-[#e51c24]' : 'border-slate-200 bg-white text-slate-600'}`}>Biasa (nama terlihat)</button>
                <button type="button" onClick={() => setSifatEvaluasi('rahasia')} className={`rounded-lg border px-3 py-2 text-xs font-bold ${sifatEvaluasi === 'rahasia' ? 'border-[#e51c24] bg-red-50 text-[#e51c24]' : 'border-slate-200 bg-white text-slate-600'}`}>Rahasia (anonim)</button>
              </div>
              {sifatEvaluasi === 'rahasia' && <p className="text-[10px] leading-relaxed text-slate-500">Nama dan identitas Anda tidak akan ditampilkan pada rekap evaluasi yang dilihat Dewan.</p>}
            </div>

            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11px] font-bold text-emerald-800">Status Kehadiran: {statusKehadiran}{statusKehadiran === 'Hadir' ? ' (terverifikasi melalui QR)' : ''}</div>

            {/* 2. Rating Kegiatan (1-5 Bintang) - WAJIB */}
            <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200 space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-[11px] font-bold text-slate-800">
                  Rating Kegiatan: <span className="text-red-600">*</span>
                </label>
                <span className="text-[10px] font-extrabold text-[#e51c24] bg-red-50 px-2 py-0.5 rounded-md border border-red-200">
                  {getRatingLabel(rating)}
                </span>
              </div>

              {/* Star Selector */}
              <div className="flex items-center justify-center gap-2 py-1">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setRating(star)}
                    className="text-2xl transition-transform active:scale-125 hover:scale-110 focus:outline-none"
                    title={`${star} Bintang`}
                  >
                    {star <= rating ? '⭐' : '☆'}
                  </button>
                ))}
              </div>
              <p className="text-[10px] text-center text-slate-500">
                Ketuk bintang untuk memberi penilaian mutu dan manfaat kegiatan
              </p>
            </div>

            {/* 3. Evaluasi Kelebihan Kegiatan - WAJIB */}
            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">
                Hal Positif yang Perlu Dipertahankan <span className="text-red-600">*</span>
              </label>
              <textarea
                rows={2}
                value={kelebihan}
                onChange={(e) => setKelebihan(e.target.value)}
                placeholder="Tuliskan hal baik yang perlu dipertahankan dari kegiatan ini..."
                className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:border-red-500"
              />
            </div>

            {/* 4. Evaluasi Kekurangan Kegiatan - WAJIB */}
            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">
                Hal yang Perlu Ditingkatkan <span className="text-red-600">*</span>
              </label>
              <textarea
                rows={2}
                value={kekurangan}
                onChange={(e) => setKekurangan(e.target.value)}
                placeholder="Tuliskan hal yang perlu diperbaiki pada kegiatan berikutnya..."
                className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:border-red-500"
              />
            </div>

            {/* 5. Catatan Masukan Tambahan (Opsional) */}
            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">
                Unek-unek / Catatan Bebas (Opsional):
              </label>
              <input
                type="text"
                value={masukan}
                onChange={(e) => setMasukan(e.target.value)}
                placeholder="Tuliskan unek-unek atau hal lain yang ingin disampaikan..."
                className="w-full p-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:border-red-500"
              />
            </div>

            {/* Submit Button */}
            <div className="pt-2 shrink-0">
              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full py-3 rounded-xl bg-[#e51c24] hover:bg-red-700 text-white font-black text-xs transition-colors flex items-center justify-center gap-2 cursor-pointer shadow-xs disabled:opacity-50"
              >
                <span>{isSubmitting ? '⏳' : '💾'}</span>
                <span>{isSubmitting ? 'Menyimpan Presensi & Evaluasi...' : 'Kirim Presensi & Evaluasi'}</span>
              </button>
            </div>

          </form>
        )}

      </div>
    </div>
  );
};
