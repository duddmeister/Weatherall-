import * as THREE from 'three';
import { Chain, SEGMENTS, type ChainTuning } from './chain';
import type { Firmness } from '../data/studies';

/**
 * One model: a surface of revolution with the asymmetries that make it read
 * as anatomy, wrapped around a physics chain. Length along the axis and the
 * mid-shaft circumference are exact; everything else is proportion.
 */

const RINGS_SHAFT = 40;
const RINGS_HEAD = 56;
const RINGS = RINGS_SHAFT + RINGS_HEAD;
const RADIAL = 64;
const COLS = RADIAL + 1;
const TAU = Math.PI * 2;

/** Where the rim sits within the head, 0–1 from the neck. */
const RIM_AT = 0.13;
/** Superellipse exponents for the dome. */
const DOME_P = 1.8;
const DOME_Q = 1.7;

export const TUNING: Record<Firmness, ChainTuning> = {
  erect: { frequency: 3.4, retention: 0.012, gravity: 0.05, maxBend: 0.13, grabPull: 0.3 },
  stretched: { frequency: 2.4, retention: 0.008, gravity: 0.08, maxBend: 0.26, grabPull: 0.4 },
  flaccid: { frequency: 1.7, retention: 0.006, gravity: 0.1, maxBend: 0.42, grabPull: 0.5 },
};

/**
 * How much of the head the foreskin hides: none when circumcised; when not, it
 * is drawn back to about the middle of the head when erect and covers it
 * completely otherwise.
 */
type Cover = 'none' | 'partial' | 'full';
/** Where the drawn-back foreskin ends, 0–1 along the head. */
const EDGE = 0.38;

interface Profile {
  L: number;
  R: number;
  head: number;
  neck: number;
  flare: number;
  sulcus: number;
  tilt: number;
  ridge: number;
  cover: Cover;
  /** -1 thicker at the base, +1 thicker at the tip. The middle, where girth is measured, stays put. */
  taper: number;
}

/** `erect` runs from 0 (soft) to 1 (fully erect); by default it follows the state. */
function makeProfile(L: number, girth: number, firmness: Firmness, cut = true, taper = 0, erect?: number): Profile {
  const R = girth / TAU;
  const e = erect ?? (firmness === 'erect' ? 1 : 0);
  const head = Math.min(R * (2.0 + 0.15 * e), L * 0.42);
  const cover: Cover = cut ? 'none' : e > 0.5 ? 'partial' : 'full';
  return {
    L,
    R,
    head,
    neck: L - head,
    flare: 1.07 + 0.06 * e,
    sulcus: 0.05 + 0.04 * e,
    // Under a foreskin that covers everything there is no slanted rim to show.
    tilt: cover === 'full' ? 0 : 0.13 * head,
    ridge: 0.03 + 0.02 * e,
    cover,
    taper,
  };
}

const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
const smooth = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
/** Angle folded to [-π, π], 0 at the underside. */
const fold = (phi: number) => phi - TAU * Math.round(phi / TAU);

/** Height along the axis after the rim's slant: it sits further forward underneath. */
function slanted(y: number, phi: number, p: Profile): number {
  const u = (y - p.neck) / p.head;
  const window = Math.exp(-(((u - 0.1) / 0.3) ** 2));
  return y - p.tilt * window * Math.cos(phi);
}

