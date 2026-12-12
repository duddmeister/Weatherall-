/**
 * The geometry behind the chest models, kept free of any rendering so the
 * numbers (projection, volume) can be worked out and tested on their own.
 *
 * A model is a torso from the waist to the neck, with a breast either side.
 * It is built so that a tape measure gives back the two numbers it was made
 * from: the outline at the under-bust line has exactly the under-bust
 * circumference, and a tape pulled around the fullest part (bridging the gap
 * between the breasts, as a real tape does) has exactly the bust
 * circumference. Everything else is proportion.
 *
 * A breast is not a bump pushed straight out of the chest: that turns into a
 * cone as it grows. It is a rounded cap standing on a patch of the chest. A
 * small one is a shallow cap that runs smoothly into the chest everywhere but
 * underneath; as it fills, the cap passes a half-ball and becomes a bulb wider
 * than the patch it stands on, the patch itself spreads, and the whole of it
 * hangs lower under its own weight.
 *
 * Local axes: y up from the foot of the model, z out of the chest, x across it. Units cm.
 */

export interface BustSize {
  under: number;
  bust: number;
}

/** The things about one's own shape that the two tape measurements do not capture. */
export interface BustForm {
  /** How much larger the left breast is than the right, as a fraction; negative when the right is larger. */
  skew: number;
  /** -1 set close together, +1 set wide apart. */
  spread: number;
  /** How they sit: -1 held high, as in a firm bra; +1 hanging low. Left out or 0, the model's own guess for the size. */
  sag?: number;
}

export const EVEN: BustForm = { skew: 0, spread: 0 };

/** Depth of the ribcage as a share of its width, and how square its outline is, at the under-bust line. */
const DEPTH = 0.7;
const SQUARENESS = 0.8;
/**
 * How much bigger the bare chest is at the fullest part than at the under-bust line.
 *
 * This and the footprint below are set against the one study that reports the two tape
 * measurements and scanned breasts for the same women (Coltman 2022, 97 soldiers: under-bust
 * 76.9 cm and bust 89.7 cm on average, with breasts standing 4.35 cm out from the chest wall,
 * 15.2 cm tall and 365 mL each).
 */
const CHEST_FLARE = 1.075;

/**
 * How far below the under-bust line the model starts, for an average build: at the waist, or
 * lower when the breasts hang lower, so that there is always body behind them. Then how far
 * above the line the neck is cut.
 */
const BELOW = 9.5;
const BELOW_MOST = 16;
const ABOVE = 26.4;
/** The slope above a breast has run out by here, under the collarbones. */
const SLOPE_TOP = 19.5;

/**
 * The torso up its height, for an average build: height from the under-bust line in cm, then
 * width and depth as multiples of the under-bust outline, how square the outline is, and how
 * far its centre sits forward. Waist, ribcage, chest, shoulders with the arms left off, neck.
 */
const PROFILE: number[][] = [
  [-BELOW_MOST, 1.0, 0.95, 0.86, 0.15],
  [-13, 0.95, 0.9, 0.87, 0.3],
  [-9, 0.9, 0.84, 0.88, 0.35],
  [-4, 0.955, 0.925, 0.82, 0.2],
  [0, 1, 1, SQUARENESS, 0],
  [6.5, CHEST_FLARE, CHEST_FLARE, SQUARENESS, 0],
  [12, 1.11, 1.03, SQUARENESS, -0.5],
  [17, 1.19, 0.905, 0.82, -1.0],
  [20.5, 1.245, 0.726, 0.88, -1.3],
  [22.3, 1.19, 0.6, 0.93, -1.3],
  [23.4, 0.97, 0.537, 0.97, -1.1],
  [24.4, 0.7, 0.516, 1, -0.6],
  [25.4, 0.48, 0.526, 1, -0.2],
  [ABOVE, 0.405, 0.547, 1, 0.1],
];

/** Where each breast's peak sits round the chest from the midline, as a share of the under-bust. */
const SPACING = 0.123;
/** How far each breast points outward rather than straight ahead (sideways per unit forward), and how much more when full. */
const SPLAY = 0.2;
const SPLAY_FULL = 0.1;
/** How gently the sides of a breast run into the chest where they are slope and not cap. */
const SIDE = 1.6;
/** How much flatter in front than a ball the cap of a small breast is, and how much of that a full one loses. */
const FLAT = 1.7;
const FLAT_LOST = 0.6;
/** How wide, in cm, the turn is where a breast meets the chest. */
const CREASE = 0.55;
/** How far apart, in cm, the rows are that a level cut through the model is found from. */
const CUT_ROWS = 1;

/** How the slope of a breast falls away where it is not a cap: a power above 2 keeps the front broad. */
const BROAD = 2.3;
/** The mesh is drawn finer near the peak, where the nipple is, by this much. */
const NEAR_PEAK = 0.62;
/** The two breasts never come closer to the middle of the chest than this, in cm. */
const CLEFT = 0.45;

