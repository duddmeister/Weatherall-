import * as THREE from 'three';
import {
  angles,
  bare,
  EVEN,
  fullest,
  OUT_X,
  OUT_Z,
  ringAt,
  sectionAt,
  solveShape,
  tapePath,
  type BustForm,
  type BustSize,
  type Shape,
} from './torso-shape';

const COLS = 200;
const SEAM = COLS + 1;
const BODY_ROWS = 104;
/** Below the body rows: centre, cap ring, bevel. The same again above. */
const ROWS = BODY_ROWS + 6;
const PHIS = angles(COLS);
/** How rounded the cut edges at the top and bottom are, in cm. */
const BEVEL = 1.5;

const smooth = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/**
 * One chest model: a section of torso with a breast either side, standing on
 * the floor. The surface is built from the shape in torso-shape.ts; each
 * breast can then be pushed around as a whole by a small offset, which is
 * what the springs in the exhibit drive.
 */
export class Torso {
  readonly geometry = new THREE.BufferGeometry();
  readonly mesh: THREE.Mesh;
  /** Loops showing where a tape measure goes: around the under-bust line and the fullest part. */
  readonly tapes = new THREE.Group();
  shape!: Shape;
  /** Extents of the model from its centre line. */
  halfWidth = 0;
  front = 0;
  back = 0;

  private readonly rest = new Float32Array(ROWS * SEAM * 3);
  private readonly positions = new Float32Array(ROWS * SEAM * 3);
  private readonly normals = new Float32Array(ROWS * SEAM * 3);
  private readonly colors = new Float32Array(ROWS * SEAM * 3);
  private readonly uvs = new Float32Array(ROWS * SEAM * 2);
  /** How much each vertex follows the left and right breast, 0–1. */
  private readonly wl = new Float32Array(ROWS * SEAM);
  private readonly wr = new Float32Array(ROWS * SEAM);
  /** Distance of each vertex from the nearer nipple, for colouring. */
  private readonly near = new Float32Array(ROWS * SEAM);
  private readonly tone = new THREE.Color('#d09a76');
  private readonly underLoop: THREE.LineLoop;
  private readonly bustLoop: THREE.LineLoop;
  private size: BustSize = { under: 0, bust: 0 };
  private form: BustForm = EVEN;

  constructor(material: THREE.Material, tapeMaterial: THREE.LineBasicMaterial) {
    const g = this.geometry;
    g.setAttribute('position', new THREE.BufferAttribute(this.positions, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('normal', new THREE.BufferAttribute(this.normals, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.colors, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(this.uvs, 2));
    const index: number[] = [];
    for (let j = 0; j < ROWS - 1; j++) {
      for (let i = 0; i < COLS; i++) {
        const a = j * SEAM + i;
        const b = a + SEAM;
        // Columns run from the front toward +x, rows run upward: this winding faces outward.
        index.push(a, a + 1, b, a + 1, b + 1, b);
      }
    }
    g.setIndex(index);
    g.boundingSphere = new THREE.Sphere();
    this.mesh = new THREE.Mesh(g, material);
    this.mesh.castShadow = true;
    this.mesh.frustumCulled = false;

    const loop = () => {
      const lg = new THREE.BufferGeometry();
      lg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SEAM * 3), 3));
      const l = new THREE.LineLoop(lg, tapeMaterial);
      l.frustumCulled = false;
      this.tapes.add(l);
      return l;
    };
    this.underLoop = loop();
    this.bustLoop = loop();
  }

  get height(): number {
    return this.shape.top;
  }

  setTone(tone: THREE.ColorRepresentation): void {
    this.tone.set(tone);
    if (this.shape) this.paint();
  }

