/**
 * Mengganti kontrol bawaan browser/Android dengan tampilan bertema Pettalopo,
 * di SELURUH aplikasi, tanpa mengubah komponen satu per satu:
 *
 *  - <select>            -> bottom sheet pilihan (dengan kolom cari bila opsi banyak)
 *  - <input type="date"> -> bottom sheet kalender berbahasa Indonesia
 *  - <input type="checkbox"> -> checkbox merah bergaya aplikasi
 *
 * Elemen aslinya tetap ada dan tetap menjadi sumber nilai, jadi React (onChange,
 * value, required, form) bekerja seperti biasa. Untuk mengecualikan satu elemen
 * dan tetap memakai tampilan bawaan, beri atribut `data-native`.
 */

const STYLE_ID = 'pettalopo-controls-style';
const ANIM_MS = 220;
const SEARCH_THRESHOLD = 8;

const MONTHS = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const WEEKDAYS = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];

const CSS = `
button,a,input,select,textarea,label{-webkit-tap-highlight-color:transparent}

/* ---------- Checkbox ---------- */
input[type="checkbox"]:not([data-native]){
  -webkit-appearance:none;appearance:none;flex-shrink:0;
  width:20px;height:20px;margin:0;vertical-align:middle;cursor:pointer;
  border:2px solid #cbd5e1;border-radius:7px;background:#fff center/14px no-repeat;
  transition:background-color .15s ease,border-color .15s ease;
}
input[type="checkbox"]:not([data-native]):checked{
  background-color:#e51c24;border-color:#e51c24;
  background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23fff' stroke-width='4' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M5 12.5l4.5 4.5L19 7.5'/%3E%3C/svg%3E");
}
input[type="checkbox"]:not([data-native]):disabled{opacity:.45;cursor:not-allowed}
input[type="checkbox"]:not([data-native]):focus-visible{outline:2px solid rgba(229,28,36,.35);outline-offset:2px}

/* ---------- Bottom sheet ---------- */
.pt-sheet-backdrop{
  position:fixed;inset:0;z-index:2147482000;display:flex;align-items:flex-end;justify-content:center;
  background:rgba(15,23,42,.5);opacity:0;transition:opacity ${ANIM_MS}ms ease;
}
.pt-sheet-backdrop.pt-show{opacity:1}
.pt-sheet{
  width:100%;max-width:480px;max-height:82vh;display:flex;flex-direction:column;box-sizing:border-box;
  background:#fff;color:#1e293b;border-radius:24px 24px 0 0;
  padding:8px 0 calc(12px + env(safe-area-inset-bottom,0px));
  font-family:'Plus Jakarta Sans',system-ui,-apple-system,sans-serif;
  box-shadow:0 -12px 40px rgba(0,0,0,.2);
  transform:translateY(100%);transition:transform ${ANIM_MS}ms cubic-bezier(.2,.8,.2,1);
}
.pt-sheet-backdrop.pt-show .pt-sheet{transform:none}
.pt-sheet-grab{width:40px;height:4px;border-radius:4px;background:#e2e8f0;margin:2px auto 6px}
.pt-sheet-head{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:6px 20px 10px}
.pt-sheet-title{margin:0;font-size:16px;font-weight:800;color:#0f172a}
.pt-sheet-x{
  width:34px;height:34px;border:0;border-radius:50%;background:#f1f5f9;color:#475569;
  display:grid;place-items:center;cursor:pointer;flex-shrink:0;
}
.pt-sheet-x svg{width:18px;height:18px}
.pt-sheet-body{display:flex;flex-direction:column;min-height:0;padding:0 12px}
.pt-sheet-search{
  margin:0 8px 8px;padding:11px 14px;border:1px solid #e2e8f0;border-radius:14px;
  background:#f8fafc;font:inherit;font-size:14px;color:#0f172a;outline:none;
}
.pt-sheet-search:focus{border-color:#e51c24;background:#fff}
.pt-sheet-list{overflow-y:auto;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;padding:0 0 4px}
.pt-opt{
  width:100%;display:flex;align-items:center;justify-content:space-between;gap:12px;
  padding:14px 14px;border:0;border-radius:14px;background:transparent;cursor:pointer;
  font:inherit;font-size:14.5px;font-weight:600;color:#1e293b;text-align:left;
}
.pt-opt:active{background:#f1f5f9}
.pt-opt.pt-muted{color:#94a3b8;font-weight:500}
.pt-opt.pt-selected{background:#fef2f2;color:#b91c1c;font-weight:800}
.pt-opt:disabled{opacity:.4;cursor:not-allowed}
.pt-opt svg{width:20px;height:20px;flex-shrink:0;color:#e51c24}
.pt-empty{padding:24px 12px;text-align:center;font-size:13px;color:#94a3b8}

/* ---------- Kalender ---------- */
.pt-cal-bar{display:flex;align-items:center;justify-content:space-between;gap:4px;padding:0 4px 8px}
.pt-cal-title{flex:1;text-align:center;font-size:15px;font-weight:800;color:#0f172a}
.pt-cal-nav{
  width:36px;height:36px;border:0;border-radius:12px;background:#f1f5f9;color:#334155;
  display:grid;place-items:center;cursor:pointer;font:inherit;font-size:15px;font-weight:800;
}
.pt-cal-nav:active{background:#e2e8f0}
.pt-cal-week,.pt-cal-grid{display:grid;grid-template-columns:repeat(7,1fr);gap:4px;padding:0 4px}
.pt-cal-week span{padding:6px 0;text-align:center;font-size:11px;font-weight:800;color:#94a3b8}
.pt-cal-day{
  aspect-ratio:1/1;border:0;border-radius:50%;background:transparent;cursor:pointer;
  font:inherit;font-size:14px;font-weight:600;color:#1e293b;
}
.pt-cal-day:active{background:#f1f5f9}
.pt-cal-day.pt-today{box-shadow:inset 0 0 0 2px #fecaca;color:#b91c1c}
.pt-cal-day.pt-sel{background:#e51c24;color:#fff;box-shadow:none;font-weight:800}
.pt-cal-day:disabled{opacity:.3;cursor:not-allowed}
.pt-cal-foot{display:flex;justify-content:flex-end;padding:10px 8px 0}
.pt-cal-today{
  padding:10px 16px;border:0;border-radius:12px;background:#fef2f2;color:#b91c1c;
  font:inherit;font-size:13px;font-weight:800;cursor:pointer;
}
`;

