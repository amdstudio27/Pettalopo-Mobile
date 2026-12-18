import React, { useState } from 'react';
import { ArrowLeft, ArrowRight, BookOpen, Users } from 'lucide-react';

interface RuangBelajarMenuViewProps {
  onBack: () => void;
}

const orientations = [
  {
    id: 'dewan',
    title: 'Orientasi Dewan Ambalan',
    description: 'Pengenalan tugas, fungsi, dan tata kelola Dewan Ambalan.',
    icon: Users
  },
  {
    id: 'sangga',
    title: 'Orientasi Sangga Kerja',
    description: 'Pengenalan peran dan pelaksanaan tugas Sangga Kerja.',
    icon: BookOpen
  }
] as const;

export const RuangBelajarMenuView: React.FC<RuangBelajarMenuViewProps> = ({ onBack }) => {
  const [selected, setSelected] = useState<(typeof orientations)[number] | null>(null);

  if (selected) {
    return (
      <div className="space-y-4 pb-28">
        <button
          type="button"
          onClick={() => setSelected(null)}
          className="inline-flex items-center gap-2 text-sm font-semibold text-slate-600"
        >
          <ArrowLeft size={18} /> Kembali ke Ruang Belajar
        </button>
        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h1 className="text-lg font-bold text-slate-900">{selected.title}</h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            Materi orientasi ini akan disusun dan ditambahkan.
          </p>
        </section>
      </div>
    );
  }

  return (
    <div className="space-y-4 pb-28">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          aria-label="Kembali"
          className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-slate-200 bg-white text-slate-700"
        >
          <ArrowLeft size={19} />
        </button>
        <div>
          <h1 className="text-lg font-bold text-slate-900">Ruang Belajar</h1>
          <p className="text-xs text-slate-500">Panduan dan orientasi kegiatan Ambalan</p>
        </div>
      </div>

      <div className="space-y-3">
        {orientations.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setSelected(item)}
              className="flex w-full items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-xs transition-colors active:bg-slate-50"
            >
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-red-50 text-[#e51c24]">
                <Icon size={22} />
              </span>
              <span className="min-w-0 flex-1">
                <strong className="block text-sm font-bold text-slate-900">{item.title}</strong>
                <small className="mt-1 block text-xs leading-relaxed text-slate-500">{item.description}</small>
              </span>
              <ArrowRight size={18} className="shrink-0 text-slate-400" />
            </button>
          );
        })}
      </div>
    </div>
  );
};
