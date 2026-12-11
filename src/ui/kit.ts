import { lang, t } from '../i18n';
import { ordinal, percentile, percentileLabel, Z90, zScore } from '../lib/stats';
import { CM_PER_IN, decimals, fixed, fromCm, len, num, raw, toCm, type Unit } from '../lib/units';
import { renderDistribution } from './chart';
import { renderHistory, type Track } from './history';

/** Call `onPick` with the data-v of whichever button in the group is pressed. */
export function pick(group: HTMLElement, onPick: (value: string) => void): void {
  group.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-v]');
    if (b && !b.disabled && group.contains(b)) onPick(b.dataset.v!);
  });
}

/** Show which button in the group is the current one. */
export function mark(group: HTMLElement, value: string): void {
  for (const b of group.querySelectorAll<HTMLButtonElement>('button[data-v]')) {
    b.setAttribute('aria-pressed', String(b.dataset.v === value));
  }
}

const clamp = (v: number, [lo, hi]: [number, number]) => Math.min(hi, Math.max(lo, v));

export interface TapeValue {
  value: number;
  limits: [number, number];
  unit: Unit;
  /** Where to put the small marker for the reference average, if anywhere. */
  notch?: number | null;
}

/**
 * A measurement: a big number you can type over, above a slide-rule scale you
 * can drag. Everything is held in centimetres; the unit only changes what is shown.
 */
export class TapeField {
  readonly el = document.createElement('div');
  private readonly number: HTMLInputElement;
  private readonly range: HTMLInputElement;
  private readonly ticks: SVGSVGElement;
  private readonly unitEl: HTMLElement;
  private last: TapeValue | null = null;

  constructor(o: { id: string; label: string; soft?: string; tone: 'you' | 'ref'; wide?: boolean; onInput: (cm: number) => void }) {
    this.el.className = 'field';
    this.el.innerHTML = `
      <div class="field-head">
        <label for="${o.id}-num">${o.label}${o.soft ? ` <span class="soft">${o.soft}</span>` : ''}</label>
        <div class="readout${o.wide ? ' wide' : ''}">
          <input id="${o.id}-num" type="number" inputmode="decimal" autocomplete="off" />
          <span class="unit"></span>
        </div>
      </div>
      <div class="tape" data-tone="${o.tone}">
        <svg class="tape-ticks" aria-hidden="true"></svg>
        <input id="${o.id}-range" type="range" aria-label="${o.label}" />
      </div>`;
    this.number = this.el.querySelector<HTMLInputElement>('input[type=number]')!;
    this.range = this.el.querySelector<HTMLInputElement>('input[type=range]')!;
    this.ticks = this.el.querySelector<SVGSVGElement>('svg')!;
    this.unitEl = this.el.querySelector<HTMLElement>('.unit')!;

    // The slider counts in millimetres, so one step is 0.1 cm whichever unit is shown.
    this.range.addEventListener('input', () => o.onInput(Number(this.range.value) / 10));
    this.number.addEventListener('input', () => {
      const l = this.last;
      const v = Number(this.number.value);
      if (!l || this.number.value.trim() === '' || !Number.isFinite(v)) return;
      const cm = toCm(v, l.unit);
      if (cm >= l.limits[0] && cm <= l.limits[1]) o.onInput(cm);
    });
    this.number.addEventListener('change', () => {
      const l = this.last;
      const v = Number(this.number.value);
      if (!l) return;
      if (this.number.value.trim() !== '' && Number.isFinite(v)) o.onInput(clamp(toCm(v, l.unit), l.limits));
      this.number.value = raw(this.last!.value, l.unit);
    });
    new ResizeObserver(() => this.draw()).observe(this.ticks);
  }

  update(v: TapeValue): void {
    this.last = v;
    const [lo, hi] = v.limits;
    this.range.min = String(Math.round(lo * 10));
    this.range.max = String(Math.round(hi * 10));
    this.range.step = '1';
    this.range.value = String(Math.round(v.value * 10));
    this.range.setAttribute('aria-valuetext', len(v.value, v.unit));
    this.number.min = fromCm(lo, v.unit).toFixed(decimals(v.unit));
    this.number.max = fromCm(hi, v.unit).toFixed(decimals(v.unit));
    this.number.step = v.unit === 'cm' ? '0.1' : '0.05';
    // Leave the box alone while someone is typing in it.
    if (document.activeElement !== this.number) this.number.value = raw(v.value, v.unit);
    this.unitEl.textContent = v.unit;
    this.draw();
  }

