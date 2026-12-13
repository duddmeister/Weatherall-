import { DEFAULT_BUST_STUDY, BUST_STUDIES } from './data/bust';
import { DEFAULT_STUDY, STUDIES, type Firmness } from './data/studies';
import type { Unit } from './lib/units';
import { BUST_VIEWS, type BustView } from './scene/bust';
import { PROPS } from './scene/props';
import { VIEWS, type ViewId } from './scene/layouts';
import type { PairShape } from './scene/pair';
import type { BustForm, BustSize } from './scene/torso-shape';

export interface Measurement {
  length: number;
  girth: number;
}

export type ModeId = 'penis' | 'bust';
/** Compare against a study's average, or against a size typed in. */
export type Compare = 'study' | 'custom';

/** A set of measurements kept under a name, with the date it was saved. */
export interface Saved {
  id: string;
  name: string;
  /** When it was saved, in milliseconds since 1970. */
  at: number;
  mode: ModeId;
  penis?: { sizes: Record<Firmness, Measurement>; cut: boolean; shape: PairShape };
  bust?: { size: BustSize; form: BustForm };
}

/** The most things that can stand beside the main comparison: six comparisons in all. */
export const MOST_EXTRAS = 5;

/** One more thing to compare against, beside the main one: a study's average, or a size typed in or taken from a saved set. */
export interface PenisExtra {
  id: string;
  kind: Compare;
  study: string;
  sizes: Record<Firmness, Measurement>;
  /** The name of the saved set the size was taken from, if it was. */
  label: string | null;
  cut: boolean;
  /** The skin tone of its model, or null for the same as the person's own. */
  tone: string | null;
}

export interface BustExtra {
  id: string;
  kind: Compare;
  study: string;
  size: BustSize;
  label: string | null;
  tone: string | null;
}

export interface PenisState {
  firmness: Firmness;
  /** Centimetres, one pair per state. */
  sizes: Record<Firmness, Measurement>;
  custom: Record<Firmness, Measurement>;
  /** The name of the saved set the custom size was taken from, if it was. */
  customLabel: string | null;
  compare: Compare;
  study: string;
  view: ViewId;
  /** Whether the person's own model is circumcised. */
  cut: boolean;
  /** Whether the model it is compared against is. */
  refCut: boolean;
  /** The skin tone of the model it is compared against, or null for the same as the person's own. */
  refTone: string | null;
  /** Further comparisons that stand beside the main one. */
  extras: PenisExtra[];
  /**
   * Which comparison stands beside the person's own in the views that have room for only one:
   * the id of one of the further comparisons, or null for the main one.
   */
  beside: string | null;
  /**
   * How far the foreskin is drawn back on models that have one: 0 covers the head and ends in its
   * gathered tip, 1 sits behind the head. One setting for every model that has one.
   */
  fore: number;
  /** Curve and taper of the person's own model. */
  shape: PairShape;
  /** Which way it points when erect, in degrees above level: it decides how much of it its owner can see. */
  angle: number;
  /** A depth of the person's own choosing for the inside view, in centimetres, or null for the average. */
  depth: number | null;
  /** False until the person changes a measurement, so the examples can be labelled as such. */
  edited: boolean;
}

export interface BustState {
  size: BustSize;
  /** Left-right difference and spacing of the person's own model. */
  form: BustForm;
  custom: BustSize;
  customLabel: string | null;
  /** The "what if": millilitres to add to each breast, or to take away when negative. */
  whatIf: number;
  /**
   * Each side measured for itself: from the middle of the chest, over the fullest part, to the
   * middle of the back. When set, the bust is their sum and the difference in size follows from them.
   */
  sides: { left: number; right: number } | null;
  /** The UK size the person actually wears, to check against what they measure. */
  worn: { band: number; cup: number } | null;
  compare: Compare;
  study: string;
  /** The skin tone of the model it is compared against, or null for the same as the person's own. */
  refTone: string | null;
  /** Further comparisons that stand beside the main one. */
  extras: BustExtra[];
  /**
   * Which comparison stands beside the person's own in the views that have room for only one:
   * the id of one of the further comparisons, or null for the main one.
   */
  beside: string | null;
  view: BustView;
  edited: boolean;
}