const ICON_X =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M6 6l12 12M18 6L6 18"/></svg>';
const ICON_CHECK =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';

type Pickable = HTMLSelectElement | HTMLInputElement;

interface SheetHandle {
  body: HTMLElement;
  close: () => void;
}

let activeSheet: SheetHandle | null = null;

function ensureStyle() {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = CSS;
  document.head.appendChild(style);
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined) node.textContent = text;
  return node;
}

const pad = (n: number) => String(n).padStart(2, '0');
const toDateStr = (y: number, m: number, d: number) => `${y}-${pad(m + 1)}-${pad(d)}`;
function parseDate(value: string) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  return m ? { y: Number(m[1]), m: Number(m[2]) - 1, d: Number(m[3]) } : null;
}

/** Cari teks label untuk judul sheet. */
function labelFor(target: HTMLElement, fallback: string): string {
  const clean = (text: string) => text.replace(/\s+/g, ' ').replace(/[:*]\s*$/, '').trim();
  const aria = target.getAttribute('aria-label');
  if (aria) return clean(aria);

  if (target.id && window.CSS?.escape) {
    const byFor = document.querySelector(`label[for="${window.CSS.escape(target.id)}"]`);
    if (byFor?.textContent && clean(byFor.textContent)) return clean(byFor.textContent);
  }
  const wrapping = target.closest('label');
  if (wrapping) {
    const copy = wrapping.cloneNode(true) as HTMLElement;
    copy.querySelectorAll('input,select,textarea').forEach((node) => node.remove());
    if (clean(copy.textContent || '')) return clean(copy.textContent || '');
  }
  let prev = target.previousElementSibling;
  while (prev) {
    if (prev.tagName === 'LABEL' && prev.textContent && clean(prev.textContent)) return clean(prev.textContent);
    prev = prev.previousElementSibling;
  }
  const near = target.parentElement?.querySelector('label');
  if (near?.textContent && clean(near.textContent)) return clean(near.textContent);
  return fallback;
}

/** Ubah nilai elemen asli dengan cara yang dikenali React, lalu picu event-nya. */
function setNativeValue(target: Pickable, value: string) {
  const proto = target instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
  if (setter) setter.call(target, value);
  else target.value = value;
  target.dispatchEvent(new Event('input', { bubbles: true }));
  target.dispatchEvent(new Event('change', { bubbles: true }));
}

