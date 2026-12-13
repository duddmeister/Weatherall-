import * as THREE from 'three';
import { Chain, SEGMENTS, type ChainTuning } from './chain';
import type { Firmness } from '../data/studies';

/**
 * One model: a tube of skin wrapped around a physics chain, shaped ring by ring
 * so that it reads as anatomy. Length along the axis, to the tip of the head,
 * and the mid-shaft circumference are exact; everything else is proportion.
 *
 * Angles around the shaft are measured from the underside. Each ring sits at a
 * point along the axis; its vertices may also lean a little way along the axis
 * from it, which is what lets the rim overhang the groove behind it and the
 * foreskin turn in on itself at its end.
 */

const RADIAL = 112;
const COLS = RADIAL + 1;
const TAU = Math.PI * 2;

/** A rounded underside at the root, the shaft up to its middle, the rest of the shaft, then the head and whatever covers it. */
const PAD = 3;
const RINGS_LOW = 22;
const RINGS_HIGH = 26;
const RINGS_SHAFT = PAD + RINGS_LOW + RINGS_HIGH;
const RINGS_HEAD = 92;
const RINGS = RINGS_SHAFT + RINGS_HEAD;
/** The ring that lies exactly at mid-shaft, where girth is measured. */
export const MID_RING = PAD + RINGS_LOW;
/** Rings spent on the rolled edge of the foreskin, and on the hollow at its closed end. */
const LIP = 8;
const DIMPLE = 4;
/** How much the gathered tip of a foreskin narrows from where it leaves the head to its end. */
const TIP_TAPER = 0.3;

/** Where the rim sits within the head, 0–1 from the neck. */
const RIM_AT = 0.15;
/** The dome: a blunt, rounded cone. */
const DOME_P = 2.0;
const DOME_Q = 2.3;
/** How far the rim leans forward underneath and back on top, as a share of the head's length. */
const SLANT = 0.2;
/** How much further forward still the rim runs along the underside, where its two sides meet in a V. */
const VEE = 0.13;
/** How far the rim leans back over the groove behind it, per unit that it stands out. */
const UNDERCUT = 0.28;
/** How far the tip of the head sits toward the underside, as a share of the radius: the top of the head is the longer, rounder side. */
const DROP = 0.16;

export const TUNING: Record<Firmness, ChainTuning> = {
  erect: { frequency: 3.4, retention: 0.012, gravity: 0.05, maxBend: 0.13, grabPull: 0.3 },
  stretched: { frequency: 2.4, retention: 0.008, gravity: 0.08, maxBend: 0.26, grabPull: 0.4 },
  flaccid: { frequency: 1.7, retention: 0.006, gravity: 0.1, maxBend: 0.42, grabPull: 0.5 },
};

interface Profile {
  L: number;
  R: number;
  head: number;
  neck: number;
  /** 0 soft to 1 fully erect. */
  e: number;
  /** How slack the skin is: 1 soft, a little when held out stretched, 0 erect. */
  slack: number;
  flare: number;
  sulcus: number;
  ridge: number;
  cut: boolean;
  /** -1 thicker at the base, +1 thicker at the tip. The middle, where girth is measured, stays put. */
  taper: number;
  /** Thickness of the foreskin where it lies over the head, as a share of the radius. */
  thick: number;
  /** Where the foreskin ends along the axis, in cm; behind the base when there is none. */
  end: number;
  /** How far it reaches beyond the tip of the head, in cm. */
  over: number;
  /** Radius of the narrow tip the foreskin gathers into, and of its rolled end, as shares of the radius. */
  noz: number;
  lip: number;
  /** Where the foreskin leaves the head for its tip, 0–1 along the head, and the dome's radius there. */
  ut: number;
  dt: number;
}

const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
const smooth = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** Angle folded to [-π, π], 0 at the underside. */
const fold = (phi: number) => phi - TAU * Math.round(phi / TAU);
const dome = (x: number) => (x >= 1 ? 0 : x <= 0 ? 1 : Math.pow(1 - Math.pow(x, DOME_P), 1 / DOME_Q));

const headLength = (L: number, R: number, e: number) => Math.min(R * (2.0 + 0.15 * e), L * 0.42);
const erectness = (firmness: Firmness, erect?: number) => erect ?? (firmness === 'erect' ? 1 : 0);

/**
 * Where the far end of the foreskin lies along the axis, in cm from the base, for a model that
 * has one. Left alone it reaches past the tip of the head: further when soft, when there is skin
 * to spare, than when erect. Drawn back all the way, it sits bunched behind the rim.
 */
function skinEnd(L: number, R: number, head: number, firmness: Firmness, e: number, fore: number): number {
  const spare = R * (firmness === 'stretched' ? 0.4 : 0.62 - 0.28 * e);
  const covering = L + spare;
  const back = Math.max(L - head - 0.42 * R, (L - head) * 0.72);
  return covering + (back - covering) * clamp01(fore);
}

/**
 * How far the foreskin reaches beyond the tip of the head, in cm. Length is measured to the tip
 * of the head, so this is extra: nothing for a circumcised model, or once it is drawn back past the tip.
 * `fore` is how far it is drawn back, 0–1; `erect` runs from 0 (soft) to 1 and by default follows the state.
 */
export function overhang(length: number, girth: number, firmness: Firmness, cut: boolean, fore = 0, erect?: number): number {
  if (cut) return 0;
  const R = girth / TAU;
  const e = erectness(firmness, erect);
  return Math.max(0, skinEnd(length, R, headLength(length, R, e), firmness, e, fore) - length);
}

