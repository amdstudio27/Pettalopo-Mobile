import React, { useEffect, useState } from 'react';
import { Save, Pencil, X } from 'lucide-react';
import { supabase } from '../../lib/supabase';

interface AmbalanProfileData {
  namaAmbalan: string; gudepPutra: string; gudepPutri: string; sejarah: string; visi: string;
  misi: string; semboyan: string; pradana: string; pemangkuAdat: string; sekretaris: string;
  bendahara: string; pembina: string; kontak: string;
}
const EMPTY_PROFILE: AmbalanProfileData = {
  namaAmbalan: 'Ambalan La Surullah Petta Lopo', gudepPutra: '10-035', gudepPutri: '10-036',
  sejarah: '', visi: '', misi: '', semboyan: '', pradana: '', pemangkuAdat: '',
  sekretaris: '', bendahara: '', pembina: '', kontak: ''
};

export const ProfilAmbalanFirestoreSection: React.FC<{
  isAdmin: boolean;
  onIdentityChange?: (identity: Pick<AmbalanProfileData, 'namaAmbalan' | 'gudepPutra' | 'gudepPutri'>) => void;
}> = ({ isAdmin, onIdentityChange }) => {
  const [profile, setProfile] = useState<AmbalanProfileData>(EMPTY_PROFILE);
  const [draft, setDraft] = useState<AmbalanProfileData>(EMPTY_PROFILE);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let mounted = true;
    const load = async () => {
      const { data, error: readError } = await supabase.from('ambalan_profile').select('payload').eq('id', 'utama').maybeSingle();
      if (!mounted) return;
      if (readError) {
        setError('Data profil belum dapat dimuat. Periksa koneksi dan izin akses Supabase.');
      } else {
        const next = { ...EMPTY_PROFILE, ...((data?.payload || {}) as Partial<AmbalanProfileData>) };
        setProfile(next); setDraft(next);
        onIdentityChange?.({ namaAmbalan: next.namaAmbalan, gudepPutra: next.gudepPutra, gudepPutri: next.gudepPutri });
      }
      setLoading(false);
    };
    void load();
    const channel = supabase.channel('ambalan-profile').on('postgres_changes', { event: '*', schema: 'public', table: 'ambalan_profile', filter: 'id=eq.utama' }, () => { void load(); }).subscribe();
    return () => { mounted = false; void supabase.removeChannel(channel); };
  }, [onIdentityChange]);

  const change = (key: keyof AmbalanProfileData, value: string) => setDraft(current => ({ ...current, [key]: value }));
  const save = async () => {
    if (!isAdmin) { setError('Sesi Admin Utama diperlukan untuk menyimpan perubahan.'); return; }
    setSaving(true); setError('');
    try {
      const user = (await supabase.auth.getUser()).data.user;
      const { error: saveError } = await supabase.from('ambalan_profile').upsert({ id: 'utama', payload: draft, updated_by: user?.id || null });
      if (saveError) throw saveError;
      setProfile(draft); setEditing(false);
    } catch (reason: any) {
      setError(reason?.message || 'Gagal menyimpan profil Ambalan.');
    } finally { setSaving(false); }
  };
  const fields: { key: keyof AmbalanProfileData; label: string; multiline?: boolean }[] = [
    { key: 'namaAmbalan', label: 'Nama Ambalan' }, { key: 'gudepPutra', label: 'Nomor Gudep Putra' },
    { key: 'gudepPutri', label: 'Nomor Gudep Putri' }, { key: 'sejarah', label: 'Sejarah', multiline: true },
    { key: 'visi', label: 'Visi', multiline: true }, { key: 'misi', label: 'Misi', multiline: true },
    { key: 'semboyan', label: 'Semboyan', multiline: true }, { key: 'pradana', label: 'Pradana' },
    { key: 'pemangkuAdat', label: 'Pemangku Adat' }, { key: 'sekretaris', label: 'Sekretaris' },
    { key: 'bendahara', label: 'Bendahara' }, { key: 'pembina', label: 'Pembina' }, { key: 'kontak', label: 'Kontak' }
  ];
  const group = (heading: string, rows: [string, string][]) => (
    <section className="rounded-2xl border border-slate-200 bg-white p-4" key={heading}>
      <h3 className="mb-3 text-sm font-extrabold text-slate-900">{heading}</h3>
      <div className="space-y-3">{rows.map(([label, value]) => <div key={label}>
        <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">{label}</p>
        <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-800">{value.trim() || 'Belum diisi'}</p>
      </div>)}</div>
    </section>
  );
  return <div className="space-y-3">
    <div className="flex items-center justify-between gap-2"><div>
      <h3 className="text-base font-extrabold text-slate-900">Profil dan Kepengurusan</h3>
      <p className="text-[11px] text-slate-500">Informasi yang dikelola melalui Supabase</p>
    </div>
    {isAdmin && !editing && <button type="button" onClick={() => { setDraft(profile); setEditing(true); }}
      className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-[#C41E2A] px-3 text-xs font-bold text-white"><Pencil size={14}/> Ubah Profil Ambalan</button>}
    </div>
    {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">{error}</p>}
    {loading ? <p role="status" className="rounded-xl bg-slate-50 p-4 text-center text-sm text-slate-500">Memuat data profil...</p>
    : editing ? <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4">
      {fields.map(({ key, label, multiline }) => <label key={key} className="block">
        <span className="mb-1 block text-xs font-bold text-slate-600">{label}</span>
        {multiline ? <textarea rows={3} value={draft[key]} onChange={event => change(key, event.target.value)} className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-800"/>
        : <input value={draft[key]} onChange={event => change(key, event.target.value)} className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-800"/>}
      </label>)}
      <div className="flex gap-2 pt-1">
        <button type="button" onClick={() => { setDraft(profile); setEditing(false); }} className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-sm font-bold text-slate-700"><X size={16}/> Batal</button>
        <button type="button" onClick={save} disabled={saving} className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-[#C41E2A] px-3 text-sm font-bold text-white disabled:opacity-60"><Save size={16}/> {saving ? 'Menyimpan...' : 'Simpan'}</button>
      </div>
    </section> : <>
      {group('Tentang Kami', [['Sejarah', profile.sejarah], ['Visi', profile.visi], ['Misi', profile.misi], ['Semboyan', profile.semboyan]])}
      {group('Susunan Dewan Ambalan', [['Pradana', profile.pradana], ['Pemangku Adat', profile.pemangkuAdat], ['Sekretaris', profile.sekretaris], ['Bendahara', profile.bendahara]])}
      {group('Pembina dan Kontak', [['Pembina', profile.pembina], ['Kontak', profile.kontak]])}
    </>}
  </div>;
};
