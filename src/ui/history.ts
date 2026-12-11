import { lang, t } from '../i18n';
import { fromCm, num, type Unit } from '../lib/units';

export interface Track {
  /** What is being tracked: "Length", "Girth". */
  label: string;
  /** Which of the two series colours it takes. */
  slot: 1 | 2;
  /** Values in cm, one per saved date. */
  values: number[];
}

const W = 340;
const H = 176;
const M = { left: 34, right: 44, top: 12, bottom: 26 };

const day = (at: number) => new Date(at).toLocaleDateString(lang, { day: 'numeric', month: 'short' });

/** Tick values on round numbers that cover a range in a handful of steps. */
function ticks(lo: number, hi: number): number[] {
  const span = hi - lo || 1;
  const step = [0.1, 0.2, 0.5, 1, 2, 5, 10, 20].find((s) => span / s <= 4) ?? 50;
  const out: number[] = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) out.push(Math.round(v * 100) / 100);
  return out;
}

/**
 * Saved measurements over time: one line per measure on a shared axis (both
 * are lengths in the same unit), the latest value named at the end of each
 * line, and a readout for any date under the pointer.
 */
export function renderHistory(host: HTMLElement, times: number[], tracks: Track[], unit: Unit): void {
  const all = tracks.flatMap((tr) => tr.values.map((v) => fromCm(v, unit)));
  const pad = (Math.max(...all) - Math.min(...all)) * 0.12 || 0.5;
  const lo = Math.min(...all) - pad;
  const hi = Math.max(...all) + pad;
  const t0 = times[0];
  const t1 = times[times.length - 1];
  // Dates on a true time scale; entries all saved at once are spread evenly instead.
  const x = (i: number) =>
    M.left + (t1 > t0 ? (times[i] - t0) / (t1 - t0) : i / Math.max(1, times.length - 1)) * (W - M.left - M.right);
  const y = (cm: number) => H - M.bottom - ((fromCm(cm, unit) - lo) / (hi - lo)) * (H - M.top - M.bottom);
  const f = (n: number) => n.toFixed(1);

  const grid = ticks(lo, hi)
    .map((v) => {
      const gy = H - M.bottom - ((v - lo) / (hi - lo)) * (H - M.top - M.bottom);
      return `<line class="h-grid" x1="${M.left}" x2="${W - M.right}" y1="${f(gy)}" y2="${f(gy)}"/><text class="c-num" x="${M.left - 6}" y="${f(gy + 3.5)}" text-anchor="end">${v}</text>`;
    })
    .join('');

  const last = times.length - 1;
  // Where the two lines end close together, ease their end labels apart.
  const ends = tracks.map((tr) => y(tr.values[last]));
  if (ends.length === 2 && Math.abs(ends[0] - ends[1]) < 12) {
    const mid = (ends[0] + ends[1]) / 2;
    const up = ends[0] <= ends[1] ? 0 : 1;
    ends[up] = mid - 6;
    ends[1 - up] = mid + 6;
  }
  const lines = tracks
    .map((tr, k) => {
      const path = tr.values.map((v, i) => `${i ? 'L' : 'M'}${f(x(i))},${f(y(v))}`).join('');
      const dots = tr.values.map((v, i) => `<circle class="h-dot h-s${tr.slot}" cx="${f(x(i))}" cy="${f(y(v))}" r="4"/>`).join('');
      return `<path class="h-line h-s${tr.slot}" d="${path}"/>${dots}<text class="c-label c-you" x="${f(x(last) + 8)}" y="${f(ends[k] + 4)}">${num(tr.values[last], unit)}</text>`;
    })
    .join('');

  const dates =
    `<text class="c-num" x="${f(x(0))}" y="${H - 8}" text-anchor="start">${day(t0)}</text>` +
    (last > 0 ? `<text class="c-num" x="${f(x(last))}" y="${H - 8}" text-anchor="end">${day(t1)}</text>` : '');

  host.innerHTML = `
    <div class="h-legend">${tracks.map((tr) => `<span><i class="h-key h-s${tr.slot}"></i>${tr.label}</span>`).join('')}<span class="h-unit">${unit}</span></div>
    <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${tracks
      .map((tr) => t`${tr.label} from ${num(tr.values[0], unit)} to ${num(tr.values[last], unit)} ${unit}`)
      .join('; ')}. ${t`${times.length} saved dates.`}">
      ${grid}
      <line class="c-axis" x1="${M.left}" x2="${W - M.right}" y1="${H - M.bottom}" y2="${H - M.bottom}"/>
      ${dates}
      ${lines}
      <line class="c-cross" y1="${M.top}" y2="${H - M.bottom}" hidden/>
      <rect class="c-hit" x="0" y="0" width="${W}" height="${H}"/>
    </svg>
    <div class="c-tip" hidden></div>`;

  const svg = host.querySelector('svg')!;
  const cross = host.querySelector<SVGLineElement>('.c-cross')!;
  const tip = host.querySelector<HTMLElement>('.c-tip')!;
  const show = (e: PointerEvent) => {
    const r = svg.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    let i = 0;
    for (let k = 1; k < times.length; k++) if (Math.abs(x(k) - px) < Math.abs(x(i) - px)) i = k;
    cross.setAttribute('x1', f(x(i)));
    cross.setAttribute('x2', f(x(i)));
    cross.removeAttribute('hidden');
    tip.hidden = false;
    tip.textContent = `${day(times[i])}: ${tracks.map((tr) => `${tr.label.toLowerCase()} ${num(tr.values[i], unit)}`).join(', ')} ${unit}`;
    const left = (x(i) / W) * r.width;
    tip.style.left = `${left}px`;
    tip.dataset.side = left > r.width / 2 ? 'left' : 'right';
  };
  const hide = () => {
    cross.setAttribute('hidden', '');
    tip.hidden = true;
  };
  svg.addEventListener('pointermove', show);
  svg.addEventListener('pointerdown', show);
  svg.addEventListener('pointerleave', hide);
  svg.addEventListener('pointercancel', hide);
}
