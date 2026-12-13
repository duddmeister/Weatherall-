import * as THREE from 'three';
import { DEFAULT_STUDY, resolveReference, type Firmness } from '../data/studies';

const RINGS = 60;
const RADIAL = 88;
const COLS = RADIAL + 1;
const TAU = Math.PI * 2;

const smooth = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/**
 * What it is made of, in centimetres, under a penis of average size. A testis measured by
 * ultrasound averaged 3.9 cm long, 2.6 cm wide and 1.8 cm deep in 408 men seen for infertility
 * (Sakamoto 2008, Int J Urol 15:529), who run a little small. Each egg here is one testis with
 * what lies along the back of it and the skin over it: 2.9 cm wide, 4.3 cm long, 2.7 cm deep.
 * The two sit side by side, so the whole is about 5.5 cm wide.
 */
const EGG = { rx: 1.45, ry: 2.15, rz: 1.35 };
/** How far each egg's centre is from the middle: they overlap a little, which leaves a soft cleft and not a gap. */
const APART = 1.3;
/** How far in front of the point it hangs from its bulk sits. */
const FORWARD = 0.55;
/** One side hangs lower than the other, as they do. */
const UNEVEN = 0.45;
/** How softly the parts run into one another: lower is softer. */
const BLEND = 2.3;

/** The average penis in each state, against which a model's own size is set. */
const usual: Partial<Record<Firmness, { length: number; girth: number }>> = {};
function usualFor(firmness: Firmness): { length: number; girth: number } {
  let u = usual[firmness];
  if (!u) {
    const ref = resolveReference(DEFAULT_STUDY, firmness);
    u = usual[firmness] = { length: ref.length.mean, girth: ref.girth.mean };
  }
  return u;
}

/**
 * How big it is drawn under a penis of a given size: 1 at the average, bigger and smaller in step
 * with it, mostly by how thick the shaft is and a little by how long. This is so that a model
 * looks all of a piece. In life the size of the testes is not tied to the size of the penis.
 */
export function sacScale(length: number, girth: number, firmness: Firmness): number {
  const u = usualFor(firmness);
  return Math.max(0.55, Math.min(2.4, Math.pow(girth / u.girth, 0.7) * Math.pow(length / u.length, 0.3)));
}

/** How far it hangs, how wide and how deep it is. It is drawn up tight under an erection and hangs loose when soft. */
export function sacSize(length: number, girth: number, firmness: Firmness): { height: number; halfWidth: number; halfDepth: number } {
  const k = sacScale(length, girth, firmness);
  return { height: hangOf(slackOf(firmness)) * k, halfWidth: (APART + EGG.rx) * k, halfDepth: DEEP * k };
}

/** Half its depth from front to back, at the average size. */
const DEEP = 1.9;

/** How loose it hangs in each state: 0 drawn up, 1 hanging free. */
export const slackOf = (firmness: Firmness): number => (firmness === 'erect' ? 0 : firmness === 'stretched' ? 0.55 : 1);

/** How far below the point it hangs from the lower testis's centre is, and from that the lowest point of the whole. */
const dropOf = (slack: number) => lerp(3.2, 4.4, slack);
const hangOf = (slack: number) => dropOf(slack) + UNEVEN + EGG.ry + 0.1;

