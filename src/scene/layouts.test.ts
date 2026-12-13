import { describe, expect, it } from 'vitest';
import { computeLayout, VIEWS, type Size } from './layouts';
import type { Guides, Who } from './guides';
import { CANAL } from '../data/vagina';
import { sight } from '../lib/sight';
import { Vector3 } from 'three';

const size = (length: number, girth = 12): Size => {
  const reach = (girth / (2 * Math.PI)) * 1.16;
  return { length, girth, reach, over: 0, half: reach, below: reach, above: reach, sacH: 5, sacD: 1.4 };
};

describe('inside view layout', () => {
  it('is offered as a view', () => {
    expect(VIEWS.some((v) => v.id === 'inside')).toBe(true);
  });

  it('puts the entrance at zero and leaves outside whatever is longer than the canal is deep', () => {
    const l = computeLayout('inside', [size(14), size(13.12)]);
    expect(l.inside).toBeDefined();
    expect(l.inside!.depth).toBe(CANAL.back.mean);
    expect(l.inside!.gap).toBeCloseTo(14 - CANAL.back.mean, 6);
    expect(l.poses[0].base.x).toBeCloseTo(-(14 - CANAL.back.mean), 6);
    // The tip ends at the deepest point.
    expect(l.poses[0].base.x + 14).toBeCloseTo(CANAL.back.mean, 6);
  });

  it('takes a shorter model in whole, base at the entrance', () => {
    const l = computeLayout('inside', [size(7), size(13.12)]);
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
      const l = computeLayout('inside', [size(a), size(b)]);
      const left = l.box.cx - l.box.w / 2;
      const right = l.box.cx + l.box.w / 2;
      expect(left).toBeLessThan(-Math.max(0, a - CANAL.back.mean, b - CANAL.back.mean));
      expect(right).toBeGreaterThan(CANAL.back.mean);
    }
  });

  it('cannot be pulled about, and stands alone', () => {
    const l = computeLayout('inside', [size(14), size(13.12)]);
    expect(l.collide).toBe(false);
    expect(l.ghost).toBe(false);
  });
});

describe('own view layout', () => {
  it('shows the same model twice: turned on the left, in profile on the right', () => {
    const l = computeLayout('own', [size(14), size(13.12)], false, 20);
    expect(l.twin).toBe(true);
    expect(l.profile).toBe(true);
    expect(l.turn![0]).not.toBeNull();
    expect(l.turn![1]).toBeNull();
    // Both point the same way in their own space.
    expect(l.poses[0].dir.equals(l.poses[1].dir)).toBe(true);
  });

  it('turns the left one so that the screen shows exactly what the eyes would', () => {
    for (const [length, angle] of [
      [14, 20],
      [9.6, -75],
      [14, 60],
      [12, 0],
    ]) {
      const l = computeLayout('own', [size(length), size(13)], false, angle);
      const where = l.turn![0]!;
      const toScene = (p: Vector3) => p.clone().applyQuaternion(where.q).add(where.at);
      const base = toScene(l.poses[0].base);
      const tip = toScene(l.poses[0].base.clone().addScaledVector(l.poses[0].dir, length));
      // Seen square-on, its length on screen is the length the eyes see.
      expect(Math.hypot(tip.x - base.x, tip.y - base.y)).toBeCloseTo(sight(length, angle).looks, 6);
      // It points up the screen, away from the body, and straight: neither left nor right.
      expect(tip.y).toBeGreaterThan(base.y);
      expect(tip.x).toBeCloseTo(base.x, 6);
    }
  });

  it('keeps the profile at its real length', () => {
    const l = computeLayout('own', [size(14), size(13)], false, 20);
    const tip = l.poses[1].base.clone().addScaledVector(l.poses[1].dir, 14);
    expect(tip.distanceTo(l.poses[1].base)).toBeCloseTo(14, 9);
    expect(l.poses[1].dir.y).toBeCloseTo(Math.sin((20 * Math.PI) / 180), 9);
  });

  it('poses the turned one clear of the floor of its own space', () => {
    const l = computeLayout('own', [size(9.6), size(13)], false, -75);
    const tip = l.poses[0].base.clone().addScaledVector(l.poses[0].dir, 9.6);
    expect(tip.y).toBeGreaterThan(3);
  });
});

