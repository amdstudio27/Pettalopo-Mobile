import React from 'react';
import { BookOpen, Landmark, Shield } from 'lucide-react';
import { SEJARAH_TOKOH } from '../../data/scoutData';
import { ShiningAmbalanLogo } from '../common/ShiningAmbalanLogo';
import { MenuHeaderCard } from '../common/MenuHeaderCard';
import { UserProfile, UserAccount } from '../../types';

interface ProfilAmbalanViewProps {
  profile?: UserProfile;
  allMembers?: UserAccount[];
  onBack?: () => void;
  isAdmin?: boolean;
}

const adatAmbalanRules = [
  'Menjunjung tinggi kehormatan Ambalan, bangsa, dan agama dengan senantiasa berpegang teguh pada prinsip "Siri’ na Pacce".',
  'Setiap warga ambalan wajib saling menghormati, mengutamakan tabayyun dan musyawarah mufakat dalam menyelesaikan permasalahan.',
  'Pusaka Ambalan berupa Badik dan Panji hanya diarak serta dihunus pada upacara resmi pembukaan dan penutupan kegiatan sakral ambalan.',
  'Menjaga kebersihan sanggar, kerapian atribut, dan mengenakan seragam Pramuka lengkap sesuai petunjuk penyelenggaraan Kwartir Nasional.',
  'Selalu menjaga ibadah tepat waktu serta bersikap ramah dan sopan santun kepada masyarakat sekitar.'
];

const profileCardClass = 'rounded-2xl border border-slate-200 bg-white p-4 space-y-3';

export const ProfilAmbalanView: React.FC<ProfilAmbalanViewProps> = ({ onBack }) => {
  return (
    <div className="space-y-4 pb-20 font-sans">
      <MenuHeaderCard title="Profil Ambalan" onBack={onBack || (() => {})} />

      <section className="flex flex-col items-center px-1 pb-2 pt-3 text-center">
        <ShiningAmbalanLogo className="mb-4 h-52 w-52" />
        <div className="w-full space-y-1">
          <h2 className="whitespace-nowrap text-[13px] font-extrabold leading-5 tracking-tight text-slate-900">
            Ambalan La Surullah Petta
          </h2>
          <p className="whitespace-nowrap text-xs font-semibold leading-5 text-slate-600">
            Gugus Depan 10.035-10.036
          </p>
          <p className="whitespace-nowrap text-xs font-semibold leading-5 text-slate-600">
            Pangkalan UPTD SMAN 9 Maros
          </p>
        </div>
      </section>

      <section className={profileCardClass}>
        <div className="flex items-center gap-2">
          <Landmark className="h-5 w-5 text-[#E51C24]" />
          <h3 className="text-sm font-extrabold text-slate-900">Identitas</h3>
        </div>
        <div className="space-y-3">
          <div><p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">Nama Ambalan</p><p className="text-sm font-semibold text-slate-800">Ambalan La Surullah Petta</p></div>
          <div><p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">Gugus Depan</p><p className="text-sm font-semibold text-slate-800">10.035-10.036</p></div>
          <div><p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">Pangkalan</p><p className="text-sm font-semibold text-slate-800">UPTD SMAN 9 Maros</p></div>
        </div>
      </section>

      <section className={profileCardClass}>
        <div className="flex items-center gap-2">
          <BookOpen className="h-5 w-5 text-[#E51C24]" />
          <h3 className="text-sm font-extrabold text-slate-900">Sejarah</h3>
        </div>
        <div className="space-y-2">
          <h4 className="text-sm font-bold text-slate-900">{SEJARAH_TOKOH.tokoh}</h4>
          <p className="text-xs font-semibold text-[#E51C24]">{SEJARAH_TOKOH.gelar}</p>
          <p className="text-xs leading-relaxed text-slate-700">{SEJARAH_TOKOH.kisah}</p>
        </div>
        <div className="space-y-2 rounded-xl bg-slate-50 p-3">
          <h4 className="text-[11px] font-extrabold uppercase tracking-wide text-slate-800">Nilai Teladan</h4>
          {SEJARAH_TOKOH.nilaiTeladan.map((nilai, index) => (
            <div key={index} className="flex items-start gap-2 text-xs leading-relaxed text-slate-700">
              <span className="font-bold text-[#E51C24]">•</span><span>{nilai}</span>
            </div>
          ))}
        </div>
      </section>

      <section className={profileCardClass}>
        <div className="flex items-center gap-2">
          <Shield className="h-5 w-5 text-[#E51C24]" />
          <h3 className="text-sm font-extrabold text-slate-900">Adat</h3>
        </div>
        <ol className="space-y-2.5">
          {adatAmbalanRules.map((rule, index) => (
            <li key={index} className="flex items-start gap-2.5 text-xs leading-relaxed text-slate-700">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-red-50 text-[10px] font-extrabold text-[#E51C24]">{index + 1}</span>
              <span>{rule}</span>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
};