  setShape(size: BustSize, form: BustForm = EVEN): void {
    if (
      size.under === this.size.under &&
      size.bust === this.size.bust &&
      form.skew === this.form.skew &&
      form.spread === this.form.spread
    ) {
      return;
    }
    this.size = { ...size };
    this.form = { ...form };
    const s = (this.shape = solveShape(size, form));
    const R = this.rest;
    const wraps = Math.max(4, Math.round(size.under / 3));
    let halfWidth = 0;
    let front = 0;
    let back = 0;

    // Arc fractions at the under-bust line give the texture an even grain all the way round.
    const foldRing = ringAt(bare(s), s.fold, PHIS);
    const frac = new Float32Array(SEAM);
    let total = 0;
    for (let i = 0; i < COLS; i++) {
      frac[i] = total;
      const j = (i + 1) % COLS;
      total += Math.hypot(foldRing.xz[j * 2] - foldRing.xz[i * 2], foldRing.xz[j * 2 + 1] - foldRing.xz[i * 2 + 1]);
    }
    frac[COLS] = total;
    for (let i = 0; i <= COLS; i++) frac[i] /= total;

    const nipple = s.projection > 0 ? 0.3 : 0.18;
    for (let j = 0; j < ROWS; j++) {
      // Which height, and how far in from the full outline, this row sits.
      let y: number;
      let scale = 1;
      if (j === 0 || j === 1) y = 0;
      else if (j === 2) y = BEVEL * 0.45;
      else if (j === ROWS - 3) y = s.top - BEVEL * 0.45;
      else if (j >= ROWS - 2) y = s.top;
      else y = BEVEL + ((s.top - 2 * BEVEL) * (j - 3)) / (BODY_ROWS - 1);
      if (j === 0 || j === ROWS - 1) scale = 0;
      else if (j === 1 || j === ROWS - 2) scale = 0.945;
      else if (j === 2 || j === ROWS - 3) scale = 0.988;

      const ring = scale === 0 ? null : ringAt(s, y, PHIS, scale);
      for (let i = 0; i <= COLS; i++) {
        const c = i % COLS;
        const k = j * SEAM + i;
        let x = 0;
        let z = 0;
        let l = 0;
        let r = 0;
        let d = 99;
        if (ring) {
          x = ring.xz[c * 2];
          z = ring.xz[c * 2 + 1];
          if (scale === 1) {
            l = ring.left[c];
            r = ring.right[c];
            const dy = y - s.apex;
            const dl = Math.hypot(ring.arc[c] - s.spacing, dy);
            const dr = Math.hypot(ring.arc[c] + s.spacing, dy);
            d = Math.min(dl, dr);
            const bump = nipple * Math.exp(-(d * d) / (2 * 0.4 * 0.4)) + 0.08 * Math.exp(-(d * d) / (2 * 1.5 * 1.5));
            x += (dl < dr ? OUT_X : -OUT_X) * bump;
            z += OUT_Z * bump;
            halfWidth = Math.max(halfWidth, Math.abs(x));
            front = Math.max(front, z);
            back = Math.max(back, -z);
          }
        }
        R[k * 3] = x;
        // Each breast hangs a little under its own weight, most at its peak.
        R[k * 3 + 1] = y - (s.sagL * l + s.sagR * r);
        R[k * 3 + 2] = z;
        // The whole breast follows a push, the peak most of all.
        this.wl[k] = l > 0 ? Math.pow(l, 0.7) : 0;
        this.wr[k] = r > 0 ? Math.pow(r, 0.7) : 0;
        this.near[k] = d;
        this.uvs[k * 2] = frac[i] * wraps;
        this.uvs[k * 2 + 1] = y / 3;
      }
    }
    this.halfWidth = halfWidth;
    this.front = front;
    this.back = back;
    this.geometry.attributes.uv.needsUpdate = true;

    // Tape loops, a hair proud of the skin so they do not sink into it.
    const lift = 1.012;
    const under = this.underLoop.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < SEAM; i++) {
      const c = i % COLS;
      under.setXYZ(i, foldRing.xz[c * 2] * lift, s.fold, foldRing.xz[c * 2 + 1] * lift);
    }
    under.needsUpdate = true;
    const level = fullest(s);
    const path = tapePath(sectionAt(s, level, PHIS));
    const bust = this.bustLoop.geometry.attributes.position as THREE.BufferAttribute;
    const count = Math.min(SEAM, path.length / 2);
    for (let i = 0; i < count; i++) bust.setXYZ(i, path[i * 2] * lift, level, path[i * 2 + 1] * lift);
    bust.needsUpdate = true;
    this.bustLoop.geometry.setDrawRange(0, count);

