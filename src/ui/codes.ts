import { CodeError, decode, encodeAll, encodeSet, type Decoded } from '../lib/code';
import { canShare, purgeCaptures, shareText } from '../native';
import type { AppState, Saved } from '../state';
import { t } from '../i18n';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

/** A QR code as an SVG: always dark on white, whatever the theme, because that is what scanners want. */
async function qrSvg(text: string): Promise<string> {
  const { default: qrcode } = await import('qrcode-generator');
  const qr = qrcode(0, 'M');
  qr.addData(text);
  qr.make();
  const n = qr.getModuleCount();
  let d = '';
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) if (qr.isDark(r, c)) d += `M${c + 4},${r + 4}h1v1h-1z`;
  }
  return `<svg viewBox="0 0 ${n + 8} ${n + 8}" role="img" aria-label="${t('QR code for this set of measurements')}" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#fff"/><path d="${d}" fill="#000"/></svg>`;
}

/** Find and read a QR code in a picture. Resolves with its text, or null if there is none to be found. */
export async function readQr(source: Blob): Promise<string | null> {
  const bitmap = await createImageBitmap(source);
  const scale = Math.min(1, 1400 / Math.max(bitmap.width, bitmap.height));
  const w = Math.round(bitmap.width * scale);
  const h = Math.round(bitmap.height * scale);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();
  const { default: jsQR } = await import('jsqr');
  return jsQR(ctx.getImageData(0, 0, w, h).data, w, h)?.data ?? null;
}

async function copy(text: string, field: HTMLTextAreaElement): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Some places a page runs do not allow the clipboard: select it, so it can be copied by hand.
    field.focus();
    field.select();
    try {
      return document.execCommand('copy');
    } catch {
      return false;
    }
  }
}

function showCode(o: { title: string; help: string; text: string; qr: boolean }): void {
  const box = $('code-out');
  const field = $<HTMLTextAreaElement>('code-out-text');
  const qr = $('code-out-qr');
  const msg = $('code-out-msg');
  $('code-out-title').textContent = o.title;
  $('code-out-help').textContent = o.help;
  field.value = o.text;
  msg.textContent = '';
  qr.hidden = true;
  qr.innerHTML = '';
  if (o.qr) {
    void qrSvg(o.text).then((svg) => {
      qr.innerHTML = svg;
      qr.hidden = false;
    });
  }
  const share = $<HTMLButtonElement>('code-out-share');
  share.hidden = !canShare();
  share.onclick = async () => {
    if (!(await shareText(o.text))) msg.textContent = t('The share sheet did not open. Copy the code instead.');
  };
  $('code-out-copy').onclick = async () => {
    msg.textContent = (await copy(o.text, field)) ? t('Copied.') : t('Select the code above and copy it.');
  };
  $('code-out-close').onclick = () => {
    box.hidden = true;
    field.value = '';
    qr.innerHTML = '';
  };
  box.hidden = false;
}

/** Show some text to be copied by hand, where the page is not allowed to hand over a file. */
export function showText(title: string, help: string, text: string): void {
  showCode({ title, help, text, qr: false });
}

/** Show one saved set as a code and a QR code, to be read by the app on another phone. */
export function shareSaved(e: Saved): void {
  showCode({
    title: t`Share “${e.name}”`,
    help: t('On the other phone, open Calibre, go to Saved, choose “Add from a code”, and scan this or paste the text. It holds these measurements and their name, nothing else.'),
    text: encodeSet(e),
    qr: true,
  });
}

/** Show everything in the app as one code, for moving to another phone or keeping somewhere safe. */
export function backupAll(state: AppState): void {
  showCode({
    title: t('Backup code'),
    help: t('This one line holds everything in the app: your numbers, your saved sets and your settings. It does not hold your PIN. Anyone who has it can read your measurements, so keep it somewhere private.'),
    text: encodeAll(state),
    qr: false,
  });
}

/**
 * Take a code in: pasted, or read from a picture of the QR code on another
 * phone. A single set is added straight away. A backup replaces everything,
 * so it asks first.
 */
export function openCodeIn(o: { onSet: (saved: Saved) => void; onAll: (state: AppState) => void }): void {
  const box = $('code-in');
  const field = $<HTMLTextAreaElement>('code-in-text');
  const msg = $('code-in-msg');
  const ok = $<HTMLButtonElement>('code-in-ok');
  const scan = $<HTMLInputElement>('code-in-scan');
  let pending: Decoded | null = null;

  const close = () => {
    box.hidden = true;
    field.value = '';
    scan.value = '';
    ok.onclick = $('code-in-cancel').onclick = scan.onchange = field.oninput = null;
  };
  const reset = () => {
    pending = null;
    ok.textContent = t('Add');
    msg.textContent = '';
  };
  const go = () => {
    if (pending?.kind === 'all') {
      o.onAll(pending.state);
      close();
      return;
    }
    let d: Decoded;
    try {
      d = decode(field.value);
    } catch (e) {
      msg.textContent = e instanceof CodeError ? e.message : t('The code could not be read. Copy all of it and try again.');
      return;
    }
    if (d.kind === 'set') {
      o.onSet(d.saved);
      close();
      return;
    }
    // A backup: say what it would do, and wait for a second press.
    pending = d;
    const n = d.state.saved.length;
    msg.textContent =
      n === 1
        ? t('This is a backup with 1 saved set. Restoring it replaces everything in the app on this phone, except your PIN.')
        : t`This is a backup with ${n} saved sets. Restoring it replaces everything in the app on this phone, except your PIN.`;
    ok.textContent = t('Replace everything');
  };

  field.oninput = reset;
  ok.onclick = go;
  $('code-in-cancel').onclick = close;
  scan.onchange = async () => {
    const file = scan.files?.[0];
    if (!file) return;
    reset();
    msg.textContent = t('Looking for a code in the picture…');
    try {
      const copyOf = new Blob([await file.arrayBuffer()], { type: file.type || 'image/jpeg' });
      void purgeCaptures();
      const text = await readQr(copyOf);
      if (!text) {
        msg.textContent = t('No code was found in that picture. Fill the frame with the square code, hold steady, and try again.');
        return;
      }
      field.value = text;
      msg.textContent = '';
      go();
    } catch {
      msg.textContent = t('That picture could not be read.');
    } finally {
      scan.value = '';
    }
  };

  reset();
  field.value = '';
  box.hidden = false;
}
