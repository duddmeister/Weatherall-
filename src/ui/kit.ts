import { lang, t } from '../i18n';
import { lineup, ordinal, percentile, percentileLabel, smallerThan, Z90, zScore } from '../lib/stats';
import { decimals, fixed, fromCm, len, num, raw, toCm, type Unit } from '../lib/units';
import { renderDistribution, renderLineup } from './chart';
import { renderHistory, type Track } from './history';
import { TONES } from '../state';
import type { Match } from '../lib/like';
import type { Prop } from '../scene/props';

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

/** The skin tones as a row of round buttons, each with data-v set to its colour. */
const toneButtons = (): string =>
  TONES.map((tone, i) => `<button type="button" data-v="${tone}" style="--tone:${tone}" aria-label="${t`Tone ${i + 1} of ${TONES.length}`}"></button>`).join('');

/** A row for choosing the skin tone of one model. */
export class TonePicker {
  readonly el = document.createElement('div');
  private readonly group: HTMLElement;

  constructor(onPick: (tone: string) => void) {
    this.el.className = 'look-row';
    this.el.innerHTML = `<span>${t('Skin tone')}</span><div class="tones" role="group" aria-label="${t('Skin tone')}">${toneButtons()}</div>`;
    this.group = this.el.querySelector<HTMLElement>('.tones')!;
    pick(this.group, onPick);
  }

  update(tone: string): void {
    mark(this.group, tone);
  }
}

/** One way an everyday object can be like a measurement: as long, as thick, or holding as much. */
export interface LikeRow {
  /** "Closest in length". */
  title: string;
  match: Match<Prop> | null;
  /** The object's own size by this measure, for reading: "13.3 cm long". */
  size: (thing: Prop) => string;
  /** How far that is from the person's own: negative when the object is the smaller. Already in the unit being shown. */
  gap: (thing: Prop) => string;
  /** The person's figure is itself an estimate. */
  estimate?: boolean;
}

/**
 * The everyday object nearest to each measurement, its neighbours on either side, and a button
 * that stands it beside the models. `shown` is the object standing there now, if one is.
 */
export function renderLike(host: HTMLElement, rows: LikeRow[], shown: string | null): void {
  const sure = (thing: Prop) => (thing.fixed ? '' : ` ${t('Its size is a typical one: makes differ.')}`);
  host.innerHTML = rows
    .map((row) => {
      const m = row.match;
      if (!m) return '';
      const near = m.nearest;
      const on = shown === near.id;
      const sides = [
        m.below && t`Next down: ${m.below.label}, ${row.size(m.below)}.`,
        m.above && t`Next up: ${m.above.label}, ${row.size(m.above)}.`,
      ]
        .filter(Boolean)
        .join(' ');
      return `
      <div class="like">
        <span class="like-title">${row.title}${row.estimate ? ` <b class="tag">${t('estimate')}</b>` : ''}</span>
        <p class="like-main"><b>${near.label}</b><span>${row.size(near)}, ${row.gap(near)}</span></p>
        <p class="fine">${sides}${sure(near)}</p>
        <button type="button" class="btn btn-quiet" data-show="${near.id}" aria-pressed="${on}">${on ? t('Take it away') : t('Stand it beside the models')}</button>
      </div>`;
    })
    .join('');
}

/** "0.7 cm less than yours", from the two already-formatted halves of it. */
export function gapWords(amount: string, difference: number, nothing: number): string {
  if (Math.abs(difference) < nothing) return t('the same as yours');
  return difference < 0 ? t`${amount} less than yours` : t`${amount} more than yours`;
}

export interface SizeValue {
  value: number;
  limits: [number, number];
  unit: Unit;
}

/**
 * A measurement: a number to type, with its unit beside it. There is nothing to drag, so a
 * thumb scrolling past cannot change it. Everything is held in centimetres; the unit only
 * changes what is shown.
 */
export class SizeField {
  readonly el = document.createElement('div');
  private readonly number: HTMLInputElement;
  private readonly unitEl: HTMLElement;
  private last: SizeValue | null = null;

  constructor(o: { id: string; label: string; soft?: string; tone: 'you' | 'ref'; wide?: boolean; onInput: (cm: number) => void }) {
    this.el.className = 'field';
    this.el.dataset.tone = o.tone;
    this.el.innerHTML = `
      <label for="${o.id}-num">${o.label}${o.soft ? ` <span class="soft">${o.soft}</span>` : ''}</label>
      <div class="readout${o.wide ? ' wide' : ''}">
        <input id="${o.id}-num" type="number" inputmode="decimal" autocomplete="off" enterkeyhint="done" />
        <span class="unit"></span>
      </div>`;
    this.number = this.el.querySelector<HTMLInputElement>('input')!;
    this.unitEl = this.el.querySelector<HTMLElement>('.unit')!;

    // A touch anywhere on the box starts typing over what is there.
    this.el.querySelector('.readout')!.addEventListener('click', () => this.number.focus());
    this.number.addEventListener('focus', () => this.number.select());
    this.number.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') this.number.blur();
    });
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
  }

  update(v: SizeValue): void {
    this.last = v;
    const [lo, hi] = v.limits;
    this.number.min = fromCm(lo, v.unit).toFixed(decimals(v.unit));
    this.number.max = fromCm(hi, v.unit).toFixed(decimals(v.unit));
    this.number.step = v.unit === 'cm' ? '0.1' : '0.05';
    // Leave the box alone while someone is typing in it.
    if (document.activeElement !== this.number) this.number.value = raw(v.value, v.unit);
    this.unitEl.textContent = v.unit;
  }
}