/** Radius at a height and angle, as a multiple of the mid-shaft radius. */
function radial(y: number, phi: number, p: Profile): number {
  const ys = slanted(y, phi, p);
  const u = (ys - p.neck) / p.head;
  const under = Math.exp(-((fold(phi) / 0.5) ** 2));
  const flare = 1 + (p.flare - 1) * (1 - 0.7 * under);
  const neck = 0.985 - p.sulcus * (1 - 0.6 * under);
  const t = clamp01(ys / p.neck);
  const shaft =
    (1 + 0.02 * Math.sin(Math.PI * t) - 0.03 * (t - 0.5)) * (1 + 0.08 * Math.exp(-((ys / (0.7 * p.R)) ** 2)));
  let rho: number;
  if (p.cover === 'full') {
    // A sleeve of skin over the head: the rim shows faintly through it, then it narrows to a soft closed tip.
    const hint = 1 + 0.045 * Math.exp(-(((u - 0.16) / 0.13) ** 2));
    const taper = 1 - 0.6 * smooth(0.4, 0.96, u);
    const close = u < 0.88 ? 1 : Math.sqrt(Math.max(0, 1 - ((u - 0.88) / 0.12) ** 2));
    rho = (u <= 0 ? shaft : 0.985) * hint * taper * close;
  } else {
    // The head itself: the groove behind the rim, the rim, then the dome.
    let head: number;
    if (u <= 0) {
      const dip = Math.exp(-(((ys - p.neck) / (0.3 * p.R)) ** 2));
      head = shaft + (neck - shaft) * dip;
    } else if (u < RIM_AT) {
      head = neck + (flare - neck) * smooth(0, 1, u / RIM_AT);
    } else {
      const x = Math.min(1, (u - RIM_AT) / (1 - RIM_AT));
      head = flare * Math.pow(Math.max(0, 1 - Math.pow(x, DOME_P)), 1 / DOME_Q);
    }
    if (p.cover === 'none') {
      rho = head;
    } else {
      // Foreskin drawn back: it bridges the groove, lies over the rim and ends in a rolled edge.
      const under0 = u <= 0 ? shaft : Math.max(head, 0.985);
      const skin =
        u <= 0
          ? 0.05 * smooth(-0.7, -0.1, u)
          : 0.05 * (1 - smooth(EDGE - 0.03, EDGE + 0.05, u)) + 0.035 * Math.exp(-(((u - EDGE) / 0.05) ** 2));
      rho = Math.max(head, under0 * (u <= EDGE + 0.05 ? 1 : 0)) + skin;
    }
  }
  const oval = 1 - 0.03 * Math.cos(2 * phi);
  const onShaft = 1 - smooth(-0.3, 0.25, u);
  const thicken = 1 + 0.14 * p.taper * (2 * t - 1);
  return rho * thicken * oval * (1 + p.ridge * under * onShaft);
}

/** Outline of the mid-shaft cross-section, scaled so its perimeter is exactly the girth. */
export function sectionOutline(girth: number, firmness: Firmness, points = RADIAL): Float32Array {
  const p = makeProfile(Math.max(12, girth), girth, firmness);
  const out = new Float32Array(points * 2);
  const y = p.neck / 2;
  for (let i = 0; i < points; i++) {
    const phi = (i / points) * TAU;
    const r = p.R * radial(y, phi, p);
    out[i * 2] = Math.cos(phi) * r;
    out[i * 2 + 1] = Math.sin(phi) * r;
  }
  const s = girth / perimeter(out);
  for (let k = 0; k < out.length; k++) out[k] *= s;
  return out;
}

function perimeter(xy: Float32Array): number {
  const n = xy.length / 2;
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    sum += Math.hypot(xy[j * 2] - xy[i * 2], xy[j * 2 + 1] - xy[i * 2 + 1]);
  }
  return sum;
}

