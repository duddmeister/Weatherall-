import { comma, t } from '../i18n';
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

/** Tick numbers take the decimal mark of the language in use. */
const local = (v: string): string => (comma ? v.replace('.', ',') : v);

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
  for (let tk = first; tk <= fromCm(hi, d.unit) + 1e-9; tk += step) {
    const tx = x(toCm(tk, d.unit));
    if (tx < M.left + 8 || tx > W - M.right - 8) continue;
    ticks += `<line class="c-tick" x1="${f(tx)}" x2="${f(tx)}" y1="${Y0}" y2="${Y0 + 4}"/>`;
    ticks += `<text class="c-num" x="${f(tx)}" y="${Y0 + 17}" text-anchor="middle">${step < 1 ? local(tk.toFixed(2).replace(/0$/, '')) : tk}</text>`;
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
      aria-label="${t`${d.name}: ${len(d.value, d.unit)} is at the ${percentileLabel(pct)} percentile. The reference average is ${len(d.mean, d.unit)}.`}">
      <path class="c-area" d="${area}"/>
      <line class="c-axis" x1="${M.left}" x2="${W - M.right}" y1="${Y0}" y2="${Y0}"/>
      ${ticks}
      <line class="c-mean" x1="${f(mx)}" x2="${f(mx)}" y1="${Y0}" y2="${M.top - 16}"/>
      <path class="c-curve" d="${curve}"/>
      <text class="c-label" x="${f(avgX)}" y="${M.top - 8}" text-anchor="${avgAnchor}">${t`average ${num(d.mean, d.unit)}`}</text>
      <line class="c-stem" x1="${f(vx)}" x2="${f(vx)}" y1="${Y0}" y2="${f(vy)}"/>
      <circle class="c-dot" cx="${f(vx)}" cy="${f(vy)}" r="5.5"/>
      <text class="c-label c-you" x="${f(youX)}" y="${f(youY)}" text-anchor="${youAnchor}">${t`you ${num(d.value, d.unit)}`}</text>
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
    tip.textContent = t`${len(v, d.unit)} · ${percentileLabel(percentile(v, d.mean, d.sd))} percentile`;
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

export interface Widths {
  mine: number;
  theirs: number;
  /** What the second marker is, in a word or two. */
  theirsName: string;
  /** Two measured ranges of width, low to high: at rest, and filled. */
  rest: [number, number];
  filled: [number, number];
  unit: Unit;
}

/**
 * A strip showing how wide something is against two measured ranges: where
 * the two markers sit relative to the shaded bands is the whole message.
 */
export function renderWidths(host: HTMLElement, d: Widths): void {
  const w = 340;
  const h = 122;
  const left = 12;
  const right = 12;
  const axis = 96;
  const hi = Math.max(7, d.mine + 1, d.theirs + 1, d.filled[1] + 0.7);
  const x = (v: number) => left + (Math.min(v, hi) / hi) * (w - left - right);
  const f = (n: number) => n.toFixed(1);
  const span = (r: [number, number]) => `${num(r[0], d.unit)}–${num(r[1], d.unit)}`;

  const total = fromCm(hi, d.unit);
  const step = [0.25, 0.5, 1, 2].find((s) => total / s <= 8) ?? 2;
  let ticks = '';
  for (let tk = 0; tk <= total + 1e-9; tk += step) {
    const tx = x(toCm(tk, d.unit));
    ticks += `<line class="c-tick" x1="${f(tx)}" x2="${f(tx)}" y1="${axis}" y2="${axis + 4}"/>`;
    ticks += `<text class="c-num" x="${f(tx)}" y="${axis + 17}" text-anchor="middle">${step < 1 ? local(tk.toFixed(2).replace(/0$/, '').replace(/\.0$/, '')) : tk}</text>`;
  }
  const band = (r: [number, number], name: string) => `
      <rect class="c-band" x="${f(x(r[0]))}" y="26" width="${f(x(r[1]) - x(r[0]))}" height="${axis - 26}" rx="3"/>
      <text class="c-label" x="${f((x(r[0]) + x(r[1])) / 2)}" y="18" text-anchor="middle">${name} ${span(r)}</text>`;
  // The two names go on opposite sides of their markers when the values are close, so they never meet.
  const mineRight = d.mine >= d.theirs;
  const name = (v: number, y: number, text: string, cls: string, toRight: boolean) => {
    const px = x(v);
    const flip = toRight ? px > w - 110 : px > 110;
    const start = toRight ? !flip : flip ? false : true;
    return `<text class="c-label ${cls}" x="${f(start ? px + 10 : px - 10)}" y="${y + 4}" text-anchor="${start ? 'start' : 'end'}">${text}</text>`;
  };

  host.innerHTML = `
    <svg viewBox="0 0 ${w} ${h}" role="img"
      aria-label="${t`Width: you are ${len(d.mine, d.unit)} across and ${d.theirsName} is ${len(d.theirs, d.unit)}. The vagina measured ${span(d.rest)} ${d.unit} across at rest and ${span(d.filled)} ${d.unit} when filled.`}">
      ${band(d.rest, t('at rest'))}
      ${band(d.filled, t('filled'))}
      <line class="c-axis" x1="${left}" x2="${w - right}" y1="${axis}" y2="${axis}"/>
      ${ticks}
      <text class="c-num" x="${w - right}" y="${axis - 6}" text-anchor="end">${t`${d.unit} across`}</text>
      <line class="c-stem" x1="${f(x(d.mine))}" x2="${f(x(d.mine))}" y1="${axis}" y2="50"/>
      <circle class="c-dot" cx="${f(x(d.mine))}" cy="50" r="5.5"/>
      ${name(d.mine, 50, t`you ${num(d.mine, d.unit)}`, 'c-you', mineRight)}
      <line class="c-stem c-stem-ref" x1="${f(x(d.theirs))}" x2="${f(x(d.theirs))}" y1="${axis}" y2="74"/>
      <circle class="c-probe" cx="${f(x(d.theirs))}" cy="74" r="5"/>
      ${name(d.theirs, 74, `${d.theirsName} ${num(d.theirs, d.unit)}`, '', !mineRight)}
      <g class="c-hover" hidden><line class="c-cross" y1="22" y2="${axis}"/></g>
      <rect class="c-hit" x="0" y="0" width="${w}" height="${h}"/>
    </svg>
    <div class="c-tip" hidden></div>`;

  const svg = host.querySelector('svg')!;
  const hover = host.querySelector<SVGGElement>('.c-hover')!;
  const cross = host.querySelector<SVGLineElement>('.c-cross')!;
  const tip = host.querySelector<HTMLElement>('.c-tip')!;
  const within = (v: number, r: [number, number]) => v >= r[0] && v <= r[1];
  const show = (e: PointerEvent) => {
    const r = svg.getBoundingClientRect();
    const px = Math.min(w - right, Math.max(left, ((e.clientX - r.left) / r.width) * w));
    const v = ((px - left) / (w - left - right)) * hi;
    cross.setAttribute('x1', f(px));
    cross.setAttribute('x2', f(px));
    hover.removeAttribute('hidden');
    tip.hidden = false;
    const where = within(v, d.rest)
      ? t('as it rests')
      : within(v, d.filled)
        ? t('as measured filled')
        : v < d.rest[0]
          ? t('narrower than it rests')
          : v < d.filled[0]
            ? t('between rest and filled')
            : t('wider than the casts');
    tip.textContent = `${t`${len(v, d.unit)} across`} · ${where}`;
    const at = (px / w) * r.width;
    tip.style.left = `${Math.min(r.width - 8, Math.max(8, at))}px`;
    tip.dataset.side = at > r.width / 2 ? 'left' : 'right';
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
