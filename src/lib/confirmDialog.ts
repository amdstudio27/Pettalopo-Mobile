/**
 * Pengganti `window.confirm()` bergaya aplikasi Pettalopo.
 *
 * Pemakaian (di dalam fungsi async):
 *   const ok = await confirmDialog({
 *     title: 'Hapus presensi?',
 *     message: 'Data akan dihapus permanen.',
 *     confirmText: 'Hapus',
 *     destructive: true,
 *   });
 *   if (!ok) return;
 *
 * Mengembalikan Promise<boolean>: true bila pengguna menekan tombol konfirmasi,
 * false bila menekan Batal, menekan area gelap, Escape, atau tombol back Android.
 */

export interface ConfirmOptions {
  title?: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  /** Tombol konfirmasi berwarna merah tegas (untuk aksi yang tidak bisa dibatalkan). */
  destructive?: boolean;
}

const STYLE_ID = 'pettalopo-confirm-style';
const ANIM_MS = 200;

const CSS = `
.pt-cf-backdrop{
  position:fixed;inset:0;z-index:2147483000;
  display:flex;align-items:center;justify-content:center;
  padding:calc(24px + env(safe-area-inset-top,0px)) 24px calc(24px + env(safe-area-inset-bottom,0px));
  background:rgba(15,23,42,.5);
  -webkit-backdrop-filter:blur(2px);backdrop-filter:blur(2px);
  opacity:0;transition:opacity ${ANIM_MS}ms ease;
}
.pt-cf-backdrop.pt-show{opacity:1}
.pt-cf{
  width:100%;max-width:340px;box-sizing:border-box;
  background:#fff;color:#1e293b;border-radius:24px;
  padding:28px 20px 20px;text-align:center;
  font-family:'Plus Jakarta Sans',system-ui,-apple-system,sans-serif;
  box-shadow:0 20px 50px rgba(0,0,0,.25);
  transform:translateY(14px) scale(.96);
  transition:transform ${ANIM_MS}ms cubic-bezier(.2,.9,.3,1.2);
}
.pt-cf-backdrop.pt-show .pt-cf{transform:none}
.pt-cf-icon{
  width:56px;height:56px;margin:0 auto 14px;border-radius:50%;
  display:flex;align-items:center;justify-content:center;
  background:#fee2e2;color:#e51c24;
}
.pt-cf-icon svg{width:28px;height:28px}
.pt-cf-title{margin:0 0 6px;font-size:18px;font-weight:800;color:#0f172a}
.pt-cf-text{
  margin:0 0 22px;font-size:14.5px;line-height:1.55;color:#475569;
  white-space:pre-line;overflow-wrap:anywhere;
}
.pt-cf-actions{display:flex;gap:10px}
.pt-cf-btn{
  flex:1;padding:13px 10px;border-radius:14px;cursor:pointer;
  font:inherit;font-weight:700;font-size:15px;
  -webkit-tap-highlight-color:transparent;transition:transform .1s ease,background .15s ease;
}
.pt-cf-btn:active{transform:scale(.97)}
.pt-cf-cancel{border:1.5px solid #e2e8f0;background:#fff;color:#475569}
.pt-cf-cancel:active{background:#f1f5f9}
.pt-cf-ok{border:0;background:#e51c24;color:#fff}
.pt-cf-ok:active{background:#b91c1c}
.pt-cf-ok.pt-cf-danger{background:#c81e28}
`;

const ICON_WARN =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4"/><path d="M12 17h.01"/></svg>';

function ensureStyle() {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = CSS;
  document.head.appendChild(style);
}

export function confirmDialog(input: ConfirmOptions | string): Promise<boolean> {
  const options: ConfirmOptions = typeof input === 'string' ? { message: input } : input;

  return new Promise<boolean>((resolve) => {
    ensureStyle();

    const backdrop = document.createElement('div');
    backdrop.className = 'pt-cf-backdrop';

    const box = document.createElement('div');
    box.className = 'pt-cf';
    box.setAttribute('role', 'alertdialog');
    box.setAttribute('aria-modal', 'true');

    const icon = document.createElement('div');
    icon.className = 'pt-cf-icon';
    icon.innerHTML = ICON_WARN; // konstanta internal, aman

    const title = document.createElement('h3');
    title.className = 'pt-cf-title';
    title.textContent = options.title || 'Konfirmasi';

    const text = document.createElement('p');
    text.className = 'pt-cf-text';
    text.textContent = options.message; // textContent: aman dari injeksi HTML

    const actions = document.createElement('div');
    actions.className = 'pt-cf-actions';

    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.className = 'pt-cf-btn pt-cf-cancel';
    cancelBtn.textContent = options.cancelText || 'Batal';

    const okBtn = document.createElement('button');
    okBtn.type = 'button';
    okBtn.className = 'pt-cf-btn pt-cf-ok' + (options.destructive ? ' pt-cf-danger' : '');
    okBtn.textContent = options.confirmText || 'Ya';

    actions.append(cancelBtn, okBtn);
    box.append(icon, title, text, actions);
    backdrop.appendChild(box);

    let settled = false;
    const finish = (result: boolean) => {
      if (settled) return;
      settled = true;
      window.removeEventListener('pettalopo:back', onBack);
      document.removeEventListener('keydown', onKey, true);
      backdrop.classList.remove('pt-show');
      window.setTimeout(() => {
        backdrop.remove();
        resolve(result);
      }, ANIM_MS);
    };
    // Tombol back Android = Batal (bukan keluar halaman).
    const onBack = (event: Event) => {
      event.preventDefault();
      finish(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        finish(false);
      }
    };

    cancelBtn.addEventListener('click', () => finish(false));
    okBtn.addEventListener('click', () => finish(true));
    backdrop.addEventListener('click', (event) => {
      if (event.target === backdrop) finish(false);
    });
    window.addEventListener('pettalopo:back', onBack);
    document.addEventListener('keydown', onKey, true);

    document.body.appendChild(backdrop);
    requestAnimationFrame(() => {
      backdrop.classList.add('pt-show');
      // Fokus awal di Batal supaya tidak sengaja menghapus.
      cancelBtn.focus({ preventScroll: true });
    });
  });
}
