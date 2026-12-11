import { DEFAULT_STUDY, STUDIES, type Firmness } from './data/studies';
import type { Unit } from './lib/units';
import { VIEWS, type ViewId } from './scene/layouts';

export interface Measurement {
  length: number;
  girth: number;
}

export interface AppState {
  unit: Unit;
  firmness: Firmness;
  /** Centimetres, one pair per state. */
  sizes: Record<Firmness, Measurement>;
  /** False until the person changes a measurement, so the examples can be labelled as such. */
  edited: boolean;
  study: string;
  view: ViewId;
  tone: string;
  guides: boolean;
}

export const FIRMNESS: Firmness[] = ['erect', 'flaccid', 'stretched'];

export const LIMITS: Record<Firmness, { length: [number, number]; girth: [number, number] }> = {
  erect: { length: [5, 25], girth: [6, 20] },
  flaccid: { length: [3, 18], girth: [5, 16] },
  stretched: { length: [5, 25], girth: [5, 16] },
};

export const TONES = ['#f1cdb5', '#e3b594', '#d09a76', '#b27d58', '#8a5a3f', '#5e3b2a'];

const KEY = 'calibre:v1';

export function defaults(): AppState {
  return {
    unit: 'cm',
    firmness: 'erect',
    sizes: {
      erect: { length: 14.0, girth: 12.0 },
      flaccid: { length: 9.6, girth: 9.6 },
      stretched: { length: 13.6, girth: 9.6 },
    },
    edited: false,
    study: DEFAULT_STUDY,
    view: 'side',
    tone: TONES[2],
    guides: true,
  };
}

const clamp = (v: number, [lo, hi]: [number, number]) => Math.min(hi, Math.max(lo, v));

/** Saved state, checked field by field so a stale or damaged entry can never break the page. */
export function load(): AppState {
  const s = defaults();
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return s;
    const o = JSON.parse(raw) as Partial<AppState>;
    if (o.unit === 'cm' || o.unit === 'in') s.unit = o.unit;
    if (FIRMNESS.includes(o.firmness as Firmness)) s.firmness = o.firmness as Firmness;
    for (const f of FIRMNESS) {
      const m = o.sizes?.[f];
      if (m && Number.isFinite(m.length) && Number.isFinite(m.girth)) {
        s.sizes[f] = { length: clamp(m.length, LIMITS[f].length), girth: clamp(m.girth, LIMITS[f].girth) };
      }
    }
    s.edited = o.edited === true;
    if (STUDIES.some((st) => st.id === o.study)) s.study = o.study!;
    if (VIEWS.some((v) => v.id === o.view)) s.view = o.view!;
    if (TONES.includes(o.tone as string)) s.tone = o.tone!;
    if (typeof o.guides === 'boolean') s.guides = o.guides;
  } catch {
    // Storage is unavailable or the entry is unreadable: start from the examples.
  }
  return s;
}

export function save(state: AppState): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    // Nothing to do: the page works without storage.
  }
}

export function clear(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // As above.
  }
}

export { clamp };
