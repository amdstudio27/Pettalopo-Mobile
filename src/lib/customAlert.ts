/**
 * Mengganti dialog bawaan browser `alert()` ("amdstudio27.github.io menyatakan")
 * dengan modal bertema Pettalopo. Semua pemanggilan `alert()` yang sudah ada
 * otomatis memakai tampilan ini, tanpa perlu mengubah kode lain.
 *
 * Catatan: modal ini TIDAK memblokir eksekusi seperti alert() asli.
 * Kalau perlu menunggu sampai pengguna menekan "Oke", gunakan `await alert(...)`
 * (window.alert versi ini mengembalikan Promise).
 */

type AlertKind = 'success' | 'error' | 'info';

interface AlertContent {
  kind: AlertKind;
  title: string;
  text: string;
}

const STYLE_ID = 'pettalopo-alert-style';
const ANIM_MS = 200;

const CSS = `
.pt-alert-backdrop{
  position:fixed;inset:0;z-index:2147483000;
  display:flex;align-items:center;justify-content:center;
  padding:calc(24px + env(safe-area-inset-top,0px)) 24px calc(24px + env(safe-area-inset-bottom,0px));
  background:rgba(15,23,42,.5);
  -webkit-backdrop-filter:blur(2px);backdrop-filter:blur(2px);
  opacity:0;transition:opacity ${ANIM_MS}ms ease;
}
.pt-alert-backdrop.pt-show{opacity:1}
.pt-alert{
  width:100%;max-width:340px;box-sizing:border-box;
  background:#fff;color:#1e293b;border-radius:24px;
  padding:28px 24px 20px;text-align:center;
  font-family:'Plus Jakarta Sans',system-ui,-apple-system,sans-serif;
  box-shadow:0 20px 50px rgba(0,0,0,.25);
  transform:translateY(14px) scale(.96);
  transition:transform ${ANIM_MS}ms cubic-bezier(.2,.9,.3,1.2);
}
.pt-alert-backdrop.pt-show .pt-alert{transform:none}
.pt-alert-icon{
  width:56px;height:56px;margin:0 auto 14px;border-radius:50%;
  display:flex;align-items:center;justify-content:center;
}
.pt-alert-icon svg{width:30px;height:30px}
.pt-alert.pt-success .pt-alert-icon{background:#dcfce7;color:#15803d}
.pt-alert.pt-error .pt-alert-icon{background:#fee2e2;color:#b91c1c}
.pt-alert.pt-info .pt-alert-icon{background:#fee2e2;color:#e51c24}
.pt-alert-title{margin:0 0 6px;font-size:18px;font-weight:800;color:#0f172a}
.pt-alert-text{
  margin:0 0 20px;font-size:14.5px;line-height:1.55;color:#475569;
  white-space:pre-line;overflow-wrap:anywhere;user-select:text;-webkit-user-select:text;
}
.pt-alert-btn{
  width:100%;padding:13px;border:0;border-radius:14px;cursor:pointer;
  background:#e51c24;color:#fff;font:inherit;font-weight:700;font-size:15px;
  -webkit-tap-highlight-color:transparent;transition:transform .1s ease,background .15s ease;
}
.pt-alert-btn:active{transform:scale(.97);background:#b91c1c}
`;

const ICONS: Record<AlertKind, string> = {
  success:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 13l4 4L19 7"/></svg>',
  error:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 8v5"/><path d="M12 17h.01"/><circle cx="12" cy="12" r="9"/></svg>',
  info:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 11v5"/><path d="M12 7.5h.01"/><circle cx="12" cy="12" r="9"/></svg>',
};

/** Ubah pesan mentah menjadi judul + teks yang ramah pengguna. */
function toFriendly(raw: string): AlertContent {
  // Error teknis dari Supabase Edge Function
  if (/edge function returned a non-2xx/i.test(raw)) {
    return {
      kind: 'error',
      title: 'Terjadi Kendala',
      text: 'Server sedang bermasalah atau permintaan belum bisa diproses. Silakan coba lagi.',
    };
  }
  // Gangguan jaringan
  if (/failed to fetch|networkerror|network request failed|load failed/i.test(raw)) {
    return {
      kind: 'error',
      title: 'Koneksi Bermasalah',
      text: 'Tidak dapat terhubung ke server. Periksa koneksi internet lalu coba lagi.',
    };
  }
  if (/\b(berhasil|sukses|success)\b/i.test(raw)) {
    return { kind: 'success', title: 'Berhasil', text: raw };
  }
  if (/\b(gagal|error|tidak dapat|tidak bisa|failed)\b/i.test(raw)) {
    return { kind: 'error', title: 'Gagal', text: raw };
  }
  return { kind: 'info', title: 'Informasi', text: raw };
}

function ensureStyle() {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = CSS;
  document.head.appendChild(style);
}

function showModal({ kind, title, text }: AlertContent): Promise<void> {
  return new Promise((resolve) => {
    ensureStyle();

    const backdrop = document.createElement('div');
    backdrop.className = 'pt-alert-backdrop';

    const box = document.createElement('div');
    box.className = `pt-alert pt-${kind}`;
    box.setAttribute('role', 'alertdialog');
    box.setAttribute('aria-modal', 'true');

    const icon = document.createElement('div');
    icon.className = 'pt-alert-icon';
    icon.innerHTML = ICONS[kind]; // konstanta internal, aman

    const h = document.createElement('h3');
    h.className = 'pt-alert-title';
    h.textContent = title;

    const p = document.createElement('p');
    p.className = 'pt-alert-text';
    p.textContent = text; // textContent: aman dari injeksi HTML

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'pt-alert-btn';
    btn.textContent = 'Oke';

    box.append(icon, h, p, btn);
    backdrop.appendChild(box);

    let closed = false;
    const close = () => {
      if (closed) return;
      closed = true;
      document.removeEventListener('keydown', onKey, true);
      backdrop.classList.remove('pt-show');
      window.setTimeout(() => {
        backdrop.remove();
        resolve();
      }, ANIM_MS);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter') {
        e.preventDefault();
        close();
      }
    };

    btn.addEventListener('click', close);
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) close();
    });
    document.addEventListener('keydown', onKey, true);

    document.body.appendChild(backdrop);
    requestAnimationFrame(() => {
      backdrop.classList.add('pt-show');
      btn.focus({ preventScroll: true });
    });
  });
}

// Antrean: kalau ada beberapa alert beruntun, ditampilkan satu per satu.
let queue: Promise<void> = Promise.resolve();

export function installCustomAlert() {
  if (typeof window === 'undefined') return;
  if ((window as unknown as { __ptAlertInstalled?: boolean }).__ptAlertInstalled) return;
  (window as unknown as { __ptAlertInstalled?: boolean }).__ptAlertInstalled = true;

  window.alert = (message?: unknown): Promise<void> => {
    const raw = message === undefined || message === null ? '' : String(message);
    // Pesan asli tetap dicatat untuk debugging.
    console.warn('[alert]', raw);
    const content = toFriendly(raw);
    queue = queue.then(() => showModal(content)).catch(() => undefined);
    return queue;
  };
}

installCustomAlert();
