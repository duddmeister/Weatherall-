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

/** Depth of the ribcage as a share of its width, and how square its outline is. */
const DEPTH = 0.7;
const SQUARENESS = 0.8;
/**
 * How much bigger the bare chest is at the fullest part than at the under-bust line.
 *
 * This and the footprint below are set against the one study that reports the two tape
 * measurements and scanned breasts for the same women (Coltman 2022, 97 soldiers: under-bust
 * 76.9 cm and bust 89.7 cm on average, with breasts standing 4.35 cm out from the chest wall,
 * 15.2 cm tall and 365 mL each). At those two tape figures the model stands 4.3 cm out, is
 * 14.8 cm tall and holds about 350 mL.
 */
const CHEST_FLARE = 1.075;
/** How the mound falls away from its peak (see `lift`). */
const ROUND_BELOW = 0.6;
const SLOPE_ABOVE = 1.3;
const BROAD = 2.4;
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
const sagOf = (p: number) => p * Math.min(0.36, 0.1 + 0.022 * p);

function shapeAt(under: number, bust: number, projection: number, form: BustForm = EVEN): Shape {
  // "Left is x larger than right" as a share either side of the average.
  const d = form.skew / (2 + form.skew);
  const spacing = 0.113 * under * (1 + 0.2 * form.spread);
  const kv = 0.5 + 0.5 * (under / 76);
  const a = under / UNIT_PERIMETER;
  const fold = 7 * kv;
  const p = projection;
  // More or less than the usual sag for the size, and never so much that it hangs past the foot of the model.
  const hang = 1 + 0.9 * Math.min(1, Math.max(-1, form.sag ?? 0));
  const settle = (sag: number) => Math.min(sag * hang, fold * 0.85);
  const apex = fold + 5.3 * kv + 0.25 * p;
  const top = fold + 17.5 * kv;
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
    sagL: settle(sagOf(p * (1 + d))),
    sagR: settle(sagOf(p * (1 - d))),
    spacing,
    rIn: spacing - 0.018 * under,
    rOut: 0.07 * under + 0.13 * p,
    // The slope above never reaches past the top of the section, however full the breast.
    rUp: Math.max(2, Math.min(0.098 * under + 0.2 * p, top - apex)),
    rDown: 5.3 * kv + 0.25 * p,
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
  const r = Math.sqrt(r2);
  // How the mound falls away depends on the direction from its peak: underneath it stays full and
  // meets the chest at a crease; above, it runs back to the chest in a long, easy slope; the sides
  // sit between the two.
  const upward = r > 1e-6 ? dy / r : 0;
  const k = upward < 0 ? 1 + (1 - ROUND_BELOW) * upward : 1 + (SLOPE_ABOVE - 1) * upward;
  // A power above 2 keeps the front broad, so the profile is a curve and not a cone.
  return Math.pow(1 - Math.pow(r, BROAD), k);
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
    ring.xz[i * 2] = bx[i] + OUT_X * (s.pL * l - s.pR * r);
    ring.xz[i * 2 + 1] = bz[i] + OUT_Z * (s.pL * l + s.pR * r);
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

/**
 * The outline where a level plane cuts the finished model at height `Y`.
 *
 * Sagging moves every point of a breast down by its share of `sag`, so a
 * level cut no longer follows one ring of the surface. For each angle, this
 * looks up the surface above `Y` for the point that has come down to it.
 */
export function sectionAt(s: Shape, Y: number, phis: Float32Array): Float32Array {
  const span = Math.max(s.sagL, s.sagR);
  if (span < 1e-6) return ringAt(s, Y, phis).xz;
  const steps = 8;
  const rings: Ring[] = [];
  for (let k = 0; k <= steps; k++) rings.push(ringAt(s, Y + (span * k) / steps, phis));
  const n = phis.length;
  const out = new Float32Array(n * 2);
  for (let c = 0; c < n; c++) {
    let best = -1;
    let x = rings[0].xz[c * 2];
    let z = rings[0].xz[c * 2 + 1];
    for (let k = 0; k < steps; k++) {
      const a = rings[k];
      const b = rings[k + 1];
      const la = a.left[c] + a.right[c];
      const lb = b.left[c] + b.right[c];
      // Height above the plane that each of the two points ends up at.
      const ha = (span * k) / steps - (s.sagL * a.left[c] + s.sagR * a.right[c]);
      const hb = (span * (k + 1)) / steps - (s.sagL * b.left[c] + s.sagR * b.right[c]);
      if (ha * hb > 0 || ha === hb) continue;
      const t = -ha / (hb - ha);
      const l = la + (lb - la) * t;
      // Where the surface folds over itself, the tape runs round the outermost part.
      if (l > best) {
        best = l;
        x = a.xz[c * 2] + (b.xz[c * 2] - a.xz[c * 2]) * t;
        z = a.xz[c * 2 + 1] + (b.xz[c * 2 + 1] - a.xz[c * 2 + 1]) * t;
      }
    }
    out[c * 2] = x;
    out[c * 2 + 1] = z;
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
  return tapeLength(ringAt(bare(s), s.fold, phis).xz);
}

/**
 * The shape whose tape measurements are the two given: find the projection
 * that makes the tape around the fullest part come out at the bust figure.
 * A bust no bigger than the bare chest gives a flat chest.
 */
export function solveShape(size: BustSize, form: BustForm = EVEN): Shape {
  const { under, bust } = size;
  const miss = (p: number) => bustTape(shapeAt(under, bust, p, form)) - bust;
  let lo = 0;
  let flo = miss(lo);
  if (flo >= 0) return shapeAt(under, bust, 0, form);
  let hi = Math.min(under * 0.6, 4 + (bust - under) * 0.6);
  let fhi = miss(hi);
  while (fhi < 0 && hi < under) {
    hi *= 1.6;
    fhi = miss(hi);
  }
  // The tape grows almost in a straight line with the projection, so false position
  // (with the Illinois correction) gets there in a handful of steps.
  let p = hi;
  for (let i = 0; i < 14; i++) {
    p = (lo * fhi - hi * flo) / (fhi - flo);
    const f = miss(p);
    if (Math.abs(f) < 0.004) break;
    if (f < 0) {
      lo = p;
      flo = f;
      fhi /= 2;
    } else {
      hi = p;
      fhi = f;
      flo /= 2;
    }
  }
  return shapeAt(under, bust, p, form);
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

const VOLUME_PHIS = angles(120);

/** Volume of one breast in the model, in mL: what the breasts add to the bare chest, halved. */
export function breastVolume(s: Shape): number {
  if (s.projection <= 0) return 0;
  const flat = bare(s);
  const from = s.apex - s.rDown;
  const to = s.apex + s.rUp;
  const steps = 44;
  let sum = 0;
  for (let i = 0; i <= steps; i++) {
    const y = from + ((to - from) * i) / steps;
    const extra = polygonArea(ringAt(s, y, VOLUME_PHIS).xz) - polygonArea(ringAt(flat, y, VOLUME_PHIS).xz);
    sum += extra * (i === 0 || i === steps ? 0.5 : 1);
  }
  return (sum * ((to - from) / steps)) / 2;
}

/** Volume of the left and right breast: the two share a footprint, so volume follows projection. */
export function sideVolumes(s: Shape): [number, number] {
  const mean = breastVolume(s);
  if (s.projection <= 0) return [0, 0];
  return [(mean * s.pL) / s.projection, (mean * s.pR) / s.projection];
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