export interface Shape {
  under: number;
  bust: number;
  /** Vertical scale relative to an average build. */
  kv: number;
  /** Half-width and half-depth of the outline at the under-bust line. */
  a: number;
  b: number;
  /** Heights from the foot of the model: the under-bust line, the middle of the breast's footprint, the top. */
  fold: number;
  apex: number;
  top: number;
  /** How far the breasts stand out from the chest wall, on average and for the left (+x) and right. */
  projection: number;
  pL: number;
  pR: number;
  /** How far its own weight pulls each peak down, in cm. Fuller breasts hang lower. */
  sagL: number;
  sagR: number;
  /** Where each breast's peak sits around the chest, as arc length from the midline. */
  spacing: number;
  /** Radii of the breast's footprint: toward the midline, outward, upward, downward. */
  rIn: number;
  rOut: number;
  rUp: number;
  rDown: number;
  /** 0 as they hang by themselves, up to 1 held high and round as in a firm bra. */
  firm: number;
}

const TAU = Math.PI * 2;
const spow = (v: number, e: number) => (v < 0 ? -Math.pow(-v, e) : Math.pow(v, e));
const smooth = (a: number, b: number, x: number) => {
  const t = x <= a ? 0 : x >= b ? 1 : (x - a) / (b - a);
  return t * t * (3 - 2 * t);
};

function catmull(points: number[][], x: number, k: number): number {
  const n = points.length;
  if (x <= points[0][0]) return points[0][k];
  if (x >= points[n - 1][0]) return points[n - 1][k];
  let i = 0;
  while (x > points[i + 1][0]) i++;
  const p1 = points[i];
  const p2 = points[i + 1];
  const p0 = points[Math.max(0, i - 1)];
  const p3 = points[Math.min(n - 1, i + 2)];
  const t = (x - p1[0]) / (p2[0] - p1[0]);
  // Tangents from the neighbours, scaled to this span.
  const m1 = ((p2[k] - p0[k]) / (p2[0] - p0[0])) * (p2[0] - p1[0]);
  const m2 = ((p3[k] - p1[k]) / (p3[0] - p1[0])) * (p2[0] - p1[0]);
  const t2 = t * t;
  const t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * p1[k] + (t3 - 2 * t2 + t) * m1 + (-2 * t3 + 3 * t2) * p2[k] + (t3 - t2) * m2;
}

/** The profile, sampled once: it is looked up for every point of every model. */
const STEP = 0.125;
const TABLE_N = Math.round((BELOW_MOST + ABOVE) / STEP) + 1;
const TABLE = (() => {
  const out = new Float32Array(TABLE_N * 4);
  for (let i = 0; i < TABLE_N; i++) {
    const v = -BELOW_MOST + i * STEP;
    for (let k = 0; k < 4; k++) out[i * 4 + k] = catmull(PROFILE, v, k + 1);
  }
  return out;
})();

/** Width, depth, squareness and centre of the outline at a height, into `out`. */
function profileAt(s: Shape, y: number, out: Float64Array): void {
  const f = ((y - s.fold) / s.kv + BELOW_MOST) / STEP;
  const i = f <= 0 ? 0 : f >= TABLE_N - 1 ? TABLE_N - 2 : Math.floor(f);
  const t = f <= 0 ? 0 : f >= TABLE_N - 1 ? 1 : f - i;
  const q = i * 4;
  out[0] = s.a * (TABLE[q] + (TABLE[q + 4] - TABLE[q]) * t);
  out[1] = s.b * (TABLE[q + 1] + (TABLE[q + 5] - TABLE[q + 1]) * t);
  out[2] = TABLE[q + 2] + (TABLE[q + 6] - TABLE[q + 2]) * t;
  out[3] = s.kv * (TABLE[q + 3] + (TABLE[q + 7] - TABLE[q + 3]) * t);
}

/** Angles around the outline, crowded toward the front where the detail is. 0 is the front midline. */
export function angles(cols: number): Float32Array {
  const out = new Float32Array(cols);
  for (let i = 0; i < cols; i++) {
    const u = i / cols;
    out[i] = TAU * u - 0.6 * Math.sin(TAU * u);
  }
  return out;
}

/** Perimeter of the unit outline (half-width 1, half-depth DEPTH). */
const UNIT_PERIMETER = (() => {
  let sum = 0;
  let px = 0;
  let pz = DEPTH;
  const n = 2000;
  for (let i = 1; i <= n; i++) {
    const phi = (i / n) * TAU;
    const x = spow(Math.sin(phi), SQUARENESS);
    const z = DEPTH * spow(Math.cos(phi), SQUARENESS);
    sum += Math.hypot(x - px, z - pz);
    px = x;
    pz = z;
  }
  return sum;
})();

/** How far a breast hangs for how far it stands out, left to itself: the fuller, the steeper it tips. */
const sagOf = (p: number) => p * Math.tan(((Math.min(40, 5 + 2.5 * p) * Math.PI) / 180));

