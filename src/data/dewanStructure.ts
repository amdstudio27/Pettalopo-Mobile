import { supabase } from '../lib/supabase';
import { UserAccount } from '../types';

export interface Dewan8Position {
  id: string;
  jabatan: string;
  satuan: 'Putra' | 'Putri';
  memberUid?: string;
  memberName: string;
  sangga?: string;
}

export const DEFAULT_8_DEWAN: Dewan8Position[] = [
  { id: 'pradana_pa', jabatan: 'Pradana Putra', satuan: 'Putra', memberName: 'Belum ditetapkan' },
  { id: 'pradana_pi', jabatan: 'Pradana Putri', satuan: 'Putri', memberName: 'Belum ditetapkan' },
  { id: 'pemangku_adat_pa', jabatan: 'Pemangku Adat Putra', satuan: 'Putra', memberName: 'Belum ditetapkan' },
  { id: 'pemangku_adat_pi', jabatan: 'Pemangku Adat Putri', satuan: 'Putri', memberName: 'Belum ditetapkan' },
  { id: 'kerani_pa', jabatan: 'Kerani Putra', satuan: 'Putra', memberName: 'Belum ditetapkan' },
  { id: 'kerani_pi', jabatan: 'Kerani Putri', satuan: 'Putri', memberName: 'Belum ditetapkan' },
  { id: 'juru_uang_pa', jabatan: 'Juru Uang Putra', satuan: 'Putra', memberName: 'Belum ditetapkan' },
  { id: 'juru_uang_pi', jabatan: 'Juru Uang Putri', satuan: 'Putri', memberName: 'Belum ditetapkan' }
];

const STORAGE_KEY = 'pettalopo_8_dewan_kepengurusan_v1';
function normalizePositions(value: unknown): Dewan8Position[] {
  if (!Array.isArray(value)) return DEFAULT_8_DEWAN;
  return DEFAULT_8_DEWAN.map(base => {
    const saved = value.find((item: any) => item?.id === base.id);
    return saved ? {
      ...base,
      memberName: typeof saved.memberName === 'string' && saved.memberName.trim() ? saved.memberName : 'Belum ditetapkan',
      ...(typeof saved.memberUid === 'string' && saved.memberUid ? { memberUid: saved.memberUid } : {}),
      ...(typeof saved.sangga === 'string' && saved.sangga ? { sangga: saved.sangga } : {})
    } : base;
  });
}

export function subscribeTo8DewanPositions(callback: (positions: Dewan8Position[]) => void) {
  const load = async () => {
    const { data, error } = await supabase.from('ambalan_config').select('payload').eq('config_key', 'dewan_kepengurusan').maybeSingle();
    if (error) {
      try { const cached = localStorage.getItem(STORAGE_KEY); callback(cached ? normalizePositions(JSON.parse(cached)) : DEFAULT_8_DEWAN); }
      catch { callback(DEFAULT_8_DEWAN); }
      return;
    }
    const positions = normalizePositions(data?.payload?.positions);
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(positions)); } catch {}
    callback(positions);
  };
  void load();
  const channel = supabase.channel('dewan-positions').on('postgres_changes', { event: '*', schema: 'public', table: 'ambalan_config', filter: 'config_key=eq.dewan_kepengurusan' }, load).subscribe();
  return () => { void supabase.removeChannel(channel); };
}

export async function save8DewanPositions(positions: Dewan8Position[], updatedBy?: string): Promise<void> {
  const normalized = normalizePositions(positions);
  const { error } = await supabase.from('ambalan_config').upsert({
    config_key: 'dewan_kepengurusan', payload: { positions: normalized },
    updated_by: updatedBy || (await supabase.auth.getUser()).data.user?.id || null
  });
  if (error) throw error;
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized)); } catch {}
}

export function get8DewanPositions(): Dewan8Position[] {
  if (typeof window === 'undefined') return DEFAULT_8_DEWAN;
  try { const saved = localStorage.getItem(STORAGE_KEY); return saved ? normalizePositions(JSON.parse(saved)) : DEFAULT_8_DEWAN; }
  catch { return DEFAULT_8_DEWAN; }
}
export function isUserInDewan(user?: UserAccount, positions?: Dewan8Position[]): boolean {
  if (!user) return false;
  if (user.role === 'admin' && user.email?.toLowerCase() === 'amirmadda10@gmail.com') return true;
  return Boolean(user.uid && (positions || get8DewanPositions()).some(position => position.memberUid === user.uid));
}
export function getUserDewanJabatan(user?: UserAccount, positions?: Dewan8Position[]): string | null {
  if (!user) return null;
  const found = user.uid ? (positions || get8DewanPositions()).find(position => position.memberUid === user.uid) : undefined;
  return found?.jabatan || (user.role === 'admin' ? 'Admin Utama' : null);
}
