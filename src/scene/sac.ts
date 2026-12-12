import * as THREE from 'three';

const RINGS = 64;
const RADIAL = 88;
const COLS = RADIAL + 1;
const TAU = Math.PI * 2;

const smooth = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// What does not change with size, worked out once: for each column its direction and the bands
// along the front and back, and for every vertex the wrinkle it sits on.
const SIN = new Float32Array(COLS);
const COS = new Float32Array(COLS);
const FRONT = new Float32Array(COLS);
const BACK = new Float32Array(COLS);
const SEAM = new Float32Array(COLS);
const SIN3 = new Float32Array(COLS);
const COS3 = new Float32Array(COLS);
for (let i = 0; i < COLS; i++) {
  const psi = ((i % RADIAL) / RADIAL) * TAU;
  SIN[i] = Math.sin(psi);
  COS[i] = Math.cos(psi);
  FRONT[i] = Math.exp(-((Math.sin(psi / 2) / 0.16) ** 2));
  BACK[i] = Math.exp(-((Math.cos(psi / 2) / 0.16) ** 2));
  SEAM[i] = Math.exp(-((Math.sin(psi / 2) / 0.03) ** 2)) + Math.exp(-((Math.cos(psi / 2) / 0.03) ** 2));
  SIN3[i] = Math.sin(psi * 3);
  COS3[i] = Math.cos(psi * 3);
}
// Scratch, so that reshaping it while a size glides makes nothing new.
const hsl = { h: 0, s: 0, l: 0 };
const baseTone = new THREE.Color();
const lineTone = new THREE.Color();
let folds: Float32Array | null = null;
/** Folds that run across it, wandering and breaking up as they go round: about -1.5 to 1.5 at each vertex. */
function foldTable(): Float32Array {
  if (folds) return folds;
  const table = new Float32Array(RINGS * COLS);
  for (let j = 0; j < RINGS; j++) {
    const v = j / (RINGS - 1);
    for (let i = 0; i < COLS; i++) {
      const psi = ((i % RADIAL) / RADIAL) * TAU;
      table[j * COLS + i] =
        Math.sin(TAU * 13 * v + 2.6 * Math.sin(2 * psi + 5 * v) + 1.7 * Math.sin(5 * psi + 2.1 + 3 * v) + 0.9 * Math.sin(9 * psi + 11 * v)) *
          (0.5 + 0.5 * Math.sin(3 * psi + 7 * v + 0.6)) +
        0.6 * Math.sin(TAU * 7.3 * v + 2.3 * Math.sin(3 * psi + 1.0) + 1.1 * Math.sin(7 * psi + 4 * v) + 2.2) * (0.5 + 0.5 * Math.sin(4 * psi + 3.3 - 6 * v));
    }
  }
  folds = table;
  return table;
}

/** Size of the scrotum for a shaft of a given girth: it grows with it, but slowly. */
export function sacSize(girth: number): { height: number; halfWidth: number; halfDepth: number } {
  const s = Math.max(0.8, Math.min(1.9, Math.sqrt(girth / 11.7)));
  return { height: 5.0 * s, halfWidth: 2.75 * s, halfDepth: 2.0 * s };
}

/**
 * The scrotum: a soft two-lobed pouch that hangs from the underside of the
 * base and swings like a pendulum. Its skin lies in fine wrinkles, with a seam
 * down the middle, and one side hangs a little lower than the other.
 * The mesh is rigid; the swing only turns it.
 *
 * Local axes: it hangs down -y from the origin, +z is its front, x is side to side.
 */
export class Sac {
  readonly geometry = new THREE.BufferGeometry();
  readonly mesh: THREE.Mesh;
  height = 5.3;
  halfDepth = 2.2;

  /** Where it hangs from, and where its weight is, both in world space. */
  readonly anchor = new THREE.Vector3();
  readonly bob = new THREE.Vector3();
  private readonly prev = new THREE.Vector3();
  private started = false;
  /** While a finger holds it, the weight follows this point. */
  held = false;
  readonly target = new THREE.Vector3();

  private readonly positions = new Float32Array(RINGS * COLS * 3);
  private readonly normals = new Float32Array(RINGS * COLS * 3);
  private readonly colors = new Float32Array(RINGS * COLS * 3);
  private readonly uvs = new Float32Array(RINGS * COLS * 2);
  private readonly tone = new THREE.Color('#d09a76');
  private girth = 0;

