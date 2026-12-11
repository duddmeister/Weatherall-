/**
 * The geometry behind the chest models, kept free of any rendering so the
 * numbers (projection, volume) can be worked out and tested on their own.
 *
 * A model is a section of torso, from below the under-bust line to the upper
 * chest, with a breast either side. It is built so that a tape measure gives
 * back the two numbers it was made from: the outline at the under-bust line
 * has exactly the under-bust circumference, and a tape pulled around the
 * fullest part (bridging the gap between the breasts, as a real tape does)
 * has exactly the bust circumference. Everything else is proportion.
 *
 * Local axes: y up from the floor, z out of the chest, x across it. Units cm.
 */

export interface BustSize {
  under: number;
  bust: number;
}

/** Depth of the ribcage as a share of its width, and how square its outline is. */
const DEPTH = 0.7;
const SQUARENESS = 0.8;
/** How much bigger the bare chest is at the fullest part than at the under-bust line. */
const CHEST_FLARE = 1.078;
/** Exponent of the dome: higher is more pointed, lower is fuller. */
const DOME = 1.0;
/** How far each breast points outward rather than straight ahead (sideways per unit forward). */
const SPLAY = 0.13;
const SPLAY_LEN = Math.hypot(SPLAY, 1);
/** The direction a breast stands out in: forward and a little to its own side. */
export const OUT_X = SPLAY / SPLAY_LEN;
export const OUT_Z = 1 / SPLAY_LEN;

/** Width and depth multipliers up the torso, by height in cm for an average build. */
const PROFILE: [number, number, number][] = [
  [-7, 0.93, 0.95],
  [0, 1, 1],
  [6.5, CHEST_FLARE, CHEST_FLARE],
  [12, 1.085, 1.0],
  [17.5, 1.05, 0.87],
];

export interface Shape {
  under: number;
  bust: number;
  /** Vertical scale relative to an average build. */
  kv: number;
  /** Half-width and half-depth of the outline at the under-bust line. */
  a: number;
  b: number;
  /** Heights from the floor: the under-bust line, the fullest part, the top. */
  fold: number;
  apex: number;
  top: number;
  /** How far the breasts stand out from the chest wall. */
  projection: number;
  /** Where each breast's peak sits around the chest, as arc length from the midline. */
  spacing: number;
  /** Radii of the breast's footprint: toward the midline, outward, upward, downward. */
  rIn: number;
  rOut: number;
  rUp: number;
  rDown: number;
}

const TAU = Math.PI * 2;
const spow = (v: number, e: number) => Math.sign(v) * Math.pow(Math.abs(v), e);

