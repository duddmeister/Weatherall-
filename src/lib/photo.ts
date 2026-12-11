/**
 * Reading a length off a photograph. Something of known size in the picture
 * gives the scale: a bank card, whose long edge is 85.6 mm on every card
 * (ISO/IEC 7810 ID-1). It only works if the card and the thing measured are
 * the same distance from the camera, and the camera looks at them square-on.
 */

export const CARD_LONG_CM = 8.56;

export interface Point {
  x: number;
  y: number;
}

export type Span = [Point, Point];

export const distance = ([a, b]: Span): number => Math.hypot(b.x - a.x, b.y - a.y);

export interface PhotoMeasure {
  /** Centimetres to each pixel of the photo, or 0 when the card has not been marked. */
  scale: number;
  length: number;
  width: number;
  /** Girth if the shaft is round: a circle of that width. Rough, since it is not quite round. */
  girth: number;
}

/** What three marked spans come to, in centimetres. Points are in the photo's own pixels. */
export function measurePhoto(card: Span, length: Span, width: Span): PhotoMeasure {
  const px = distance(card);
  const scale = px > 0 ? CARD_LONG_CM / px : 0;
  const w = distance(width) * scale;
  return { scale, length: distance(length) * scale, width: w, girth: w * Math.PI };
}

/**
 * Whether the card has been marked large enough to trust: a card only a few
 * pixels long turns a one-pixel slip into millimetres.
 */
export const cardTooSmall = (card: Span, photoWidth: number): boolean => distance(card) < Math.max(40, photoWidth * 0.06);