  constructor(material: THREE.Material) {
    const g = this.geometry;
    g.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(this.normals, 3));
    g.setAttribute('color', new THREE.BufferAttribute(this.colors, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(this.uvs, 2));
    const index: number[] = [];
    for (let j = 0; j < RINGS - 1; j++) {
      for (let i = 0; i < RADIAL; i++) {
        const a = j * COLS + i;
        const b = a + COLS;
        // Rings run downward and columns run from the front toward +x: this winding faces outward.
        index.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
    g.setIndex(index);
    this.mesh = new THREE.Mesh(g, material);
    this.mesh.castShadow = true;
  }

  /** Length of the pendulum: from the anchor to the middle of the pouch. */
  get reach(): number {
    return this.height * 0.55;
  }

  setTone(tone: THREE.ColorRepresentation): void {
    this.tone.set(tone);
    if (this.girth) this.build();
  }

  setShape(girth: number): void {
    if (girth === this.girth) return;
    this.girth = girth;
    this.build();
  }

  private build(): void {
    const { height: H, halfWidth: W, halfDepth: D } = sacSize(this.girth);
    this.height = H;
    this.halfDepth = D;
    const P = this.positions;
    const skin = this.tone;
    skin.getHSL(hsl);
    // Scrotal skin is a shade darker and redder than the shaft's.
    const base = baseTone.setHSL((hsl.h - 0.012 + 1) % 1, Math.min(1, hsl.s * 1.04), hsl.l * 0.86);

    const wrinkles = foldTable();
    const seamTone = lineTone.setHSL((hsl.h - 0.02 + 1) % 1, Math.min(1, hsl.s * 1.05), hsl.l * 0.66);

    for (let j = 0; j < RINGS; j++) {
      const v = j / (RINGS - 1);
      // A pear: a narrow, rounded top where it attaches, widening steadily to its fullest
      // two-thirds of the way down, then rounding to a close.
      const top = v < 0.1 ? Math.sqrt(Math.max(0, 1 - (1 - v / 0.1) ** 2)) : 1;
      const widen = 0.4 + 0.6 * smooth(0, 0.64, v);
      const close = v < 0.62 ? 1 : Math.sqrt(Math.max(0, 1 - ((v - 0.62) / 0.38) ** 2));
      const profile = top * widen * close;
      const groove = 0.17 * smooth(0.2, 0.72, v);
      const belly = 0.3 * D * Math.sin(Math.PI * Math.min(1, v / 0.9));
      // Each testis shows through as a soft swell, one lower than the other.
      const low = 0.11 * Math.exp(-(((v - 0.74) / 0.2) ** 2));
      const high = 0.1 * Math.exp(-(((v - 0.6) / 0.2) ** 2));
      // The wrinkles: none where it attaches, fewer where the skin is stretched over the bottom.
      const depth = 0.017 * smooth(0.06, 0.28, v) * (1 - 0.55 * smooth(0.8, 1, v));
      const sv = Math.sin(v * 9);
      const cv = Math.cos(v * 9);
      for (let i = 0; i <= RADIAL; i++) {
        const sin = SIN[i];
        const front = FRONT[i];
        const back = BACK[i];
        const seam = SEAM[i];
        const fold = wrinkles[j * COLS + i];
        // The seam down the middle divides it into two lobes, and stands up along its line.
        const r =
          profile *
          (1 - groove * (front + 0.7 * back) + 0.022 * seam * smooth(0.1, 0.3, v)) *
          (1 + low * Math.max(0, sin) + high * Math.max(0, -sin)) *
          (1 + depth * fold);
        const x = W * r * sin;
        const z = D * r * COS[i] + belly;
        // One side hangs a little lower than the other, as they do.
        const y = -H * v - 0.09 * H * (x / W) * smooth(0.3, 1, v);
        const k = j * COLS + i;
        P[k * 3] = x;
        P[k * 3 + 1] = y;
        P[k * 3 + 2] = z;
        this.uvs[k * 2] = (i / RADIAL) * 5;
        this.uvs[k * 2 + 1] = v * 2;
        const shade =
          (1 - 0.08 * front * smooth(0.1, 0.5, v)) *
          (1 - 0.08 * smooth(0.6, 1, v)) *
          (1 + 0.035 * (SIN3[i] * cv + COS3[i] * sv)) *
          (1 + 4.2 * depth * fold);
        const line = 0.55 * seam * smooth(0.08, 0.25, v);
        this.colors[k * 3] = (base.r + (seamTone.r - base.r) * line) * shade;
        this.colors[k * 3 + 1] = (base.g + (seamTone.g - base.g) * line) * shade;
        this.colors[k * 3 + 2] = (base.b + (seamTone.b - base.b) * line) * shade;
      }
    }

    const N = this.normals;
    for (let j = 0; j < RINGS; j++) {
      const up = Math.max(j - 1, 0) * COLS;
      const down = Math.min(j + 1, RINGS - 1) * COLS;
      const row = j * COLS;
      for (let i = 0; i <= RADIAL; i++) {
        const c = i % RADIAL;
        const q = (row + i) * 3;
        if (j === 0) {
          N[q] = 0;
          N[q + 1] = 1;
          N[q + 2] = 0;
          continue;
        }
        const il = (row + ((c - 1 + RADIAL) % RADIAL)) * 3;
        const ir = (row + ((c + 1) % RADIAL)) * 3;
        const ux = P[ir] - P[il];
        const uy = P[ir + 1] - P[il + 1];
        const uz = P[ir + 2] - P[il + 2];
        const vx = P[(down + c) * 3] - P[(up + c) * 3];
        const vy = P[(down + c) * 3 + 1] - P[(up + c) * 3 + 1];
        const vz = P[(down + c) * 3 + 2] - P[(up + c) * 3 + 2];
        // Downward crossed with around (toward +x at the front) points out of the surface.
        let nx = vy * uz - vz * uy;
        let ny = vz * ux - vx * uz;
        let nz = vx * uy - vy * ux;
        const nl = Math.hypot(nx, ny, nz);
        if (nl < 1e-9) {
          nx = 0;
          ny = -1;
          nz = 0;
        } else {
          nx /= nl;
          ny /= nl;
          nz /= nl;
        }
        N[q] = nx;
        N[q + 1] = ny;
        N[q + 2] = nz;
      }
    }
    for (const name of ['position', 'normal', 'color', 'uv']) this.geometry.attributes[name].needsUpdate = true;
    this.geometry.computeBoundingSphere();
  }

  /** Move the point it hangs from. The first call hangs it straight down, at rest. */
  setAnchor(anchor: THREE.Vector3): void {
    this.anchor.copy(anchor);
    if (!this.started) this.rest();
    this.started = true;
  }

  /** Hang straight down with no motion. */
  rest(): void {
    this.bob.copy(this.anchor);
    this.bob.y -= this.reach;
    this.prev.copy(this.bob);
  }

  /** One step of the swing: a weight on a string, lightly damped, that cannot swing too far up. */
  step(dt: number): void {
    const b = this.bob;
    if (this.held) {
      this.prev.copy(b);
      b.lerp(this.target, 0.35);
    } else {
      const keep = Math.pow(0.03, dt);
      const vx = (b.x - this.prev.x) * keep;
      const vy = (b.y - this.prev.y) * keep;
      const vz = (b.z - this.prev.z) * keep;
      this.prev.copy(b);
      b.x += vx;
      b.y += vy - 0.4 * 981 * dt * dt;
      b.z += vz;
    }
    // Stay on the string, and no higher than about fifty degrees from straight down.
    tmp.copy(b).sub(this.anchor);
    const len = tmp.length() || 1e-6;
    tmp.multiplyScalar(1 / len);
    const limit = -0.62;
    if (tmp.y > limit) {
      const side = Math.hypot(tmp.x, tmp.z) || 1e-6;
      const s = Math.sqrt(1 - limit * limit) / side;
      tmp.set(tmp.x * s, limit, tmp.z * s);
    }
    b.copy(this.anchor).addScaledVector(tmp, this.reach);
  }

  /** Push it, in cm/s. */
  kick(velocity: THREE.Vector3, dt: number): void {
    this.prev.addScaledVector(velocity, -dt);
  }

  /** How far it is from hanging still, in cm. */
  unrest(): number {
    const dx = this.bob.x - this.anchor.x;
    const dz = this.bob.z - this.anchor.z;
    return Math.max(Math.hypot(dx, dz), this.bob.distanceTo(this.prev) * 20);
  }

  /** Turn the mesh to hang along the string, with its front facing `forward`. */
  place(forward: THREE.Vector3): void {
    const down = yAxis.copy(this.anchor).sub(this.bob).normalize();
    zAxis.copy(forward).addScaledVector(down, -forward.dot(down));
    if (zAxis.lengthSq() < 1e-6) zAxis.set(0, 0, 1).addScaledVector(down, -down.z);
    zAxis.normalize();
    xAxis.crossVectors(down, zAxis);
    basis.makeBasis(xAxis, down, zAxis);
    this.mesh.quaternion.setFromRotationMatrix(basis);
    this.mesh.position.copy(this.anchor);
  }
}

const tmp = new THREE.Vector3();
const xAxis = new THREE.Vector3();
const yAxis = new THREE.Vector3();
const zAxis = new THREE.Vector3();
const basis = new THREE.Matrix4();
