import { describe, expect, it } from 'vitest';
import { CARD_LONG_CM, cardTooSmall, measurePhoto, type Span } from './photo';

const span = (x0: number, y0: number, x1: number, y1: number): Span => [
  { x: x0, y: y0 },
  { x: x1, y: y1 },
];

describe('measuring from a photo', () => {
  it('scales by the card: something as long as the card is 8.56 cm', () => {
    const m = measurePhoto(span(100, 100, 500, 100), span(200, 300, 600, 300), span(0, 0, 0, 100));
    expect(m.length).toBeCloseTo(CARD_LONG_CM, 9);
    expect(m.width).toBeCloseTo(CARD_LONG_CM / 4, 9);
  });

  it('does not care which way anything lies in the picture', () => {
    // A card along a diagonal, 500 px long; a length of 820 px at another angle.
    const m = measurePhoto(span(0, 0, 300, 400), span(50, 900, 50 + 820 * 0.6, 900 - 820 * 0.8), span(0, 0, 100, 0));
    expect(m.length).toBeCloseTo((820 / 500) * CARD_LONG_CM, 6);
  });

  it('turns a width into a girth as if the shaft were round', () => {
    const m = measurePhoto(span(0, 0, 856, 0), span(0, 0, 1400, 0), span(0, 0, 0, 380));
    expect(m.width).toBeCloseTo(3.8, 6);
    expect(m.girth).toBeCloseTo(3.8 * Math.PI, 6);
  });

  it('gives nothing until the card is marked', () => {
    const m = measurePhoto(span(10, 10, 10, 10), span(0, 0, 100, 0), span(0, 0, 0, 10));
    expect(m.scale).toBe(0);
    expect(m.length).toBe(0);
  });

  it('warns when the card is marked too small to trust', () => {
    expect(cardTooSmall(span(0, 0, 30, 0), 400)).toBe(true);
    expect(cardTooSmall(span(0, 0, 150, 0), 4000)).toBe(true);
    expect(cardTooSmall(span(0, 0, 900, 0), 4000)).toBe(false);
  });
});