function shapeAt(under: number, bust: number, projection: number, form: BustForm = EVEN): Shape {
  // "Left is x larger than right" as a share either side of the average.
  const d = form.skew / (2 + form.skew);
  const spacing = SPACING * under * (1 + 0.2 * form.spread);
  const kv = 0.5 + 0.5 * (under / 76);
  const a = under / UNIT_PERIMETER;
  const p = projection;
  const lean = Math.min(1, Math.max(-1, form.sag ?? 0));
  // More or less than the usual hang for the size.
  const hang = 1 + 0.9 * lean;
  const big = p * (1 + Math.abs(d));
  // The model reaches down as far as its breasts need, and they hang no further than it can reach.
  const room = (below: number) => (below - 2.5 - 0.25 * big) / 0.9;
  const most = Math.max(0, room(BELOW_MOST * kv));
  const sagL = Math.min(sagOf(p * (1 + d)) * hang, most);
  const sagR = Math.min(sagOf(p * (1 - d)) * hang, most);
  const fold = Math.max(BELOW * kv, 0.9 * Math.max(sagL, sagR) + 0.25 * big + 2.5);
  const apex = fold + 5.3 * kv + 0.2 * p;
  const top = fold + ABOVE * kv;
  return {
    under,
    bust,
    kv,
    a,
    b: a * DEPTH,
    fold,
    apex,
    top,
    projection: p,
    pL: p * (1 + d),
    pR: p * (1 - d),
    sagL,
    sagR,
    spacing,
    // The patch a breast stands on spreads as it fills: toward the middle until the two nearly
    // meet, and round the side of the chest toward the arm.
    rIn: Math.min(spacing - 0.006 * under, spacing - 0.018 * under + 0.07 * p),
    rOut: Math.min(0.08 * under + 0.05 * p + 0.2 * Math.max(0, p - 5), 0.275 * under - spacing),
    // The slope above never reaches the collarbones, however full the breast.
    rUp: Math.max(2, Math.min(0.108 * under + 0.12 * p, fold + SLOPE_TOP * kv - apex)),
    rDown: 5.3 * kv + 0.2 * p,
    firm: Math.max(0, -lean),
  };
}

/** Half-width and half-depth of the bare chest at a height. */
export function chestAt(s: Shape, y: number): [number, number] {
  profileAt(s, y, PR);
  return [PR[0], PR[1]];
}
const PR = new Float64Array(4);
const PR2 = new Float64Array(4);

/** What one breast needs to be worked out, gathered once for a row of points. */
interface Mound {
  p: number;
  sag: number;
  /** How much of a cap it is, and not a slope, toward the arm, toward the middle and upward. */
  wLat: number;
  wMed: number;
  wUp: number;
  /** How quickly the slope above runs out. */
  kUp: number;
  /** The direction it stands out in: forward and a little to its own side. */
  outX: number;
  outZ: number;
}

function moundOf(s: Shape, side: 1 | -1): Mound {
  const p = side > 0 ? s.pL : s.pR;
  const sag = side > 0 ? s.sagL : s.sagR;
  const tip = p > 0 ? Math.min(1, sag / p) : 0;
  const splay = SPLAY + SPLAY_FULL * smooth(5, 13, p) * (1 - 0.6 * s.firm);
  const len = Math.hypot(splay, 1);
  return {
    p,
    sag,
    wLat: 0.9 * smooth(0.6, 1.5, p / s.rOut),
    wMed: 0.95 * smooth(0.75, 1.6, p / s.rIn),
    wUp: 0.14 * smooth(0.7, 1.6, p / s.rUp) + 0.5 * s.firm * smooth(0.3, 0.9, p / s.rUp),
    kUp: 2 + 0.5 * tip - 0.5 * s.firm,
    outX: (side * splay) / len,
    outZ: 1 / len,
  };
}

/**
 * How much of the way down a point of a breast has settled, for how far up the breast it is.
 * The bulk of it comes down nearly as one, keeping its round end; it is the part nearest the
 * chest that stretches, as skin does where a weight hangs from it.
 */
export const settled = (eta: number) => 1 - (1 - eta) * (1 - eta) * (1 - 0.5 * eta);

/** Where on a breast a point of its footprint ends up: how far from the middle (1 at the edge) and how high (1 at the peak). */
const MER = new Float64Array(2);

/**
 * The outline of a breast along one direction from its peak (`ux` toward the arm, `uy` upward),
 * at `tau` of the way out to the edge of its footprint, which is `reach` cm away that way.
 *
 * Underneath it is a cap of a ball squashed a little flat: shallow when the breast is small,
 * past a half-ball and wider than its footprint when it is full. Above it is a long slope that
 * runs into the chest without an edge. The sides lie between the two, more cap the fuller it is.
 */
