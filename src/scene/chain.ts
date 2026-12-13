import { Vector3 } from 'three';

/**
 * A soft rod: a chain of points held to a straight rest line by springs,
 * solved with position-based dynamics. The first two points are clamped to
 * the base, so the rod leaves it along the base's axis. Units are cm and s.
 */

export interface ChainTuning {
  /** How fast it swings back to rest, in Hz. */
  frequency: number;
  /** Share of velocity kept after one second, 0–1. */
  retention: number;
  /** Gravity as a fraction of g. */
  gravity: number;
  /** Largest bend between neighbouring segments, in radians. */
  maxBend: number;
  /** How hard a dragged point follows the finger, 0–1 per iteration. */
  grabPull: number;
}

export const SEGMENTS = 10;
export const SUB_DT = 1 / 120;
const ITERATIONS = 6;
const SMOOTHING = 0.35;
const G = 981;

export class Chain {
  readonly n = SEGMENTS + 1;
  readonly pos = new Float32Array(this.n * 3);
  readonly prev = new Float32Array(this.n * 3);
  readonly rest = new Float32Array(this.n * 3);
  readonly radii = new Float32Array(this.n);
  seg = 1;
  floorY = -Infinity;
  grabIndex = -1;
  readonly grabTarget = new Vector3();
  /** A push from outside on every point, in cm/s²: the phone it is shown on being tilted or shaken. */
  readonly push = new Vector3();
  private started = false;

  constructor(public tuning: ChainTuning) {}

  /**
   * Lay out the rest line from `base` along `dir`. With `bend` it curves evenly:
   * the vector points the way it curls (at right angles to `dir`) and its length
   * is the total turn in radians. The first segment always leaves the base straight.
   */
  setRest(base: Vector3, dir: Vector3, length: number, bend?: Vector3): void {
    this.seg = length / SEGMENTS;
    const turn = bend ? bend.length() : 0;
    let x = base.x;
    let y = base.y;
    let z = base.z;
    for (let i = 0; i < this.n; i++) {
      this.rest[i * 3] = x;
      this.rest[i * 3 + 1] = y;
      this.rest[i * 3 + 2] = z;
      const phi = turn > 1e-6 ? turn * (i / (this.n - 2)) : 0;
      const c = Math.cos(phi) * this.seg;
      const s = turn > 1e-6 ? (Math.sin(phi) * this.seg) / turn : 0;
      x += dir.x * c + (bend ? bend.x * s : 0);
      y += dir.y * c + (bend ? bend.y * s : 0);
      z += dir.z * c + (bend ? bend.z * s : 0);
    }
    if (!this.started) {
      this.snap();
      this.started = true;
    }
  }

  /** Jump to rest with no motion. */
  snap(): void {
    this.pos.set(this.rest);
    this.prev.set(this.rest);
  }

  integrate(): void {
    const { pos, prev, rest, n } = this;
    const t = this.tuning;
    const beta0 = (2 * Math.PI * t.frequency * SUB_DT) ** 2;
    const keep = Math.pow(t.retention, SUB_DT);
    const fall = t.gravity * G * SUB_DT * SUB_DT;
    const lean = [this.push.x * SUB_DT * SUB_DT, this.push.y * SUB_DT * SUB_DT, this.push.z * SUB_DT * SUB_DT];
    for (let i = 2; i < n; i++) {
      // The base end is held harder than the tip, so the tip trails and whips.
      const along = (i - 2) / (n - 3);
      const beta = beta0 * (1.5 - 0.9 * along);
      for (let a = 0; a < 3; a++) {
        const k = i * 3 + a;
        const p = pos[k];
        const v = (p - prev[k]) * keep;
        prev[k] = p;
        pos[k] = p + v + (rest[k] - p) * beta + lean[a];
      }
      pos[i * 3 + 1] -= fall;
    }
    this.pin();
  }

  solve(): void {
    const { pos, n, seg } = this;
    const g = this.grabIndex;
    if (g >= 2) {
      const pull = this.tuning.grabPull;
      pos[g * 3] += (this.grabTarget.x - pos[g * 3]) * pull;
      pos[g * 3 + 1] += (this.grabTarget.y - pos[g * 3 + 1]) * pull;
      pos[g * 3 + 2] += (this.grabTarget.z - pos[g * 3 + 2]) * pull;
    }
    const w = (i: number) => (i < 2 ? 0 : i === g ? 0.15 : 1);

    // Bending: shrink each point's second difference so the curve stays smooth.
    for (let i = 1; i < n - 1; i++) {
      const wa = w(i - 1);
      const wb = w(i);
      const wc = w(i + 1);
      const denom = wa + 4 * wb + wc;
      if (denom === 0) continue;
      const s = SMOOTHING / denom;
      for (let a = 0; a < 3; a++) {
        const ia = (i - 1) * 3 + a;
        const ib = i * 3 + a;
        const ic = (i + 1) * 3 + a;
        const e = pos[ia] - 2 * pos[ib] + pos[ic];
        pos[ia] -= wa * e * s;
        pos[ib] += 2 * wb * e * s;
        pos[ic] -= wc * e * s;
      }
    }

    // Length: neighbours stay one segment apart.
    for (let i = 1; i < n; i++) {
      const wa = w(i - 1);
      const wb = w(i);
      if (wa + wb === 0) continue;
      const ia = (i - 1) * 3;
      const ib = i * 3;
      const dx = pos[ib] - pos[ia];
      const dy = pos[ib + 1] - pos[ia + 1];
      const dz = pos[ib + 2] - pos[ia + 2];
      const d = Math.hypot(dx, dy, dz) || 1e-6;
      const c = (d - seg) / d / (wa + wb);
      pos[ia] += dx * c * wa;
      pos[ia + 1] += dy * c * wa;
      pos[ia + 2] += dz * c * wa;
      pos[ib] -= dx * c * wb;
      pos[ib + 1] -= dy * c * wb;
      pos[ib + 2] -= dz * c * wb;
    }
  }