  /** Tick marks in the unit shown, as fine as the width allows, with a notch at the reference. */
  private draw(): void {
    const l = this.last;
    const w = this.ticks.clientWidth;
    if (!l || !w) return;
    const [lo, hi] = l.limits;
    const inset = 13;
    const x = (cm: number) => inset + ((cm - lo) / (hi - lo)) * (w - inset * 2);
    const perUnit = ((w - inset * 2) / (hi - lo)) * (l.unit === 'cm' ? 1 : CM_PER_IN);
    const scales: [number, number][] =
      l.unit === 'cm'
        ? [
            [1, 5],
            [2, 10],
            [5, 10],
            [10, 50],
          ]
        : [
            [0.5, 1],
            [1, 5],
            [2, 10],
          ];
    const [step, major] = scales.find(([s]) => s * perUnit >= 4.5) ?? scales[scales.length - 1];
    const labelEvery = major * perUnit >= 26 ? major : major * 2;
    const toCmValue = (v: number) => (l.unit === 'cm' ? v : v * CM_PER_IN);
    let out = '';
    const first = Math.ceil(fromCm(lo, l.unit) / step - 1e-9);
    for (let i = first; toCmValue(i * step) <= hi + 1e-9; i++) {
      const v = i * step;
      const big = Math.abs(v / major - Math.round(v / major)) < 1e-9;
      const tx = x(toCmValue(v)).toFixed(1);
      out += `<line x1="${tx}" x2="${tx}" y1="0" y2="${big ? 12 : 6}"/>`;
      if (Math.abs(v / labelEvery - Math.round(v / labelEvery)) < 1e-9) {
        out += `<text x="${tx}" y="25" text-anchor="middle">${Math.round(v * 10) / 10}</text>`;
      }
    }
    if (l.notch != null) {
      const rx = x(clamp(l.notch, l.limits));
      out += `<path class="notch" d="M${(rx - 5).toFixed(1)},0h10l-5,8z"/>`;
    }
    this.ticks.setAttribute('viewBox', `0 0 ${w} 30`);
    this.ticks.innerHTML = out;
  }
}

/** A plain slider with a name, its current value in words, and a label at each end. */
export class Slide {
  readonly el = document.createElement('div');
  private readonly range: HTMLInputElement;
  private readonly out: HTMLElement;

  constructor(
    private readonly o: {
      id: string;
      label: string;
      min: number;
      max: number;
      step: number;
      left: string;
      right: string;
      say: (v: number) => string;
      onInput: (v: number) => void;
    },
  ) {
    this.el.className = 'slide';
    this.el.innerHTML = `
      <div class="slide-head"><label for="${o.id}">${o.label}</label><output for="${o.id}"></output></div>
      <input id="${o.id}" type="range" min="${o.min}" max="${o.max}" step="${o.step}" />
      <div class="slide-ends" aria-hidden="true"><span>${o.left}</span><span>${o.right}</span></div>`;
    this.range = this.el.querySelector('input')!;
    this.out = this.el.querySelector('output')!;
    this.range.addEventListener('input', () => o.onInput(Number(this.range.value)));
  }

  update(v: number): void {
    this.range.value = String(v);
    const text = this.o.say(v);
    this.out.textContent = text;
    this.range.setAttribute('aria-valuetext', text);
  }
}

/** Points on a study's bell curve, as z-scores, offered as quick custom sizes. */
const PRESETS: [string, number][] = [
  [ordinal(5), -1.6449],
  [ordinal(25), -0.6745],
  [ordinal(75), 0.6745],
  [ordinal(95), 1.6449],
  [ordinal(99), 2.3263],
];

/** A row of buttons that set the custom size to a percentile of the chosen study. */
export function presetRow(onPick: (z: number) => void): HTMLElement {
  const el = document.createElement('div');
  el.className = 'presets';
  el.setAttribute('role', 'group');
  el.setAttribute('aria-label', 'Set the custom size to a percentile of the study');
  el.innerHTML =
    '<span>Jump to a percentile</span>' +
    PRESETS.map(([label, z]) => `<button type="button" data-v="${z}">${label}</button>`).join('');
  pick(el, (v) => onPick(Number(v)));
  return el;
}

export interface DiffRow {
  name: string;
  mine: number;
  theirs: number;
  show: (v: number) => string;
  /** The signed difference, already formatted. */
  delta: string;
  pct: string;
}

