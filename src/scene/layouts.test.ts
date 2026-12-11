import { describe, expect, it } from 'vitest';
import { computeLayout, VIEWS, type Size } from './layouts';
import { CANAL } from '../data/vagina';

const size = (length: number, girth = 12): Size => {
  const reach = (girth / (2 * Math.PI)) * 1.16;
  return { length, girth, reach, half: reach, below: reach, above: reach, sacH: 5, sacD: 1.4 };
};

describe('inside view layout', () => {
  it('is offered as a view', () => {
    expect(VIEWS.some((v) => v.id === 'inside')).toBe(true);
  });

  it('puts the entrance at zero and leaves outside whatever is longer than the canal is deep', () => {
    const l = computeLayout('inside', size(14), size(13.12));
    expect(l.inside).toBeDefined();
    expect(l.inside!.depth).toBe(CANAL.back.mean);
    expect(l.inside!.gap).toBeCloseTo(14 - CANAL.back.mean, 6);
    expect(l.poses[0].base.x).toBeCloseTo(-(14 - CANAL.back.mean), 6);
    // The tip ends at the deepest point.
    expect(l.poses[0].base.x + 14).toBeCloseTo(CANAL.back.mean, 6);
  });

  it('takes a shorter model in whole, base at the entrance', () => {
    const l = computeLayout('inside', size(7), size(13.12));
    expect(l.inside!.gap).toBe(0);
    expect(l.poses[0].base.x + 0).toBe(0);
  });

  it('keeps the whole of both lengths and the canal in frame', () => {
    for (const [a, b] of [
      [7, 13.12],
      [14, 13.12],
      [10, 25],
      [30, 12],
    ]) {
      const l = computeLayout('inside', size(a), size(b));
      const left = l.box.cx - l.box.w / 2;
      const right = l.box.cx + l.box.w / 2;
      expect(left).toBeLessThan(-Math.max(0, a - CANAL.back.mean, b - CANAL.back.mean));
      expect(right).toBeGreaterThan(CANAL.back.mean);
    }
  });

  it('cannot be pulled about, and stands alone', () => {
    const l = computeLayout('inside', size(14), size(13.12));
    expect(l.collide).toBe(false);
    expect(l.ghost).toBe(false);
  });
});
