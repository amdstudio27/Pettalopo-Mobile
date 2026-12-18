import React from 'react';
import { SEJARAH_TOKOH } from '../../data/scoutData';
import { ShiningAmbalanLogo } from '../common/ShiningAmbalanLogo';
import { MenuHeaderCard } from '../common/MenuHeaderCard';
import { AnggotaAmbalanView } from './AnggotaAmbalanView';
import { ComingSoonView } from './ComingSoonView';
import { UserProfile, UserAccount } from '../../types';

interface ProfilAmbalanViewProps {
  profile?: UserProfile;
  allMembers?: UserAccount[];
  onBack?: () => void;
  isAdmin?: boolean;
}

type ProfilSection = 'identitas' | 'sejarah' | 'adat' | 'anggota' | 'purna';



const sectionTitles: Record<ProfilSection, string> = {
  identitas: 'Identitas',
  sejarah: 'Sejarah',
  adat: 'Adat Ambalan',
  anggota: 'Anggota',
  purna: 'Purna'
};

const detailCardClass = 'rounded-2xl border border-slate-200 bg-white p-4 space-y-3';

export const ProfilAmbalanView: React.FC<ProfilAmbalanViewProps> = ({ allMembers = [], onBack }) => {
  const [activeSection, setActiveSection] = React.useState<ProfilSection | null>(null);
  const backToProfile = () => setActiveSection(null);

  if (activeSection === 'anggota') {
    return <AnggotaAmbalanView allMembers={allMembers} onBack={backToProfile} />;
  }

  if (activeSection === 'purna') {
    return (
      <ComingSoonView
        title="Purna Ambalan"
        subtitle="Informasi dan data Purna Ambalan La Surullah Petta Lopo."
        icon="🎓"
        onBackToDashboard={backToProfile}
      />
    );
  }

  if (activeSection) {
    return (
      <div className="space-y-4 pb-20 font-sans">
        <MenuHeaderCard title={sectionTitles[activeSection]} onBack={backToProfile} />

        {activeSection === 'identitas' && (
          <section className={detailCardClass}>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">Nama Ambalan</p>
              <p className="text-sm font-semibold text-slate-800">Ambalan La Surullah Petta Lopo</p>
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">Gugus Depan</p>
              <p className="text-sm font-semibold text-slate-800">10.035-10.036</p>
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">Pangkalan</p>
              <p className="text-sm font-semibold text-slate-800">UPTD SMAN 9 Maros</p>
            </div>
          </section>
        )}

        {activeSection === 'sejarah' && (
          <section className={detailCardClass}>
            <h2 className="text-base font-extrabold text-slate-900">{SEJARAH_TOKOH.tokoh}</h2>
            <p className="text-xs font-semibold text-[#E51C24]">{SEJARAH_TOKOH.gelar}</p>
            <p className="text-sm leading-relaxed text-slate-700">{SEJARAH_TOKOH.kisah}</p>
            <div className="space-y-2 rounded-xl bg-slate-50 p-3">
              <h3 className="text-xs font-extrabold uppercase tracking-wide text-slate-800">Nilai Teladan</h3>
              {SEJARAH_TOKOH.nilaiTeladan.map((nilai, index) => (
                <div key={index} className="flex items-start gap-2 text-sm leading-relaxed text-slate-700">
                  <span className="font-bold text-[#E51C24]">•</span>
                  <span>{nilai}</span>
                </div>
              ))}
            </div>
          </section>
        )}

        {activeSection === 'adat' && (
          <section className={detailCardClass}>
            <iframe
              title="Buku Adat Ambalan La Surullah Petta Lopo"
              src={`${import.meta.env.BASE_URL}buku%20adat%20ambalan.pdf`}
              className="h-[75vh] min-h-[560px] w-full rounded-xl border border-slate-200 bg-slate-50"
            />
            <a
              href={`${import.meta.env.BASE_URL}buku%20adat%20ambalan.pdf`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-[#E51C24] px-4 text-sm font-bold text-white"
            >
              Buka Buku Adat Ambalan
            </a>
          </section>
        )}
      </div>
    );
  }

  const sections: ProfilSection[] = ['identitas', 'sejarah', 'adat', 'anggota', 'purna'];

  return (
    <div className="space-y-4 pb-20 font-sans">
      <MenuHeaderCard title="Profil Ambalan" onBack={onBack || (() => {})} />

      <section className="flex flex-col items-center px-1 pb-2 pt-3 text-center">
        <ShiningAmbalanLogo className="mb-4 h-52 w-52" />
        <div className="w-full space-y-1">
          <h2 className="whitespace-nowrap text-[19px] font-black leading-6 tracking-tight text-[#E51C24]">
            Ambalan La Surullah Petta Lopo
          </h2>
          <p className="whitespace-nowrap text-[15px] font-bold leading-5 text-slate-700">
            Gugus Depan 10.035-10.036
          </p>
          <p className="whitespace-nowrap text-xs font-semibold leading-5 text-slate-500">
            Pangkalan UPTD SMAN 9 Maros
          </p>
        </div>
      </section>

      <section className="space-y-2.5">
        {sections.map((section) => (
          <button
            key={section}
            type="button"
            onClick={() => setActiveSection(section)}
            className="flex h-16 w-full items-center rounded-2xl border border-slate-200 bg-white px-5 text-left text-sm font-extrabold text-slate-800 transition-colors active:bg-slate-50"
          >
            {sectionTitles[section]}
          </button>
        ))}
      </section>
    </div>
  );
};