/** You against the reference, one pair of bars per measure, both drawn from zero. */
export function differenceRows(rows: DiffRow[]): string {
  return rows
    .map((r) => {
      const max = Math.max(r.mine, r.theirs, 1e-9);
      const w = (v: number) => ((Math.max(0, v) / max) * 100).toFixed(1);
      return `
      <div class="row">
        <div class="row-head">
          <span class="row-name">${r.name}</span>
          <span class="row-delta">${r.delta}<em>${r.pct}</em></span>
        </div>
        <div class="bar"><i class="fill fill-you" style="width:${w(r.mine)}%"></i><span>${r.show(r.mine)}</span></div>
        <div class="bar"><i class="fill fill-ref" style="width:${w(r.theirs)}%"></i><span>${r.show(r.theirs)}</span></div>
      </div>`;
    })
    .join('');
}

export interface PercentileBlock {
  name: string;
  /**
   * The sentence that places the value, given the share it beats ("about 91", "more than 99"):
   * "Longer than about 91 in 100 men in this sample."
   */
  line: (share: string) => string;
  value: number;
  mean: number;
  sd: number;
  /** Extra sentence for the small print, such as where a borrowed spread came from. */
  note?: string;
  estimate?: boolean;
}

/** A share of 100 as words: "about 91", or the two ends where a number would claim too much. */
export function share(p: number, whole = Math.min(99, Math.max(1, Math.round(p)))): string {
  return p > 99 ? t('more than 99') : p < 1 ? t('fewer than 1') : t`about ${whole}`;
}