/**
 * A slider for something that is not a number to type: a name, its current value in words, and a
 * label at each end. Only its handle takes a touch, so a swipe across it scrolls the page.
 */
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

/** One further comparison, as its row in the list shows it. */
export interface ExtraRow {
  id: string;
  /** What its chooser has picked: one of the choices offered, or `kept` for a size taken from a saved set. */
  choice: string;
  /** The name to show for `kept`. */
  kept?: string;
  /** What it comes to, in words, when it is not a size to type. */
  says?: string;
  /** The numbers to type, when it is. */
  fields?: { key: string; label: string; value: number; limits: [number, number] }[];
  /** Circumcised or not, in the mode that has that. */
  cut?: boolean;
  /** The skin tone of its model. */
  tone: string;
}

/** A group of things one of the further comparisons can be. */
export interface ExtraChoices {
  heading: string;
  items: { value: string; label: string; disabled?: boolean }[];
}

/**
 * The comparisons that stand beside the main one: a row each, with a chooser for what it is,
 * its numbers, and a way to take it away again.
 */
export class ExtrasList {
  readonly el = document.createElement('div');
  private readonly list: HTMLElement;
  private readonly add: HTMLButtonElement;
  private shape = '';
  private rows: ExtraRow[] = [];
  private unit: Unit = 'cm';

