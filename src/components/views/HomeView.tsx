import React, { useMemo, useState } from 'react';
import {
  ArrowRight, Users, ChevronRight,
  Crown, UserRound, Shield, Target, Gamepad2
} from 'lucide-react';
import { UserAccount, ActiveMenu, ProgramKerjaItem } from '../../types';
import { parseAgendaDate } from '../../utils/agendaDate';
import { MonthWheel } from '../dashboard/MonthWheel';

interface HomeViewProps {
  onNavigateMenu?: (menu: ActiveMenu) => void;
  onOpenAgenda?: (agendaId: string) => void;
  user?: UserAccount;
  showDewanWorkspace?: boolean;
  programKerjaList?: ProgramKerjaItem[];
  onOpenMonthDetails?: (monthIndex: number, year: number) => void;
}

// Sembunyikan sementara bagian Kenali dan Jelajahi tanpa menghapus implementasinya.
const SHOW_EXPLORE_AMBALAN = false;

const exploreLinks: { title: string; description: string; icon: React.ReactNode; menu: ActiveMenu }[] = [
  { title: 'Misi Pramuka', description: 'Tantangan bakti & misi kepramukaan', icon: <Target size={20} />, menu: 'misi_pramuka' },
  { title: 'Games', description: 'Kuis & permainan kepramukaan seru', icon: <Gamepad2 size={20} />, menu: 'games' },
  { title: 'Mabigus', description: 'Majelis Pembimbing Gugus Depan', icon: <Shield size={20} />, menu: 'mabigus' },
  { title: 'Anggota', description: 'Daftar anggota putra dan putri', icon: <UserRound size={20} />, menu: 'anggota_ambalan' },
  { title: 'Sangga', description: 'Daftar lima sangga putra dan putri', icon: <Users size={20} />, menu: 'sangga' },
  { title: 'Dewan Ambalan', description: 'Pengurus Dewan Ambalan saat ini', icon: <Crown size={20} />, menu: 'dewan_ambalan' },
];