// What does not change with size, worked out once: the direction each point of the surface
// lies in from its middle, and the fine wrinkles of the skin there.
const DIRX = new Float32Array(RINGS * COLS);
const DIRY = new Float32Array(RINGS * COLS);
const DIRZ = new Float32Array(RINGS * COLS);
const FOLD = new Float32Array(RINGS * COLS);
const SEAM = new Float32Array(RINGS * COLS);
for (let j = 0; j < RINGS; j++) {
  const v = j / (RINGS - 1);
  const theta = Math.PI * v;
  for (let i = 0; i < COLS; i++) {
    const psi = ((i % RADIAL) / RADIAL) * TAU;
    const k = j * COLS + i;
    DIRX[k] = Math.sin(theta) * Math.sin(psi);
    DIRY[k] = Math.cos(theta);
    DIRZ[k] = Math.sin(theta) * Math.cos(psi);
    // Wrinkles that run mostly across it, break up, and cross one another: about -1 to 1.
    FOLD[k] =
      0.55 * Math.sin(TAU * 17 * v + 2.4 * Math.sin(3 * psi + 4 * v) + 1.3 * Math.sin(7 * psi + 2.1)) * (0.55 + 0.45 * Math.sin(5 * psi + 9 * v)) +
      0.3 * Math.sin(TAU * 29 * v + 3.1 * Math.sin(2 * psi + 1.7) + 1.9 * Math.sin(11 * psi + 6 * v)) +
      0.25 * Math.sin(13 * psi + TAU * 6 * v + 2.2 * Math.sin(TAU * 3 * v));
    // The line down the middle, front and back.
    SEAM[k] = Math.exp(-((Math.sin(psi / 2) / 0.035) ** 2)) + Math.exp(-((Math.cos(psi / 2) / 0.035) ** 2));
  }
}
// Scratch, so that reshaping it while a size glides makes nothing new.
const hsl = { h: 0, s: 0, l: 0 };
const baseTone = new THREE.Color();
const lineTone = new THREE.Color();
/** The three soft bodies it is blended from: the two testes and the neck that runs up into the shaft. Centre, then radii. */
const PARTS = new Float64Array(3 * 6);
/** For one line out from its middle, each part's distance along it as a x² + b x + c. */
const QA = new Float64Array(3);
const QB = new Float64Array(3);
const QC = new Float64Array(3);

/**
 * The scrotum: two testes side by side in a pouch of skin, which narrows upward into the
 * underside of the shaft. It is one soft shape, the three parts run together, so there is a
 * shallow cleft between the testes and no edge where the pouch begins. One side hangs lower;
 * the skin lies in fine wrinkles with a seam down the middle. It hangs from the underside of
 * the base and swings like a pendulum: the mesh is rigid and the swing only turns it.
 *
 * Local axes: it hangs down -y from the origin, +z is its front, x is side to side.
 */
export class Sac {
  readonly geometry = new THREE.BufferGeometry();
  readonly mesh: THREE.Mesh;
  height = hangOf(0);
  halfDepth = DEEP;
  /** How far behind the point it hangs from it reaches. */
  behind = EGG.rz - FORWARD;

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
  private slack = -1;
  private scale = 1;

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

  /** Length of the pendulum: from the point it hangs from to the middle of its weight. */
  get reach(): number {
    return (dropOf(Math.max(0, this.slack)) + UNEVEN / 2) * this.scale;
  }

  setTone(tone: THREE.ColorRepresentation): void {
    this.tone.set(tone);
    if (this.girth) this.build();
  }

  /**
   * `girth` is the shaft's, which sets how wide the neck is where it joins it; `slack` is how
   * loose it hangs, 0 to 1; `scale` is how big it is against the average (see `sacScale`).
   */
  setShape(girth: number, slack = 0, scale = 1): void {
    if (girth === this.girth && slack === this.slack && scale === this.scale) return;
    this.girth = girth;
    this.slack = slack;
    this.scale = scale;
    this.build();
  }