function meridian(m: Mound, ux: number, uy: number, reach: number, tau: number): void {
  const side = ux > 0 ? m.wLat : m.wMed;
  const across = side + (m.wLat + m.wMed - 2 * side) * 0.5 * (1 - Math.abs(ux));
  let w: number;
  if (uy < 0) {
    const d = -uy;
    w = across + (1 - across) * d * d * (3 - 2 * d);
  } else {
    w = across + (m.wUp - across) * uy * uy * (3 - 2 * uy);
  }
  const k = uy > 0 ? SIDE + (m.kUp - SIDE) * uy : SIDE;
  const slope = Math.pow(Math.max(0, 1 - Math.pow(tau, BROAD)), k);
  // The cap: flatter in front than a ball would be, so it is full and not pointed.
  const full = FLAT - FLAT_LOST * smooth(0.55, 1.5, m.p / reach);
  const alpha = 2 * Math.atan(Math.min(3.1, (full * m.p) / reach));
  if (alpha < 1e-3) {
    MER[0] = tau;
    MER[1] = slope + (1 - tau * tau - slope) * w;
  } else {
    const sin = Math.sin(alpha);
    const cos = Math.cos(alpha);
    const at = alpha * tau;
    const rho = Math.sin(at) / sin;
    const eta = (Math.cos(at) - cos) / (1 - cos);
    MER[0] = tau + (rho - tau) * w;
    MER[1] = slope + (eta - slope) * w;
  }
  // Where it meets the chest, skin turns through a tight curve and not a knife edge: over the
  // last half centimetre or so the breast eases down onto the chest.
  const edge = Math.min(0.15, CREASE / reach);
  if (tau > 1 - edge) {
    const e = (tau - (1 - edge)) / edge;
    const ease = 1 - e * e;
    MER[0] = tau + (MER[0] - tau) * ease;
    MER[1] *= ease;
  }
}

/** Low relief on the torso itself, in cm out from the surface: grooves and the collarbones. */
function relief(s: Shape, arc: number, y: number, half: number): number {
  const v = (y - s.fold) / s.kv;
  const k = s.under / 76;
  const front = Math.abs(arc) / k;
  const rear = (half - Math.abs(arc)) / k;
  let h = 0;
  // The spine.
  if (rear < 4) h -= 0.32 * Math.exp(-((rear / 1.25) ** 2)) * (1 - smooth(21, 24.5, v));
  if (front < 5) {
    // The breastbone between the breasts, and the line down the belly below it.
    h -= 0.2 * Math.exp(-((front / 1.3) ** 2)) * smooth(2, 5, v) * (1 - smooth(16, 20, v));
    h -= 0.16 * Math.exp(-((front / 1.1) ** 2)) * (1 - smooth(-5, -1, v));
    // The notch at the base of the throat.
    h -= 0.5 * Math.exp(-((front / 1.5) ** 2)) * Math.exp(-(((v - 22.6) / 1.1) ** 2));
  }
  // The collarbones, from the notch out to the shoulders.
  if (v > 18.5 && v < 24.5 && front > 1 && front < 17) {
    const line = 21.5 + 0.035 * front;
    h += 0.3 * Math.exp(-(((v - line) / 0.6) ** 2)) * smooth(1.2, 2.6, front) * (1 - smooth(11, 15.5, front));
  }
  return h * Math.min(1.3, k);
}

export interface Ring {
  /** Points of the surface, x y z, one triple per angle. With breasts on it the points do not all lie at one height. */
  xyz: Float32Array;
  /** Signed arc length of each point's place on the bare chest from the front midline. */
  arc: Float32Array;
  /** How far up the left and right breast each point is: 0 on the chest, 1 at the peak. */
  left: Float32Array;
  right: Float32Array;
}

function newRing(n: number): Ring {
  return { xyz: new Float32Array(n * 3), arc: new Float32Array(n), left: new Float32Array(n), right: new Float32Array(n) };
}

/**
 * Powers of sine and cosine for a set of angles, kept for a ladder of squareness values a step
 * apart. A row's outline is read off the two rungs either side of its own squareness, so no
 * powers are worked out twice and the outline still changes smoothly up the body.
 */
const RUNG = 1 / 64;
interface Trig {
  sx: Float32Array;
  sz: Float32Array;
}
const TRIG = new WeakMap<Float32Array, Map<number, Trig>>();

function trigFor(phis: Float32Array, rung: number): Trig {
  let ladder = TRIG.get(phis);
  if (!ladder) TRIG.set(phis, (ladder = new Map()));
  let t = ladder.get(rung);
  if (!t) {
    const sq = rung * RUNG;
    t = { sx: new Float32Array(phis.length), sz: new Float32Array(phis.length) };
    for (let i = 0; i < phis.length; i++) {
      t.sx[i] = spow(Math.sin(phis[i]), sq);
      t.sz[i] = spow(Math.cos(phis[i]), sq);
    }
    ladder.set(rung, t);
  }
  return t;
}

/** Scratch space for one row. */
let scratchN = 0;
let BX = new Float32Array(0);
let BZ = new Float32Array(0);

export interface RingOptions {
  /** Shrink the bare outline toward its centre: for the rounded edges of the cut ends. */
  scale?: number;
  /** Leave out the grooves and collarbones: they do not change what a tape reads. */
  plain?: boolean;
  /** Fill this ring instead of making a new one. */
  into?: Ring;
}

/**
 * One row of the surface: the outline of the bare chest at a height, with every point that lies
 * under a breast carried out onto it. Such a point moves along the chest as well as away from
 * it, so that the row covers the breast evenly whatever its shape.
 */