function makeProfile(L: number, girth: number, firmness: Firmness, cut: boolean, taper: number, erect: number | undefined, fore: number): Profile {
  const R = girth / TAU;
  const e = erectness(firmness, erect);
  const head = headLength(L, R, e);
  const slack = firmness === 'stretched' ? 0.25 : 1 - e;
  const p: Profile = {
    L,
    R,
    head,
    neck: L - head,
    e,
    slack,
    flare: 1.05 + 0.13 * e,
    sulcus: 0.07 + 0.06 * e,
    ridge: 0.03 + 0.025 * e,
    cut,
    taper,
    thick: 0.05 + 0.01 * slack,
    end: -1,
    over: 0,
    noz: 0,
    lip: 0,
    ut: 1,
    dt: 0,
  };
  if (cut) return p;
  p.end = skinEnd(L, R, head, firmness, e, fore);
  p.over = Math.max(0, p.end - L);
  if (p.over > 0) {
    // The gathered tip is narrower than the head, and dwindles to nothing as the skin is drawn back to the tip.
    p.noz = (0.46 + 0.06 * slack) * smooth(0, 0.3, p.over / R);
    p.lip = 0.3 * p.noz;
    // The skin leaves the head where a straight line from the gathered tip just touches the dome.
    const top = 1 + (p.flare - 1) * 0.65;
    let best = -Infinity;
    for (let k = 0; k < 48; k++) {
      const u = RIM_AT + 0.03 + ((0.99 - RIM_AT - 0.03) * k) / 47;
      const d = dome((u - RIM_AT) / (1 - RIM_AT));
      const slope = (top * d + p.thick - p.noz) / (1 - u);
      if (slope > best) {
        best = slope;
        p.ut = u;
        p.dt = d;
      }
    }
  }
  return p;
}

/** The shaft's radius at a share of the way along it, as a multiple of the mid-shaft radius. */
const shaftAt = (t: number) => 1 + 0.02 * Math.sin(Math.PI * t) - 0.03 * (t - 0.5);

/** Outline of the mid-shaft cross-section, scaled so its perimeter is exactly the girth. */
export function sectionOutline(girth: number, firmness: Firmness, points = 96): Float32Array {
  const R = girth / TAU;
  const ridge = firmness === 'erect' ? 0.055 : 0.03;
  const out = new Float32Array(points * 2);
  for (let i = 0; i < points; i++) {
    const phi = (i / points) * TAU;
    const under = Math.exp(-((fold(phi) / 0.5) ** 2));
    const r = R * shaftAt(0.5) * (1 - 0.03 * Math.cos(2 * phi)) * (1 + ridge * under);
    out[i * 2] = Math.cos(phi) * r;
    out[i * 2 + 1] = Math.sin(phi) * r;
  }
  const s = girth / perimeter(out, points);
  for (let k = 0; k < out.length; k++) out[k] *= s;
  return out;
}

function perimeter(xy: ArrayLike<number>, n: number): number {
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    sum += Math.hypot(xy[j * 2] - xy[i * 2], xy[j * 2 + 1] - xy[i * 2 + 1]);
  }
  return sum;
}

/** Widest radius the shape reaches, for spacing. */
export function reach(girth: number, firmness: Firmness): number {
  return (girth / TAU) * (firmness === 'erect' ? 1.26 : 1.2);
}

// What each column around the shaft needs, worked out once.
const COS = new Float32Array(COLS);
const SIN = new Float32Array(COLS);
const OVAL = new Float32Array(COLS);
/** 1 along the underside, falling away to the sides. */
const UNDER = new Float32Array(COLS);
/** 1 along the top. */
const TOP = new Float32Array(COLS);
/** Narrow bands along the underside: the seam, the cleft under the head, the cord that ties the foreskin to it, and the lobes either side. */
const SEAM = new Float32Array(COLS);
const CLEFT = new Float32Array(COLS);
const CORD = new Float32Array(COLS);
const LOBE = new Float32Array(COLS);
/** The gathers at the closed end of a foreskin, -1 in a fold to 1 on a ridge. */
const PLEAT = new Float32Array(COLS);
const COS3 = new Float32Array(COLS);
const SIN3 = new Float32Array(COLS);
for (let i = 0; i < COLS; i++) {
  const phi = ((i % RADIAL) / RADIAL) * TAU;
  const f = fold(phi);
  COS[i] = Math.cos(phi);
  SIN[i] = Math.sin(phi);
  OVAL[i] = 1 - 0.03 * Math.cos(2 * phi);
  UNDER[i] = Math.exp(-((f / 0.5) ** 2));
  TOP[i] = Math.exp(-(((Math.abs(f) - Math.PI) / 0.7) ** 2));
  SEAM[i] = Math.exp(-((f / 0.1) ** 2));
  CLEFT[i] = Math.exp(-((f / 0.17) ** 2));
  CORD[i] = Math.exp(-((f / 0.075) ** 2));
  LOBE[i] = Math.exp(-(((Math.abs(f) - 0.36) / 0.16) ** 2));
  PLEAT[i] = (Math.cos(6 * phi + 0.4) + 0.6 * Math.cos(9 * phi + 1.9) + 0.7 * Math.cos(3 * phi + 2.5) + 0.35 * Math.cos(14 * phi + 0.9)) / 1.9;
  COS3[i] = Math.cos(3 * phi);
  SIN3[i] = Math.sin(3 * phi);
}

/**
 * The veins under the skin of the shaft, as a height from 0 to 1 over (along, around): one down
 * the top that wanders from side to side, with fainter ones branching off round the sides.
 * The pattern is the same for every size; it is drawn once.
 */
const VEIN_T = 176;
const VEIN_P = 240;
let veins: Float32Array | null = null;
function veinTable(): Float32Array {
  if (veins) return veins;
  const table = new Float32Array(VEIN_T * VEIN_P);
  // Distances are in radii: a shaft is about this many of them long.
  const ASPECT = 5.6;
  const splat = (t: number, phi: number, sigma: number, strength: number) => {
    const rt = Math.ceil(((2.6 * sigma) / ASPECT) * VEIN_T);
    const rp = Math.ceil(((2.6 * sigma) / TAU) * VEIN_P);
    const ct = Math.round(t * (VEIN_T - 1));
    const cp = Math.round((phi / TAU) * VEIN_P);
    for (let a = ct - rt; a <= ct + rt; a++) {
      if (a < 0 || a >= VEIN_T) continue;
      const dt = (a / (VEIN_T - 1) - t) * ASPECT;
      for (let b = cp - rp; b <= cp + rp; b++) {
        const dp = (b / VEIN_P) * TAU - phi;
        const v = strength * Math.exp(-(dt * dt + dp * dp) / (sigma * sigma));
        const k = a * VEIN_P + (((b % VEIN_P) + VEIN_P) % VEIN_P);
        if (v > table[k]) table[k] = v;
      }
    }
  };
  const run = (t0: number, t1: number, at: (s: number) => number, w0: number, w1: number, s0: number, s1: number) => {
    const n = 260;
    for (let k = 0; k <= n; k++) {
      const s = k / n;
      splat(lerp(t0, t1, s), at(s), lerp(w0, w1, s), lerp(s0, s1, s));
    }
  };
  const main = (t: number) => Math.PI + 0.26 * Math.sin(TAU * 1.1 * t + 0.6) + 0.08 * Math.sin(TAU * 3.1 * t + 2.1);
  run(0.02, 0.95, (s) => main(0.02 + 0.93 * s), 0.085, 0.07, 1, 0.9);
  run(0.18, 0.47, (s) => main(0.18) - 1.5 * Math.pow(s, 0.8) + 0.1 * Math.sin(9 * s), 0.062, 0.042, 0.7, 0.38);
  run(0.52, 0.82, (s) => main(0.52) + 1.35 * Math.pow(s, 0.85) + 0.08 * Math.sin(8 * s + 1), 0.06, 0.042, 0.66, 0.34);
  run(0.33, 0.53, (s) => main(0.33) + 1.6 * Math.pow(s, 0.9) + 0.07 * Math.sin(10 * s), 0.052, 0.04, 0.5, 0.3);
  run(0.68, 0.92, (s) => main(0.68) - 1.15 * s + 0.09 * Math.sin(7 * s + 2), 0.052, 0.04, 0.5, 0.3);
  // Two that run along the sides, low enough to be seen from underneath.
  run(0.06, 0.7, (s) => 0.85 + 0.18 * Math.sin(6.5 * s + 0.3) + 0.4 * s, 0.055, 0.04, 0.62, 0.34);
  run(0.26, 0.9, (s) => TAU - 1.1 + 0.16 * Math.sin(7.5 * s + 1.2) - 0.35 * s, 0.05, 0.038, 0.55, 0.3);
  veins = table;
  return table;
}