  private build(): void {
    const slack = Math.max(0, this.slack);
    const scale = this.scale;
    this.height = hangOf(slack) * scale;
    this.halfDepth = DEEP * scale;
    this.behind = (EGG.rz - FORWARD) * scale;
    const P = this.positions;
    const skin = this.tone;
    skin.getHSL(hsl);
    // Scrotal skin is a shade darker and redder than the shaft's.
    const base = baseTone.setHSL((hsl.h - 0.012 + 1) % 1, Math.min(1, hsl.s * 1.04), hsl.l * 0.86);
    const seamTone = lineTone.setHSL((hsl.h - 0.02 + 1) % 1, Math.min(1, hsl.s * 1.05), hsl.l * 0.68);

    // It is worked out at the average size and then made bigger or smaller as a whole. The neck is
    // no wider than the shaft it runs into, so its top is hidden inside it.
    const R = this.girth / TAU / scale;
    const drop = dropOf(slack);
    const neckWide = Math.max(0.9, Math.min(1.9, 0.82 * R));
    const neckLong = lerp(1.6, 2.2, slack);
    // Hanging loose, the eggs sit a little longer in the skin.
    const ry = EGG.ry + 0.12 * slack;
    PARTS.set([APART, -drop - UNEVEN, FORWARD, EGG.rx, ry, EGG.rz], 0);
    PARTS.set([-APART, -drop, FORWARD, EGG.rx, ry, EGG.rz], 6);
    // Thin from front to back, so that it stays inside the shaft until the testes push the skin out below it.
    // It ends just under the point it hangs from. Drawn up, it is thin from front to back and stays
    // inside the shaft; hanging loose it is seen from the side with nothing to hide it, and is a
    // fold of skin as thick as the pouch below it, not a stalk.
    const neckDeep = lerp(Math.max(0.55, Math.min(1.0, 0.36 * R)), 1.25, slack);
    PARTS.set([0, -0.4 - neckLong, 0.2 * slack, neckWide, neckLong, neckDeep], 12);
    // Lines are drawn out from a point between the two testes, from which every part of the surface can be seen.
    const cx = 0;
    const cy = -drop - UNEVEN / 2 + 0.25;
    const cz = FORWARD;

    let rho = 2;
    for (let j = 0; j < RINGS; j++) {
      const v = j / (RINGS - 1);
      // Fewer wrinkles where it joins the shaft, and where the skin is stretched over the bottom of each egg.
      const depth = 0.011 * smooth(0.12, 0.34, v) * (1 - 0.5 * smooth(0.82, 1, v)) * (1 + 0.5 * slack);
      for (let i = 0; i <= RADIAL; i++) {
        const k = j * COLS + i;
        const dx = DIRX[k];
        const dy = DIRY[k];
        const dz = DIRZ[k];
        for (let b = 0; b < 3; b++) {
          const q = b * 6;
          const ox = (cx - PARTS[q]) / PARTS[q + 3];
          const oy = (cy - PARTS[q + 1]) / PARTS[q + 4];
          const oz = (cz - PARTS[q + 2]) / PARTS[q + 5];
          const ex = dx / PARTS[q + 3];
          const ey = dy / PARTS[q + 4];
          const ez = dz / PARTS[q + 5];
          QA[b] = ex * ex + ey * ey + ez * ez;
          QB[b] = 2 * (ox * ex + oy * ey + oz * ez);
          QC[b] = ox * ox + oy * oy + oz * oz;
        }
        // How far out the surface is: where the three, each fading with distance, add up to one.
        // The answer for the point before is a close first guess, so a few steps find it.
        let lo = 0;
        let hi = 12;
        for (let step = 0; step < 24; step++) {
          let f = -1;
          let slope = 0;
          for (let b = 0; b < 3; b++) {
            const e = Math.exp(-BLEND * (QA[b] * rho * rho + QB[b] * rho + QC[b] - 1));
            f += e;
            slope -= BLEND * (2 * QA[b] * rho + QB[b]) * e;
          }
          if (Math.abs(f) < 1e-5) break;
          if (f > 0) lo = rho;
          else hi = rho;
          const next = slope < 0 ? rho - f / slope : NaN;
          rho = next > lo && next < hi ? next : (lo + hi) / 2;
        }
        const out = rho * (1 + depth * FOLD[k]) + 0.03 * SEAM[k] * smooth(0.15, 0.4, v);
        P[k * 3] = (cx + dx * out) * scale;
        P[k * 3 + 1] = (cy + dy * out) * scale;
        P[k * 3 + 2] = (cz + dz * out) * scale;
        this.uvs[k * 2] = (i / RADIAL) * 5;
        this.uvs[k * 2 + 1] = v * 3;
        // Darker in the cleft between the two, toward the bottom, and in the troughs of the wrinkles.
        const x = P[k * 3] / scale;
        const cleft = Math.exp(-((x / 0.55) ** 2)) * smooth(0.35, 0.8, v);
        const shade = (1 - 0.1 * cleft) * (1 - 0.06 * smooth(0.55, 1, v)) * (1 + 3.2 * depth * FOLD[k]);
        const line = 0.5 * SEAM[k] * smooth(0.12, 0.3, v);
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
        if (j === 0 || j === RINGS - 1) {
          N[q] = 0;
          N[q + 1] = j === 0 ? 1 : -1;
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