export function ringAt(s: Shape, y: number, phis: Float32Array, options: RingOptions = {}): Ring {
  const n = phis.length;
  const scale = options.scale ?? 1;
  const ring = options.into ?? newRing(n);
  if (scratchN < n) {
    BX = new Float32Array(n);
    BZ = new Float32Array(n);
    scratchN = n;
  }
  profileAt(s, y, PR);
  const a = PR[0] * scale;
  const b = PR[1] * scale;
  const zc = PR[3];
  const rung = Math.floor(PR[2] / RUNG);
  const part = PR[2] / RUNG - rung;
  const t0 = trigFor(phis, rung);
  const t1 = part > 1e-6 ? trigFor(phis, rung + 1) : t0;
  for (let i = 0; i < n; i++) {
    BX[i] = a * (t0.sx[i] + (t1.sx[i] - t0.sx[i]) * part);
    BZ[i] = b * (t0.sz[i] + (t1.sz[i] - t0.sz[i]) * part) + zc;
  }
  // Arc length from the front midline, counted positive one way round and negative the other.
  const arc = ring.arc;
  let total = 0;
  for (let i = 0; i < n; i++) {
    arc[i] = total;
    const j = i + 1 === n ? 0 : i + 1;
    const ex = BX[j] - BX[i];
    const ez = BZ[j] - BZ[i];
    total += Math.sqrt(ex * ex + ez * ez);
  }
  const half = total / 2;
  for (let i = 0; i < n; i++) if (arc[i] > half) arc[i] -= total;

  const breasts = scale === 1 && s.projection > 0;
  const mL = breasts ? moundOf(s, 1) : null;
  const mR = breasts ? moundOf(s, -1) : null;
  const up = y - s.apex;
  const ry = up > 0 ? s.rUp : s.rDown;
  const dy = up / ry;
  const inBand = breasts && dy > -1 && dy < 1;
  const xyz = ring.xyz;

  for (let i = 0; i < n; i++) {
    const q = i * 3;
    let l = 0;
    let r = 0;
    let done = false;
    if (inBand) {
      const side = arc[i] >= 0 ? 1 : -1;
      const m = side > 0 ? mL! : mR!;
      const along = (arc[i] - side * s.spacing) * side;
      const rx = along < 0 ? s.rIn : s.rOut;
      const dx = along / rx;
      const t2 = dx * dx + dy * dy;
      if (t2 < 1 && m.p > 0) {
        const t = Math.sqrt(t2);
        const ux = t > 1e-6 ? dx / t : 0;
        const uy = t > 1e-6 ? dy / t : -1;
        // Drawn a little finer near the peak.
        const tau = t * (NEAR_PEAK + (1 - NEAR_PEAK) * smooth(0, 0.7, t));
        meridian(m, ux, uy, Math.sqrt(ux * ux * rx * rx + uy * uy * ry * ry), tau);
        const eta = MER[1];
        const ratio = t > 1e-6 ? MER[0] / t : 0;
        // Its place on the chest: out from the middle of the footprint by the cap's own measure.
        // A full one reaches toward the middle of the chest, but stays on its own side of it.
        const arc2 = side * (s.spacing + Math.max(along * ratio, 0.3 - s.spacing));
        const y2 = s.apex + up * ratio;
        // Find that place on this row's outline, then on the outline at its own height.
        let j = i;
        if (side > 0) {
          while (j < n - 1 && arc[j + 1] >= 0 && arc[j + 1] < arc2) j++;
          while (j > 0 && arc[j] > arc2) j--;
        } else {
          while (j < n - 1 && arc[j + 1] < arc2) j++;
          while (j > 0 && arc[j] < 0 && arc[j] > arc2) j--;
        }
        const a0 = arc[j];
        const a1 = j + 1 === n ? 0 : arc[j + 1];
        const f = a1 !== a0 ? Math.min(1.5, Math.max(-0.5, (arc2 - a0) / (a1 - a0))) : 0;
        const p0 = phis[j];
        const p1 = j + 1 === n ? TAU : phis[j + 1];
        const phi = p0 + (p1 - p0) * f;
        profileAt(s, y2, PR2);
        const sq = PR2[2];
        let x = PR2[0] * spow(Math.sin(phi), sq);
        let z = PR2[1] * spow(Math.cos(phi), sq) + PR2[3];
        if (!options.plain) {
          const h = relief(s, arc2, y2, half);
          if (h !== 0) {
            const len = Math.hypot(x, z - PR2[3]) || 1;
            x += (x / len) * h;
            z += ((z - PR2[3]) / len) * h;
          }
        }
        x += m.p * eta * m.outX;
        z += m.p * eta * m.outZ;
        // Two full breasts press together in the middle; neither crosses it.
        const v = side * x;
        if (v < CLEFT) x = side * (v + (CLEFT * Math.exp(v / CLEFT - 1) - v) * Math.min(1, eta * 5));
        xyz[q] = x;
        xyz[q + 1] = y2 - m.sag * settled(eta);
        xyz[q + 2] = z;
        if (side > 0) l = eta;
        else r = eta;
        done = true;
      }
    }
    if (!done) {
      let x = BX[i];
      let z = BZ[i];
      if (!options.plain && scale === 1) {
        const h = relief(s, arc[i], y, half);
        if (h !== 0) {
          const len = Math.hypot(x, z - zc) || 1;
          x += (x / len) * h;
          z += ((z - zc) / len) * h;
        }
      }
      xyz[q] = x;
      xyz[q + 1] = y;
      xyz[q + 2] = z;
    }
    ring.left[i] = l;
    ring.right[i] = r;
  }
  return ring;
}

