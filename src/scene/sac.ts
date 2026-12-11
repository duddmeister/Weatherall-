import * as THREE from 'three';

const RINGS = 30;
const RADIAL = 48;
const COLS = RADIAL + 1;
const TAU = Math.PI * 2;

const smooth = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Size of the scrotum for a shaft of a given girth: it grows with it, but slowly. */
export function sacSize(girth: number): { height: number; halfWidth: number; halfDepth: number } {
  const s = Math.max(0.8, Math.min(1.9, Math.sqrt(girth / 11.7)));
  return { height: 5.0 * s, halfWidth: 2.75 * s, halfDepth: 2.0 * s };
}

/**
 * The scrotum: a soft two-lobed pouch that hangs from the underside of the
 * base and swings like a pendulum. The mesh is rigid; the swing only turns it.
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
    const hsl = { h: 0, s: 0, l: 0 };
    skin.getHSL(hsl);
    // Scrotal skin is a shade darker and redder than the shaft's.
    const base = new THREE.Color().setHSL((hsl.h - 0.012 + 1) % 1, Math.min(1, hsl.s * 1.04), hsl.l * 0.86);

    for (let j = 0; j < RINGS; j++) {
      const v = j / (RINGS - 1);
      // A pear: a narrow, rounded top where it attaches, widening steadily to its fullest
      // two-thirds of the way down, then rounding to a close.
      const top = v < 0.12 ? Math.sqrt(Math.max(0, 1 - (1 - v / 0.12) ** 2)) : 1;
      const widen = 0.42 + 0.58 * smooth(0, 0.66, v);
      const close = v < 0.6 ? 1 : Math.sqrt(Math.max(0, 1 - ((v - 0.6) / 0.4) ** 2));
      const profile = top * widen * close;
      const groove = 0.13 * smooth(0.2, 0.75, v);
      const belly = 0.3 * D * Math.sin(Math.PI * Math.min(1, v / 0.9));
      for (let i = 0; i <= RADIAL; i++) {
        const psi = ((i % RADIAL) / RADIAL) * TAU;
        const front = Math.exp(-((Math.sin(psi / 2) / 0.16) ** 2));
        const back = Math.exp(-((Math.cos(psi / 2) / 0.16) ** 2));
        // The seam down the middle divides it into two lobes.
        const r = profile * (1 - groove * (front + 0.7 * back));
        const x = W * r * Math.sin(psi);
        const z = D * r * Math.cos(psi) + belly;
        // One side hangs a little lower than the other, as they do.
        const y = -H * v - 0.07 * H * (x / W) * smooth(0.3, 1, v);
        const k = j * COLS + i;
        P[k * 3] = x;
        P[k * 3 + 1] = y;
        P[k * 3 + 2] = z;
        this.uvs[k * 2] = (i / RADIAL) * 5;
        this.uvs[k * 2 + 1] = v * 2;
        const shade =
          (1 - 0.1 * front * smooth(0.1, 0.5, v)) * (1 - 0.07 * smooth(0.6, 1, v)) * (1 + 0.03 * Math.sin(psi * 7 + v * 9));
        this.colors[k * 3] = base.r * shade;
        this.colors[k * 3 + 1] = base.g * shade;
        this.colors[k * 3 + 2] = base.b * shade;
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
