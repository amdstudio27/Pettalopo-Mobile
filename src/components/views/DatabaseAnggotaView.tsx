import React, { useMemo, useState } from 'react';
import { Search, Users } from 'lucide-react';
import { UserAccount } from '../../types';
import { MenuHeaderCard } from '../common/MenuHeaderCard';

interface DatabaseAnggotaViewProps {
  allMembers: UserAccount[];
  currentUser: UserAccount;
  onRefreshMembers?: () => void;
  onSelectUserForTesting?: (user: UserAccount) => void;
  onBack?: () => void;
}

export const DatabaseAnggotaView: React.FC<DatabaseAnggotaViewProps> = ({ allMembers, onBack }) => {
  const [search, setSearch] = useState('');
  const [gudep, setGudep] = useState<'all' | '10-035' | '10-036'>('all');
  const [sangga, setSangga] = useState('all');
  const members = useMemo(() => (allMembers || []).filter(member => {
    const term = search.toLowerCase();
    const matches = !term || member.nama.toLowerCase().includes(term) || (member.email || '').toLowerCase().includes(term) || (member.nomorKta || '').toLowerCase().includes(term);
    return matches && (gudep === 'all' || member.gudep === gudep) && (sangga === 'all' || member.sangga === sangga);
  }), [allMembers, search, gudep, sangga]);

  return <div className="space-y-4 pb-24 font-sans">
    <MenuHeaderCard title="Database Anggota" subtitle="Direktori anggota aktif Ambalan" onBack={onBack || (() => {})}/>
    <div className="grid grid-cols-3 gap-2">
      <div className="rounded-xl border border-slate-200 bg-white p-3"><strong className="block text-lg">{allMembers.length}</strong><span className="text-[10px] text-slate-500">Anggota aktif</span></div>
      <div className="rounded-xl border border-slate-200 bg-white p-3"><strong className="block text-lg">{allMembers.filter(m => m.gudep === '10-035').length}</strong><span className="text-[10px] text-slate-500">Gudep Putra</span></div>
      <div className="rounded-xl border border-slate-200 bg-white p-3"><strong className="block text-lg">{allMembers.filter(m => m.gudep === '10-036').length}</strong><span className="text-[10px] text-slate-500">Gudep Putri</span></div>
    </div>
    <div className="space-y-2 rounded-2xl border border-slate-200 bg-white p-3">
      <div className="relative"><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"/>
        <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Cari nama, email, atau NIA" className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-3 text-xs"/>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <select value={gudep} onChange={e => setGudep(e.target.value as typeof gudep)} className="rounded-xl border border-slate-200 bg-white px-2 py-2 text-xs">
          <option value="all">Semua Gudep</option><option value="10-035">10-035 Putra</option><option value="10-036">10-036 Putri</option>
        </select>
        <select value={sangga} onChange={e => setSangga(e.target.value)} className="rounded-xl border border-slate-200 bg-white px-2 py-2 text-xs">
          <option value="all">Semua Sangga</option>{['Perintis','Penegas','Pendobrak','Pencoba','Pelaksana'].map(value => <option key={value}>{value}</option>)}
        </select>
      </div>
    </div>
    {members.length === 0 ? <div className="rounded-2xl border border-dashed border-slate-300 p-8 text-center text-xs text-slate-500"><Users size={24} className="mx-auto mb-2 text-slate-400"/>Belum ada anggota aktif yang cocok.</div>
    : <div className="space-y-2">{members.map(member => <article key={member.uid} className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3">
      <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full bg-slate-100 text-sm font-bold text-slate-500">
        {member.foto ? <img src={member.foto} alt="" className="h-full w-full object-cover"/> : member.nama.slice(0,1).toUpperCase()}
      </div>
      <div className="min-w-0 flex-1"><strong className="block truncate text-xs text-slate-900">{member.nama}</strong>
        <p className="truncate text-[10px] text-slate-500">{member.email || 'Email tidak tersedia'}</p>
        <p className="mt-1 text-[10px] text-slate-600">{member.gudep} · {member.sangga} · {member.jabatan}</p>
      </div>
      <div className="text-right"><span className="block text-[10px] font-bold text-slate-700">{member.nomorKta || 'NIA belum ada'}</span>
        {member.role === 'dewan' && <span className="mt-1 inline-block rounded bg-red-50 px-2 py-0.5 text-[9px] font-bold text-red-700">Dewan</span>}
      </div>
    </article>)}</div>}
  </div>;
};
