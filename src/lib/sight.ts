import type { Firmness } from '../data/studies';

/**
 * Where a man's eyes are when he looks down at himself, in centimetres from
 * the base of the penis: above it, and in front of it. Assumed for a man of
 * average height with his head bent; it is geometry, not a measurement.
 */
export const EYE = { up: 70, forward: 10 };

/** How far forward of straight down a soft penis is taken to hang, in degrees. */
const HANG = 15;

/** Which way it points in each state, in degrees above level. Erect is the person's own setting. */
export function pointing(firmness: Firmness, erectAngle: number): number {
  return firmness === 'erect' ? erectAngle : firmness === 'flaccid' ? HANG - 90 : 0;
}

export interface Sight {
  /** How long it looks from the eyes, as a share of its real length, and in centimetres. */
  ratio: number;
  looks: number;
  /** The line of sight from the eyes to the middle of the shaft: forward and up components, unit length. */
  dir: [number, number];
}

/**
 * How long a shaft of a given length looks to its owner. Seen along its own
 * length it would look like a disc; seen square-on it shows all of it. What
 * shows is the part of its length that lies across the line of sight.
 * Distance makes no difference to the share, so perspective is left out.
 */
export function sight(length: number, angleDeg: number): Sight {
  const a = (angleDeg * Math.PI) / 180;
  const dx = (length / 2) * Math.cos(a) - EYE.forward;
  const dy = (length / 2) * Math.sin(a) - EYE.up;
  const d = Math.hypot(dx, dy);
  const sx = dx / d;
  const sy = dy / d;
  const along = Math.cos(a) * sx + Math.sin(a) * sy;
  const ratio = Math.sqrt(Math.max(0, 1 - along * along));
  return { ratio, looks: length * ratio, dir: [sx, sy] };
}