export interface AppState {
  mode: ModeId;
  unit: Unit;
  /** The skin tone of the person's own model. Each model it is compared against can have its own. */
  tone: string;
  /** Which section of the cards is open, for each mode. */
  tab: Record<ModeId, string>;
  guides: boolean;
  /** An everyday object shown beside the models for scale, by id. */
  prop: string | null;
  /** Screen pixels per centimetre, once the person has matched a bank card to the screen. */
  pxPerCm: number | null;
  /** Whether the models are being shown at real size. Never saved: the app always opens fitted. */
  trueSize: boolean;
  /** Blur every figure on screen, for when someone is nearby. */
  hideNumbers: boolean;
  /** Whether the models lean and shake with the phone, and a tap on one gives a buzz. */
  motion: boolean;
  /** Light, dark, or whichever the phone is set to. */
  theme: 'auto' | 'light' | 'dark';
  /** In the app: keep it out of screenshots and blank in the list of recent apps. */
  secure: boolean;
  /** In the app: go under a neutral name and icon on the home screen. */
  plain: boolean;
  /** In the app: a reminder to measure again, every so many months; 0 for none. */
  remind: 0 | 1 | 3;
  /** The PIN that opens the app, kept only as a salted hash. */
  lock: { salt: string; hash: string } | null;
  saved: Saved[];
  penis: PenisState;
  bust: BustState;
}

export const FIRMNESS: Firmness[] = ['erect', 'flaccid', 'stretched'];

/** The sliders run up to 14 inches. */
const MAX = 14 * 2.54;

export const LIMITS: Record<Firmness, { length: [number, number]; girth: [number, number] }> = {
  erect: { length: [5, MAX], girth: [6, MAX] },
  flaccid: { length: [3, MAX], girth: [5, MAX] },
  stretched: { length: [5, MAX], girth: [5, MAX] },
};

export const BUST_LIMITS: { under: [number, number]; bust: [number, number] } = {
  under: [55, 130],
  bust: [60, 170],
};

export const TONES = ['#f1cdb5', '#e3b594', '#d09a76', '#b27d58', '#8a5a3f', '#5e3b2a'];

const KEY = 'calibre:v2';
const OLD_KEY = 'calibre:v1';

export function defaults(): AppState {
  return {
    mode: 'penis',
    unit: 'cm',
    tone: TONES[2],
    tab: { penis: '', bust: '' },
    guides: true,
    prop: null,
    pxPerCm: null,
    trueSize: false,
    hideNumbers: false,
    motion: true,
    theme: 'auto',
    secure: true,
    plain: false,
    remind: 0,
    lock: null,
    saved: [],
    penis: {
      firmness: 'erect',
      sizes: {
        erect: { length: 14.0, girth: 12.0 },
        flaccid: { length: 9.6, girth: 9.6 },
        stretched: { length: 13.6, girth: 9.6 },
      },
      custom: {
        erect: { length: 16.0, girth: 12.5 },
        flaccid: { length: 10.5, girth: 10.0 },
        stretched: { length: 15.0, girth: 10.0 },
      },
      customLabel: null,
      compare: 'study',
      study: DEFAULT_STUDY,
      view: 'side',
      cut: true,
      refCut: true,
      refTone: null,
      extras: [],
      beside: null,
      fore: 0,
      shape: { curve: 0, side: 0, taper: 0 },
      angle: 20,
      depth: null,
      edited: false,
    },
    bust: {
      size: { under: 78, bust: 95 },
      form: { skew: 0, spread: 0, sag: 0 },
      custom: { under: 75, bust: 88 },
      customLabel: null,
      whatIf: 0,
      sides: null,
      worn: null,
      compare: 'study',
      study: DEFAULT_BUST_STUDY,
      refTone: null,
      extras: [],
      beside: null,
      view: 'front',
      edited: false,
    },
  };
}