/**
 * The fine creases slack skin lies in, as a height from about -1.5 to 1.5 over (along, around):
 * folds that run round the shaft, wandering and breaking up as they go. Along the shaft the
 * table counts in folds, a few samples to each, and repeats after `CREASE_FOLDS` of them.
 */
const CREASE_STEPS = 12;
const CREASE_FOLDS = 40;
const CREASE_ROWS = CREASE_STEPS * CREASE_FOLDS;
let creases: Float32Array | null = null;
function creaseTable(): Float32Array {
  if (creases) return creases;
  const table = new Float32Array((CREASE_ROWS + 1) * COLS);
  for (let a = 0; a <= CREASE_ROWS; a++) {
    const q = (a % CREASE_ROWS) / CREASE_STEPS;
    const wave = TAU * q;
    // The slow terms go round a whole number of times in the length of the table, so it joins up.
    const slow = (TAU * q) / CREASE_FOLDS;
    for (let i = 0; i < COLS; i++) {
      const phi = ((i % RADIAL) / RADIAL) * TAU;
      table[a * COLS + i] =
        Math.sin(wave + 1.1 * Math.sin(2 * phi + 5 * slow) + 0.7 * Math.sin(5 * phi + 1.1)) * (0.6 + 0.4 * Math.sin(3 * phi + 11 * slow)) +
        0.5 * Math.sin(0.625 * wave + 1.3 * Math.sin(3 * phi + 2.0) + 4.1);
    }
  }
  creases = table;
  return table;
}

// The rings of the head, laid out again for each shape. See `layHead`.
const HU = new Float32Array(RINGS_HEAD);
/** How much of the ring is skin over the head, 1, and how much the bare head, 0. */
const HC = new Float32Array(RINGS_HEAD);
/** Extra height where the skin is rolled or bunched, as a share of the radius. */
const HX = new Float32Array(RINGS_HEAD);
/** For the rings of a closed end: a radius given outright, how far the gathers show, and how dark the hollow is. */
const HR = new Float32Array(RINGS_HEAD);
const HP = new Float32Array(RINGS_HEAD);
const HD = new Float32Array(RINGS_HEAD);
/** 0 an ordinary ring, 1 one of a closed end. */
const HM = new Uint8Array(RINGS_HEAD);

/** How closely the rings crowd along the head: most at the rim and groove, and again where the dome turns in at the tip. */
const DENSITY_N = 240;
const density = new Float32Array(DENSITY_N + 1);

const tones = {
  shaft: new THREE.Color(),
  head: new THREE.Color(),
  inner: new THREE.Color(),
  vein: new THREE.Color(),
  dark: new THREE.Color(),
};
const hsl = { h: 0, s: 0, l: 0 };

export class Body {
  readonly chain: Chain;
  readonly geometry = new THREE.BufferGeometry();
  readonly mesh: THREE.Mesh;
  readonly base = new THREE.Vector3();
  readonly dir = new THREE.Vector3(0, 1, 0);
  readonly under = new THREE.Vector3(0, 0, -1);
  length = 0;
  girth = 0;
  firmness: Firmness = 'erect';
  cut = true;
  /** How far the foreskin is drawn back, 0–1. */
  fore = 0;
  private taper = 0;
  private erect = -1;

  private profile!: Profile;
  private scale = 1;
  /** Where along the axis each ring's frame sits. */
  private readonly ringY = new Float32Array(RINGS);
  /** Each vertex from its ring's centre: toward the underside, sideways, and along the axis. */
  private readonly offA = new Float32Array(RINGS * COLS);
  private readonly offB = new Float32Array(RINGS * COLS);
  private readonly offT = new Float32Array(RINGS * COLS);
  private readonly positions = new Float32Array(RINGS * COLS * 3);
  private readonly normals = new Float32Array(RINGS * COLS * 3);
  private readonly colors = new Float32Array(RINGS * COLS * 3);
  private readonly uvs = new Float32Array(RINGS * COLS * 2);
  private readonly tone = new THREE.Color('#d7a27f');
  /** The vein table's two rows and the blend between them, for each column. */
  private readonly veinAt = new Int32Array(COLS * 2);
  private readonly veinMix = new Float32Array(COLS);
  /** Which rings are bare head, with no skin over them. */
  private readonly bareRing = new Uint8Array(RINGS);

