import React, { useCallback, useEffect, useState } from 'react';
import { Plus, Pencil, Trash2, X, Package, ChevronDown, ChevronRight } from 'lucide-react';
import { MenuHeaderCard } from '../common/MenuHeaderCard';
import { supabase } from '../../lib/supabase';

type InventoryCategory = { id: string; name: string };
type InventoryItem = {
  id: string; category_id: string; name: string; quantity: number;
  condition: 'Baik' | 'Rusak Ringan' | 'Rusak Berat'; notes: string;
};
interface KelolaInventarisViewProps { onBack: () => void; }
const EMPTY_FORM = { name: '', quantity: '1', condition: 'Baik' as InventoryItem['condition'], notes: '' };

export const KelolaInventarisView: React.FC<KelolaInventarisViewProps> = ({ onBack }) => {
  const [categories, setCategories] = useState<InventoryCategory[]>([]);
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(null);
  const [showCategoryForm, setShowCategoryForm] = useState(false);
  const [editingItem, setEditingItem] = useState<InventoryItem | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [showItemForm, setShowItemForm] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true); setError('');
    const [categoryResult, itemResult] = await Promise.all([
      supabase.from('ambalan_inventory_categories').select('id,name').order('name'),
      supabase.from('ambalan_inventory_items').select('id,category_id,name,quantity,condition,notes').order('name')
    ]);
    if (categoryResult.error || itemResult.error) setError(categoryResult.error?.message || itemResult.error?.message || 'Data inventaris gagal dimuat.');
    else { setCategories(categoryResult.data || []); setItems(itemResult.data || []); }
    setLoading(false);
  }, []);
  useEffect(() => { void loadData(); }, [loadData]);

  const addCategory = async (event: React.FormEvent) => {
    event.preventDefault(); const name = newCategoryName.trim();
    if (!name || saving) return;
    setSaving(true); setError('');
    const saveResult = editingCategoryId
      ? await supabase.from('ambalan_inventory_categories').update({ name }).eq('id', editingCategoryId)
      : await supabase.from('ambalan_inventory_categories').insert({
          name, created_by: (await supabase.auth.getUser()).data.user?.id || null
        });
    if (saveResult.error) setError(saveResult.error.code === '23505' ? 'Kategori tersebut sudah ada.' : saveResult.error.message);
    else {
      setNewCategoryName('');
      setEditingCategoryId(null);
      setShowCategoryForm(false);
      await loadData();
    }
    setSaving(false);
  };
  const openNewItem = (categoryId: string) => {
    setSelectedCategory(categoryId); setEditingItem(null); setForm(EMPTY_FORM); setShowItemForm(true); setError('');
  };
  const openEditItem = (item: InventoryItem) => {
    setEditingItem(item); setSelectedCategory(item.category_id);
    setForm({ name: item.name, quantity: String(item.quantity), condition: item.condition, notes: item.notes || '' });
    setShowItemForm(true); setError('');
  };
  const saveItem = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!selectedCategory || !form.name.trim() || saving) return;
    const quantity = Number(form.quantity);
    if (!Number.isInteger(quantity) || quantity < 0) { setError('Jumlah harus berupa bilangan bulat minimal 0.'); return; }
    setSaving(true); setError('');
    const values = { category_id: selectedCategory, name: form.name.trim(), quantity, condition: form.condition, notes: form.notes.trim(), updated_at: new Date().toISOString() };
    const result = editingItem
      ? await supabase.from('ambalan_inventory_items').update(values).eq('id', editingItem.id)
      : await supabase.from('ambalan_inventory_items').insert({ ...values, created_by: (await supabase.auth.getUser()).data.user?.id || null });
    if (result.error) setError(result.error.message);
    else { setShowItemForm(false); setEditingItem(null); setForm(EMPTY_FORM); await loadData(); }
    setSaving(false);
  };
  const deleteItem = async (item: InventoryItem) => {
    if (!window.confirm(`Hapus barang "${item.name}" dari inventaris?`)) return;
    const { error: deleteError } = await supabase.from('ambalan_inventory_items').delete().eq('id', item.id);
    if (deleteError) setError(deleteError.message); else await loadData();
  };

  return (
    <div className="space-y-3">
      <MenuHeaderCard title="Kelola Inventaris" subtitle="Pendataan perlengkapan Ambalan" onBack={onBack} />
      <button type="button" onClick={() => { setEditingCategoryId(null); setNewCategoryName(''); setShowCategoryForm((value) => !value); }} className="w-full flex items-center gap-3 rounded-2xl border border-red-200 bg-white p-3.5 text-left shadow-xs">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-red-50 text-[#e51c24]"><Plus size={21} /></span>
        <span className="min-w-0 flex-1"><strong className="block text-sm text-slate-900">Tambah Kategori</strong><small className="text-[11px] text-slate-500">Buat kategori inventaris baru</small></span>
        <ChevronRight size={17} className="text-slate-400" />
      </button>
      {showCategoryForm && <form onSubmit={addCategory} className="rounded-2xl border border-slate-200 bg-white p-3.5 space-y-2">
        <label className="block text-xs font-bold text-slate-700">Nama Kategori
          <input autoFocus maxLength={80} required value={newCategoryName} onChange={(event) => setNewCategoryName(event.target.value)} placeholder="Contoh: Peralatan Dokumentasi" className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-normal outline-none focus:border-red-400" />
        </label>
        <div className="flex gap-2"><button type="button" onClick={() => setShowCategoryForm(false)} className="flex-1 rounded-xl bg-slate-100 py-2.5 text-xs font-bold text-slate-700">Batal</button><button type="submit" disabled={saving || !newCategoryName.trim()} className="flex-1 rounded-xl bg-[#e51c24] py-2.5 text-xs font-bold text-white disabled:opacity-50">{saving ? 'Menyimpan...' : editingCategoryId ? 'Simpan Perubahan' : 'Simpan Kategori'}</button></div>
      </form>}
      {showItemForm && <form onSubmit={saveItem} className="rounded-2xl border border-slate-200 bg-white p-3.5 space-y-3">
        <div className="flex items-center justify-between"><h3 className="text-sm font-bold text-slate-900">{editingItem ? 'Ubah Barang' : 'Tambah Barang'}</h3><button type="button" onClick={() => setShowItemForm(false)} aria-label="Tutup"><X size={18} /></button></div>
        <label className="block text-xs font-bold text-slate-700">Nama Barang<input required maxLength={120} value={form.name} onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-normal outline-none focus:border-red-400" placeholder="Nama barang" /></label>
        <div className="grid grid-cols-2 gap-2">
          <label className="block text-xs font-bold text-slate-700">Jumlah<input required type="number" min="0" step="1" value={form.quantity} onChange={(event) => setForm((current) => ({ ...current, quantity: event.target.value }))} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-normal outline-none" /></label>
          <label className="block text-xs font-bold text-slate-700">Kondisi<select value={form.condition} onChange={(event) => setForm((current) => ({ ...current, condition: event.target.value as InventoryItem['condition'] }))} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none"><option>Baik</option><option>Rusak Ringan</option><option>Rusak Berat</option></select></label>
        </div>
        <label className="block text-xs font-bold text-slate-700">Keterangan <span className="font-normal text-slate-400">(opsional)</span><textarea rows={2} maxLength={500} value={form.notes} onChange={(event) => setForm((current) => ({ ...current, notes: event.target.value }))} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-normal outline-none" placeholder="Keterangan barang" /></label>
        {error && <p role="alert" className="text-xs text-red-600">{error}</p>}
        <button type="submit" disabled={saving || !form.name.trim()} className="w-full rounded-xl bg-[#e51c24] py-3 text-xs font-bold text-white disabled:opacity-50">{saving ? 'Menyimpan...' : 'Simpan Barang'}</button>
      </form>}
      {error && !showItemForm && <p role="alert" className="rounded-xl bg-red-50 p-3 text-xs text-red-700">{error}</p>}
      {loading ? <p className="py-8 text-center text-xs text-slate-500">Memuat inventaris...</p> : <div className="space-y-2.5">
        {categories.map((category) => {
          const categoryItems = items.filter((item) => item.category_id === category.id);
          const expanded = selectedCategory === category.id && !showItemForm;
          return <section key={category.id} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
            <button type="button" onClick={() => setSelectedCategory(expanded ? null : category.id)} className="flex w-full items-center gap-3 p-3.5 text-left">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-slate-600"><Package size={20} /></span>
              <span className="min-w-0 flex-1"><strong className="block text-xs text-slate-900">{category.name}</strong><small className="text-[10px] text-slate-500">{categoryItems.length} jenis barang · {categoryItems.reduce((sum, item) => sum + item.quantity, 0)} unit</small></span>
              {expanded ? <ChevronDown size={17} /> : <ChevronRight size={17} />}
            </button>
            {expanded && <div className="border-t border-slate-100 bg-slate-50/70 p-3 space-y-2">
              <button type="button" onClick={() => { setEditingCategoryId(category.id); setNewCategoryName(category.name); setShowCategoryForm(true); setShowItemForm(false); setError(''); }} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-bold text-slate-700"><Pencil size={14} className="mr-1 inline" />Ubah Nama Kategori</button>
              <button type="button" onClick={() => openNewItem(category.id)} className="w-full rounded-xl border border-dashed border-red-300 bg-white px-3 py-2.5 text-xs font-bold text-[#e51c24]"><Plus size={14} className="mr-1 inline" />Tambah Barang</button>
              {categoryItems.length === 0 ? <p className="py-3 text-center text-[11px] text-slate-500">Belum ada barang dalam kategori ini.</p> : categoryItems.map((item) => <div key={item.id} className="rounded-xl border border-slate-200 bg-white p-3">
                <div className="flex items-start gap-2"><div className="min-w-0 flex-1"><p className="text-xs font-bold text-slate-900">{item.name}</p><p className="mt-1 text-[10px] text-slate-500">Jumlah: {item.quantity} · Kondisi: {item.condition}</p>{item.notes && <p className="mt-1 whitespace-pre-wrap text-[10px] text-slate-500">{item.notes}</p>}</div><button type="button" onClick={() => openEditItem(item)} className="rounded-lg p-2 text-slate-500" aria-label={`Ubah ${item.name}`}><Pencil size={15} /></button><button type="button" onClick={() => void deleteItem(item)} className="rounded-lg p-2 text-red-600" aria-label={`Hapus ${item.name}`}><Trash2 size={15} /></button></div>
              </div>)}
            </div>}
          </section>;
        })}
      </div>}
      {!loading && categories.length === 0 && <p className="py-6 text-center text-xs text-slate-500">Belum ada kategori inventaris.</p>}
    </div>
  );
};
