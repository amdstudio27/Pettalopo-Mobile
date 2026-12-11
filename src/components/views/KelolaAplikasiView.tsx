import React, { useEffect, useMemo, useState } from 'react';
import { MenuHeaderCard } from '../common/MenuHeaderCard';
import { UserAccount } from '../../types';
import { supabase } from '../../lib/supabase';
import { approveMember, rejectMember } from '../../services/authService';
import { DEFAULT_8_DEWAN, Dewan8Position, save8DewanPositions, subscribeTo8DewanPositions } from '../../data/dewanStructure';

interface KelolaAplikasiViewProps {
  currentUser: UserAccount;
  onBack: () => void;
  onTriggerReLogin?: () => void;
}
type MemberRow = {
  id: string; email: string; full_name: string; member_status: string; role: string;
  member_type: string; nia: string | null; profile_data: Record<string, any>;
  public?: any;
};
type Tab = 'pengguna' | 'dewan' | 'akun';

export const KelolaAplikasiView: React.FC<KelolaAplikasiViewProps> = ({ currentUser, onBack }) => {
  const [tab, setTab] = useState<Tab>('pengguna');
  const [members, setMembers] = useState<MemberRow[]>([]);
  const [positions, setPositions] = useState<Dewan8Position[]>(DEFAULT_8_DEWAN);
  const [draftPositions, setDraftPositions] = useState<Dewan8Position[]>(DEFAULT_8_DEWAN);
  const [niaDrafts, setNiaDrafts] = useState<Record<string, string>>({});
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const isMainAdmin = currentUser.role === 'admin' && currentUser.email?.toLowerCase() === 'amirmadda10@gmail.com';

  const loadMembers = async () => {
    const { data, error } = await supabase.from('member_profiles').select('*').order('created_at', { ascending: false });
    if (error) { setNotice(error.message); setLoading(false); return; }
    const { data: directory } = await supabase.from('public_members').select('*');
    const byId = new Map((directory || []).map(row => [row.uid, row]));
    setMembers((data || []).map(row => ({ ...row, id: row.id, public: byId.get(row.id) })));
    setLoading(false);
  };

  useEffect(() => {
    if (!isMainAdmin) { setLoading(false); return; }
    void loadMembers();
    const channel = supabase.channel('admin-member-review')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'member_profiles' }, () => { void loadMembers(); })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'public_members' }, () => { void loadMembers(); })
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [isMainAdmin]);

  useEffect(() => {
    const unsubscribe = subscribeTo8DewanPositions(next => { setPositions(next); setDraftPositions(next); });
    return () => unsubscribe();
  }, []);

  const filtered = useMemo(() => members.filter(row => {
    const term = search.toLowerCase();
    return !term || row.full_name?.toLowerCase().includes(term) || row.email?.toLowerCase().includes(term);
  }), [members, search]);

  const handleApprove = async (row: MemberRow) => {
    const nia = (niaDrafts[row.id] || '').trim();
    if (!nia) { setNotice('Isi NIA terlebih dahulu sebelum menyetujui anggota.'); return; }
    setSaving(true); setNotice('');
    try {
      await approveMember(row.id, nia);
      setNotice('Pendaftaran ' + (row.full_name || row.email) + ' disetujui.');
      await loadMembers();
    } catch (error: any) { setNotice(error?.message || 'Gagal menyetujui pendaftaran.'); }
    finally { setSaving(false); }
  };

  const handleReject = async (row: MemberRow) => {
    if (!window.confirm('Tolak pendaftaran ' + (row.full_name || row.email) + '?')) return;
    setSaving(true); setNotice('');
    try { await rejectMember(row.id); setNotice('Pendaftaran ditolak.'); await loadMembers(); }
    catch (error: any) { setNotice(error?.message || 'Gagal menolak pendaftaran.'); }
    finally { setSaving(false); }
  };

  const handleStatus = async (row: MemberRow, status: 'active' | 'inactive' | 'suspended') => {
    setSaving(true); setNotice('');
    try {
      const { error } = await supabase.from('member_profiles').update({ member_status: status }).eq('id', row.id);
      if (error) throw error;
      setNotice('Status anggota diperbarui.'); await loadMembers();
    } catch (error: any) { setNotice(error?.message || 'Gagal memperbarui status.'); }
    finally { setSaving(false); }
  };

  const handleSaveDewan = async () => {
    if (!isMainAdmin || saving) return;
    const assigned = draftPositions.filter(item => item.memberUid);
    const ids = assigned.map(item => item.memberUid as string);
    if (new Set(ids).size !== ids.length) { setNotice('Satu anggota hanya dapat mengisi satu posisi Dewan.'); return; }
    setSaving(true); setNotice('');
    try {
      const previousIds = new Set(positions.map(item => item.memberUid).filter(Boolean) as string[]);
      const nextIds = new Set(ids);
      for (const uid of previousIds) {
        if (!nextIds.has(uid)) {
          const { error } = await supabase.from('member_profiles').update({ role: 'member' }).eq('id', uid);
          if (error) throw error;
          const { error: directoryError } = await supabase.from('public_members').update({ role: 'anggota', is_dewan: false, dewan_jabatan: '' }).eq('uid', uid);
          if (directoryError) throw directoryError;
        }
      }
      for (const position of assigned) {
        const uid = position.memberUid as string;
        const { error } = await supabase.from('member_profiles').update({ role: 'dewan' }).eq('id', uid);
        if (error) throw error;
        const { error: directoryError } = await supabase.from('public_members').update({
          role: 'dewan', is_dewan: true, dewan_jabatan: position.jabatan, jabatan: position.jabatan
        }).eq('uid', uid);
        if (directoryError) throw directoryError;
      }
      await save8DewanPositions(draftPositions, currentUser.uid);
      setPositions(draftPositions);
      setNotice('Susunan Dewan Ambalan berhasil disimpan.');
    } catch (error: any) { setNotice(error?.message || 'Gagal menyimpan susunan Dewan.'); }
    finally { setSaving(false); }
  };

  if (!isMainAdmin) return <div className="p-5 text-sm text-red-700">Akses Admin Utama diperlukan.</div>;

  return <div className="space-y-4 pb-24 font-sans">
    <MenuHeaderCard title="Kelola Aplikasi" subtitle="Admin Utama · Supabase" onBack={onBack}/>
    <div className="grid grid-cols-3 gap-1.5 rounded-2xl bg-slate-100 p-1.5 text-[11px]">
      {([['pengguna','Anggota'],['dewan','Dewan'],['akun','Akun']] as [Tab,string][]).map(([key,label]) =>
        <button key={key} type="button" onClick={() => setTab(key)} className={`rounded-xl py-2 font-bold ${tab === key ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'}`}>{label}</button>
      )}
    </div>
    {notice && <p role="status" className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">{notice}</p>}

    {tab === 'pengguna' && <section className="space-y-3">
      <div className="grid grid-cols-3 gap-2">
        <div className="rounded-xl border border-slate-200 p-3"><strong className="block text-lg">{members.length}</strong><span className="text-[10px] text-slate-500">Total akun</span></div>
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3"><strong className="block text-lg">{members.filter(m => m.member_status === 'pending').length}</strong><span className="text-[10px] text-slate-500">Menunggu</span></div>
        <div className="rounded-xl border border-green-200 bg-green-50 p-3"><strong className="block text-lg">{members.filter(m => m.member_status === 'active').length}</strong><span className="text-[10px] text-slate-500">Aktif</span></div>
      </div>
      <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Cari nama atau email" className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs"/>
      {loading ? <p className="p-6 text-center text-xs text-slate-500">Memuat anggota...</p> : filtered.map(row => <article key={row.id} className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0"><strong className="block truncate text-sm">{row.full_name || row.email}</strong><p className="truncate text-xs text-slate-500">{row.email}</p></div>
          <span className="shrink-0 rounded-lg bg-slate-100 px-2 py-1 text-[10px] font-bold">{row.member_status}</span>
        </div>
        <p className="text-[11px] text-slate-600">Jenis: {row.member_type === 'purna_ambalan' ? 'Purna Ambalan' : 'Anggota Ambalan'} · Peran: {row.role} · NIA: {row.nia || 'Belum diberikan'}</p>
        <p className="text-[10px] leading-relaxed text-slate-500">
          {(row.profile_data?.nomorWhatsApp || row.profile_data?.nomorWA) ? 'WA: ' + (row.profile_data.nomorWhatsApp || row.profile_data.nomorWA) + ' · ' : ''}
          {row.profile_data?.tanggalLahir ? 'Lahir: ' + row.profile_data.tanggalLahir + ' · ' : ''}
          {row.public?.gudep || ''}{row.public?.sangga ? ' · Sangga ' + row.public.sangga : ''}
        </p>
        {row.member_status === 'pending' && <div className="space-y-2">
          <input value={niaDrafts[row.id] || ''} onChange={e => setNiaDrafts(current => ({ ...current, [row.id]: e.target.value }))} placeholder="Masukkan NIA untuk persetujuan" className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"/>
          <div className="flex gap-2"><button disabled={saving} onClick={() => void handleApprove(row)} className="flex-1 rounded-xl bg-green-700 py-2.5 text-xs font-bold text-white disabled:opacity-50">Setujui</button><button disabled={saving} onClick={() => void handleReject(row)} className="flex-1 rounded-xl border border-red-200 bg-red-50 py-2.5 text-xs font-bold text-red-700 disabled:opacity-50">Tolak</button></div>
        </div>}
        {row.member_status === 'active' && row.role !== 'admin' && <div className="flex gap-2">
          <button disabled={saving} onClick={() => void handleStatus(row, 'inactive')} className="flex-1 rounded-xl border border-amber-200 bg-amber-50 py-2 text-xs font-bold text-amber-800">Nonaktifkan</button>
          <button disabled={saving} onClick={() => void handleStatus(row, 'suspended')} className="flex-1 rounded-xl border border-red-200 bg-red-50 py-2 text-xs font-bold text-red-700">Tangguhkan</button>
        </div>}
        {['inactive','suspended'].includes(row.member_status) && <button disabled={saving} onClick={() => void handleStatus(row, 'active')} className="w-full rounded-xl bg-green-700 py-2 text-xs font-bold text-white">Aktifkan kembali</button>}
      </article>)}
    </section>}

    {tab === 'dewan' && <section className="space-y-3">
      <p className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">Tetapkan anggota aktif untuk delapan posisi Dewan. Perubahan peran disimpan pada profil anggota dan direktori.</p>
      {draftPositions.map(position => <div key={position.id} className="rounded-2xl border border-slate-200 bg-white p-3">
        <strong className="mb-2 block text-xs">{position.jabatan} · {position.satuan}</strong>
        <select value={position.memberUid || ''} onChange={e => {
          const uid = e.target.value;
          const member = members.find(row => row.id === uid);
          setDraftPositions(current => current.map(item => item.id === position.id ? {
            ...item, memberUid: uid || undefined, memberName: member?.full_name || 'Belum ditetapkan',
            sangga: member?.public?.sangga || undefined
          } : item));
        }} className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs">
          <option value="">Belum ditetapkan</option>
          {members.filter(row => row.member_status === 'active' && row.role !== 'admin').map(row => <option key={row.id} value={row.id}>{row.full_name || row.email}</option>)}
        </select>
      </div>)}
      <button disabled={saving} onClick={() => void handleSaveDewan()} className="w-full rounded-xl bg-[#e51c24] py-3 text-xs font-black text-white disabled:opacity-50">{saving ? 'Menyimpan...' : 'Simpan Susunan Dewan'}</button>
    </section>}

    {tab === 'akun' && <section className="rounded-2xl border border-slate-200 bg-white p-4 text-sm">
      <strong>Admin Utama</strong><p className="mt-1 text-xs text-slate-600">{currentUser.email}</p>
      <p className="mt-3 text-xs leading-relaxed text-slate-600">Sistem tidak lagi menggunakan sandi bersama. Setiap anggota memakai email dan kata sandi pribadi melalui Supabase Auth. Admin Utama mengatur persetujuan dan status anggota dari tab Anggota.</p>
    </section>}
  </div>;
};