/** Length of a tape pulled tight around a set of points: the perimeter of their convex hull. */
export function tapeLength(xz: ArrayLike<number>): number {
  const hull = tapePath(xz);
  let sum = 0;
  for (let i = 0; i < hull.length; i += 2) {
    const j = (i + 2) % hull.length;
    sum += Math.hypot(hull[j] - hull[i], hull[j + 1] - hull[i + 1]);
  }
  return sum;
}

/** The convex hull itself, as x,z pairs in order. */
export function tapePath(xz: ArrayLike<number>): number[] {
  const n = xz.length / 2;
  const idx = Array.from({ length: n }, (_, i) => i).sort((p, q) => xz[p * 2] - xz[q * 2] || xz[p * 2 + 1] - xz[q * 2 + 1]);
  const cross = (o: number, p: number, q: number) =>
    (xz[p * 2] - xz[o * 2]) * (xz[q * 2 + 1] - xz[o * 2 + 1]) - (xz[p * 2 + 1] - xz[o * 2 + 1]) * (xz[q * 2] - xz[o * 2]);
  const lower: number[] = [];
  for (const i of idx) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], i) <= 0) lower.pop();
    lower.push(i);
  }
  const upper: number[] = [];
  for (let k = idx.length - 1; k >= 0; k--) {
    const i = idx[k];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], i) <= 0) upper.pop();
    upper.push(i);
  }
  lower.pop();
  upper.pop();
  const out: number[] = [];
  for (const i of lower.concat(upper)) out.push(xz[i * 2], xz[i * 2 + 1]);
  return out;
}

/** Rows kept for measuring, so that working out a shape makes no litter. */
const POOL = new Map<number, Ring[]>();
function pooled(n: number, k: number): Ring {
  let list = POOL.get(n);
  if (!list) POOL.set(n, (list = []));
  while (list.length <= k) list.push(newRing(n));
  return list[k];
}

/**
 * Where a level plane at height `Y` cuts the finished model, as x,z pairs.
 *
 * A breast that hangs, or bulges past its footprint, brings points down to the plane from rows
 * above it and up from rows below, so a level cut does not follow one row of the surface. This
 * walks up each line of the surface and notes every place it passes through the plane. The points
 * are in no particular order: a tape only ever goes round the outermost of them.
 */
export function sectionAt(s: Shape, Y: number, phis: Float32Array): number[] {
  const n = phis.length;
  const out: number[] = [];
  if (s.projection <= 0) {
    const flat = ringAt(s, Y, phis, { plain: true, into: pooled(n, 0) }).xyz;
    for (let c = 0; c < n; c++) out.push(flat[c * 3], flat[c * 3 + 2]);
    return out;
  }
  const from = Math.min(Y, s.fold) - 0.6;
  const to = Math.max(Y, s.apex + s.rUp) + 0.6;
  const steps = Math.max(14, Math.min(40, Math.round((to - from) / CUT_ROWS)));
  let below = ringAt(s, from, phis, { plain: true, into: pooled(n, 0) });
  for (let k = 1; k <= steps; k++) {
    const above = ringAt(s, from + ((to - from) * k) / steps, phis, { plain: true, into: pooled(n, k % 2) });
    const A = below.xyz;
    const B = above.xyz;
    for (let c = 0; c < n; c++) {
      const q = c * 3;
      const ha = A[q + 1] - Y;
      const hb = B[q + 1] - Y;
      if ((ha > 0 && hb > 0) || (ha < 0 && hb < 0) || ha === hb) continue;
      const t = -ha / (hb - ha);
      out.push(A[q] + (B[q] - A[q]) * t, A[q + 2] + (B[q + 2] - A[q + 2]) * t);
    }
    below = above;
  }
  return out;
}

/** Height of the fullest part once the breasts have settled: midway between the two peaks if they differ. */
export const fullest = (s: Shape): number => s.apex - (s.sagL + s.sagR) / 2;

/** The same chest with no breasts on it. */
export const bare = (s: Shape): Shape => ({ ...s, projection: 0, pL: 0, pR: 0, sagL: 0, sagR: 0 });

const SOLVE_PHIS = angles(120);

/** What a tape reads around the fullest part of the model. */
export function bustTape(s: Shape, phis = SOLVE_PHIS): number {
  return tapeLength(sectionAt(s, fullest(s), phis));
}

/** What a tape reads around the ribcage under the breasts. */
export function underTape(s: Shape, phis = SOLVE_PHIS): number {
  const ring = ringAt(bare(s), s.fold, phis, { plain: true }).xyz;
  const xz: number[] = [];
  for (let i = 0; i < phis.length; i++) xz.push(ring[i * 3], ring[i * 3 + 2]);
  return tapeLength(xz);
}