/** The shallowest and deepest a chosen depth for the inside view can be, in centimetres. */
export const DEPTH_LIMITS: [number, number] = [5, 18];

export const clamp = (v: number, [lo, hi]: [number, number]) => Math.min(hi, Math.max(lo, v));

const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
/** A skin tone that is one of those on offer, or null. */
const toneOf = (v: unknown): string | null => (TONES.includes(v as string) ? (v as string) : null);
const compare = (v: unknown): v is Compare => v === 'study' || v === 'custom';

function readSizes(into: Record<Firmness, Measurement>, from: unknown): void {
  const o = (from ?? {}) as Partial<Record<Firmness, Partial<Measurement>>>;
  for (const f of FIRMNESS) {
    const m = o[f];
    if (m && num(m.length) && num(m.girth)) {
      into[f] = { length: clamp(m.length, LIMITS[f].length), girth: clamp(m.girth, LIMITS[f].girth) };
    }
  }
}

function readBust(into: BustSize, from: unknown): void {
  const o = (from ?? {}) as Partial<BustSize>;
  if (num(o.under) && num(o.bust)) {
    into.under = clamp(o.under, BUST_LIMITS.under);
    into.bust = clamp(o.bust, BUST_LIMITS.bust);
  }
}

export function readSaved(raw: unknown): Saved | null {
  const o = (raw ?? {}) as Partial<Saved>;
  if (typeof o.id !== 'string' || typeof o.name !== 'string' || !num(o.at)) return null;
  const base = { id: o.id, name: o.name.slice(0, 24), at: o.at };
  const d = defaults();
  if (o.mode === 'penis' && o.penis) {
    const sizes = d.penis.sizes;
    readSizes(sizes, o.penis.sizes);
    const sh = (o.penis.shape ?? {}) as Partial<PairShape>;
    return {
      ...base,
      mode: 'penis',
      penis: {
        sizes,
        cut: o.penis.cut !== false,
        shape: {
          curve: num(sh.curve) ? clamp(sh.curve, [-40, 40]) : 0,
          side: num(sh.side) ? clamp(sh.side, [-30, 30]) : 0,
          taper: num(sh.taper) ? clamp(sh.taper, [-1, 1]) : 0,
        },
      },
    };
  }
  if (o.mode === 'bust' && o.bust) {
    const size = d.bust.size;
    readBust(size, o.bust.size);
    const fm = (o.bust.form ?? {}) as Partial<BustForm>;
    return {
      ...base,
      mode: 'bust',
      bust: {
        size,
        form: {
          skew: num(fm.skew) ? clamp(fm.skew, [-0.6, 0.6]) : 0,
          spread: num(fm.spread) ? clamp(fm.spread, [-1, 1]) : 0,
          sag: num(fm.sag) ? clamp(fm.sag, [-1, 1]) : 0,
        },
      },
    };
  }
  return null;
}

/**
 * A whole state rebuilt from something that claims to be one: storage, or a backup code.
 * Every field is checked and anything missing or out of range is left at its default.
 */