    this.paint();
  }

  private paint(): void {
    const s = this.shape;
    const skin = this.tone;
    const hsl = { h: 0, s: 0, l: 0 };
    skin.getHSL(hsl);
    const areola = new THREE.Color().setHSL(
      (hsl.h - 0.03 + 1) % 1,
      Math.min(1, hsl.s * 0.95 + 0.04),
      Math.max(0.07, hsl.l * 0.74 - 0.03),
    );
    const tip = areola.clone().multiplyScalar(0.9);
    const radius = 1.55 + 0.07 * s.projection;
    const c = this.colors;
    for (let k = 0; k < ROWS * SEAM; k++) {
      const d = this.near[k];
      const inAreola = 1 - smooth(radius - 0.3, radius + 0.3, d);
      const inTip = 1 - smooth(0.35, 0.75, d);
      // A touch of shade where the breast meets the chest underneath, for depth.
      const y = this.rest[k * 3 + 1];
      const lifted = Math.max(this.wl[k], this.wr[k]);
      const under = y < s.apex ? (1 - smooth(0, 0.35, lifted)) * smooth(s.fold - 2.5, s.fold, y) * (1 - smooth(s.fold, s.fold + 1.5, y)) : 0;
      const shade = 1 - 0.1 * under * (s.projection > 1 ? 1 : 0);
      let r = skin.r + (areola.r - skin.r) * inAreola;
      let g = skin.g + (areola.g - skin.g) * inAreola;
      let b = skin.b + (areola.b - skin.b) * inAreola;
      r += (tip.r - r) * inTip;
      g += (tip.g - g) * inTip;
      b += (tip.b - b) * inTip;
      c[k * 3] = r * shade;
      c[k * 3 + 1] = g * shade;
      c[k * 3 + 2] = b * shade;
    }
    this.geometry.attributes.color.needsUpdate = true;
  }

  /** Which breast a vertex belongs to: 1 left (+x), -1 right, 0 neither. */
  sideOf(vertex: number): 1 | -1 | 0 {
    if (this.wl[vertex] > 0.1) return 1;
    if (this.wr[vertex] > 0.1) return -1;
    return 0;
  }

  /** Move each breast by its offset and refresh the surface normals. */
  apply(left: THREE.Vector3, right: THREE.Vector3): void {
    const P = this.positions;
    const R = this.rest;
    const N = this.normals;
    const n = ROWS * SEAM;
    for (let k = 0; k < n; k++) {
      const a = this.wl[k];
      const b = this.wr[k];
      const q = k * 3;
      P[q] = R[q] + left.x * a + right.x * b;
      P[q + 1] = R[q + 1] + left.y * a + right.y * b;
      P[q + 2] = R[q + 2] + left.z * a + right.z * b;
    }
    for (let j = 0; j < ROWS; j++) {
      const row = j * SEAM;
      if (j === 0 || j === ROWS - 1) {
        for (let i = 0; i < SEAM; i++) {
          const q = (row + i) * 3;
          N[q] = 0;
          N[q + 1] = j === 0 ? -1 : 1;
          N[q + 2] = 0;
        }
        continue;
      }
      const up = (j + 1) * SEAM;
      const down = (j - 1) * SEAM;
      for (let i = 0; i < SEAM; i++) {
        const c = i % COLS;
        const il = (row + ((c - 1 + COLS) % COLS)) * 3;
        const ir = (row + ((c + 1) % COLS)) * 3;
        const ux = P[ir] - P[il];
        const uy = P[ir + 1] - P[il + 1];
        const uz = P[ir + 2] - P[il + 2];
        const iu = (up + c) * 3;
        const id = (down + c) * 3;
        const vx = P[iu] - P[id];
        const vy = P[iu + 1] - P[id + 1];
        const vz = P[iu + 2] - P[id + 2];
        // Around (toward +x at the front) crossed with up points out of the surface.
        let nx = uy * vz - uz * vy;
        let ny = uz * vx - ux * vz;
        let nz = ux * vy - uy * vx;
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
    const sphere = this.geometry.boundingSphere!;
    sphere.center.set(0, this.shape.top / 2, 0);
    sphere.radius = Math.max(this.shape.top, this.halfWidth * 2) * 0.9 + 6;
  }
}