/**
 * The shape whose tape measurements are the two given: find the projection
 * that makes the tape around the fullest part come out at the bust figure.
 * A bust no bigger than the bare chest gives a flat chest.
 */
export function solveShape(size: BustSize, form: BustForm = EVEN): Shape {
  const { under, bust } = size;
  const miss = (p: number) => bustTape(shapeAt(under, bust, p, form)) - bust;
  let p0 = 0;
  let f0 = miss(0);
  if (f0 >= 0) return shapeAt(under, bust, 0, form);
  // The tape grows almost in a straight line with the projection, a little over 2 cm for each
  // centimetre, so a first guess is close and following the line between the last two tries
  // gets there in three or four.
  let p1 = Math.min(under, -f0 / 2.3);
  let f1 = miss(p1);
  for (let i = 0; i < 14 && Math.abs(f1) >= 0.004; i++) {
    let next = f1 !== f0 ? p1 - (f1 * (p1 - p0)) / (f1 - f0) : p1 * 1.3;
    if (!(next > 0)) next = Math.min(p0, p1) / 2;
    if (next > under) next = under;
    p0 = p1;
    f0 = f1;
    p1 = next;
    f1 = miss(p1);
  }
  return shapeAt(under, bust, p1, form);
}

const VOLUME_PHIS = angles(120);
const VOLUME_ROWS = 60;

/**
 * Volume of the left and right breast in the model, in mL: what each adds to the bare chest.
 *
 * The surface with the breasts and the surface without share their edges, so the space between
 * them is the difference of the two sums of signed volumes under their facets, whatever shape the
 * breast has taken, bulging or hanging.
 */
export function sideVolumes(s: Shape): [number, number] {
  if (s.projection <= 0) return [0, 0];
  const phis = VOLUME_PHIS;
  const n = phis.length;
  const flat = bare(s);
  const from = s.fold - 0.4;
  const to = s.apex + s.rUp;
  const sums = [0, 0];
  let a0 = ringAt(s, from, phis, { plain: true, into: pooled(n, 2) });
  let b0 = ringAt(flat, from, phis, { plain: true, into: pooled(n, 4) });
  for (let k = 1; k <= VOLUME_ROWS; k++) {
    const y = from + ((to - from) * k) / VOLUME_ROWS;
    const a1 = ringAt(s, y, phis, { plain: true, into: pooled(n, 2 + (k % 2)) });
    const b1 = ringAt(flat, y, phis, { plain: true, into: pooled(n, 4 + (k % 2)) });
    for (let i = 0; i < n; i++) {
      const j = i + 1 === n ? 0 : i + 1;
      if (a0.left[i] + a0.right[i] + a0.left[j] + a0.right[j] + a1.left[i] + a1.right[i] + a1.left[j] + a1.right[j] === 0) continue;
      const v = quad(b0.xyz, b1.xyz, i, j) - quad(a0.xyz, a1.xyz, i, j);
      sums[i < n / 2 ? 0 : 1] += v;
    }
    a0 = a1;
    b0 = b1;
  }
  return [Math.max(0, sums[0] / 6), Math.max(0, sums[1] / 6)];
}

/** Six times the signed volume between the origin and the facet joining two points on each of two rows. */
function quad(lo: Float32Array, hi: Float32Array, i: number, j: number): number {
  const a = i * 3;
  const b = j * 3;
  return (
    triple(lo[a], lo[a + 1], lo[a + 2], hi[a], hi[a + 1], hi[a + 2], lo[b], lo[b + 1], lo[b + 2]) +
    triple(lo[b], lo[b + 1], lo[b + 2], hi[a], hi[a + 1], hi[a + 2], hi[b], hi[b + 1], hi[b + 2])
  );
}

const triple = (ax: number, ay: number, az: number, bx: number, by: number, bz: number, cx: number, cy: number, cz: number) =>
  ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx);

/** Volume of one breast in the model, in mL: the average of the two. */
export function breastVolume(s: Shape): number {
  const [l, r] = sideVolumes(s);
  return (l + r) / 2;
}

/**
 * The bust measurement at which the model holds a given volume in each breast, for a ribcage
 * and a form. It is the reverse of measuring a shape's volume: volume only ever grows with the
 * bust, so halving the range between a flat chest and a full one finds it.
 * A volume of nothing gives the measurement of the bare chest. `limit` is the largest bust allowed.
 */