export function parseState(raw: unknown): AppState {
  const s = defaults();
  const o = (raw ?? {}) as Partial<AppState>;
  if (o.mode === 'penis' || o.mode === 'bust') s.mode = o.mode;
  if (o.unit === 'cm' || o.unit === 'in') s.unit = o.unit;
  if (TONES.includes(o.tone as string)) s.tone = o.tone!;
  for (const m of ['penis', 'bust'] as ModeId[]) {
    const tab = (o.tab as Partial<Record<ModeId, unknown>> | undefined)?.[m];
    if (typeof tab === 'string' && /^[a-z-]{1,24}$/.test(tab)) s.tab[m] = tab;
  }
  if (typeof o.guides === 'boolean') s.guides = o.guides;
  if (PROPS.some((x) => x.id === o.prop)) s.prop = o.prop!;
  if (num(o.pxPerCm) && o.pxPerCm > 15 && o.pxPerCm < 200) s.pxPerCm = o.pxPerCm;
  s.hideNumbers = o.hideNumbers === true;
  s.motion = o.motion !== false;
  if (o.theme === 'light' || o.theme === 'dark') s.theme = o.theme;
  s.secure = o.secure !== false;
  s.plain = o.plain === true;
  if (o.remind === 1 || o.remind === 3) s.remind = o.remind;
  if (o.lock && typeof o.lock.salt === 'string' && typeof o.lock.hash === 'string') {
    s.lock = { salt: o.lock.salt, hash: o.lock.hash };
  }
  if (Array.isArray(o.saved)) s.saved = o.saved.map(readSaved).filter((x): x is Saved => x !== null).slice(-200);

  const p = (o.penis ?? {}) as Partial<PenisState>;
  if (FIRMNESS.includes(p.firmness as Firmness)) s.penis.firmness = p.firmness!;
  readSizes(s.penis.sizes, p.sizes);
  readSizes(s.penis.custom, p.custom);
  if (compare(p.compare)) s.penis.compare = p.compare;
  if (typeof p.customLabel === 'string') s.penis.customLabel = p.customLabel.slice(0, 24);
  if (STUDIES.some((st) => st.id === p.study)) s.penis.study = p.study!;
  if (VIEWS.some((v) => v.id === p.view)) s.penis.view = p.view!;
  // The inside view only makes sense erect.
  if (s.penis.view === 'inside' && s.penis.firmness !== 'erect') s.penis.view = 'side';
  if (typeof p.cut === 'boolean') s.penis.cut = p.cut;
  // Until the two could differ, the comparison was shown the same way as the person's own.
  s.penis.refCut = typeof p.refCut === 'boolean' ? p.refCut : s.penis.cut;
  s.penis.refTone = toneOf(p.refTone);
  if (Array.isArray(p.extras)) {
    s.penis.extras = p.extras
      .map((raw): PenisExtra | null => {
        const e = (raw ?? {}) as Partial<PenisExtra>;
        if (typeof e.id !== 'string' || !compare(e.kind)) return null;
        const sizes = defaults().penis.custom;
        readSizes(sizes, e.sizes);
        return {
          id: e.id.slice(0, 24),
          kind: e.kind,
          study: STUDIES.some((st) => st.id === e.study) ? e.study! : DEFAULT_STUDY,
          sizes,
          label: typeof e.label === 'string' ? e.label.slice(0, 24) : null,
          cut: e.cut !== false,
          tone: toneOf(e.tone),
        };
      })
      .filter((x): x is PenisExtra => x !== null)
      .slice(0, MOST_EXTRAS);
  }
  // Only ever one of the comparisons there are.
  s.penis.beside = s.penis.extras.some((e) => e.id === p.beside) ? (p.beside as string) : null;
  if (num(p.fore)) s.penis.fore = clamp(p.fore, [0, 1]);
  if (num(p.angle)) s.penis.angle = clamp(p.angle, [-30, 70]);
  if (num(p.depth)) s.penis.depth = clamp(p.depth, DEPTH_LIMITS);
  const sh = (p.shape ?? {}) as Partial<PairShape>;
  if (num(sh.curve)) s.penis.shape.curve = clamp(sh.curve, [-40, 40]);
  if (num(sh.side)) s.penis.shape.side = clamp(sh.side, [-30, 30]);
  if (num(sh.taper)) s.penis.shape.taper = clamp(sh.taper, [-1, 1]);
  s.penis.edited = p.edited === true;

  const b = (o.bust ?? {}) as Partial<BustState>;
  readBust(s.bust.size, b.size);
  readBust(s.bust.custom, b.custom);
  const fm = (b.form ?? {}) as Partial<BustForm>;
  if (num(fm.skew)) s.bust.form.skew = clamp(fm.skew, [-0.6, 0.6]);
  if (num(fm.spread)) s.bust.form.spread = clamp(fm.spread, [-1, 1]);
  if (num(fm.sag)) s.bust.form.sag = clamp(fm.sag, [-1, 1]);
  const sd = b.sides;
  if (sd && num(sd.left) && num(sd.right) && sd.left > 20 && sd.right > 20) {
    // The two sides are the bust, so they are only kept if they still add up to it.
    if (Math.abs(sd.left + sd.right - s.bust.size.bust) < 0.3) s.bust.sides = { left: sd.left, right: sd.right };
  }
  if (compare(b.compare)) s.bust.compare = b.compare;
  if (typeof b.customLabel === 'string') s.bust.customLabel = b.customLabel.slice(0, 24);
  if (num(b.whatIf)) s.bust.whatIf = clamp(Math.round(b.whatIf / 25) * 25, [-600, 800]);
  if (b.worn && num(b.worn.band) && num(b.worn.cup)) s.bust.worn = { band: b.worn.band, cup: b.worn.cup };
  if (BUST_STUDIES.some((st) => st.id === b.study)) s.bust.study = b.study!;
  s.bust.refTone = toneOf(b.refTone);
  if (Array.isArray(b.extras)) {
    s.bust.extras = b.extras
      .map((raw): BustExtra | null => {
        const e = (raw ?? {}) as Partial<BustExtra>;
        if (typeof e.id !== 'string' || !compare(e.kind)) return null;
        const size = defaults().bust.custom;
        readBust(size, e.size);
        return {
          id: e.id.slice(0, 24),
          kind: e.kind,
          study: BUST_STUDIES.some((st) => st.id === e.study) ? e.study! : DEFAULT_BUST_STUDY,
          size,
          label: typeof e.label === 'string' ? e.label.slice(0, 24) : null,
          tone: toneOf(e.tone),
        };
      })
      .filter((x): x is BustExtra => x !== null)
      .slice(0, MOST_EXTRAS);
  }
  s.bust.beside = s.bust.extras.some((e) => e.id === b.beside) ? (b.beside as string) : null;
  if (BUST_VIEWS.some((v) => v.id === b.view)) s.bust.view = b.view!;
  s.bust.edited = b.edited === true;
  return s;
}

