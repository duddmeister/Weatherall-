import { cardTooSmall, measurePhoto, type Point, type Span } from '../lib/photo';
import { len, type Unit } from '../lib/units';
import { purgeCaptures } from '../native';
import { ART } from './art';
import { t } from '../i18n';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

type Key = 'c0' | 'c1' | 'l0' | 'l1' | 'w0' | 'w1';
const KEYS: Key[] = ['c0', 'c1', 'l0', 'l1', 'w0', 'w1'];
const NAMES: Record<Key, string> = {
  c0: t('One end of the card'),
  c1: t('Other end of the card'),
  l0: t('Base, at the body'),
  l1: t('Tip'),
  w0: t('One side, at the middle'),
  w1: t('Other side, at the middle'),
};
/** Where the six points start, as shares of the picture. */
const START: Record<Key, [number, number]> = {
  c0: [0.22, 0.2],
  c1: [0.62, 0.2],
  l0: [0.18, 0.58],
  l1: [0.82, 0.58],
  w0: [0.5, 0.46],
  w1: [0.5, 0.7],
};
const ZOOM = 3;

export interface PhotoResult {
  length: number;
  /** Present when the person asked for the girth as well. */
  girth?: number;
}

/**
 * Measure from a photograph: the person marks the ends of a bank card, then
 * the ends of the length and of the width, and the card gives the scale.
 * The photo is held in memory only, and is dropped when the sheet closes.
 */
