import * as THREE from 'three';
import {
  angles,
  bare,
  EVEN,
  fullest,
  peakOf,
  ringAt,
  sectionAt,
  solveShape,
  tapePath,
  type BustForm,
  type BustSize,
  type Peak,
  type Ring,
  type Shape,
} from './torso-shape';

/** How rounded the cut edges at the foot and the neck are, in cm. */
const BEVEL = 1.2;

/** How finely a model is drawn: the points round it and up it, and what follows from those. */
interface Grid {
  COLS: number;
  SEAM: number;
  BODY_ROWS: number;
  /** Below the body rows: centre, cap ring, bevel. The same again above. */
  ROWS: number;
  PHIS: Float32Array;
  /** A repeatable scatter of small differences, so that skin is not one flat colour: one value for each point of the surface. */
  MOTTLE: Float32Array;
  /** The most points a tape loop can have. */
  TAPE_POINTS: number;
}

/**
 * Full detail for the two models that are always there; lighter for the further comparisons that
 * stand beside them, which are seen smaller and can be several.
 */
export type Detail = 'full' | 'light';
const SIZES: Record<Detail, [cols: number, rows: number]> = { full: [240, 196], light: [168, 138] };
const GRIDS = new Map<Detail, Grid>();

function gridFor(detail: Detail): Grid {
  let g = GRIDS.get(detail);
  if (g) return g;
  const [COLS, BODY_ROWS] = SIZES[detail];
  const SEAM = COLS + 1;
  const ROWS = BODY_ROWS + 6;
  const MOTTLE = new Float32Array(ROWS * SEAM);
  for (let j = 0; j < ROWS; j++) {
    for (let i = 0; i <= COLS; i++) {
      const a = (i % COLS) / COLS;
      const x = Math.sin(a * Math.PI * 2) * 9;
      const z = Math.cos(a * Math.PI * 2) * 9;
      // The same pattern whatever the detail: it is laid by how far up the model a row is.
      const y = (j / ROWS) * 42;
      MOTTLE[j * SEAM + i] =
        Math.sin(x * 0.9 + y * 0.53 + 1.7) * Math.sin(y * 0.71 - z * 0.8 + 0.4) * 0.6 +
        Math.sin(x * 2.3 - y * 1.9 + z * 2.1) * 0.25 +
        Math.sin(x * 5.1 + y * 4.3 - z * 3.7 + 2.2) * 0.15;
    }
  }
  g = { COLS, SEAM, BODY_ROWS, ROWS, PHIS: angles(COLS), MOTTLE, TAPE_POINTS: SEAM * 2 };
  GRIDS.set(detail, g);
  return g;
}