/** Percentile, a plain sentence, and the bell curve, for each measure. */
export function renderPercentiles(host: HTMLElement, blocks: PercentileBlock[], unit: Unit): void {
  host.innerHTML = blocks
    .map((b, i) => {
      const p = percentile(b.value, b.mean, b.sd);
      const z = zScore(b.value, b.mean, b.sd);
      const whole = Math.min(99, Math.max(1, Math.round(p)));
      const by = fixed(Math.abs(z), 1);
      const sds = Math.abs(z) < 0.05 ? t('Right on the average.') : z > 0 ? t`${by} SD above the average.` : t`${by} SD below the average.`;
      const lo = b.mean - Z90 * b.sd;
      const hi = b.mean + Z90 * b.sd;
      const where = share(p, whole);
      return `
      <div class="pct">
        <div class="pct-head">
          <span class="pct-name">${b.name}</span>
          <span class="pct-value">${percentileLabel(p)}</span>
          <span class="pct-unit">${t('percentile')}${b.estimate ? ` <b class="tag">${t('estimate')}</b>` : ''}</span>
        </div>
        <p class="pct-line">${b.line(where)} ${sds}</p>
        <div class="chart" data-chart="${i}"></div>
        <p class="fine">${t`Bell curve modelled from the study's average and spread. Nine in ten fall between ${num(lo, unit)} and ${len(hi, unit)}.`}${b.note ? ` ${b.note}` : ''}</p>
      </div>`;
    })
    .join('');
  blocks.forEach((b, i) =>
    renderDistribution(host.querySelector<HTMLElement>(`[data-chart="${i}"]`)!, {
      name: b.name,
      mean: b.mean,
      sd: b.sd,
      value: b.value,
      unit,
    }),
  );
}

/** The card describing a study: who was measured and how, its two averages, and its caveats. */
export function studyMeta(o: {
  method: string;
  methodClass: string;
  population: string;
  figures: { label: string; value: string; n?: number }[];
  notes: (string | undefined)[];
}): string {
  const from = (n?: number) => (n ? ` ${t`from ${n.toLocaleString(lang)} people`}` : '');
  return `
    <p class="study-pop"><span class="pill pill-${o.methodClass}">${o.method}</span>${o.population}</p>
    <dl class="study-figs">
      ${o.figures.map((f) => `<div><dt>${f.label}</dt><dd>${f.value}<small>${from(f.n)}</small></dd></div>`).join('')}
    </dl>
    ${o.notes
      .filter(Boolean)
      .map((n) => `<p class="note">${n}</p>`)
      .join('')}`;
}

export interface SavedRow {
  id: string;
  name: string;
  at: number;
  /** The measurements in a few words. */
  summary: string;
}

export interface SavedHistory {
  name: string;
  times: number[];
  tracks: Track[];
}

/**
 * The card that keeps named sets of measurements: save the current ones,
 * bring a saved set back, compare against it, or delete it. Sets saved under
 * one name on different days also draw as a line over time.
 */
export class SavedCard {
  readonly el = document.createElement('section');
  private readonly list: HTMLElement;
  private readonly history: HTMLElement;
  private readonly chart: HTMLElement;
  private readonly title: HTMLElement;
  private readonly input: HTMLInputElement;
  private readonly exportButton: HTMLButtonElement;

  constructor(o: {
    id: string;
    onSave: (name: string) => void;
    onUse: (id: string) => void;
    onCompare: (id: string) => void;
    onDelete: (id: string) => void;
    onShare: (id: string) => void;
    onImport: () => void;
    onSummary: () => void;
    onExport: () => void;
  }) {
    this.el.className = 'card';
    this.el.setAttribute('aria-labelledby', `${o.id}-h`);
    this.el.innerHTML = `
      <h2 id="${o.id}-h">Saved</h2>
      <form class="save-form">
        <input id="${o.id}-name" type="text" maxlength="24" placeholder="A name, such as Me" aria-label="Name to save these numbers under" autocomplete="off" />
        <button class="btn" type="submit">Save</button>
      </form>
      <p class="fine">Kept on this device only. Save under the same name on different days to see the change over time.</p>
      <div class="saved-list"></div>
      <div class="row-btns">
        <button type="button" class="btn btn-quiet" data-import>Add from a code</button>
        <button type="button" class="btn btn-quiet" data-export>Export as a spreadsheet</button>
        <button type="button" class="btn btn-quiet" data-summary>Summary page</button>
      </div>
      <div class="history" hidden>
        <h3></h3>
        <div class="chart"></div>
      </div>`;
    this.list = this.el.querySelector('.saved-list')!;
    this.history = this.el.querySelector('.history')!;
    this.chart = this.el.querySelector('.chart')!;
    this.title = this.el.querySelector('h3')!;
    this.input = this.el.querySelector('input')!;

    this.el.querySelector('[data-import]')!.addEventListener('click', () => o.onImport());
    this.el.querySelector('[data-summary]')!.addEventListener('click', () => o.onSummary());
    this.exportButton = this.el.querySelector<HTMLButtonElement>('[data-export]')!;
    this.exportButton.addEventListener('click', () => o.onExport());
    this.el.querySelector('form')!.addEventListener('submit', (e) => {
      e.preventDefault();
      o.onSave(this.input.value.trim() || t('Me'));
    });
    this.list.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-act]');
      const id = b?.closest<HTMLElement>('[data-id]')?.dataset.id;
      if (!b || !id) return;
      if (b.dataset.act === 'use') o.onUse(id);
      else if (b.dataset.act === 'compare') o.onCompare(id);
      else if (b.dataset.act === 'share') o.onShare(id);
      else if (b.dataset.armed) o.onDelete(id);
      else {
        // Deleting takes a second press, so a slip of the finger costs nothing.
        b.dataset.armed = '1';
        b.textContent = t('Really delete?');
        setTimeout(() => {
          if (!b.isConnected) return;
          delete b.dataset.armed;
          b.textContent = t('Delete');
        }, 3500);
      }
    });
  }

  update(rows: SavedRow[], history: SavedHistory | null, unit: Unit): void {
    const date = (at: number) => new Date(at).toLocaleDateString(lang, { day: 'numeric', month: 'short', year: 'numeric' });
    this.list.innerHTML = rows
      .map(
        (r) => `
        <div class="saved-row" data-id="${r.id}">
          <div class="saved-main"><b>${escapeHtml(r.name)}</b><span>${date(r.at)}</span><span class="saved-sum">${r.summary}</span></div>
          <div class="saved-acts">
            <button type="button" data-act="use">${t('Use')}</button>
            <button type="button" data-act="compare">${t('Compare')}</button>
            <button type="button" data-act="share">${t('Share')}</button>
            <button type="button" data-act="delete">${t('Delete')}</button>
          </div>
        </div>`,
      )
      .join('');
    // There is nothing to put in a spreadsheet until something is saved.
    this.exportButton.disabled = rows.length === 0;
    this.history.hidden = !history;
    if (history) {
      this.title.textContent = t`${history.name} over time`;
      renderHistory(this.chart, history.times, history.tracks, unit);
    }
  }
}

/** Names are typed by the person and go into markup, so they are escaped. */
export function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

/** The newest saved name's entries in date order, when there are at least two of them to draw. */
export function historyOf<T extends { name: string; at: number }>(entries: T[]): T[] | null {
  if (entries.length < 2) return null;
  const newest = entries.reduce((a, b) => (b.at > a.at ? b : a));
  const same = entries.filter((e) => e.name.toLowerCase() === newest.name.toLowerCase()).sort((a, b) => a.at - b.at);
  return same.length >= 2 ? same : null;
}

export const newId = (): string => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