export function openPhotoMeasure(unit: Unit, onUse: (r: PhotoResult) => void): void {
  const box = $('photo');
  const intro = $('photo-intro');
  const work = $('photo-work');
  const stage = $('photo-stage');
  const img = $<HTMLImageElement>('photo-img');
  const lines = $('photo-lines');
  const loupe = $<HTMLCanvasElement>('photo-loupe');
  const take = $<HTMLInputElement>('photo-take');
  const pick = $<HTMLInputElement>('photo-pick');
  const at: Record<Key, [number, number]> = structuredClone(START);
  let url = '';

  $('photo-art').innerHTML = ART.photo;

  const point = (k: Key): Point => ({ x: at[k][0] * img.naturalWidth, y: at[k][1] * img.naturalHeight });
  const span = (a: Key, b: Key): Span => [point(a), point(b)];

  const draw = () => {
    for (const k of KEYS) {
      const h = stage.querySelector<HTMLElement>(`[data-k="${k}"]`)!;
      h.style.left = `${at[k][0] * 100}%`;
      h.style.top = `${at[k][1] * 100}%`;
    }
    // Each name sits a different way along its line, so that crossing lines do not stack their names.
    const line = (a: Key, b: Key, cls: string, name: string, along = 0.5) => {
      const mx = (at[a][0] + (at[b][0] - at[a][0]) * along) * 100;
      const my = (at[a][1] + (at[b][1] - at[a][1]) * along) * 100;
      return (
        `<line class="${cls}" x1="${at[a][0] * 100}%" y1="${at[a][1] * 100}%" x2="${at[b][0] * 100}%" y2="${at[b][1] * 100}%"/>` +
        `<text class="ph-name" x="${mx}%" y="${my}%" dy="-8" text-anchor="middle">${name}</text>`
      );
    };
    lines.innerHTML = line('c0', 'c1', 'ph-card', t('card')) + line('l0', 'l1', 'ph-len', t('length'), 0.2) + line('w0', 'w1', 'ph-wid', t('width'));

    const m = measurePhoto(span('c0', 'c1'), span('l0', 'l1'), span('w0', 'w1'));
    const small = cardTooSmall(span('c0', 'c1'), img.naturalWidth);
    $('photo-out').innerHTML = `
      <div><dt>${t('Length')}</dt><dd>${len(m.length, unit)}</dd></div>
      <div><dt>${t('Width')}</dt><dd>${len(m.width, unit)}<small> ${t`girth about ${len(m.girth, unit)}`}</small></dd></div>`;
    $('photo-note').textContent = small
      ? t('The card line is very short. Put its two ends on the two ends of the card’s long edge, or take the photo closer.')
      : t('Good to a few millimetres when the photo is taken square-on. The girth is rougher: it treats the shaft as round, and a tape does better.');
    $<HTMLButtonElement>('photo-use-len').disabled = $<HTMLButtonElement>('photo-use-both').disabled = small;
  };

  /** A magnified patch of the picture round the point being moved, so the finger does not hide it. */
  const magnify = (k: Key) => {
    const ctx = loupe.getContext('2d');
    if (!ctx) return;
    const size = loupe.width;
    const shown = stage.getBoundingClientRect();
    // How many of the photo's own pixels fall under the patch at this zoom.
    const src = (size / ZOOM) * (img.naturalWidth / shown.width);
    const p = point(k);
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, size, size);
    ctx.drawImage(img, p.x - src / 2, p.y - src / 2, src, src, 0, 0, size, size);
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(size / 2, size / 2 - 14);
    ctx.lineTo(size / 2, size / 2 + 14);
    ctx.moveTo(size / 2 - 14, size / 2);
    ctx.lineTo(size / 2 + 14, size / 2);
    ctx.stroke();
    ctx.strokeStyle = '#111';
    ctx.lineWidth = 1;
    ctx.stroke();
    // Keep it in the corner away from the finger.
    loupe.dataset.side = at[k][0] < 0.5 ? 'right' : 'left';
    loupe.hidden = false;
  };

  const move = (k: Key, clientX: number, clientY: number) => {
    const r = stage.getBoundingClientRect();
    at[k] = [Math.min(1, Math.max(0, (clientX - r.left) / r.width)), Math.min(1, Math.max(0, (clientY - r.top) / r.height))];
    draw();
    magnify(k);
  };

  stage.querySelectorAll('.ph-h').forEach((n) => n.remove());
  for (const k of KEYS) {
    const h = document.createElement('button');
    h.type = 'button';
    h.className = `ph-h ph-h-${k[0]}`;
    h.dataset.k = k;
    h.setAttribute('aria-label', NAMES[k]);
    h.addEventListener('pointerdown', (e) => {
      h.setPointerCapture(e.pointerId);
      magnify(k);
      e.preventDefault();
    });
    h.addEventListener('pointermove', (e) => {
      if (h.hasPointerCapture(e.pointerId)) move(k, e.clientX, e.clientY);
    });
    const done = () => (loupe.hidden = true);
    h.addEventListener('pointerup', done);
    h.addEventListener('pointercancel', done);
    h.addEventListener('blur', done);
    // Arrow keys move a point one screen pixel at a time.
    h.addEventListener('keydown', (e) => {
      const step: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
      const d = step[e.key];
      if (!d) return;
      e.preventDefault();
      const r = stage.getBoundingClientRect();
      move(k, r.left + at[k][0] * r.width + d[0], r.top + at[k][1] * r.height + d[1]);
    });
    stage.append(h);
  }

  const drop = () => {
    if (url) URL.revokeObjectURL(url);
    url = '';
    img.removeAttribute('src');
    take.value = pick.value = '';
    loupe.hidden = true;
  };
  const load = async (file: File | undefined) => {
    if (!file) return;
    drop();
    // Copy it into memory, so nothing on disk is needed again, then clear away what the camera left behind.
    const copy = new Blob([await file.arrayBuffer()], { type: file.type || 'image/jpeg' });
    void purgeCaptures();
    url = URL.createObjectURL(copy);
    img.onload = () => {
      intro.hidden = true;
      work.hidden = false;
      // As wide as the sheet, but no taller than the screen can show with the buttons under it.
      const tallest = window.innerHeight * 0.52;
      stage.style.width = `${Math.min(work.clientWidth, tallest * (img.naturalWidth / img.naturalHeight))}px`;
      Object.assign(at, structuredClone(START));
      draw();
    };
    img.onerror = () => {
      $('photo-msg').textContent = t('That file could not be opened as a picture.');
    };
    img.src = url;
  };
  const close = () => {
    drop();
    box.hidden = true;
    take.onchange = pick.onchange = null;
    for (const id of ['photo-cancel', 'photo-close', 'photo-again', 'photo-use-len', 'photo-use-both']) $(id).onclick = null;
  };
  const use = (both: boolean) => {
    const m = measurePhoto(span('c0', 'c1'), span('l0', 'l1'), span('w0', 'w1'));
    onUse(both ? { length: m.length, girth: m.girth } : { length: m.length });
    close();
  };

  take.onchange = () => void load(take.files?.[0]);
  pick.onchange = () => void load(pick.files?.[0]);
  $('photo-cancel').onclick = close;
  $('photo-close').onclick = close;
  $('photo-again').onclick = () => {
    drop();
    work.hidden = true;
    intro.hidden = false;
  };
  $('photo-use-len').onclick = () => use(false);
  $('photo-use-both').onclick = () => use(true);

  $('photo-msg').textContent = '';
  intro.hidden = false;
  work.hidden = true;
  box.hidden = false;
}