export function bustForVolume(under: number, volume: number, form: BustForm = EVEN, limit = 170): number {
  const holds = (bust: number) => breastVolume(solveShape({ under, bust }, form));
  // Nothing left: the tape then reads the bare chest, which is what a flat model measures.
  if (volume <= 0.5) return bustTape(solveShape({ under, bust: under }, form));
  const want = volume;
  let lo = under;
  let hi = Math.min(limit, under + 10);
  while (hi < limit && holds(hi) < want) {
    lo = hi;
    hi = Math.min(limit, hi + 10);
  }
  let fhi = holds(hi) - want;
  if (fhi < 0) return limit;
  let flo = holds(lo) - want;
  // Volume grows almost in a straight line with the bust, so false position (with the Illinois
  // correction) lands within a millilitre in a few steps where halving would take a dozen.
  let bust = hi;
  for (let i = 0; i < 12; i++) {
    bust = (lo * fhi - hi * flo) / (fhi - flo);
    const f = holds(bust) - want;
    if (Math.abs(f) < 0.5) break;
    if (f < 0) {
      lo = bust;
      flo = f;
      fhi /= 2;
    } else {
      hi = bust;
      fhi = f;
      flo /= 2;
    }
  }
  return bust;
}

/**
 * How much of the tape round the fullest part lies on each side of the body: from the middle of
 * the chest, over the breast, to the middle of the back. Left is +x. The two add up to the bust.
 */
export function sideTapes(s: Shape, phis = SOLVE_PHIS): [left: number, right: number] {
  const hull = tapePath(sectionAt(s, fullest(s), phis));
  let left = 0;
  let right = 0;
  for (let i = 0; i < hull.length; i += 2) {
    const j = (i + 2) % hull.length;
    const x0 = hull[i];
    const x1 = hull[j];
    const length = Math.hypot(x1 - x0, hull[j + 1] - hull[i + 1]);
    // A stretch of tape that crosses the middle is shared out at the point where it crosses.
    const onLeft = x0 >= 0 && x1 >= 0 ? 1 : x0 <= 0 && x1 <= 0 ? 0 : Math.max(x0, x1) / (Math.abs(x0) + Math.abs(x1));
    left += length * onLeft;
    right += length * (1 - onLeft);
  }
  return [left, right];
}

/**
 * The difference between the two breasts that gives a measured difference between the two sides.
 * Each side is measured as `sideTapes` has it. Returns the skew for a `BustForm`: how much larger
 * the left is than the right, as a fraction, negative when the right is larger.
 */
export function skewForSides(under: number, left: number, right: number, form: BustForm = EVEN): number {
  const size = { under, bust: left + right };
  const want = left - right;
  const miss = (skew: number) => {
    const [l, r] = sideTapes(solveShape(size, { ...form, skew }));
    return l - r - want;
  };
  let lo = -0.6;
  let hi = 0.6;
  // The model cannot be made more lopsided than this: give the most it can.
  if (miss(lo) >= 0) return lo;
  if (miss(hi) <= 0) return hi;
  for (let i = 0; i < 14; i++) {
    const mid = (lo + hi) / 2;
    if (miss(mid) < 0) lo = mid;
    else hi = mid;
  }
  return Math.round(((lo + hi) / 2) * 1000) / 1000;
}

/** A point on the surface with its outward direction: where a nipple sits and which way it points. */
export interface Peak {
  x: number;
  y: number;
  z: number;
  nx: number;
  ny: number;
  nz: number;
}

const PEAK_PHIS = angles(360);

/**
 * Where the nipple of one breast is, and the way it points. It sits at the peak of a breast that
 * stands up, and lower on the front of one that hangs, pointing down a little as they do.
 */
export function peakOf(s: Shape, side: 1 | -1): Peak {
  const p = side > 0 ? s.pL : s.pR;
  const sag = side > 0 ? s.sagL : s.sagR;
  const drop = p > 0 ? 0.32 * smooth(0.25, 1.1, sag / p) * s.rDown : 0;
  const y = s.apex - drop;
  const e = 0.35;
  const at = (dArc: number, dy: number): [number, number, number] => {
    const ring = ringAt(s, y + dy, PEAK_PHIS, { plain: true, into: pooled(PEAK_PHIS.length, 6) });
    const want = side * s.spacing + dArc;
    // The point of this row whose place on the bare chest is nearest the one wanted.
    let best = 0;
    let gap = Infinity;
    for (let i = 0; i < PEAK_PHIS.length; i++) {
      const g = Math.abs(ring.arc[i] - want);
      if (g < gap) {
        gap = g;
        best = i;
      }
    }
    return [ring.xyz[best * 3], ring.xyz[best * 3 + 1], ring.xyz[best * 3 + 2]];
  };
  const c = at(0, 0);
  const l = at(-e, 0);
  const r = at(e, 0);
  const u = at(0, e);
  const d = at(0, -e);
  // Across (toward +x) crossed with up points out of the surface.
  const ax = r[0] - l[0];
  const ay = r[1] - l[1];
  const az = r[2] - l[2];
  const bx = u[0] - d[0];
  const by = u[1] - d[1];
  const bz = u[2] - d[2];
  let nx = ay * bz - az * by;
  let ny = az * bx - ax * bz;
  let nz = ax * by - ay * bx;
  const len = Math.hypot(nx, ny, nz) || 1;
  nx /= len;
  ny /= len;
  nz /= len;
  if (nz < 0) {
    nx = -nx;
    ny = -ny;
    nz = -nz;
  }
  return { x: c[0], y: c[1], z: c[2], nx, ny, nz };
}
