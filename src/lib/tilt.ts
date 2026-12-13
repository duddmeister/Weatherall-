/**
 * Turning what a phone's motion sensor reports into a push on the models: tilt the phone and
 * they lean that way, shake it and they are shaken.
 */

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

/** Standard gravity in m/s², which is what the sensor reports in. */
const G = 9.80665;

/**
 * Which way things fall, as the person looking at the screen sees it, in units of g: x to the
 * right of the screen, y up it, z out of it toward them. Held upright and still, that is (0, -1, 0).
 *
 * The sensor reports along the phone's own axes, which do not turn when the page does, so the
 * page's rotation (`angle`, in degrees) is undone here. It reports the force holding the phone
 * up, which is the opposite of the way things fall; iPhones report the fall itself (`falls`).
 */
export function screenGravity(sensed: Vec3, angle: number, falls = false): Vec3 {
  const turn = (angle * Math.PI) / 180;
  const cos = Math.cos(turn);
  const sin = Math.sin(turn);
  const sign = falls ? 1 : -1;
  return {
    x: (sign * (sensed.x * cos - sensed.y * sin)) / G,
    y: (sign * (sensed.x * sin + sensed.y * cos)) / G,
    z: (sign * sensed.z) / G,
  };
}

/** The hardest push passed on, in g: a phone that is dropped or knocked reads far more. */
const MOST = 2.5;
/** How far the lean must change, in g, before the models are told: a hand is never quite still. */
const SLACK = 0.05;
/** Seconds over which a steady pitch is taken to be simply how the phone is being held. */
const SETTLE = 1.2;

/**
 * Follows the sensor and says how the models should be pushed, in g along the screen's axes.
 *
 * Sideways, the lean is the tilt itself: roll the phone and they hang to that side for as long
 * as it is held there. Up and down and in and out, only changes count. Nobody holds a phone
 * bolt upright, and a model should not lean into the screen just because it is being read at
 * an angle; but a shake along those axes is still a shake.
 */
export class Tilt {
  /** The push in force now. */
  readonly lean: Vec3 = { x: 0, y: 0, z: 0 };
  private readonly usual: Vec3 = { x: 0, y: -1, z: 0 };
  private begun = false;

  /**
   * Take a reading of which way things fall (see screenGravity), `dt` seconds after the last.
   * Returns true when the push has changed enough to be worth acting on.
   */
  read(falling: Vec3, dt: number): boolean {
    if (![falling.x, falling.y, falling.z].every(Number.isFinite)) return false;
    if (!this.begun) {
      // However it is being held when it starts is how it is usually held.
      this.usual.y = falling.y;
      this.usual.z = falling.z;
      this.begun = true;
    }
    const k = 1 - Math.exp(-Math.max(0, Math.min(dt, 0.5)) / SETTLE);
    this.usual.y += (falling.y - this.usual.y) * k;
    this.usual.z += (falling.z - this.usual.z) * k;
    const next = { x: falling.x, y: falling.y - this.usual.y, z: falling.z - this.usual.z };
    const size = Math.hypot(next.x, next.y, next.z);
    if (size > MOST) {
      next.x *= MOST / size;
      next.y *= MOST / size;
      next.z *= MOST / size;
    }
    const change = Math.hypot(next.x - this.lean.x, next.y - this.lean.y, next.z - this.lean.z);
    if (change < SLACK) return false;
    this.lean.x = next.x;
    this.lean.y = next.y;
    this.lean.z = next.z;
    return true;
  }

  /** Stop pushing: the sensor has gone quiet or been switched off. */
  rest(): boolean {
    this.begun = false;
    if (!this.lean.x && !this.lean.y && !this.lean.z) return false;
    this.lean.x = this.lean.y = this.lean.z = 0;
    return true;
  }
}