function openSheet(title: string): SheetHandle {
  ensureStyle();

  const backdrop = el('div', 'pt-sheet-backdrop');
  const sheet = el('div', 'pt-sheet');
  sheet.setAttribute('role', 'dialog');
  sheet.setAttribute('aria-modal', 'true');
  sheet.setAttribute('aria-label', title);

  const head = el('div', 'pt-sheet-head');
  const heading = el('h3', 'pt-sheet-title', title);
  const closeBtn = el('button', 'pt-sheet-x');
  closeBtn.type = 'button';
  closeBtn.setAttribute('aria-label', 'Tutup');
  closeBtn.innerHTML = ICON_X; // konstanta internal
  head.append(heading, closeBtn);

  const body = el('div', 'pt-sheet-body');
  sheet.append(el('div', 'pt-sheet-grab'), head, body);
  backdrop.appendChild(sheet);

  let closed = false;
  const handle: SheetHandle = {
    body,
    close: () => {
      if (closed) return;
      closed = true;
      window.removeEventListener('pettalopo:back', onBack);
      document.removeEventListener('keydown', onKey, true);
      backdrop.classList.remove('pt-show');
      window.setTimeout(() => backdrop.remove(), ANIM_MS);
      if (activeSheet === handle) activeSheet = null;
    },
  };
  // Tombol back Android menutup sheet dulu, bukan keluar halaman.
  const onBack = (event: Event) => {
    event.preventDefault();
    handle.close();
  };
  const onKey = (event: KeyboardEvent) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      handle.close();
    }
  };

  closeBtn.addEventListener('click', handle.close);
  backdrop.addEventListener('click', (event) => {
    if (event.target === backdrop) handle.close();
  });
  window.addEventListener('pettalopo:back', onBack);
  document.addEventListener('keydown', onKey, true);

  document.body.appendChild(backdrop);
  requestAnimationFrame(() => backdrop.classList.add('pt-show'));
  activeSheet = handle;
  return handle;
}

function openSelectSheet(select: HTMLSelectElement) {
  if (activeSheet) return;
  const sheet = openSheet(labelFor(select, 'Pilih'));
  const options = Array.from(select.options).filter((option) => !option.hidden);

  let search: HTMLInputElement | null = null;
  if (options.length > SEARCH_THRESHOLD) {
    search = el('input', 'pt-sheet-search');
    search.type = 'text';
    search.placeholder = 'Cari...';
    search.autocomplete = 'off';
    search.setAttribute('data-native', '');
    sheet.body.appendChild(search);
  }

  const list = el('div', 'pt-sheet-list');
  sheet.body.appendChild(list);

  const render = (query: string) => {
    list.replaceChildren();
    const q = query.trim().toLocaleLowerCase();
    let shown = 0;
    options.forEach((option) => {
      const text = (option.textContent || '').trim();
      if (q && !text.toLocaleLowerCase().includes(q)) return;
      shown += 1;
      const row = el('button', 'pt-opt');
      row.type = 'button';
      row.disabled = option.disabled;
      if (option.value === '') row.classList.add('pt-muted');
      const selected = option.value === select.value;
      if (selected) row.classList.add('pt-selected');
      row.append(el('span', '', text));
      if (selected) {
        const mark = el('span');
        mark.innerHTML = ICON_CHECK; // konstanta internal
        row.appendChild(mark);
      }
      row.addEventListener('click', () => {
        sheet.close();
        if (option.value !== select.value) setNativeValue(select, option.value);
      });
      list.appendChild(row);
    });
    if (shown === 0) list.appendChild(el('div', 'pt-empty', 'Tidak ada hasil.'));
  };

  render('');
  search?.addEventListener('input', () => render(search!.value));
  requestAnimationFrame(() => {
    list.querySelector<HTMLElement>('.pt-selected')?.scrollIntoView({ block: 'center' });
  });
}

