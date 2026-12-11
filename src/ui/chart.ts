import { normalPdf, percentile, percentileLabel } from '../lib/stats';
import { fromCm, len, num, toCm, type Unit } from '../lib/units';

export interface Distribution {
  /** "Length" or "Girth". */
  name: string;
  mean: number;
  sd: number;
  value: number;
  unit: Unit;
}

const W = 340;
const H = 156;
const M = { left: 12, right: 12, top: 30, bottom: 26 };
const PLOT_H = H - M.top - M.bottom;
const Y0 = H - M.bottom;

/**
 * A bell curve modelled from a study's mean and SD, with the person's value
 * marked on it and the share of men below them shaded.
 */
export function renderDistribution(host: HTMLElement, d: Distribution): void {
  const lo = Math.min(d.mean - 3.4 * d.sd, d.value - 0.7 * d.sd);
  const hi = Math.max(d.mean + 3.4 * d.sd, d.value + 0.7 * d.sd);
  const peak = normalPdf(d.mean, d.mean, d.sd);
  const x = (v: number) => M.left + ((v - lo) / (hi - lo)) * (W - M.left - M.right);
  const y = (v: number) => Y0 - (normalPdf(v, d.mean, d.sd) / peak) * PLOT_H;
  const f = (n: number) => n.toFixed(1);

  const steps = 96;
  let curve = '';
  let area = `M${f(x(lo))},${Y0}`;
  for (let i = 0; i <= steps; i++) {
    const v = lo + ((hi - lo) * i) / steps;
    curve += `${i ? 'L' : 'M'}${f(x(v))},${f(y(v))}`;
    if (v <= d.value) area += `L${f(x(v))},${f(y(v))}`;
  }
  const shadeTo = Math.min(Math.max(d.value, lo), hi);
  area += `L${f(x(shadeTo))},${f(y(shadeTo))}L${f(x(shadeTo))},${Y0}Z`;

  // Ticks on round numbers in the unit being shown.
  const span = fromCm(hi - lo, d.unit);
  const step = [0.25, 0.5, 1, 2, 5].find((s) => span / s <= 7) ?? 5;
  const first = Math.ceil(fromCm(lo, d.unit) / step) * step;
  let ticks = '';
  for (let t = first; t <= fromCm(hi, d.unit) + 1e-9; t += step) {
    const tx = x(toCm(t, d.unit));
    if (tx < M.left + 8 || tx > W - M.right - 8) continue;
    ticks += `<line class="c-tick" x1="${f(tx)}" x2="${f(tx)}" y1="${Y0}" y2="${Y0 + 4}"/>`;
    ticks += `<text class="c-num" x="${f(tx)}" y="${Y0 + 17}" text-anchor="middle">${step < 1 ? t.toFixed(2).replace(/0$/, '') : t}</text>`;
  }

  const mx = x(d.mean);
  const vx = x(d.value);
  const vy = y(d.value);
  const right = d.value >= d.mean;
  // Each label sits on its own side, so the two never meet even when the values do.
  const youAnchor = right ? (vx > W - 92 ? 'end' : 'start') : vx < 92 ? 'start' : 'end';
  const youX = youAnchor === 'start' ? vx + 10 : vx - 10;
  const youY = Math.max(M.top + 4, vy - 7);
  const avgAnchor = right ? 'end' : 'start';
  const avgX = right ? mx - 7 : mx + 7;
  const pct = percentile(d.value, d.mean, d.sd);

  host.innerHTML = `
    <svg viewBox="0 0 ${W} ${H}" role="img"
      aria-label="${d.name}: ${len(d.value, d.unit)} is at the ${percentileLabel(pct)} percentile. The reference average is ${len(d.mean, d.unit)}.">
      <path class="c-area" d="${area}"/>
      <line class="c-axis" x1="${M.left}" x2="${W - M.right}" y1="${Y0}" y2="${Y0}"/>
      ${ticks}
      <line class="c-mean" x1="${f(mx)}" x2="${f(mx)}" y1="${Y0}" y2="${M.top - 16}"/>
      <path class="c-curve" d="${curve}"/>
      <text class="c-label" x="${f(avgX)}" y="${M.top - 8}" text-anchor="${avgAnchor}">average ${num(d.mean, d.unit)}</text>
      <line class="c-stem" x1="${f(vx)}" x2="${f(vx)}" y1="${Y0}" y2="${f(vy)}"/>
      <circle class="c-dot" cx="${f(vx)}" cy="${f(vy)}" r="5.5"/>
      <text class="c-label c-you" x="${f(youX)}" y="${f(youY)}" text-anchor="${youAnchor}">you ${num(d.value, d.unit)}</text>
      <g class="c-hover" hidden>
        <line class="c-cross" y1="${M.top - 6}" y2="${Y0}"/>
        <circle class="c-probe" r="4"/>
      </g>
      <rect class="c-hit" x="0" y="0" width="${W}" height="${H}"/>
    </svg>
    <div class="c-tip" hidden></div>`;

  const svg = host.querySelector('svg')!;
  const hover = host.querySelector<SVGGElement>('.c-hover')!;
  const cross = host.querySelector<SVGLineElement>('.c-cross')!;
  const probe = host.querySelector<SVGCircleElement>('.c-probe')!;
  const tip = host.querySelector<HTMLElement>('.c-tip')!;
  const show = (e: PointerEvent) => {
    const r = svg.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    const v = lo + ((Math.min(W - M.right, Math.max(M.left, px)) - M.left) / (W - M.left - M.right)) * (hi - lo);
    const sx = x(v);
    cross.setAttribute('x1', f(sx));
    cross.setAttribute('x2', f(sx));
    probe.setAttribute('cx', f(sx));
    probe.setAttribute('cy', f(y(v)));
    hover.removeAttribute('hidden');
    tip.hidden = false;
    tip.textContent = `${len(v, d.unit)} · ${percentileLabel(percentile(v, d.mean, d.sd))} percentile`;
    const left = (sx / W) * r.width;
    tip.style.left = `${Math.min(r.width - 8, Math.max(8, left))}px`;
    tip.dataset.side = left > r.width / 2 ? 'left' : 'right';
  };
  const hide = () => {
    hover.setAttribute('hidden', '');
    tip.hidden = true;
  };
  svg.addEventListener('pointermove', show);
  svg.addEventListener('pointerdown', show);
  svg.addEventListener('pointerleave', hide);
  svg.addEventListener('pointercancel', hide);
}