  /** `mirror` flips the veins left to right, so that two models side by side are not copies of each other. */
  constructor(material: THREE.Material | THREE.Material[], mirror = false) {
    this.chain = new Chain({ ...TUNING.erect });
    const g = this.geometry;
    g.setAttribute('position', new THREE.BufferAttribute(this.positions, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('normal', new THREE.BufferAttribute(this.normals, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.colors, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(this.uvs, 2));
    const index: number[] = [];
    for (let j = 0; j < RINGS - 1; j++) {
      for (let i = 0; i < RADIAL; i++) {
        const a = j * COLS + i;
        const b = a + COLS;
        index.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
    g.setIndex(index);
    g.boundingSphere = new THREE.Sphere();
    this.mesh = new THREE.Mesh(g, material);
    this.mesh.castShadow = true;
    this.mesh.frustumCulled = false;
    for (let i = 0; i < COLS; i++) {
      const turn = (i % RADIAL) / RADIAL;
      const at = (mirror ? (1 - turn) % 1 : turn) * VEIN_P;
      const lo = Math.floor(at) % VEIN_P;
      this.veinAt[i * 2] = lo;
      this.veinAt[i * 2 + 1] = (lo + 1) % VEIN_P;
      this.veinMix[i] = at - Math.floor(at);
    }
  }

  /**
   * `erect` runs from 0 (soft) to 1 (fully erect); by default it follows the state.
   * `fore` is how far the foreskin of an uncircumcised model is drawn back: 0 covers the head, 1 bares it.
   */
  setShape(length: number, girth: number, firmness: Firmness, cut = true, taper = 0, erect?: number, fore = 0): void {
    const e = erect ?? -1;
    if (
      length === this.length &&
      girth === this.girth &&
      firmness === this.firmness &&
      cut === this.cut &&
      taper === this.taper &&
      e === this.erect &&
      fore === this.fore
    ) {
      return;
    }
    this.length = length;
    this.girth = girth;
    this.firmness = firmness;
    this.cut = cut;
    this.taper = taper;
    this.erect = e;
    this.fore = fore;
    Object.assign(this.chain.tuning, TUNING[firmness]);
    this.profile = makeProfile(length, girth, firmness, cut, taper, erect, fore);
    this.build();
  }

  setTone(tone: THREE.ColorRepresentation): void {
    this.tone.set(tone);
    if (this.profile) this.build();
  }

  /** How far the surface reaches along the axis from the base, in cm: the length, plus any foreskin beyond the tip. */
  get extent(): number {
    return this.length + (this.profile?.over ?? 0);
  }

  /** The circumference of the mesh at mid-shaft, measured round its own vertices. */
  midGirth(): number {
    const row = MID_RING * COLS;
    let sum = 0;
    for (let i = 0; i < RADIAL; i++) {
      sum += Math.hypot(this.offA[row + i + 1] - this.offA[row + i], this.offB[row + i + 1] - this.offB[row + i]);
    }
    return sum;
  }

  /** The furthest any vertex lies along the axis, in cm from the base, for the bare head alone or for everything. */
  furthest(bareOnly = false): number {
    let far = -Infinity;
    for (let j = RINGS_SHAFT; j < RINGS; j++) {
      if (bareOnly && !this.bareRing[j]) continue;
      for (let i = 0; i < RADIAL; i++) far = Math.max(far, this.ringY[j] + this.offT[j * COLS + i]);
    }
    return far;
  }

  /** The furthest any vertex lies from the axis, in cm, among the rings at least `beyond` along from the base. */
  widest(beyond = 0): number {
    let wide = 0;
    for (let j = 0; j < RINGS; j++) {
      if (this.ringY[j] < beyond) continue;
      for (let i = 0; i < RADIAL; i++) wide = Math.max(wide, Math.hypot(this.offA[j * COLS + i], this.offB[j * COLS + i]));
    }
    return wide;
  }

  /** Where it stands: base point, axis, and which way the underside faces. */
  setFrame(base: THREE.Vector3, dir: THREE.Vector3, under: THREE.Vector3, bend?: THREE.Vector3): void {
    this.base.copy(base);
    this.dir.copy(dir);
    this.under.copy(under);
    this.chain.setRest(base, dir, this.length, bend);
  }

  get tip(): THREE.Vector3 {
    const k = (this.chain.n - 1) * 3;
    return tmpTip.set(this.chain.pos[k], this.chain.pos[k + 1], this.chain.pos[k + 2]);
  }

  /** Lay out the rings, then shape and colour every one. */
  private build(): void {
    const p = this.profile;
    const { R, neck, head } = p;

    // The shaft: the rounded underside of the root, then evenly to the middle, where one ring lies
    // exactly, and on to where the detail of the head begins.
    const mid = neck / 2;
    const start = Math.max(neck - 1.3 * R, neck * 0.62);
    for (let j = 0; j < RINGS_SHAFT; j++) {
      if (j < PAD) this.ringY[j] = 0;
      else if (j <= MID_RING) this.ringY[j] = mid * Math.pow((j - PAD) / RINGS_LOW, 1.15);
      else this.ringY[j] = mid + ((start - mid) * (j - MID_RING)) / RINGS_HIGH;
    }
    const bareFrom = this.layHead((start - neck) / head);
    for (let k = 0; k < RINGS_HEAD; k++) {
      this.ringY[RINGS_SHAFT + k] = neck + HU[k] * head;
      this.bareRing[RINGS_SHAFT + k] = HC[k] === 0 && HM[k] === 0 ? 1 : 0;
    }

    const shade = this.tone.getHSL(hsl);
    const e = p.e;
    // Skin here is a shade deeper than elsewhere, and flushed when erect; the head is pinker and darker still.
    tones.shaft.setHSL((shade.h - 0.006 * e + 1) % 1, Math.min(1, shade.s * (1.02 + 0.06 * e)), shade.l * (0.985 - 0.02 * e));
    tones.head.setHSL(
      (shade.h - 0.034 - 0.01 * e + 1) % 1,
      Math.min(1, shade.s * (0.7 + 0.1 * e)),
      Math.max(0.08, shade.l * (0.85 - 0.05 * e)),
    );
    tones.inner.copy(tones.shaft).lerp(tones.head, 0.5);
    tones.vein.setRGB(tones.shaft.r * 0.76, tones.shaft.g * 0.84, tones.shaft.b * 0.96);
    tones.dark.setHSL(shade.h, shade.s, shade.l * 0.4);

    // Scale so the mid-shaft perimeter is exactly the girth: shape that ring as it comes, measure it, then shape them all.
    this.scale = 1;
    this.ring(MID_RING);
    this.scale = p.R > 0 ? this.girth / this.midGirth() : 1;
    for (let j = 0; j < RINGS; j++) this.ring(j);

    const wraps = Math.max(2, Math.round(this.girth / 3));
    for (let j = 0; j < RINGS; j++) {
      for (let i = 0; i < COLS; i++) {
        const k = j * COLS + i;
        this.uvs[k * 2] = (i / RADIAL) * wraps;
        this.uvs[k * 2 + 1] = (this.ringY[j] + this.offT[k]) / 3;
      }
    }
    this.geometry.attributes.uv.needsUpdate = true;
    this.geometry.attributes.color.needsUpdate = true;

    // Two draw groups, so the bare part of the head can take a smoother, glossier material than skin.
    const perRing = RADIAL * 6;
    const split = Math.min(RINGS - 1, RINGS_SHAFT + bareFrom);
    this.geometry.clearGroups();
    this.geometry.addGroup(0, split * perRing, 0);
    if (split < RINGS - 1) this.geometry.addGroup(split * perRing, (RINGS - 1 - split) * perRing, 1);

    const side = RADIAL / 4;
    for (let i = 0; i < this.chain.n; i++) {
      const y = Math.min(i * (this.length / SEGMENTS), this.length);
      const t = clamp01(y / neck);
      const wide = y <= neck ? shaftAt(t) * (1 + 0.14 * p.taper * (2 * t - 1)) : p.flare * dome((y - neck) / head);
      this.chain.radii[i] = Math.max(R * 0.45, R * this.scale * wide * OVAL[side]);
    }
  }

  /**
   * Lay out the rings of the head for the current shape, from `from` (a little way back along the shaft,
   * in head-lengths behind the neck) to the tip, and beyond it when a foreskin reaches further.
   * Returns the first ring of the bare head, or the count of rings when none of it is bare.
   */
  private layHead(from: number): number {
    const p = this.profile;
    const { R, head } = p;
    HC.fill(0);
    HX.fill(0);
    HR.fill(0);
    HP.fill(0);
    HD.fill(0);
    HM.fill(0);

    // How the rings are shared out between `from` and the tip.
    let total = 0;
    density[0] = 0;
    for (let k = 1; k <= DENSITY_N; k++) {
      const u = from + ((1 - from) * (k - 0.5)) / DENSITY_N;
      total += 1 + 3.6 * Math.exp(-(((u - 0.02) / 0.14) ** 2)) + 1.6 * smooth(0.72, 1, u);
      density[k] = total;
    }
    const mass = (u: number) => {
      const x = clamp01((u - from) / (1 - from)) * DENSITY_N;
      const i = Math.min(DENSITY_N - 1, Math.floor(x));
      return density[i] + (density[i + 1] - density[i]) * (x - i);
    };
    const at = (m: number) => {
      let i = 0;
      while (i < DENSITY_N - 1 && density[i + 1] < m) i++;
      const span = density[i + 1] - density[i];
      return from + ((1 - from) * (i + (span > 0 ? (m - density[i]) / span : 0))) / DENSITY_N;
    };
    /** `n` rings from `ua` to `ub`, crowded as above; the last lands on `ub` only if `closed`. */
    const spread = (first: number, n: number, ua: number, ub: number, closed: boolean) => {
      const ma = mass(ua);
      const mb = mass(ub);
      for (let k = 0; k < n; k++) HU[first + k] = at(ma + ((mb - ma) * k) / (closed ? Math.max(1, n - 1) : n));
    };

    if (p.cut) {
      spread(0, RINGS_HEAD, from, 1, true);
      // The head begins just behind its rim.
      let first = 0;
      while (first < RINGS_HEAD - 1 && HU[first] * head < -0.1 * R) first++;
      return first;
    }

    const roll = 0.03 + 0.08 * this.fore;
    if (p.over > 0) {
      // Covering: skin over the whole head, on along the gathered tip, round its rolled end and into the hollow there.
      const tube = Math.max(0, p.over - p.lip * R);
      const un = 1 + tube / head;
      const skin = RINGS_HEAD - LIP - DIMPLE;
      const onTube = Math.max(3, Math.min(18, Math.round((tube / R) * 16)));
      spread(0, skin - onTube, from, 1, false);
      for (let k = 0; k < onTube; k++) HU[skin - onTube + k] = 1 + ((un - 1) * k) / (onTube - 1);
      for (let k = 0; k < skin; k++) {
        HC[k] = 1;
        HP[k] = HU[k] < 1 ? 0.55 * smooth(p.ut, 1, HU[k]) : 0.55 + 0.45 * ((HU[k] - 1) / Math.max(1e-6, un - 1));
      }
      // The end: a rounded lip that turns in on itself, leaving a small dark hollow where the opening is.
      const endR = p.noz * (1 - TIP_TAPER);
      const centre = endR - p.lip;
      for (let m = 1; m <= LIP; m++) {
        const k = skin + m - 1;
        const a = (m / LIP) * 2.6;
        HM[k] = 1;
        HC[k] = 1;
        HP[k] = 1;
        HR[k] = centre + p.lip * Math.cos(a);
        HU[k] = un + (p.lip * R * Math.sin(a)) / head;
        HD[k] = smooth(1.5, 2.6, a) * 0.7;
      }
      const lastR = HR[skin + LIP - 1];
      const lastU = HU[skin + LIP - 1];
      for (let m = 1; m <= DIMPLE; m++) {
        const k = skin + LIP + m - 1;
        const q = m / DIMPLE;
        HM[k] = 1;
        HC[k] = 1;
        HP[k] = 1;
        HR[k] = lastR * (1 - q);
        HU[k] = lastU - (0.9 * p.lip * R * q * q) / head;
        HD[k] = 0.7 + 0.3 * q;
      }
      return RINGS_HEAD;
    }

    // Drawn back: skin as far as its rolled edge, then the bare head.
    const ue = Math.max((p.end - p.neck) / head, from * 0.55);
    const wide = (0.13 * R) / head;
    const free = RINGS_HEAD - LIP;
    const covered = mass(ue - wide) - mass(from);
    const bare = mass(1) - mass(ue);
    const nc = Math.max(6, Math.min(free - 6, Math.round((free * covered) / Math.max(1e-6, covered + bare))));
    spread(0, nc, from, ue - wide, true);
    for (let k = 0; k < nc; k++) {
      HC[k] = 1;
      // The skin thickens toward its edge, where it is rolled back on itself.
      HX[k] = roll * smooth(ue - 5 * wide, ue - wide, HU[k]);
    }
    for (let m = 1; m <= LIP; m++) {
      const k = nc + m - 1;
      const a = (m / LIP) * (Math.PI / 2);
      HU[k] = ue - wide * (1 - Math.sin(a));
      HC[k] = Math.cos(a);
      HX[k] = roll;
    }
    HC[nc + LIP - 1] = 0;
    spread(nc + LIP, free - nc, ue, 1, true);
    // The very first bare ring is the one the lip comes down onto.
    HU[nc + LIP] = ue + (HU[nc + LIP + 1] - ue) * 0.5;
    return nc + LIP - 1;
  }

  /** Shape and colour one ring. */
  private ring(j: number): void {
    const p = this.profile;
    const { R, neck, head, e } = p;
    const sc = R * this.scale;
    const row = j * COLS;
    const last = j === RINGS - 1;
    const table = veinTable();

    const k = j - RINGS_SHAFT;
    const onHead = k >= 0;
    const u = onHead ? HU[k] : (this.ringY[j] - neck) / head;
    const y = neck + u * head;
    const t = clamp01(y / neck);
    const barrel = shaftAt(t);
    const thicken = 1 + 0.14 * p.taper * (2 * t - 1);
    const onShaft = 1 - smooth(-0.3, 0.25, u);
    const cover = onHead ? HC[k] : 1;
    const closed = onHead && HM[k] === 1;

    // The root widens a little into the skin it grows out of, which is drawn with the scrotum (see sac.ts),
    // and is rounded off underneath.
    const root = 0.03 * Math.exp(-Math.pow(Math.max(0, y) / (0.42 * R), 1.4));
    const deep = Math.min(0.18 * R, 0.3);
    const padR = j === 0 ? 0.5 : j === 1 ? 0.9 : j === 2 ? 0.99 : 1;
    const padT = j === 0 ? -deep : j === 1 ? -0.82 * deep : j === 2 ? -0.36 * deep : 0;

    // Veins stand out along the shaft, more when erect, and fade before the root and the rim.
    const veinAmp = (0.018 + 0.046 * e) * smooth(0.0, 0.08, t) * (1 - smooth(0.86, 0.97, t)) * (u < 0 ? 1 : 0);
    const vt = t * (VEIN_T - 1);
    const v0 = Math.min(VEIN_T - 2, Math.floor(vt));
    const vf = vt - v0;

    // Slack skin lies in fine creases around the shaft, most at the root and behind the head.
    const crease =
      p.slack *
      0.0065 *
      (1 + 1.1 * Math.exp(-((y / (1.3 * R)) ** 2)) + 0.6 * Math.exp(-(((neck - y) / (1.1 * R)) ** 2)) * (u < 0.3 ? 1 : 0)) *
      (1 - smooth(0.2, 0.7, u)) *
      (1 - smooth(0, 0.3, e));
    // Which rows of the crease table this ring falls between.
    const folds = crease > 0 ? creaseTable() : null;
    const cq = ((((Math.max(0, y) / Math.max(0.3 * R, 0.36)) % CREASE_FOLDS) + CREASE_FOLDS) % CREASE_FOLDS) * CREASE_STEPS;
    const c0 = Math.min(CREASE_ROWS - 1, Math.floor(cq));
    const cf = cq - c0;

    const win = Math.exp(-(((u - 0.1) / 0.3) ** 2));
    const dipWidth = (0.35 * R) / head;
    const ramp = 0.3 + 0.5 * p.slack;
    const pleat = (0.035 + 0.05 * p.slack) * (onHead ? HP[k] : 0);
    // Where the gathered tip of a foreskin ends, in head-lengths from the neck, and its radius there.
    const tipEnd = 1 + Math.max(0, p.over - p.lip * R) / head;
    const tipR = p.noz * (1 - TIP_TAPER);
    // The whole head leans toward the underside as it nears its tip, and anything beyond the tip follows.
    const drop = DROP * sc * Math.pow(smooth(0.15, 1, u), 1.5);

    // Colour that depends only on how far along it is.
    const rootShade = 1 - 0.12 * Math.exp(-((Math.max(0, y) / (1.3 * R)) ** 2)) - (j < PAD ? 0.12 : 0);
    const my = y * 2.1;
    const sy = Math.sin(my);
    const cy = Math.cos(my);
    const c = this.colors;
    const { shaft, head: headTone, inner, vein, dark } = tones;

    for (let i = 0; i < COLS; i++) {
      const q = row + i;
      let rho: number;
      let lean = padT;
      let r = shaft.r;
      let g = shaft.g;
      let b = shaft.b;
      let lit = rootShade * (1 + 0.03 * (sy * COS3[i] + cy * SIN3[i]) + 0.02 * (cy * COS[i] - sy * SIN[i]));
      const flare = 1 + (p.flare - 1) * (1 - 0.7 * UNDER[i]);
      const neckR = 0.985 - p.sulcus * (1 - 0.6 * UNDER[i]);

      // Skin of the shaft: veins and creases, and the seam along the underside.
      let relief = 0;
      if (veinAmp > 0) {
        const a0 = v0 * VEIN_P;
        const a1 = a0 + VEIN_P;
        const c0 = this.veinAt[i * 2];
        const c1 = this.veinAt[i * 2 + 1];
        const m = this.veinMix[i];
        const lo = table[a0 + c0] + (table[a0 + c1] - table[a0 + c0]) * m;
        const hi = table[a1 + c0] + (table[a1 + c1] - table[a1 + c0]) * m;
        const height = lo + (hi - lo) * vf;
        relief += veinAmp * height;
        const tint = (0.32 + 0.28 * e) * height * smooth(0.0, 0.08, t);
        r += (vein.r - r) * tint;
        g += (vein.g - g) * tint;
        b += (vein.b - b) * tint;
      }
      if (folds) {
        const lo = folds[c0 * COLS + i];
        const w = lo + (folds[(c0 + 1) * COLS + i] - lo) * cf;
        relief += crease * w;
        lit *= 1 + 3.2 * crease * w;
      }

      if (closed) {
        // The closed end of a foreskin: a radius given outright, gathered into folds.
        rho = HR[k] * (1 + pleat * PLEAT[i]);
        lit *= 1 + 1.6 * pleat * PLEAT[i];
        const deepen = HD[k];
        r += (inner.r - r) * 0.3 + (dark.r - r) * deepen;
        g += (inner.g - g) * 0.3 + (dark.g - g) * deepen;
        b += (inner.b - b) * 0.3 + (dark.b - b) * deepen;
      } else if (!onHead) {
        rho = (barrel * (1 + root * (1 + 0.45 * UNDER[i] + 0.2 * TOP[i])) + relief) * padR;
        lit *= 1 - 0.1 * SEAM[i];
      } else {
        // Features of the head sit further forward underneath and further back on top.
        const uu = u - win * (SLANT * COS[i] + VEE * UNDER[i]);
        // The bare head: the groove behind the rim, the rim, then the dome.
        let bare: number;
        let smoothHead: number;
        if (uu <= 0) {
          const dip = Math.exp(-((uu / dipWidth) ** 2));
          bare = barrel + (neckR - barrel) * dip;
          // The cord that ties the foreskin to the head bridges the groove underneath.
          bare += 0.065 * CORD[i] * dip;
          smoothHead = bare;
        } else {
          // The rim is a rounded bead: steep where it rises out of the groove, level along its crest.
          const crest = (0.015 + 0.02 * e) * (1 - 0.8 * UNDER[i]);
          if (uu < RIM_AT) {
            const q = uu / RIM_AT;
            smoothHead = neckR + (flare + crest - neckR) * Math.sqrt(q * (2 - q));
          } else smoothHead = flare * dome((uu - RIM_AT) / (1 - RIM_AT)) + crest * Math.exp(-(((uu - RIM_AT) / 0.08) ** 2));
          // Underneath, the two halves of the head meet in a cleft.
          const band = smooth(0.0, 0.16, uu) * (1 - smooth(0.42, 0.85, uu));
          bare = smoothHead + (0.03 * LOBE[i] - 0.075 * CLEFT[i]) * band + 0.065 * CORD[i] * (1 - smooth(0, 0.14, uu));
        }
        const leanBare = uu > 0 ? -UNDERCUT * sc * Math.max(0, smoothHead - neckR) * (1 - smooth(RIM_AT, 0.45, uu)) : 0;

        // Colour of the bare head and of what lies just behind it.
        let br: number;
        let bg: number;
        let bb: number;
        let bl = lit;
        {
          const isHead = smooth(-0.05, 0.1, uu);
          const back = (-uu * head) / R;
          // Behind the rim: the pinker inner skin a circumcision leaves, as far as its scar; or, with a
          // foreskin drawn back, the inner face of it.
          const pink = p.cut ? 0.75 * (1 - smooth(0.1, 1.0, back)) : 1;
          const mix = Math.max(isHead, 0);
          br = shaft.r + (inner.r - shaft.r) * pink;
          bg = shaft.g + (inner.g - shaft.g) * pink;
          bb = shaft.b + (inner.b - shaft.b) * pink;
          br += (headTone.r - br) * mix;
          bg += (headTone.g - bg) * mix;
          bb += (headTone.b - bb) * mix;
          if (p.cut) bl *= 1 - 0.06 * Math.exp(-(((back - 0.92) / 0.07) ** 2));
          bl *= 1 - 0.07 * SEAM[i] * (1 - isHead);
          // Deepest in the groove and under the rim's overhang; a touch lighter toward the tip.
          bl *= 1 - 0.2 * Math.exp(-(((uu + 0.01) / 0.065) ** 2)) * (1 - 0.5 * UNDER[i]);
          bl *= 1 - 0.05 * Math.exp(-(((uu - RIM_AT) / 0.06) ** 2));
          bl *= 1 + 0.07 * smooth(0.3, 1, uu) * isHead;
          bl *= 1 - 0.1 * CLEFT[i] * smooth(0.0, 0.16, uu) * (1 - smooth(0.42, 0.85, uu));
        }

        if (cover > 0) {
          // Skin over the head: it bridges the groove, lets the rim show through as a soft swell, and
          // from where it leaves the dome runs in to its gathered tip.
          let skin: number;
          if (uu <= RIM_AT) {
            const top = flare + (0.015 + 0.02 * e) * (1 - 0.8 * UNDER[i]);
            skin = Math.max(bare, barrel + (top - barrel) * smooth(-ramp, RIM_AT, uu));
          } else skin = smoothHead;
          skin += p.thick * smooth(-ramp, 0, uu);
          if (p.noz > 0) {
            // From where it leaves the dome, one hollow curve in to the end of the gathered tip.
            const along = u >= 1 ? u : uu;
            if (along > p.ut) {
              const z = clamp01((tipEnd - along) / (tipEnd - p.ut));
              const run = tipR + (flare * p.dt + p.thick - tipR) * Math.pow(z, 1.7);
              skin = u >= 1 ? run : Math.max(skin, run);
            }
            skin *= 1 + pleat * PLEAT[i];
            lit *= 1 + 1.6 * pleat * PLEAT[i];
          }
          // Bunched skin behind a rolled edge lies in a fold or two.
          const extra = HX[k];
          if (extra > 0 && cover === 1) {
            const d = ((p.end - y) / R) * 1.0;
            skin += extra * 0.5 * this.fore * Math.exp(-d / 0.6) * Math.cos((TAU * d) / 0.3) * smooth(0.1, 0.25, d);
          }
          skin += relief * (1 - smooth(0.1, 0.5, uu));
          rho = bare + (skin + extra - bare) * cover;
          lean += leanBare * (1 - cover);
          // Toward its end the skin is thinner and pinker, and it throws a shadow where its edge meets the head.
          const thin = 0.28 * HP[k];
          const sr = r + (inner.r - r) * thin;
          const sg = g + (inner.g - g) * thin;
          const sb = b + (inner.b - b) * thin;
          const edge = 1 - 0.3 * (1 - cover) * cover * 4 * 0.5;
          r = (br + (sr - br) * cover) * edge;
          g = (bg + (sg - bg) * cover) * edge;
          b = (bb + (sb - bb) * cover) * edge;
          lit = bl + (lit * (1 - 0.07 * SEAM[i]) - bl) * cover;
        } else {
          rho = bare + relief * (1 - smooth(-0.4, -0.05, uu));
          lean += leanBare;
          r = br;
          g = bg;
          b = bb;
          lit = bl;
          // A shadow at the foot of a rolled-back foreskin.
          if (!p.cut) lit *= 1 - 0.16 * Math.exp(-((((y - p.end) / R) / 0.09) ** 2));
        }
      }

      const out = last ? 0 : sc * rho * thicken * OVAL[i] * (1 + p.ridge * UNDER[i] * onShaft);
      const ca = COS[i] * out + drop;
      const cb = SIN[i] * out;
      this.offA[q] = ca;
      this.offB[q] = cb;

      // The opening: a short slit across the tip of a bare head, set a little way in.
      if (onHead && !closed && cover === 0 && u > 0.88) {
        const slit = Math.exp(-((cb / (0.05 * R)) ** 2)) * Math.exp(-((ca / (0.2 * R)) ** 2)) * smooth(0.9, 0.97, u);
        r += (dark.r - r) * slit * 0.8;
        g += (dark.g - g) * slit * 0.8;
        b += (dark.b - b) * slit * 0.8;
        lean -= 0.04 * R * slit;
      }
      this.offT[q] = lean;
      c[q * 3] = r * lit;
      c[q * 3 + 1] = g * lit;
      c[q * 3 + 2] = b * lit;
    }
  }

  /** Wrap the surface around the chain's current curve. */
  deform(): void {
    const { pos, n, seg } = this.chain;
    const P = this.positions;
    const N = this.normals;
    const L = this.length;
    let tx = this.dir.x;
    let ty = this.dir.y;
    let tz = this.dir.z;
    let ax = this.under.x;
    let ay = this.under.y;
    let az = this.under.z;
    // b = a × t completes the frame.
    let bx = ay * tz - az * ty;
    let by = az * tx - ax * tz;
    let bz = ax * ty - ay * tx;

    for (let j = 0; j < RINGS; j++) {
      // A ring beyond the tip of the head, on the foreskin, carries straight on from where the chain ends.
      const along = this.ringY[j];
      const past = along > L ? along - L : 0;
      const f = Math.max(0, Math.min((along - past) / seg, n - 1 - 1e-5));
      const k = Math.floor(f);
      const t = f - k;
      const i1 = k * 3;
      const i2 = (k + 1) * 3;
      let cx = 0;
      let cy = 0;
      let cz = 0;
      let dx = 0;
      let dy = 0;
      let dz = 0;
      for (let a = 0; a < 3; a++) {
        const p1 = pos[i1 + a];
        const p2 = pos[i2 + a];
        const p0 = k > 0 ? pos[i1 - 3 + a] : 2 * p1 - p2;
        const p3 = k + 2 < n ? pos[i2 + 3 + a] : 2 * p2 - p1;
        const c1 = -p0 + p2;
        const c2 = 2 * p0 - 5 * p1 + 4 * p2 - p3;
        const c3 = -p0 + 3 * p1 - 3 * p2 + p3;
        const v = 0.5 * (2 * p1 + c1 * t + c2 * t * t + c3 * t * t * t);
        const d = 0.5 * (c1 + 2 * c2 * t + 3 * c3 * t * t);
        if (a === 0) {
          cx = v;
          dx = d;
        } else if (a === 1) {
          cy = v;
          dy = d;
        } else {
          cz = v;
          dz = d;
        }
      }
      const dl = Math.hypot(dx, dy, dz) || 1e-6;
      dx /= dl;
      dy /= dl;
      dz /= dl;
      cx += dx * past;
      cy += dy * past;
      cz += dz * past;

      // Carry the frame along without twisting: rotate it by the turn from the last tangent to this one.
      let kx = ty * dz - tz * dy;
      let ky = tz * dx - tx * dz;
      let kz = tx * dy - ty * dx;
      const sin = Math.hypot(kx, ky, kz);
      if (sin > 1e-7) {
        const cos = tx * dx + ty * dy + tz * dz;
        kx /= sin;
        ky /= sin;
        kz /= sin;
        const dotA = kx * ax + ky * ay + kz * az;
        const rx = ky * az - kz * ay;
        const ry = kz * ax - kx * az;
        const rz = kx * ay - ky * ax;
        ax = ax * cos + rx * sin + kx * dotA * (1 - cos);
        ay = ay * cos + ry * sin + ky * dotA * (1 - cos);
        az = az * cos + rz * sin + kz * dotA * (1 - cos);
        bx = ay * dz - az * dy;
        by = az * dx - ax * dz;
        bz = ax * dy - ay * dx;
      }
      tx = dx;
      ty = dy;
      tz = dz;

      const row = j * COLS;
      for (let i = 0; i < COLS; i++) {
        const a = this.offA[row + i];
        const b = this.offB[row + i];
        const c = this.offT[row + i];
        const q = (row + i) * 3;
        P[q] = cx + ax * a + bx * b + dx * c;
        P[q + 1] = cy + ay * a + by * b + dy * c;
        P[q + 2] = cz + az * a + bz * b + dz * c;
      }
      if (j === RINGS - 1) {
        for (let i = 0; i < COLS; i++) {
          const q = (row + i) * 3;
          N[q] = dx;
          N[q + 1] = dy;
          N[q + 2] = dz;
        }
      }
    }

    // Normals from the neighbours around and along.
    for (let j = 0; j < RINGS - 1; j++) {
      const up = Math.min(j + 1, RINGS - 1) * COLS;
      const down = Math.max(j - 1, 0) * COLS;
      const row = j * COLS;
      for (let i = 0; i < COLS; i++) {
        const il = ((i - 1 + RADIAL) % RADIAL) * 3;
        const ir = ((i + 1) % RADIAL) * 3;
        const r3 = row * 3;
        const ux = P[r3 + ir] - P[r3 + il];
        const uy = P[r3 + ir + 1] - P[r3 + il + 1];
        const uz = P[r3 + ir + 2] - P[r3 + il + 2];
        const iu = (up + (i % RADIAL)) * 3;
        const id = (down + (i % RADIAL)) * 3;
        const vx = P[iu] - P[id];
        const vy = P[iu + 1] - P[id + 1];
        const vz = P[iu + 2] - P[id + 2];
        let nx = vy * uz - vz * uy;
        let ny = vz * ux - vx * uz;
        let nz = vx * uy - vy * ux;
        const nl = Math.hypot(nx, ny, nz) || 1;
        nx /= nl;
        ny /= nl;
        nz /= nl;
        const q = (row + i) * 3;
        N[q] = nx;
        N[q + 1] = ny;
        N[q + 2] = nz;
      }
    }

    this.geometry.attributes.position.needsUpdate = true;
    this.geometry.attributes.normal.needsUpdate = true;
    const s = this.geometry.boundingSphere!;
    s.center.copy(this.base).addScaledVector(this.dir, this.extent / 2);
    s.radius = this.extent * 0.75 + this.profile.R * 2;
  }
}

const tmpTip = new THREE.Vector3();