  constructor(
    o: {
      /** A line under the list saying where the extra ones are shown. */
      note: string;
      onAdd: () => void;
      onRemove: (id: string) => void;
      onChoose: (id: string, choice: string) => void;
      onField: (id: string, key: string, cm: number) => void;
      onCut?: (id: string, cut: boolean) => void;
      onTone: (id: string, tone: string) => void;
    },
  ) {
    this.el.className = 'extras';
    this.el.innerHTML = `
      <h3 class="sub">${t('More to compare')}</h3>
      <div class="extra-list"></div>
      <button type="button" class="btn btn-quiet" data-add>${t('Add another comparison')}</button>
      <p class="fine">${o.note}</p>`;
    this.list = this.el.querySelector<HTMLElement>('.extra-list')!;
    this.add = this.el.querySelector<HTMLButtonElement>('[data-add]')!;
    this.add.addEventListener('click', () => o.onAdd());

    const idOf = (target: EventTarget | null) => (target as HTMLElement).closest<HTMLElement>('.extra')?.dataset.id;
    this.list.addEventListener('click', (e) => {
      const id = idOf(e.target);
      const hit = e.target as HTMLElement;
      if (!id) return;
      if (hit.closest('.extra-x')) return o.onRemove(id);
      const way = hit.closest<HTMLButtonElement>('button[data-v]');
      if (!way) return;
      if (way.closest('.tones')) o.onTone(id, way.dataset.v!);
      else o.onCut?.(id, way.dataset.v === 'cut');
    });
    this.list.addEventListener('change', (e) => {
      const id = idOf(e.target);
      const hit = e.target as HTMLElement;
      if (!id) return;
      if (hit instanceof HTMLSelectElement) return o.onChoose(id, hit.value);
      if (hit instanceof HTMLInputElement) {
        const field = this.field(id, hit.dataset.key!);
        if (!field) return;
        const v = Number(hit.value);
        if (hit.value.trim() !== '' && Number.isFinite(v)) o.onField(id, field.key, clamp(toCm(v, this.unit), field.limits));
        // Whatever was typed, the box ends up showing the size as it now stands.
        const now = this.field(id, field.key);
        if (now) hit.value = raw(now.value, this.unit);
      }
    });
    this.list.addEventListener('input', (e) => {
      const id = idOf(e.target);
      const hit = e.target as HTMLElement;
      if (!id || !(hit instanceof HTMLInputElement)) return;
      const field = this.field(id, hit.dataset.key!);
      const v = Number(hit.value);
      if (!field || hit.value.trim() === '' || !Number.isFinite(v)) return;
      const cm = toCm(v, this.unit);
      if (cm >= field.limits[0] && cm <= field.limits[1]) o.onField(id, field.key, cm);
    });
    this.list.addEventListener('focusin', (e) => {
      if (e.target instanceof HTMLInputElement) e.target.select();
    });
    this.list.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && e.target instanceof HTMLInputElement) e.target.blur();
    });
  }

  private field(id: string, key: string) {
    return this.rows.find((r) => r.id === id)?.fields?.find((f) => f.key === key);
  }

  /** `room` is whether another can still be added. */
  update(rows: ExtraRow[], choices: ExtraChoices[], unit: Unit, room: boolean): void {
    this.rows = rows;
    this.unit = unit;
    this.add.hidden = !room;
    // The rows are only rebuilt when what they are changes, so that typing in one is not interrupted.
    const shape = JSON.stringify([unit, choices, rows.map((r) => [r.id, r.choice, r.kept, r.fields?.map((f) => f.key), r.cut === undefined])]);
    if (shape !== this.shape) {
      this.shape = shape;
      const typing = document.activeElement;
      const held =
        typing instanceof HTMLInputElement && this.list.contains(typing)
          ? { id: typing.closest<HTMLElement>('.extra')!.dataset.id!, key: typing.dataset.key!, value: typing.value }
          : null;
      this.list.innerHTML = rows
        .map((r, i) => {
          const options =
            (r.choice === 'kept' ? `<option value="kept">${escapeHtml(r.kept ?? '')}</option>` : '') +
            choices
              .map(
                (g) =>
                  `<optgroup label="${escapeHtml(g.heading)}">${g.items
                    .map((it) => `<option value="${escapeHtml(it.value)}"${it.disabled ? ' disabled' : ''}>${escapeHtml(it.label)}</option>`)
                    .join('')}</optgroup>`,
              )
              .join('');
          const fields = r.fields
            ? `<div class="extra-fields">${r.fields
                .map(
                  (f) =>
                    `<label class="mini"><span>${escapeHtml(f.label)}</span><input type="number" inputmode="decimal" autocomplete="off" enterkeyhint="done" data-key="${f.key}" /><span class="unit">${unit}</span></label>`,
                )
                .join('')}</div>`
            : '<p class="extra-says"></p>';
          const cut =
            r.cut === undefined
              ? ''
              : `<div class="seg seg-small" role="group" aria-label="${t('Circumcision')}"><button type="button" data-v="cut">${t('Circumcised')}</button><button type="button" data-v="uncut">${t('Uncircumcised')}</button></div>`;
          // The first row is the second comparison: the main one has the first colour.
          return `<div class="extra" data-id="${escapeHtml(r.id)}">
            <div class="extra-head">
              <i class="sw sw-ref${i + 2}"></i>
              <select aria-label="${t('Compare with')}">${options}</select>
              <button type="button" class="extra-x" aria-label="${t('Remove this comparison')}">×</button>
            </div>
            ${fields}${cut}
            <div class="tones tones-mini" role="group" aria-label="${t('Skin tone')}">${toneButtons()}</div>
          </div>`;
        })
        .join('');
      if (held) {
        const again = this.list.querySelector<HTMLInputElement>(`.extra[data-id="${CSS.escape(held.id)}"] input[data-key="${held.key}"]`);
        if (again) {
          again.value = held.value;
          again.focus({ preventScroll: true });
        }
      }
    }
    const els = this.list.querySelectorAll<HTMLElement>('.extra');
    rows.forEach((r, i) => {
      const el = els[i];
      if (!el) return;
      el.querySelector<HTMLSelectElement>('select')!.value = r.choice;
      const says = el.querySelector<HTMLElement>('.extra-says');
      if (says) says.textContent = r.says ?? '';
      for (const f of r.fields ?? []) {
        const box = el.querySelector<HTMLInputElement>(`input[data-key="${f.key}"]`);
        if (!box) continue;
        box.min = fromCm(f.limits[0], unit).toFixed(decimals(unit));
        box.max = fromCm(f.limits[1], unit).toFixed(decimals(unit));
        box.step = unit === 'cm' ? '0.1' : '0.05';
        if (document.activeElement !== box) box.value = raw(f.value, unit);
      }
      const seg = el.querySelector<HTMLElement>('.seg');
      if (seg && r.cut !== undefined) mark(seg, r.cut ? 'cut' : 'uncut');
      mark(el.querySelector<HTMLElement>('.tones')!, r.tone);
    });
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
      // The same thing as a row of a hundred people, for those who would sooner see it.
      const before = smallerThan(lineup(b.mean, b.sd), b.value);
      const row =
        before === 0
          ? t('In a line-up of 100, none would be smaller than you.')
          : before === 100
            ? t('In a line-up of 100, none would be larger than you.')
            : t`In a line-up of 100, ${before} would be smaller than you and ${100 - before} larger.`;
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
        <h3 class="pct-sub">${t('Line-up of 100')}</h3>
        <p class="pct-line">${row}</p>
        <div class="chart lineup" data-lineup="${i}"></div>
        <p class="fine">${t('The hundred are drawn from the same average and spread, not measured one by one. Each bar is one person, as tall as their size, starting from nothing.')}</p>
      </div>`;
    })
    .join('');
  blocks.forEach((b, i) => {
    const d = { name: b.name, mean: b.mean, sd: b.sd, value: b.value, unit };
    renderDistribution(host.querySelector<HTMLElement>(`[data-chart="${i}"]`)!, d);
    renderLineup(host.querySelector<HTMLElement>(`[data-lineup="${i}"]`)!, d);
  });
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