/** Widest radius the shape reaches, for spacing. */
export function reach(girth: number, firmness: Firmness): number {
  return (girth / TAU) * (firmness === 'erect' ? 1.16 : 1.1);
}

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
  private taper = 0;
  private erect = -1;

  private profile!: Profile;
  private scale = 1;
  private readonly ringY = new Float32Array(RINGS);
  private readonly offA = new Float32Array(RINGS * COLS);
  private readonly offB = new Float32Array(RINGS * COLS);
  private readonly positions = new Float32Array(RINGS * COLS * 3);
  private readonly normals = new Float32Array(RINGS * COLS * 3);
  private readonly colors = new Float32Array(RINGS * COLS * 3);
  private readonly uvs = new Float32Array(RINGS * COLS * 2);
  private readonly tone = new THREE.Color('#d7a27f');

  constructor(material: THREE.Material | THREE.Material[]) {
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
  }

  setShape(length: number, girth: number, firmness: Firmness, cut = true, taper = 0, erect?: number): void {
    const e = erect ?? -1;
    if (
      length === this.length &&
      girth === this.girth &&
      firmness === this.firmness &&
      cut === this.cut &&
      taper === this.taper &&
      e === this.erect
    ) {
      return;
    }
    this.length = length;
    this.girth = girth;
    this.firmness = firmness;
    this.cut = cut;
    this.taper = taper;
    this.erect = e;
    Object.assign(this.chain.tuning, TUNING[firmness]);
    const p = (this.profile = makeProfile(length, girth, firmness, cut, taper, erect));

    // Scale so the mid-shaft perimeter is exactly the girth.
    const mid = new Float32Array(RADIAL * 2);
    for (let i = 0; i < RADIAL; i++) {
      const phi = (i / RADIAL) * TAU;
      const r = p.R * radial(p.neck / 2, phi, p);
      mid[i * 2] = Math.cos(phi) * r;
      mid[i * 2 + 1] = Math.sin(phi) * r;
    }
    this.scale = girth / perimeter(mid);

    // Rings: even along the shaft, then crowding toward the tip where the dome turns.
    const split = Math.max(p.neck - 0.6 * p.R, p.neck * 0.5);
    for (let j = 0; j < RINGS; j++) {
      if (j < RINGS_SHAFT) {
        this.ringY[j] = (j / RINGS_SHAFT) * split;
      } else {
        const t = (j - RINGS_SHAFT) / (RINGS_HEAD - 1);
        this.ringY[j] = split + (length - split) * (1 - (1 - t) ** 2);
      }
    }

    const wraps = Math.max(2, Math.round(girth / 3));
    for (let j = 0; j < RINGS; j++) {
      const y = this.ringY[j];
      const last = j === RINGS - 1;
      for (let i = 0; i < COLS; i++) {
        const phi = (i / RADIAL) * TAU;
        const r = last ? 0 : p.R * this.scale * radial(y, phi, p);
        const k = j * COLS + i;
        this.offA[k] = Math.cos(phi) * r;
        this.offB[k] = Math.sin(phi) * r;
        this.uvs[k * 2] = (i / RADIAL) * wraps;
        this.uvs[k * 2 + 1] = y / 3;
      }
    }
    this.geometry.attributes.uv.needsUpdate = true;

    // Two draw groups, so the bare part of the head can take a smoother, glossier material than skin.
    const bareFrom = p.cover === 'none' ? p.neck - 0.1 * p.R : p.cover === 'partial' ? p.neck + (EDGE + 0.04) * p.head : Infinity;
    let headRing = RINGS_SHAFT;
    while (headRing < RINGS - 1 && this.ringY[headRing] < bareFrom) headRing++;
    const perRing = RADIAL * 6;
    this.geometry.clearGroups();
    this.geometry.addGroup(0, headRing * perRing, 0);
    this.geometry.addGroup(headRing * perRing, (RINGS - 1 - headRing) * perRing, 1);

    for (let i = 0; i < this.chain.n; i++) {
      const y = Math.min(i * (length / SEGMENTS), length);
      this.chain.radii[i] = Math.max(p.R * 0.45, p.R * this.scale * radial(y, Math.PI / 2, p));
    }
    this.paint();
  }

  setTone(tone: THREE.ColorRepresentation): void {
    this.tone.set(tone);
    if (this.profile) this.paint();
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

  private paint(): void {
    const p = this.profile;
    const skin = this.tone;
    const hsl = { h: 0, s: 0, l: 0 };
    skin.getHSL(hsl);
    const headTone = new THREE.Color().setHSL(
      (hsl.h - 0.035 + 1) % 1,
      Math.min(1, hsl.s * 0.95 + 0.03),
      Math.max(0.08, hsl.l - 0.03 - 0.07 * hsl.l),
    );
    const dark = new THREE.Color().setHSL(hsl.h, hsl.s, hsl.l * 0.42);
    const c = this.colors;
    for (let j = 0; j < RINGS; j++) {
      const y = this.ringY[j];
      for (let i = 0; i < COLS; i++) {
        const phi = (i / RADIAL) * TAU;
        const k = (j * COLS + i) * 3;
        const ys = slanted(y, phi, p);
        const u = (ys - p.neck) / p.head;
        // How much of this point is bare head rather than skin.
        const head =
          p.cover === 'none' ? smooth(-0.05, 0.1, u) : p.cover === 'partial' ? smooth(EDGE - 0.02, EDGE + 0.05, u) : 0;
        const f = fold(phi);
        // Shaft: a touch deeper at the base and along the seam underneath.
        let shade = 1 - 0.1 * Math.exp(-((y / (1.3 * p.R)) ** 2));
        shade *= 1 - 0.07 * Math.exp(-((f / 0.11) ** 2)) * (1 - head);
        shade *= 1 + 0.025 * Math.sin(y * 2.1 + phi * 3) * (1 - head);
        let groove = 1;
        let blush = 0;
        if (p.cover === 'none') {
          // Deepest in the groove behind the rim. The band of skin just behind it is the paler,
          // pinker inner skin left by circumcision, ending at a faint scar line.
          groove = 1 - 0.14 * Math.exp(-(((u + 0.02) / 0.07) ** 2));
          const back = (p.neck - ys) / p.R;
          blush = 0.2 * (1 - smooth(0.75, 1.0, back)) * (1 - head);
          shade *= 1 - 0.05 * Math.exp(-(((back - 0.92) / 0.07) ** 2));
        } else if (p.cover === 'partial') {
          // A shadow where the skin's edge meets the head.
          groove = 1 - 0.18 * Math.exp(-(((u - EDGE - 0.035) / 0.03) ** 2));
        } else {
          // Gathered folds at the closed tip.
          const tip = smooth(0.55, 0.97, u);
          shade *= 1 - 0.1 * tip * (0.5 + 0.5 * Math.cos(phi * 11));
          shade *= 1 - 0.22 * smooth(0.9, 1, u);
        }
        const mix = Math.max(head, blush);
        const lift = 1 + 0.06 * smooth(0.3, 1, u) * head;
        let r = (skin.r + (headTone.r - skin.r) * mix) * shade * groove * lift;
        let g = (skin.g + (headTone.g - skin.g) * mix) * shade * groove * lift;
        let b = (skin.b + (headTone.b - skin.b) * mix) * shade * groove * lift;
        // The opening: a short slit across the tip.
        const a = this.offA[j * COLS + i];
        const w = this.offB[j * COLS + i];
        if (u > 0.9 && p.cover !== 'full') {
          const slit =
            Math.exp(-((w / (0.05 * p.R)) ** 2)) * Math.exp(-((a / (0.2 * p.R)) ** 2)) * smooth(0.9, 0.97, u);
          r += (dark.r - r) * slit * 0.8;
          g += (dark.g - g) * slit * 0.8;
          b += (dark.b - b) * slit * 0.8;
        }
        c[k] = r;
        c[k + 1] = g;
        c[k + 2] = b;
      }
    }
    this.geometry.attributes.color.needsUpdate = true;
  }

  /** Wrap the surface around the chain's current curve. */
  deform(): void {
    const { pos, n, seg } = this.chain;
    const P = this.positions;
    const N = this.normals;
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
      const f = Math.min(this.ringY[j] / seg, n - 1 - 1e-5);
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
        const q = (row + i) * 3;
        P[q] = cx + ax * a + bx * b;
        P[q + 1] = cy + ay * a + by * b;
        P[q + 2] = cz + az * a + bz * b;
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
    s.center.copy(this.base).addScaledVector(this.dir, this.length / 2);
    s.radius = this.length * 0.75 + this.profile.R * 2;
  }
}

const tmpTip = new THREE.Vector3();
