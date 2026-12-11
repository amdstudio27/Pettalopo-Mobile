import React from 'react';

interface AdminMenuViewProps {
  onBack: () => void;
}

export const AdminMenuView: React.FC<AdminMenuViewProps> = ({ onBack }) => (
  <div className="space-y-4 pb-12">
    <div className="rounded-2xl border border-slate-200 bg-white p-4">
      <button type="button" onClick={onBack} className="mb-3 rounded-lg bg-slate-100 px-3 py-2 text-xs font-bold text-slate-700">Kembali</button>
      <h1 className="text-sm font-bold text-slate-900">Pengelolaan Admin dan Anggota</h1>
      <p className="mt-2 text-xs leading-relaxed text-slate-600">
        Pengelolaan pendaftaran, persetujuan anggota, NIA, status akun, dan penugasan Dewan sekarang tersedia pada menu Kelola Aplikasi menggunakan Supabase.
        Sandi bersama dan penambahan admin tambahan sudah tidak digunakan.
      </p>
    </div>
  </div>
);