const smooth = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/**
 * One chest model: a torso from the waist to the neck with a breast either
 * side, standing on the floor. The surface is built from the shape in
 * torso-shape.ts; each breast can then be pushed around as a whole by a small
 * offset, which is what the springs in the exhibit drive.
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
  /** Where each nipple is and which way it points: left (+x), then right. */
  peaks: [Peak, Peak] = [
    { x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 1 },
    { x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 1 },
  ];

  private readonly rest: Float32Array;
  private readonly positions: Float32Array;
  private readonly normals: Float32Array;
  private readonly colors: Float32Array;
  /** How much each vertex follows the left and right breast, 0–1. */
  private readonly wl: Float32Array;
  private readonly wr: Float32Array;
  /** Distance of each vertex from the nearer nipple, for colouring. */
  private readonly near: Float32Array;
  /** How much each vertex sits in a crease or under an overhang, 0–1: it is drawn darker. */
  private readonly shade: Float32Array;
  private readonly rowY: Float32Array;
  private readonly ring: Ring;
  private readonly grid: Grid;
  /** The rows a breast reaches: only these move when one is pushed. */
  private moveFrom = 0;
  private moveTo = 0;
  private settled = false;
  private readonly tone = new THREE.Color('#d09a76');
  private readonly underLoop: THREE.LineLoop;
  private readonly bustLoop: THREE.LineLoop;
  private size: BustSize = { under: 0, bust: 0 };
  private form: BustForm = EVEN;

  constructor(material: THREE.Material, tapeMaterial: THREE.LineBasicMaterial, detail: Detail = 'full') {
    this.grid = gridFor(detail);
    const { COLS, SEAM, ROWS, TAPE_POINTS } = this.grid;
    this.rest = new Float32Array(ROWS * SEAM * 3);
    this.positions = new Float32Array(ROWS * SEAM * 3);
    this.normals = new Float32Array(ROWS * SEAM * 3);
    this.colors = new Float32Array(ROWS * SEAM * 3);
    this.wl = new Float32Array(ROWS * SEAM);
    this.wr = new Float32Array(ROWS * SEAM);
    this.near = new Float32Array(ROWS * SEAM);
    this.shade = new Float32Array(ROWS * SEAM);
    this.rowY = new Float32Array(ROWS);
    this.ring = { xyz: new Float32Array(COLS * 3), arc: new Float32Array(COLS), left: new Float32Array(COLS), right: new Float32Array(COLS) };
    const g = this.geometry;
    g.setAttribute('position', new THREE.BufferAttribute(this.positions, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('normal', new THREE.BufferAttribute(this.normals, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.colors, 3));
    // The grain of the skin is laid by position, but the material still wants coordinates to exist.
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(ROWS * SEAM * 2), 2));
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
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;

    const loop = () => {
      const lg = new THREE.BufferGeometry();
      lg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(TAPE_POINTS * 3), 3));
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

  /** Heights of the rows: close together where a breast is and over the shoulders, further apart elsewhere. */
  private layRows(s: Shape): void {
    const { BODY_ROWS, ROWS } = this.grid;
    const from = BEVEL;
    const to = s.top - BEVEL;
    const N = 320;
    const cum = new Float32Array(N + 1);
    const bandTo = s.apex + s.rUp;
    for (let i = 0; i < N; i++) {
      const y = from + ((to - from) * (i + 0.5)) / N;
      const v = (y - s.fold) / s.kv;
      const band = smooth(s.fold - 1.2, s.fold + 0.2, y) * (1 - smooth(bandTo - 0.5, bandTo + 1.5, y));
      const shoulder = smooth(19.5, 21, v) * (1 - smooth(26, 27, v));
      cum[i + 1] = cum[i] + 1 + 2.9 * band + 1.6 * shoulder;
    }
    const y = this.rowY;
    y[0] = y[1] = 0;
    y[2] = BEVEL * 0.42;
    y[ROWS - 3] = s.top - BEVEL * 0.42;
    y[ROWS - 2] = y[ROWS - 1] = s.top;
    let k = 0;
    for (let j = 0; j < BODY_ROWS; j++) {
      const want = (cum[N] * j) / (BODY_ROWS - 1);
      while (k < N - 1 && cum[k + 1] < want) k++;
      const f = cum[k + 1] > cum[k] ? (want - cum[k]) / (cum[k + 1] - cum[k]) : 0;
      y[3 + j] = from + ((to - from) * (k + Math.min(1, f))) / N;
    }
  }

  setShape(size: BustSize, form: BustForm = EVEN): void {
    const { COLS, SEAM, ROWS, PHIS } = this.grid;
    if (
      size.under === this.size.under &&
      size.bust === this.size.bust &&
      form.skew === this.form.skew &&
      form.spread === this.form.spread &&
      (form.sag ?? 0) === (this.form.sag ?? 0)
    ) {
      return;
    }
    this.size = { ...size };
    this.form = { ...form };
    const s = (this.shape = solveShape(size, form));
    const R = this.rest;
    this.layRows(s);
    let halfWidth = 0;
    let front = 0;
    let back = 0;
    let moveFrom = ROWS;
    let moveTo = 0;

    for (let j = 0; j < ROWS; j++) {
      const y = this.rowY[j];
      // How far in from the full outline this row sits: the ends close over in a rounded edge.
      let scale = 1;
      if (j === 0 || j === ROWS - 1) scale = 0;
      else if (j === 1 || j === ROWS - 2) scale = 0.93;
      else if (j === 2 || j === ROWS - 3) scale = 0.985;
      const ring = scale === 0 ? null : ringAt(s, y, PHIS, { scale, into: this.ring });
      let moves = false;
      for (let i = 0; i <= COLS; i++) {
        const c = i % COLS;
        const k = j * SEAM + i;
        let l = 0;
        let r = 0;
        if (ring) {
          const x = (R[k * 3] = ring.xyz[c * 3]);
          R[k * 3 + 1] = ring.xyz[c * 3 + 1];
          const z = (R[k * 3 + 2] = ring.xyz[c * 3 + 2]);
          l = ring.left[c];
          r = ring.right[c];
          if (Math.abs(x) > halfWidth) halfWidth = Math.abs(x);
          if (z > front) front = z;
          if (-z > back) back = -z;
        } else {
          R[k * 3] = 0;
          R[k * 3 + 1] = y;
          R[k * 3 + 2] = j === 0 ? 0.4 * s.kv : 0.65 * s.kv;
        }
        // The whole breast follows a push, the peak most of all.
        this.wl[k] = l > 0 ? Math.pow(l, 0.7) : 0;
        this.wr[k] = r > 0 ? Math.pow(r, 0.7) : 0;
        if (l > 0 || r > 0) moves = true;
      }
      if (moves) {
        if (j < moveFrom) moveFrom = j;
        if (j > moveTo) moveTo = j;
      }
    }
    this.moveFrom = moveFrom;
    this.moveTo = moveTo;
    this.settled = false;
    this.halfWidth = halfWidth;
    this.front = front;
    this.back = back;

    this.peaks = [peakOf(s, 1), peakOf(s, -1)];
    this.shadeCreases(s);
    this.raiseNipples(s);
    this.layTapes(s);
    this.paint();
  }

  /** Mark what lies in the crease under a breast, in the shadow beneath one that hangs, and between two that meet. */
  private shadeCreases(s: Shape): void {
    const { COLS, SEAM, ROWS } = this.grid;
    const R = this.rest;
    const shade = this.shade;
    shade.fill(0);
    if (s.projection <= 0) return;
    // The lowest point of the breast above each line of the surface.
    const low = new Float32Array(SEAM).fill(Infinity);
    for (let j = 3; j < ROWS - 3; j++) {
      for (let i = 0; i <= COLS; i++) {
        const k = j * SEAM + i;
        if (this.wl[k] > 0.25 || this.wr[k] > 0.25) low[i] = Math.min(low[i], R[k * 3 + 1]);
      }
    }
    const cleft = smooth(5, 11, s.projection);
    for (let j = 3; j < ROWS - 3; j++) {
      const y = this.rowY[j];
      const lower = smooth(0, 0.8, (s.apex - y) / s.rDown);
      for (let i = 0; i <= COLS; i++) {
        const k = j * SEAM + i;
        const w = Math.max(this.wl[k], this.wr[k]);
        let d = 0;
        if (w > 0) {
          // The underside, where it turns in to meet the chest.
          d = 0.34 * lower * (1 - smooth(0, 0.3, w));
          // The inner faces of two full breasts.
          d = Math.max(d, 0.24 * cleft * (1 - smooth(0.4, 2.2, Math.abs(R[k * 3]))) * smooth(0.1, 0.5, w));
        } else if (low[i] < Infinity) {
          // The chest behind and just beneath a breast that hangs over it.
          const under = low[i] - R[k * 3 + 1];
          if (y <= s.fold + 0.3) d = under < 0 ? 0.5 : 0.3 * (1 - smooth(0, 2, under));
        }
        shade[k] = d;
      }
    }
  }

  /** Stand the nipples up from the surface, and note how far every point is from one. */
  private raiseNipples(s: Shape): void {
    const { COLS, SEAM, ROWS } = this.grid;
    const R = this.rest;
    const near = this.near;
    near.fill(99);
    const reach = 4.2;
    for (let side = 0; side < 2; side++) {
      const peak = this.peaks[side];
      const p = side === 0 ? s.pL : s.pR;
      // A flat chest has small, flat ones.
      const radius = p > 0.3 ? Math.min(0.72, 0.5 + 0.012 * p) : 0.36;
      const height = p > 0.3 ? Math.min(0.85, 0.48 + 0.02 * p) : 0.2;
      for (let j = 3; j < ROWS - 3; j++) {
        if (Math.abs(this.rowY[j] - peak.y - (side === 0 ? s.sagL : s.sagR)) > reach + s.rDown + (side === 0 ? s.sagL : s.sagR)) continue;
        for (let i = 0; i <= COLS; i++) {
          const k = j * SEAM + i;
          const q = k * 3;
          const dx = R[q] - peak.x;
          if (dx > reach || dx < -reach) continue;
          const ey = R[q + 1] - peak.y;
          const ez = R[q + 2] - peak.z;
          const d = Math.sqrt(dx * dx + ey * ey + ez * ez);
          if (d >= near[k]) continue;
          near[k] = d;
          if (d > reach) continue;
          const tip = 1 - smooth(0.5 * radius, 1.25 * radius, d);
          const bump = height * tip * (1 + 0.1 * (1 - Math.min(1, (d / radius) ** 2))) + 0.09 * Math.exp(-((d / 1.4) ** 2));
          R[q] += peak.nx * bump;
          R[q + 1] += peak.ny * bump;
          R[q + 2] += peak.nz * bump;
        }
      }
    }
  }

  /** Tape loops, a hair proud of the skin so they do not sink into it. */
  private layTapes(s: Shape): void {
    const { COLS, PHIS, TAPE_POINTS } = this.grid;
    const lift = 1.012;
    const fold = ringAt(bare(s), s.fold, PHIS, { plain: true, into: this.ring }).xyz;
    const under = this.underLoop.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < COLS; i++) under.setXYZ(i, fold[i * 3] * lift, s.fold, fold[i * 3 + 2] * lift);
    under.needsUpdate = true;
    this.underLoop.geometry.setDrawRange(0, COLS);
    const level = fullest(s);
    const path = tapePath(sectionAt(s, level, PHIS));
    const bust = this.bustLoop.geometry.attributes.position as THREE.BufferAttribute;
    const count = Math.min(TAPE_POINTS, path.length / 2);
    for (let i = 0; i < count; i++) bust.setXYZ(i, path[i * 2] * lift, level, path[i * 2 + 1] * lift);
    bust.needsUpdate = true;
    this.bustLoop.geometry.setDrawRange(0, count);
  }

  private paint(): void {
    const { SEAM, ROWS, MOTTLE } = this.grid;
    const s = this.shape;
    const skin = this.tone;
    const hsl = { h: 0, s: 0, l: 0 };
    skin.getHSL(hsl);
    const areola = new THREE.Color().setHSL(
      (hsl.h - 0.03 + 1) % 1,
      Math.min(1, hsl.s * 0.95 + 0.04),
      Math.max(0.07, hsl.l * 0.74 - 0.03),
    );
    const tip = areola.clone().multiplyScalar(0.88);
    // Skin in a fold is deeper and warmer, not just darker.
    const deep = new THREE.Color().setHSL((hsl.h - 0.012 + 1) % 1, Math.min(1, hsl.s * 1.12), hsl.l * 0.6);
    const radius = s.projection > 0.3 ? Math.min(3.2, 1.75 + 0.11 * s.projection) : 1.35;
    const c = this.colors;
    for (let k = 0; k < ROWS * SEAM; k++) {
      const q = k * 3;
      const d = this.near[k];
      const grain = MOTTLE[k];
      // The edge of the areola is soft and a little uneven.
      const inAreola = 1 - smooth(radius - 0.4, radius + 0.25, d + 0.12 * grain);
      const inTip = 1 - smooth(0.4, 0.85, d);
      const fold = this.shade[k];
      const vary = 1 + 0.022 * grain;
      let r = skin.r * vary;
      let g = skin.g * (1 + 0.016 * grain);
      let b = skin.b * (1 + 0.012 * grain);
      r += (deep.r - r) * fold;
      g += (deep.g - g) * fold;
      b += (deep.b - b) * fold;
      r += (areola.r - r) * inAreola;
      g += (areola.g - g) * inAreola;
      b += (areola.b - b) * inAreola;
      r += (tip.r - r) * inTip;
      g += (tip.g - g) * inTip;
      b += (tip.b - b) * inTip;
      c[q] = r;
      c[q + 1] = g;
      c[q + 2] = b;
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
    const { COLS, SEAM, ROWS } = this.grid;
    const P = this.positions;
    const R = this.rest;
    const N = this.normals;
    // Once the whole surface has been laid out, only the rows a breast reaches ever change.
    const from = this.settled ? Math.max(1, this.moveFrom - 1) : 0;
    const to = this.settled ? Math.min(ROWS - 2, this.moveTo + 1) : ROWS - 1;
    if (this.settled && this.moveTo < this.moveFrom) return;
    for (let k = from * SEAM, end = (to + 1) * SEAM; k < end; k++) {
      const a = this.wl[k];
      const b = this.wr[k];
      const q = k * 3;
      P[q] = R[q] + left.x * a + right.x * b;
      P[q + 1] = R[q + 1] + left.y * a + right.y * b;
      P[q + 2] = R[q + 2] + left.z * a + right.z * b;
    }
    for (let j = from; j <= to; j++) {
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
    this.settled = true;
    this.geometry.attributes.position.needsUpdate = true;
    this.geometry.attributes.normal.needsUpdate = true;
    const sphere = this.geometry.boundingSphere!;
    sphere.center.set(0, this.shape.top / 2, 0);
    sphere.radius = Math.max(this.shape.top, this.halfWidth * 2) * 0.9 + 6;
  }
}