function catmull(points: [number, number, number][], x: number, k: 1 | 2): number {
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

/** Build the shape for a pair of measurements at a given projection. */
function shapeAt(under: number, bust: number, projection: number): Shape {
  const kv = 0.5 + 0.5 * (under / 76);
  const a = under / UNIT_PERIMETER;
  const fold = 7 * kv;
  const p = projection;
  return {
    under,
    bust,
    kv,
    a,
    b: a * DEPTH,
    fold,
    apex: fold + 5.2 * kv + 0.3 * p,
    top: fold + 17.5 * kv,
    projection: p,
    spacing: 0.113 * under,
    rIn: 0.113 * under - 0.011 * under,
    rOut: 0.068 * under + 0.16 * p,
    rUp: 0.095 * under + 0.26 * p,
    rDown: 5.2 * kv + 0.3 * p,
  };
}

/** Half-width and half-depth of the bare chest at a height. */
export function chestAt(s: Shape, y: number): [number, number] {
  const v = (y - s.fold) / s.kv;
  return [s.a * catmull(PROFILE, v, 1), s.b * catmull(PROFILE, v, 2)];
}

/** How far a breast lifts the surface at a point, 0–1 of the projection. `arc` is signed arc length from the front midline. */
export function lift(s: Shape, arc: number, y: number, side: 1 | -1): number {
  const along = (arc - side * s.spacing) * side;
  const dx = along / (along < 0 ? s.rIn : s.rOut);
  const up = y - s.apex;
  const dy = up / (up > 0 ? s.rUp : s.rDown);
  const r2 = dx * dx + dy * dy;
  if (r2 >= 1) return 0;
  // Round and full below the peak, a longer and flatter slope above it.
  const t = Math.max(0, Math.min(1, (dy + 0.3) / 1.2));
  const k = DOME + 1.2 * t * t * (3 - 2 * t);
  return Math.pow(1 - r2, k);
}

export interface Ring {
  /** Points of the outline, x then z, one pair per angle. */
  xz: Float32Array;
  /** Signed arc length of each point from the front midline along the bare chest. */
  arc: Float32Array;
  /** Lift from the left and right breast at each point, 0–1. */
  left: Float32Array;
  right: Float32Array;
}

/** The outline at a height, with the breasts on it. */
export function ringAt(s: Shape, y: number, phis: Float32Array, scale = 1): Ring {
  const n = phis.length;
  const [a0, b0] = chestAt(s, y);
  const a = a0 * scale;
  const b = b0 * scale;
  const bx = new Float32Array(n);
  const bz = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    bx[i] = a * spow(Math.sin(phis[i]), SQUARENESS);
    bz[i] = b * spow(Math.cos(phis[i]), SQUARENESS);
  }
  const ring: Ring = {
    xz: new Float32Array(n * 2),
    arc: new Float32Array(n),
    left: new Float32Array(n),
    right: new Float32Array(n),
  };
  // Arc length from the front midline, counted positive one way round and negative the other.
  let total = 0;
  const cum = new Float32Array(n + 1);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    total += Math.hypot(bx[j] - bx[i], bz[j] - bz[i]);
    cum[i + 1] = total;
  }
  for (let i = 0; i < n; i++) {
    const s0 = cum[i];
    ring.arc[i] = s0 <= total / 2 ? s0 : s0 - total;
    const l = scale === 1 ? lift(s, ring.arc[i], y, 1) : 0;
    const r = scale === 1 ? lift(s, ring.arc[i], y, -1) : 0;
    ring.left[i] = l;
    ring.right[i] = r;
    // Each breast stands out as one mound, forward and slightly to its own side,
    // instead of every point leaving the chest along its own normal.
    ring.xz[i * 2] = bx[i] + s.projection * OUT_X * (l - r);
    ring.xz[i * 2 + 1] = bz[i] + s.projection * OUT_Z * (l + r);
  }
  return ring;
}

/** Length of a tape pulled tight around a set of points: the perimeter of their convex hull. */
export function tapeLength(xz: Float32Array): number {
  const hull = tapePath(xz);
  let sum = 0;
  for (let i = 0; i < hull.length; i += 2) {
    const j = (i + 2) % hull.length;
    sum += Math.hypot(hull[j] - hull[i], hull[j + 1] - hull[i + 1]);
  }
  return sum;
}

/** The convex hull itself, as x,z pairs in order. */
export function tapePath(xz: Float32Array): number[] {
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

const SOLVE_PHIS = angles(240);

function bustTape(s: Shape): number {
  return tapeLength(ringAt(s, s.apex, SOLVE_PHIS).xz);
}

/**
 * The shape whose tape measurements are the two given: find the projection
 * that makes the tape around the fullest part come out at the bust figure.
 * A bust no bigger than the bare chest gives a flat chest.
 */
export function solveShape(size: BustSize): Shape {
  const { under, bust } = size;
  if (bustTape(shapeAt(under, bust, 0)) >= bust) return shapeAt(under, bust, 0);
  let lo = 0;
  let hi = under * 0.6;
  for (let i = 0; i < 36; i++) {
    const mid = (lo + hi) / 2;
    if (bustTape(shapeAt(under, bust, mid)) < bust) lo = mid;
    else hi = mid;
  }
  return shapeAt(under, bust, (lo + hi) / 2);
}

function polygonArea(xz: Float32Array): number {
  const n = xz.length / 2;
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    sum += xz[i * 2] * xz[j * 2 + 1] - xz[j * 2] * xz[i * 2 + 1];
  }
  return Math.abs(sum) / 2;
}

const VOLUME_PHIS = angles(160);

/** Volume of one breast in the model, in mL: what the breasts add to the bare chest, halved. */
export function breastVolume(s: Shape): number {
  if (s.projection <= 0) return 0;
  const bare = { ...s, projection: 0 };
  const from = s.apex - s.rDown;
  const to = s.apex + s.rUp;
  const steps = 72;
  let sum = 0;
  for (let i = 0; i <= steps; i++) {
    const y = from + ((to - from) * i) / steps;
    const extra = polygonArea(ringAt(s, y, VOLUME_PHIS).xz) - polygonArea(ringAt(bare, y, VOLUME_PHIS).xz);
    sum += extra * (i === 0 || i === steps ? 0.5 : 1);
  }
  return (sum * ((to - from) / steps)) / 2;
}
