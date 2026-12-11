import { describe, expect, it } from 'vitest';
import { canalLength, canalRadius, type CanalShape } from './canal';

const shape = (inside: number, reach = 2.2): CanalShape => ({ reach, shaft: reach / 1.16, inside, depth: 9.8, cervix: 6.3 });

describe('the canal of the inside view', () => {
  it('stands clear of the model all the way along what is inside', () => {
    for (const inside of [4, 8, 9.8]) {
      const s = shape(inside);
      // Up to where the head begins to narrow, the model is as wide as it gets.
      for (let x = 0; x <= inside - 2.2 * s.shaft; x += 0.25) expect(canalRadius(x, s)).toBeGreaterThan(s.reach);
    }
  });

  it('draws in to a narrow passage past a model that does not reach the end', () => {
    const s = shape(5);
    expect(canalRadius(7.5, s)).toBeLessThan(0.7);
    expect(canalRadius(7.5, s)).toBeGreaterThan(0.3);
  });

  it('stays open round the head of a model that fills it', () => {
    // Half a centimetre short of the tip the head is well under three quarters of the model's widest,
    // and the end is only starting to round off. A shorter model would leave a narrow passage here.
    const s = shape(9.8);
    expect(canalRadius(9.3, s)).toBeGreaterThan(s.reach * 0.75);
    expect(canalRadius(9.3, shape(5))).toBeLessThan(0.7);
  });

  it('closes at its far end, a little past the deepest point', () => {
    for (const inside of [3, 7, 9.8]) {
      const s = shape(inside);
      expect(canalLength(s)).toBeGreaterThan(s.depth);
      expect(canalRadius(canalLength(s), s)).toBeCloseTo(0, 6);
      expect(canalRadius(s.depth, s)).toBeGreaterThan(0.2);
    }
  });

  it('has an outside to its wall that never crosses the inside', () => {
    const s = shape(8);
    for (let x = 0; x <= canalLength(s); x += 0.2) expect(canalRadius(x, s, 0.5)).toBeGreaterThan(canalRadius(x, s));
  });
});