/** Saved state, checked field by field so a stale or damaged entry can never break the page. */
export function load(): AppState {
  const s = defaults();
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return parseState(JSON.parse(raw));

    // Numbers saved by the first version of the app, which had one mode.
    const old = localStorage.getItem(OLD_KEY);
    if (old) {
      const o = JSON.parse(old) as Record<string, unknown>;
      if (o.unit === 'cm' || o.unit === 'in') s.unit = o.unit;
      if (TONES.includes(o.tone as string)) s.tone = o.tone as string;
      if (typeof o.guides === 'boolean') s.guides = o.guides;
      if (FIRMNESS.includes(o.firmness as Firmness)) s.penis.firmness = o.firmness as Firmness;
      readSizes(s.penis.sizes, o.sizes);
      if (STUDIES.some((st) => st.id === o.study)) s.penis.study = o.study as string;
      if (VIEWS.some((v) => v.id === o.view)) s.penis.view = o.view as ViewId;
      s.penis.edited = o.edited === true;
    }
  } catch {
    // Storage is unavailable or the entry is unreadable: start from the examples.
  }
  return s;
}

export function save(state: AppState): void {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...state, trueSize: false }));
  } catch {
    // Nothing to do: the page works without storage.
  }
}

export function clear(): void {
  try {
    localStorage.removeItem(KEY);
    localStorage.removeItem(OLD_KEY);
  } catch {
    // As above.
  }
}