export const HomeView: React.FC<HomeViewProps> = ({ onNavigateMenu, onOpenAgenda, onOpenMonthDetails, programKerjaList = [], showDewanWorkspace = false }) => {
  const today = useMemo(() => new Date(), []);
  const currentYear = today.getFullYear();
  const currentMonth = today.getMonth();
  const [selectedMonthIndex, setSelectedMonthIndex] = useState(currentMonth);

  const monthDate = useMemo(() => new Date(currentYear, selectedMonthIndex, 1), [currentYear, selectedMonthIndex]);
  const rawMonthYear = monthDate.toLocaleString('id-ID', { month: 'long', year: 'numeric' });
  const monthYearLabel = rawMonthYear.charAt(0).toUpperCase() + rawMonthYear.slice(1);

  const monthAgendas = useMemo(() => programKerjaList
    .map((item) => ({ item, date: parseAgendaDate(item.waktuPelaksanaan) }))
    .filter(({ item, date }) => {
      const itemMonthIndex = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember']
        .findIndex((month) => month.toLowerCase() === (item.bulan || '').toLowerCase());
      return itemMonthIndex === selectedMonthIndex || date?.getMonth() === selectedMonthIndex;
    })
    .sort((a, b) => (a.date?.getTime() ?? 0) - (b.date?.getTime() ?? 0)), [programKerjaList, selectedMonthIndex]);



  return (
    <div className="home-landing">
      <section className="home-hero home-hero-compact">
        <button
          type="button"
          className="home-hero-brandline"
          onClick={() => onNavigateMenu?.('profil_ambalan')}
          aria-label="Buka Profil Ambalan La Surullah Petta Lopo"
        >
          <span>AMBALAN LA SURULLAH PETTA LOPO</span>
          <ChevronRight size={17} aria-hidden="true" />
        </button>
        <div className="home-hero-main">
          <div className="home-hero-copy">
            <h1>Bergerak.<br />Berkarya.<br /><span>Mengabdi.</span></h1>
            <p>Ruang kebersamaan untuk tumbuh, berlatih, dan memberi manfaat bagi sesama.</p>
          </div>
          <div className="home-hero-wheel">
            <MonthWheel
              selectedMonthIndex={selectedMonthIndex}
              selectedYear={currentYear}
              activitySummary={monthAgendas[0]?.item.nama || 'Belum ada kegiatan'}
              onSelectMonth={setSelectedMonthIndex}
              onDetails={() => onOpenMonthDetails?.(selectedMonthIndex, currentYear)}
            />
          </div>
        </div>
        <div className="home-hero-actions">
          <button type="button" className="landing-primary" onClick={() => onNavigateMenu?.('dashboard')}>
            Lihat Kegiatan <ArrowRight size={18} />
          </button>
          <button type="button" className="landing-secondary" onClick={() => onNavigateMenu?.('ruang_belajar')}>
            Ruang Belajar
          </button>
        </div>
      </section>
      {showDewanWorkspace && (
        <button type="button" className="ruang-belajar-wide" onClick={() => onNavigateMenu?.('ruang_kerja_dewan')}>
          <span className="ruang-belajar-wide-icon"><img src={`${import.meta.env.BASE_URL}assets/20261212_075346_0000.png`} alt="" width={34} height={34} /></span>
          <span className="ruang-belajar-wide-copy"><strong>Ruang Kerja Dewan Ambalan</strong><small>Pusat pengelolaan dan administrasi Dewan Ambalan</small></span>
          <ChevronRight size={19} />
        </button>
      )}
      <section className="landing-section">
        <div className="section-heading">
          <div><h2>Kegiatan dan Latihan Bulan Ini</h2></div>
        </div>

        <div className="w-full rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="border-b border-slate-100 pb-2.5">
            <h3 className="text-base font-bold text-slate-800 leading-snug">
              {monthYearLabel}
            </h3>
          </div>

          <div className="divide-y divide-slate-100">
            {([
              { title: 'Kegiatan', match: (item: ProgramKerjaItem) => (item.tipe || 'Kegiatan') === 'Kegiatan' || (item.tipe || '').toLowerCase().includes('partisipasi') || (item as any).kategori === 'partisipasi' },
              { title: 'Latihan Rutin', match: (item: ProgramKerjaItem) => (item.tipe || '').toLowerCase().includes('latihan') }
            ]).map((category) => {
              const entries = monthAgendas.filter(({ item }) => category.match(item));
              return (
                <div key={category.title} className="py-3">
                  <span className={`inline-flex min-h-6 items-center rounded-full px-2.5 py-1 text-[10px] font-extrabold ${category.title === 'Latihan Rutin' ? 'bg-blue-50 text-blue-700' : 'bg-red-50 text-[#B91C2B]'}`}>
                    {category.title}
                  </span>
                  {entries.length ? (
                    <div className="mt-2 space-y-2">
                      {entries.map(({ item }) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => onOpenAgenda?.(item.id)}
                          className="block w-full rounded-lg px-1 py-1 text-left text-[13px] leading-relaxed text-slate-700 whitespace-pre-wrap break-words active:bg-slate-50"
                        >
                          <span>{item.nama}</span>{item.isNonProker && <span className="ml-2 inline-flex rounded-full bg-slate-100 px-1.5 py-0.5 text-[9px] font-bold text-slate-500">Non-proker</span>}
                        </button>
                      ))}
                    </div>
                  ) : <p className="mt-2 text-[13px] text-slate-400">-</p>}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {SHOW_EXPLORE_AMBALAN && <section className="landing-section explore-ambalan-section">
        <div className="section-heading">
          <div><span className="section-eyebrow">KENALI DAN JELAJAHI</span><h2>Jelajahi Ambalan</h2></div>
          <span className="month-count">{exploreLinks.length} menu</span>
        </div>
        <div className="explore-ambalan-grid">
          {exploreLinks.map((link) => (
            <button type="button" className="landing-card explore-ambalan-card" key={link.menu} onClick={() => onNavigateMenu?.(link.menu)}>
              <span className="quick-icon">{link.icon}</span>
              <span className="explore-ambalan-copy"><strong>{link.title}</strong><small>{link.description}</small></span>
              <ChevronRight size={16} className="explore-ambalan-arrow" />
            </button>
          ))}
        </div>
      </section>}
    </div>
  );
};