function openDateSheet(input: HTMLInputElement) {
  if (activeSheet) return;
  const sheet = openSheet(labelFor(input, 'Pilih tanggal'));

  const now = new Date();
  const todayStr = toDateStr(now.getFullYear(), now.getMonth(), now.getDate());
  const selected = parseDate(input.value);
  let viewYear = selected?.y ?? now.getFullYear();
  let viewMonth = selected?.m ?? now.getMonth();
  const min = input.min || '';
  const max = input.max || '';
  const outOfRange = (value: string) => (min !== '' && value < min) || (max !== '' && value > max);

  const makeNav = (label: string, aria: string, delta: number) => {
    const btn = el('button', 'pt-cal-nav', label);
    btn.type = 'button';
    btn.setAttribute('aria-label', aria);
    btn.addEventListener('click', () => shift(delta));
    return btn;
  };
  const title = el('div', 'pt-cal-title');
  const bar = el('div', 'pt-cal-bar');
  bar.append(makeNav('«', 'Tahun sebelumnya', -12), makeNav('‹', 'Bulan sebelumnya', -1), title, makeNav('›', 'Bulan berikutnya', 1), makeNav('»', 'Tahun berikutnya', 12));

  const week = el('div', 'pt-cal-week');
  WEEKDAYS.forEach((name) => week.appendChild(el('span', '', name)));
  const grid = el('div', 'pt-cal-grid');

  const foot = el('div', 'pt-cal-foot');
  const todayBtn = el('button', 'pt-cal-today', 'Hari ini');
  todayBtn.type = 'button';
  todayBtn.disabled = outOfRange(todayStr);
  todayBtn.addEventListener('click', () => apply(todayStr));
  foot.appendChild(todayBtn);

  sheet.body.append(bar, week, grid, foot);

  const apply = (value: string) => {
    sheet.close();
    if (value !== input.value) setNativeValue(input, value);
  };

  function shift(deltaMonths: number) {
    const next = new Date(viewYear, viewMonth + deltaMonths, 1);
    viewYear = next.getFullYear();
    viewMonth = next.getMonth();
    render();
  }

  function render() {
    title.textContent = `${MONTHS[viewMonth]} ${viewYear}`;
    grid.replaceChildren();
    const leading = (new Date(viewYear, viewMonth, 1).getDay() + 6) % 7; // minggu mulai Senin
    for (let i = 0; i < leading; i += 1) grid.appendChild(el('span'));
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    for (let day = 1; day <= daysInMonth; day += 1) {
      const value = toDateStr(viewYear, viewMonth, day);
      const btn = el('button', 'pt-cal-day', String(day));
      btn.type = 'button';
      if (value === todayStr) btn.classList.add('pt-today');
      if (value === input.value) btn.classList.add('pt-sel');
      btn.disabled = outOfRange(value);
      btn.addEventListener('click', () => apply(value));
      grid.appendChild(btn);
    }
  }
  render();
}

function pickTarget(node: EventTarget | null): Pickable | null {
  if (!(node instanceof Element)) return null;
  const select = node.closest('select');
  if (select) {
    if (select.multiple || select.size > 1 || select.disabled || select.hasAttribute('data-native')) return null;
    return select;
  }
  const input = node.closest('input');
  if (input && input.type === 'date') {
    if (input.disabled || input.readOnly || input.hasAttribute('data-native')) return null;
    return input;
  }
  return null;
}

function openFor(target: Pickable) {
  if (target instanceof HTMLSelectElement) openSelectSheet(target);
  else openDateSheet(target);
}

export function installNativeControls() {
  if (typeof document === 'undefined') return;
  const flag = window as unknown as { __ptControlsInstalled?: boolean };
  if (flag.__ptControlsInstalled) return;
  flag.__ptControlsInstalled = true;
  ensureStyle();

  // Cegah popup bawaan Android/browser terbuka...
  const block = (event: Event) => {
    if (pickTarget(event.target)) event.preventDefault();
  };
  document.addEventListener('pointerdown', block, true);
  document.addEventListener('mousedown', block, true);

  // ...lalu tampilkan sheet kustom sebagai gantinya.
  document.addEventListener(
    'click',
    (event) => {
      const target = pickTarget(event.target);
      if (!target) return;
      event.preventDefault();
      openFor(target);
    },
    true
  );

  document.addEventListener(
    'keydown',
    (event) => {
      const target = pickTarget(event.target);
      if (!target || event.altKey || event.ctrlKey || event.metaKey) return;
      const isSelect = target instanceof HTMLSelectElement;
      if (event.key === ' ' || (isSelect && event.key === 'Enter')) {
        event.preventDefault();
        openFor(target);
      }
    },
    true
  );
}

installNativeControls();