describe('a foreskin that reaches beyond the tip', () => {
  const covered = (length: number, over: number): Size => ({ ...size(length), over });
  const end = (l: ReturnType<typeof computeLayout>, i: 0 | 1, s: Size) => l.poses[i].base.clone().addScaledVector(l.poses[i].dir, s.length + s.over);

  it('keeps the two apart, tip to tip, and each measured to the tip of its head', () => {
    const a = covered(9.6, 1.1);
    const b = covered(9.2, 0.9);
    const l = computeLayout('tips', [a, b]);
    // The ends of the two foreskins nearly touch, and never cross.
    expect(end(l, 1, b).x - end(l, 0, a).x).toBeCloseTo(0.24, 6);
    // The heads are that much further apart.
    const headA = l.poses[0].base.x + a.length;
    const headB = l.poses[1].base.x - b.length;
    expect(headB - headA).toBeCloseTo(0.24 + 1.1 + 0.9, 6);
  });

  it('leaves the tip-to-tip view as it was when there is none', () => {
    const l = computeLayout('tips', [size(14), size(13.12)]);
    expect(l.poses[0].base.x).toBeCloseTo(-14 - 0.12, 9);
    expect(l.poses[1].base.x).toBeCloseTo(13.12 + 0.12, 9);
  });

  it('is kept in frame in every view that stands or lies the models whole', () => {
    const a = covered(9.6, 1.1);
    const b = covered(9.2, 0.9);
    for (const hanging of [false, true]) {
      for (const view of ['side', 'stack', 'tips', 'overlay'] as const) {
        const l = computeLayout(view, [a, b], hanging);
        const lo = [l.box.cx - l.box.w / 2, l.box.cy - l.box.h / 2];
        const hi = [l.box.cx + l.box.w / 2, l.box.cy + l.box.h / 2];
        ([0, 1] as const).forEach((i) => {
          const p = end(l, i, i === 0 ? a : b);
          expect(p.x).toBeGreaterThan(lo[0]);
          expect(p.x).toBeLessThan(hi[0]);
          expect(p.y).toBeGreaterThan(lo[1]);
          expect(p.y).toBeLessThan(hi[1]);
        });
      }
    }
  });

  it('hangs clear of the floor', () => {
    const a = covered(9.6, 1.1);
    const l = computeLayout('side', [a, covered(9.2, 0.9)], true);
    expect(end(l, 0, a).y).toBeGreaterThan(1);
  });
});

describe('several comparisons at once', () => {
  const seven = [size(14), size(13.1), size(14.2), size(14.3), size(18, 14), size(10, 10), size(13)];

  it('stands every model in a row, in order, none touching the next', () => {
    for (const hanging of [false, true]) {
      const l = computeLayout('side', seven, hanging);
      expect(l.poses).toHaveLength(7);
      for (let i = 1; i < 7; i++) {
        const gap = l.poses[i].base.x - l.poses[i - 1].base.x;
        expect(gap).toBeGreaterThan(seven[i].reach + seven[i - 1].reach + 0.5);
      }
      // All of it is in the frame: the first and last models, with their widths.
      const left = l.box.cx - l.box.w / 2;
      const right = l.box.cx + l.box.w / 2;
      expect(l.poses[0].base.x - seven[0].reach).toBeGreaterThan(left);
      expect(l.poses[6].base.x + seven[6].reach).toBeLessThan(right);
    }
  });

  it('lays them one above the other with the person’s own at the top', () => {
    const l = computeLayout('stack', seven);
    expect(l.poses).toHaveLength(7);
    for (let i = 1; i < 7; i++) expect(l.poses[i].base.y).toBeLessThan(l.poses[i - 1].base.y - seven[i - 1].reach - seven[i].reach);
    // Bases in line, so that lengths can be read off against each other.
    expect(new Set(l.poses.map((p) => p.base.x)).size).toBe(1);
    expect(l.poses[6].base.y - seven[6].reach - seven[6].sacH).toBeGreaterThan(0);
  });

  it('shows a cut face for each', () => {
    const l = computeLayout('girth', seven);
    expect(l.slices).toHaveLength(7);
    for (let i = 1; i < 7; i++) expect(l.slices![i].x - l.slices![i - 1].x).toBeGreaterThan(seven[i].half + seven[i - 1].half);
  });

  it('has room for one comparison in the views that are about a pair, or about one', () => {
    for (const view of ['tips', 'overlay', 'inside', 'own'] as const) {
      expect(computeLayout(view, seven).poses).toHaveLength(2);
    }
  });

  it('writes the figures of that one comparison in its own colour, whichever it is', () => {
    /** Whose colour each figure of a view is written in. */
    const colours = (view: 'tips' | 'overlay' | 'inside', second?: Who): string[] => {
      const seen: string[] = [];
      const guides = new Proxy(
        {},
        {
          get:
            (_, name) =>
            (...args: unknown[]) => {
              if (name === 'dimension') seen.push(args[4] as string);
              if (name === 'label') seen.push(args[2] as string);
            },
        },
      ) as unknown as Guides;
      computeLayout(view, [size(14), size(14.3)], false, 0, null, second).draw(guides, 'cm');
      return seen;
    };
    for (const view of ['tips', 'overlay', 'inside'] as const) {
      // The main comparison, as it always was.
      expect(colours(view)).toContain('ref');
      // The third: its figure is in the third's colour, and nothing is left in the first's.
      const third = colours(view, 'ref3');
      expect(third).toContain('you');
      expect(third).toContain('ref3');
      expect(third).not.toContain('ref');
    }
  });

  it('lays a pair out exactly as it did before there could be more', () => {
    const two = computeLayout('side', seven.slice(0, 2));
    expect(two.poses).toHaveLength(2);
    expect(two.poses[0].base.x).toBeCloseTo(-two.poses[1].base.x, 9);
    // The values sit at the sides, which needs room there; with several they sit above.
    expect(two.padX).toBeGreaterThan(50);
    expect(computeLayout('side', seven).padX).toBeLessThan(30);
  });
});
