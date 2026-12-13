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
const BLEND = 2.8;
/** Past this far outside a part, measured the way the parts are, it adds too little to count. */
const FADED = 1 + Math.log(4) / BLEND;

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
// lies in from the middle of it all, and the fine wrinkles of the skin there.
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
const sacTone = new THREE.Color();
const lineTone = new THREE.Color();
const shaftTone = new THREE.Color();
/** For one line out from the middle, each part's measure along it as a x² + b x + c: the two testes, the neck, the root. */
const QA = new Float64Array(4);
const QB = new Float64Array(4);
const QC = new Float64Array(4);
const FQ = new Float64Array(4);

/** Where the shaft is, as the scrotum sees it: all in its own axes, in centimetres. */
interface Root {
  /** The middle of the shaft's base, the way the shaft points, and the way its underside faces. */
  bx: number;
  by: number;
  bz: number;
  dx: number;
  dy: number;
  dz: number;
  ux: number;
  uy: number;
  uz: number;
  /** How far behind the base the skin may reach: hardly at all where a plate stands there. */
  back: number;
  /** Whether everything is kept in front of that plate, or only the root. */
  whole: boolean;
  /** How erect the shaft is, 0 to 1: its skin is flushed, and the root with it. */
  erect: number;
}

/**
 * The scrotum and the root it shares with the shaft, as one skin.
 *
 * Four soft bodies are run together into a single surface: the two testes side by side, a root
 * that wraps the base of the shaft and closes its end, and a neck of skin from the underside of
 * the base down to the testes. So the shaft grows out of the same skin that the testes hang in,
 * with no edge where one begins: a shallow fold where the shaft leaves the root, a soft cleft
 * between the testes, one hanging lower than the other, fine wrinkles and a seam.
 *
 * The root stays with the shaft. Only the testes swing, like a weight on a string, and the neck
 * bends between the two.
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
  /** A push from outside, in cm/s²: the phone it is shown on being tilted or shaken. */
  readonly push = new THREE.Vector3();
  private readonly prev = new THREE.Vector3();
  private started = false;
  /** While a finger holds it, the weight follows this point. */
  held = false;
  readonly target = new THREE.Vector3();

  /** The surface hanging still, and how far each point of it goes with the swing: 0 at the root, 1 at the testes. */
  private readonly still = new Float32Array(RINGS * COLS * 3);
  private readonly stillNormals = new Float32Array(RINGS * COLS * 3);
  private readonly sway = new Float32Array(RINGS * COLS);
  private readonly positions = new Float32Array(RINGS * COLS * 3);
  private readonly normals = new Float32Array(RINGS * COLS * 3);
  private readonly colors = new Float32Array(RINGS * COLS * 3);
  private readonly uvs = new Float32Array(RINGS * COLS * 2);
  private readonly tone = new THREE.Color('#d09a76');
  private girth = 0;
  private slack = -1;
  private scale = 1;
  /** Until it is told where the shaft is, it takes it to stand upright just behind it. */
  private readonly root: Root = { bx: 0, by: 0, bz: 0, dx: 0, dy: 1, dz: 0, ux: 0, uy: 0, uz: 1, back: 9, whole: false, erect: 1 };
  private posed = false;
  private stale = true;
  /** The swing as last drawn. */
  private readonly swung = new THREE.Quaternion(0, 0, 0, 2);

  constructor(material: THREE.Material) {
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
        // Rings run downward and columns run from the front toward +x: this winding faces outward.
        index.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
    g.setIndex(index);
    g.boundingSphere = new THREE.Sphere();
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
   * `girth` is the shaft's, which sets how wide the root and the neck are; `slack` is how loose
   * it hangs, 0 to 1; `scale` is how big it is against the average (see `sacScale`).
   */
  setShape(girth: number, slack = 0, scale = 1): void {
    if (girth === this.girth && slack === this.slack && scale === this.scale) return;
    this.girth = girth;
    this.slack = slack;
    this.scale = scale;
    if (!this.posed) {
      // Standing upright with its underside to the front, the point it hangs from just under the end of the shaft.
      this.root.by = -0.2 * DEEP * scale;
      this.root.bz = -0.6 * (girth / TAU);
    }
    this.build();
  }

  private build(): void {
    const slack = Math.max(0, this.slack);
    const scale = this.scale;
    const root = this.root;
    this.height = hangOf(slack) * scale;
    this.halfDepth = DEEP * scale;
    this.behind = (EGG.rz - FORWARD) * scale;
    this.stale = false;
    this.swung.set(0, 0, 0, 2);
    const P = this.still;
    this.tone.getHSL(hsl);
    // Scrotal skin is a shade darker and redder than the shaft's, which it runs into without a line.
    sacTone.setHSL((hsl.h - 0.012 + 1) % 1, Math.min(1, hsl.s * 1.04), hsl.l * 0.88);
    lineTone.setHSL((hsl.h - 0.02 + 1) % 1, Math.min(1, hsl.s * 1.05), hsl.l * 0.7);
    const e = root.erect;
    shaftTone.setHSL((hsl.h - 0.006 * e + 1) % 1, Math.min(1, hsl.s * (1.02 + 0.06 * e)), hsl.l * (0.985 - 0.02 * e));

    // It is worked out at the average size and then made bigger or smaller as a whole.
    const R = this.girth / TAU / scale;
    const bx = root.bx / scale;
    const by = root.by / scale;
    const bz = root.bz / scale;
    const { dx, dy, dz, ux, uy, uz } = root;
    const back = root.back / scale;
    const drop = dropOf(slack);
    // The penis hangs in front of it or stands over it: its bulk lies away from the shaft.
    const lean = Math.max(-1, Math.min(1, 1 + 3.2 * Math.min(0, uz)));
    const tz = FORWARD * lean;
    // Hanging loose, the eggs sit a little longer in the skin.
    const ry = EGG.ry + 0.12 * slack;

    // The root: a rounded sleeve about the base of the shaft, widest where the shaft meets the body.
    // On a post, with nothing behind the base, it rounds off the end of the shaft as well.
    const free = Math.min(1, back / (0.9 * R));
    // It is only a little wider than the shaft and runs well up it, so the shaft leaves it in a shallow fold and not a step.
    const rootLong = 1.8 * R;
    const rootWide = 1.07 * R;
    const rcx = bx + dx * 0.25 * R * free;
    const rcy = by + dy * 0.25 * R * free;
    const rcz = bz + dz * 0.25 * R * free;
    const rootK = 1 / (rootLong * rootLong) - 1 / (rootWide * rootWide);

    // The neck: skin from the underside of the base, where the shaft and the scrotum meet, to between the testes.
    const ax0 = bx + ux * 0.7 * R + dx * 0.2 * R;
    const ay0 = by + uy * 0.7 * R + dy * 0.2 * R;
    const az0 = bz + uz * 0.7 * R + dz * 0.2 * R;
    const mx = 0;
    const my = -drop - UNEVEN / 2 + 0.5;
    const mz = tz;
    const span = Math.hypot(mx - ax0, my - ay0, mz - az0) || 1;
    const nax = (mx - ax0) / span;
    const nay = (my - ay0) / span;
    const naz = (mz - az0) / span;
    // Across it, and through it from front to back: square to its length and to each other.
    const side = Math.hypot(nay, naz) || 1;
    const sxx = side;
    const sxy = (-nax * nay) / side;
    const sxz = (-nax * naz) / side;
    const tx = nay * sxz - naz * sxy;
    const ty = naz * sxx - nax * sxz;
    const tzz = nax * sxy - nay * sxx;
    const ncx = (ax0 + mx) / 2;
    const ncy = (ay0 + my) / 2;
    const ncz = (az0 + mz) / 2;
    const neckLong = span / 2 + 0.7;
    const neckWide = Math.max(0.9, Math.min(1.9, 0.82 * R));
    // Drawn up, it is thin from front to back; hanging loose it is a fold of skin as thick as the pouch below it.
    const neckDeep = lerp(Math.max(0.6, Math.min(1.05, 0.4 * R)), 1.25, slack);

    // Lines are drawn out from where the neck leaves the root: every part of the surface can be seen from there.
    const cx = ax0;
    const cy = ay0;
    const cz = az0;

    const fold = 0.011 * (1 + 0.5 * slack);
    for (let j = 0; j < RINGS; j++) {
      for (let i = 0; i <= RADIAL; i++) {
        const k = j * COLS + i;
        const ex = DIRX[k];
        const ey = DIRY[k];
        const ez = DIRZ[k];
        // The two testes.
        for (let b = 0; b < 2; b++) {
          const ox = (cx - (b === 0 ? APART : -APART)) / EGG.rx;
          const oy = (cy - (b === 0 ? -drop - UNEVEN : -drop)) / ry;
          const oz = (cz - tz) / EGG.rz;
          const gx = ex / EGG.rx;
          const gy = ey / ry;
          const gz = ez / EGG.rz;
          QA[b] = gx * gx + gy * gy + gz * gz;
          QB[b] = 2 * (ox * gx + oy * gy + oz * gz);
          QC[b] = ox * ox + oy * oy + oz * oz;
        }
        // The neck, measured along its length, across it and through it.
        {
          const ox = cx - ncx;
          const oy = cy - ncy;
          const oz = cz - ncz;
          const ol = (ox * nax + oy * nay + oz * naz) / neckLong;
          const ow = (ox * sxx + oy * sxy + oz * sxz) / neckWide;
          const od = (ox * tx + oy * ty + oz * tzz) / neckDeep;
          const gl = (ex * nax + ey * nay + ez * naz) / neckLong;
          const gw = (ex * sxx + ey * sxy + ez * sxz) / neckWide;
          const gd = (ex * tx + ey * ty + ez * tzz) / neckDeep;
          QA[2] = gl * gl + gw * gw + gd * gd;
          QB[2] = 2 * (ol * gl + ow * gw + od * gd);
          QC[2] = ol * ol + ow * ow + od * od;
        }
        // The root, measured along the shaft and out from it.
        {
          const ox = cx - rcx;
          const oy = cy - rcy;
          const oz = cz - rcz;
          const od = ox * dx + oy * dy + oz * dz;
          const ed = ex * dx + ey * dy + ez * dz;
          const oo = ox * ox + oy * oy + oz * oz;
          const oe = ox * ex + oy * ey + oz * ez;
          const w2 = rootWide * rootWide;
          QA[3] = ed * ed * rootK + 1 / w2;
          QB[3] = 2 * od * ed * rootK + (2 * oe) / w2;
          QC[3] = od * od * rootK + oo / w2;
        }
        // The surface is where the four, each fading with distance, add up to one. Beyond the last
        // place any one of them reaches by itself they all only fade, so there is exactly one
        // such point from there outward: the outermost, which is the one that is seen.
        let lo = 0;
        let hi = 0.5;
        for (let b = 0; b < 4; b++) {
          const inner = QB[b] * QB[b] - 4 * QA[b] * (QC[b] - 1);
          if (inner > 0) lo = Math.max(lo, (-QB[b] + Math.sqrt(inner)) / (2 * QA[b]));
          const outer = QB[b] * QB[b] - 4 * QA[b] * (QC[b] - FADED);
          if (outer > 0) hi = Math.max(hi, (-QB[b] + Math.sqrt(outer)) / (2 * QA[b]));
        }
        let rho = lo;
        for (let step = 0; step < 16; step++) {
          let f = -1;
          let slope = 0;
          for (let b = 0; b < 4; b++) {
            const part = Math.exp(-BLEND * (QA[b] * rho * rho + QB[b] * rho + QC[b] - 1));
            FQ[b] = part;
            f += part;
            slope -= BLEND * (2 * QA[b] * rho + QB[b]) * part;
          }
          if (Math.abs(f) < 1e-5) break;
          if (f > 0) lo = rho;
          else hi = rho;
          const next = slope < 0 ? rho - f / slope : NaN;
          rho = next > lo && next < hi ? next : (lo + hi) / 2;
        }
        // Whose skin this is: the scrotum's, the further it is from the root.
        const all = FQ[0] + FQ[1] + FQ[2] + FQ[3] || 1;
        const pouch = smooth(0.1, 0.8, (FQ[0] + FQ[1] + 0.6 * FQ[2]) / all);
        this.sway[k] = smooth(0.12, 0.85, (FQ[0] + FQ[1] + 0.3 * FQ[2]) / all);
        const out = rho * (1 + fold * FOLD[k] * pouch) + 0.03 * SEAM[k] * pouch;
        let x = cx + ex * out;
        let y = cy + ey * out;
        let z = cz + ez * out;
        // How far along the shaft from its base this point is. Nothing goes through a plate the base is fixed to.
        let along = (x - bx) * dx + (y - by) * dy + (z - bz) * dz;
        if (along < -back) {
          const held = (root.whole ? 1 : smooth(0.2, 0.7, FQ[3] / all)) * (-back - along);
          x += dx * held;
          y += dy * held;
          z += dz * held;
          along += held;
        }
        P[k * 3] = x * scale;
        P[k * 3 + 1] = y * scale;
        P[k * 3 + 2] = z * scale;
        this.uvs[k * 2] = (i / RADIAL) * 5;
        this.uvs[k * 2 + 1] = (j / (RINGS - 1)) * 3;
        // The root is the shaft's colour, a little deeper toward the body as the shaft is; the pouch its own,
        // darker in the cleft between the testes, toward the bottom, and in the troughs of the wrinkles.
        const deep = 1 - 0.12 * Math.exp(-((Math.max(0, along) / (1.3 * R)) ** 2)) - 0.04 * smooth(0, 0.5 * R, -along);
        const below = smooth(-drop + 1, -drop - ry, y);
        const cleft = Math.exp(-((x / 0.55) ** 2)) * below;
        const shade = (1 - 0.1 * cleft) * (1 - 0.06 * below) * (1 + 3.2 * fold * FOLD[k] * pouch);
        const line = 0.5 * SEAM[k] * pouch;
        const pr = (sacTone.r + (lineTone.r - sacTone.r) * line) * shade;
        const pg = (sacTone.g + (lineTone.g - sacTone.g) * line) * shade;
        const pb = (sacTone.b + (lineTone.b - sacTone.b) * line) * shade;
        this.colors[k * 3] = shaftTone.r * deep + (pr - shaftTone.r * deep) * pouch;
        this.colors[k * 3 + 1] = shaftTone.g * deep + (pg - shaftTone.g * deep) * pouch;
        this.colors[k * 3 + 2] = shaftTone.b * deep + (pb - shaftTone.b * deep) * pouch;
      }
    }

    const N = this.stillNormals;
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
        const ax = P[ir] - P[il];
        const ay = P[ir + 1] - P[il + 1];
        const az = P[ir + 2] - P[il + 2];
        const vx = P[(down + c) * 3] - P[(up + c) * 3];
        const vy = P[(down + c) * 3 + 1] - P[(up + c) * 3 + 1];
        const vz = P[(down + c) * 3 + 2] - P[(up + c) * 3 + 2];
        // Downward crossed with around (toward +x at the front) points out of the surface.
        let nx = vy * az - vz * ay;
        let ny = vz * ax - vx * az;
        let nz = vx * ay - vy * ax;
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
    this.geometry.attributes.color.needsUpdate = true;
    this.geometry.attributes.uv.needsUpdate = true;
    const sphere = this.geometry.boundingSphere!;
    sphere.center.set(0, -this.height / 2, 0);
    sphere.radius = this.height + 4 * scale + this.girth / 2;
    this.draw(REST);
  }

  /** Draw the surface with the testes swung by `turn` about the point they hang from. The root does not move; the neck bends. */
  private draw(turn: THREE.Quaternion): void {
    if (this.swung.equals(turn)) return;
    this.swung.copy(turn);
    const S = this.still;
    const SN = this.stillNormals;
    const P = this.positions;
    const N = this.normals;
    const hangsStill = Math.abs(turn.w) > 0.999999;
    if (hangsStill) {
      P.set(S);
      N.set(SN);
    } else {
      // The turn as nine numbers, to save working it out for every point.
      const { x, y, z, w } = turn;
      const m00 = 1 - 2 * (y * y + z * z);
      const m01 = 2 * (x * y - z * w);
      const m02 = 2 * (x * z + y * w);
      const m10 = 2 * (x * y + z * w);
      const m11 = 1 - 2 * (x * x + z * z);
      const m12 = 2 * (y * z - x * w);
      const m20 = 2 * (x * z - y * w);
      const m21 = 2 * (y * z + x * w);
      const m22 = 1 - 2 * (x * x + y * y);
      for (let k = 0, n = RINGS * COLS; k < n; k++) {
        const q = k * 3;
        const a = this.sway[k];
        const px = S[q];
        const py = S[q + 1];
        const pz = S[q + 2];
        const nx = SN[q];
        const ny = SN[q + 1];
        const nz = SN[q + 2];
        if (a === 0) {
          P[q] = px;
          P[q + 1] = py;
          P[q + 2] = pz;
          N[q] = nx;
          N[q + 1] = ny;
          N[q + 2] = nz;
          continue;
        }
        P[q] = px + a * (m00 * px + m01 * py + m02 * pz - px);
        P[q + 1] = py + a * (m10 * px + m11 * py + m12 * pz - py);
        P[q + 2] = pz + a * (m20 * px + m21 * py + m22 * pz - pz);
        const tx = nx + a * (m00 * nx + m01 * ny + m02 * nz - nx);
        const ty = ny + a * (m10 * nx + m11 * ny + m12 * nz - ny);
        const tz = nz + a * (m20 * nx + m21 * ny + m22 * nz - nz);
        const tl = Math.sqrt(tx * tx + ty * ty + tz * tz) || 1;
        N[q] = tx / tl;
        N[q + 1] = ty / tl;
        N[q + 2] = tz / tl;
      }
    }
    this.geometry.attributes.position.needsUpdate = true;
    this.geometry.attributes.normal.needsUpdate = true;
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
      b.x += vx + this.push.x * dt * dt;
      b.y += vy - 0.4 * 981 * dt * dt + this.push.y * dt * dt;
      b.z += vz + this.push.z * dt * dt;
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

  /** How fast it is moving, on the scale unrest() uses: under a steady push it hangs to one side, and that is rest. */
  moving(): number {
    return this.bob.distanceTo(this.prev) * 20;
  }

  /** How far it is from hanging still, in cm. */
  unrest(): number {
    const dx = this.bob.x - this.anchor.x;
    const dz = this.bob.z - this.anchor.z;
    return Math.max(Math.hypot(dx, dz), this.bob.distanceTo(this.prev) * 20);
  }

  /**
   * Set it under the shaft and draw it. `forward` is the level direction its front faces. The
   * rest say where the shaft is: the middle of its base, the way it points, the way its underside
   * faces and its radius; then how far behind the base the skin may reach (`back`, hardly at all
   * where a plate stands there) and whether that holds for all of it or only the root; then how
   * erect the shaft is, 0 to 1.
   */
  pose(
    forward: THREE.Vector3,
    base: THREE.Vector3,
    dir: THREE.Vector3,
    under: THREE.Vector3,
    back: number,
    whole: boolean,
    erect: number,
  ): void {
    // Its own axes: up is up, its front faces `forward`, and x is side to side.
    zAxis.copy(forward).setY(0);
    if (zAxis.lengthSq() < 1e-6) zAxis.set(0, 0, 1);
    zAxis.normalize();
    yAxis.set(0, 1, 0);
    xAxis.crossVectors(yAxis, zAxis);
    basis.makeBasis(xAxis, yAxis, zAxis);
    this.mesh.quaternion.setFromRotationMatrix(basis);
    this.mesh.position.copy(this.anchor);

    // Where the shaft is in those axes. The surface is only worked out again if it has moved.
    tmp.copy(base).sub(this.anchor);
    const r = this.root;
    const now = [tmp.dot(xAxis), tmp.dot(yAxis), tmp.dot(zAxis), dir.dot(xAxis), dir.dot(yAxis), dir.dot(zAxis), under.dot(xAxis), under.dot(yAxis), under.dot(zAxis), back, erect];
    const was = [r.bx, r.by, r.bz, r.dx, r.dy, r.dz, r.ux, r.uy, r.uz, r.back, r.erect];
    if (!this.posed || this.stale || r.whole !== whole || now.some((v, i) => Math.abs(v - was[i]) > 1e-4)) {
      [r.bx, r.by, r.bz, r.dx, r.dy, r.dz, r.ux, r.uy, r.uz, r.back, r.erect] = now;
      r.whole = whole;
      this.posed = true;
      if (this.girth) this.build();
    }

    // The swing: the turn that takes straight down to where the weight now hangs, in the same axes.
    tmp.copy(this.bob).sub(this.anchor);
    const len = tmp.length();
    if (len < 1e-6) return this.draw(REST);
    down.set(tmp.dot(xAxis) / len, tmp.dot(yAxis) / len, tmp.dot(zAxis) / len);
    this.draw(turn.setFromUnitVectors(DOWN, down));
  }
}

const REST = new THREE.Quaternion();
const DOWN = new THREE.Vector3(0, -1, 0);
const down = new THREE.Vector3();
const turn = new THREE.Quaternion();
const tmp = new THREE.Vector3();
const xAxis = new THREE.Vector3();
const yAxis = new THREE.Vector3();
const zAxis = new THREE.Vector3();
const basis = new THREE.Matrix4();
