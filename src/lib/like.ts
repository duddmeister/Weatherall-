/**
 * Finding the everyday object nearest to a measurement: as long, as thick, or holding as much.
 */

export interface Sized {
  id: string;
}

export interface Match<T> {
  /** The one nearest to the value. */
  nearest: T;
  /** The largest that is smaller than the value, if it is not the nearest itself. */
  below: T | null;
  /** The smallest that is larger than the value, if it is not the nearest itself. */
  above: T | null;
}

/**
 * The object whose `measure` is nearest to `value`, and its neighbours on either side.
 * Objects for which `measure` gives nothing are left out; with none left, the answer is null.
 */
export function closest<T extends Sized>(things: T[], measure: (thing: T) => number | undefined, value: number): Match<T> | null {
  const sized = things
    .map((thing) => ({ thing, size: measure(thing) }))
    .filter((x): x is { thing: T; size: number } => typeof x.size === 'number' && x.size > 0)
    .sort((a, b) => a.size - b.size);
  if (!sized.length || !(value > 0)) return null;
  let at = 0;
  for (let i = 1; i < sized.length; i++) if (Math.abs(sized[i].size - value) < Math.abs(sized[at].size - value)) at = i;
  const nearest = sized[at];
  // The neighbours on each side of the value, other than the nearest itself and anything the same size as it.
  const below = [...sized].reverse().find((x) => x.size < value && x.size !== nearest.size);
  const above = sized.find((x) => x.size > value && x.size !== nearest.size);
  return { nearest: nearest.thing, below: below?.thing ?? null, above: above?.thing ?? null };
}

/**
 * The cardboard tube of a toilet roll, measured across its inside, in centimetres. There is no
 * standard: makers quote between about 3.8 and 5, and most household rolls fall in this range.
 */
export const TUBE_INSIDE: [number, number] = [4, 4.5];

export type TubeFit = 'fits' | 'close' | 'tight';

/**
 * Whether something of this girth (its circumference, in centimetres) would go into a toilet
 * roll tube: into any of them, into the wider ones only, or into none of the usual ones.
 */
export function tubeFit(girth: number): TubeFit {
  const [narrow, wide] = TUBE_INSIDE;
  if (girth < narrow * Math.PI) return 'fits';
  return girth <= wide * Math.PI ? 'close' : 'tight';
}