  /** Exact lengths and the bend limit, root to tip, so the rod never stretches or kinks. */
  finish(): void {
    const { pos, n, seg } = this;
    this.pin();
    const cosMax = Math.cos(this.tuning.maxBend);
    const sinMax = Math.sin(this.tuning.maxBend);
    let px = pos[3] - pos[0];
    let py = pos[4] - pos[1];
    let pz = pos[5] - pos[2];
    let pl = Math.hypot(px, py, pz) || 1e-6;
    px /= pl;
    py /= pl;
    pz /= pl;
    for (let i = 2; i < n; i++) {
      const ia = (i - 1) * 3;
      const ib = i * 3;
      if (pos[ib + 1] < this.floorY + this.radii[i]) pos[ib + 1] = this.floorY + this.radii[i];
      let dx = pos[ib] - pos[ia];
      let dy = pos[ib + 1] - pos[ia + 1];
      let dz = pos[ib + 2] - pos[ia + 2];
      const dl = Math.hypot(dx, dy, dz) || 1e-6;
      dx /= dl;
      dy /= dl;
      dz /= dl;
      const cos = dx * px + dy * py + dz * pz;
      if (cos < cosMax) {
        let ox = dx - px * cos;
        let oy = dy - py * cos;
        let oz = dz - pz * cos;
        const ol = Math.hypot(ox, oy, oz);
        if (ol > 1e-6) {
          ox /= ol;
          oy /= ol;
          oz /= ol;
          dx = px * cosMax + ox * sinMax;
          dy = py * cosMax + oy * sinMax;
          dz = pz * cosMax + oz * sinMax;
        } else {
          dx = px;
          dy = py;
          dz = pz;
        }
      }
      pos[ib] = pos[ia] + dx * seg;
      pos[ib + 1] = pos[ia + 1] + dy * seg;
      pos[ib + 2] = pos[ia + 2] + dz * seg;
      px = dx;
      py = dy;
      pz = dz;
    }
  }

  /** Push the points near `point` with a velocity change, in cm/s. */
  kick(point: Vector3, velocity: Vector3, reach: number): void {
    const { pos, prev, n } = this;
    for (let i = 2; i < n; i++) {
      const dx = pos[i * 3] - point.x;
      const dy = pos[i * 3 + 1] - point.y;
      const dz = pos[i * 3 + 2] - point.z;
      const f = Math.exp(-(dx * dx + dy * dy + dz * dz) / (2 * reach * reach)) * SUB_DT;
      prev[i * 3] -= velocity.x * f;
      prev[i * 3 + 1] -= velocity.y * f;
      prev[i * 3 + 2] -= velocity.z * f;
    }
  }

  /** Largest distance any point is from rest or moved last step, in cm. */
  unrest(): number {
    let m = 0;
    for (let k = 6; k < this.n * 3; k++) {
      m = Math.max(m, Math.abs(this.pos[k] - this.rest[k]), Math.abs(this.pos[k] - this.prev[k]) * 20);
    }
    return m;
  }

  /**
   * How far any point moved last step, on the scale unrest() uses. Under a steady push the rod
   * comes to rest away from its rest line, so only this says whether it has settled.
   */
  moving(): number {
    let m = 0;
    for (let k = 6; k < this.n * 3; k++) m = Math.max(m, Math.abs(this.pos[k] - this.prev[k]) * 20);
    return m;
  }

  nearest(point: Vector3): number {
    let best = 2;
    let bestD = Infinity;
    for (let i = 2; i < this.n; i++) {
      const d =
        (this.pos[i * 3] - point.x) ** 2 +
        (this.pos[i * 3 + 1] - point.y) ** 2 +
        (this.pos[i * 3 + 2] - point.z) ** 2;
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    return best;
  }

  private pin(): void {
    for (let k = 0; k < 6; k++) {
      this.pos[k] = this.rest[k];
      this.prev[k] = this.rest[k];
    }
  }
}

/** Keep two rods from passing through each other: treat each point as a ball. */
export function collide(a: Chain, b: Chain): void {
  for (let i = 2; i < a.n; i++) {
    for (let j = 2; j < b.n; j++) {
      const ia = i * 3;
      const jb = j * 3;
      const dx = b.pos[jb] - a.pos[ia];
      const dy = b.pos[jb + 1] - a.pos[ia + 1];
      const dz = b.pos[jb + 2] - a.pos[ia + 2];
      const min = (a.radii[i] + b.radii[j]) * 0.94;
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 >= min * min || d2 < 1e-9) continue;
      const d = Math.sqrt(d2);
      const push = ((min - d) / d) * 0.5;
      a.pos[ia] -= dx * push;
      a.pos[ia + 1] -= dy * push;
      a.pos[ia + 2] -= dz * push;
      b.pos[jb] += dx * push;
      b.pos[jb + 1] += dy * push;
      b.pos[jb + 2] += dz * push;
    }
  }
}

/** Advance a set of rods together by one fixed step. */
export function substep(chains: Chain[], collisions: boolean): void {
  for (const c of chains) c.integrate();
  for (let it = 0; it < ITERATIONS; it++) {
    for (const c of chains) c.solve();
    // Each against its neighbour: they stand in a row, so no others can meet.
    if (collisions) for (let i = 0; i + 1 < chains.length; i++) collide(chains[i], chains[i + 1]);
  }
  for (const c of chains) c.finish();
}
