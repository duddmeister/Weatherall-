import { describe, expect, it } from 'vitest';
import {
  angles,
  breastVolume,
  bustForVolume,
  bustTape,
  peakOf,
  ringAt,
  sectionAt,
  sideTapes,
  sideVolumes,
  skewForSides,
  solveShape,
  underTape,
  type BustForm,
  type Shape,
} from './torso-shape';

// Measured on a finer outline than the solver itself uses.
const phis = angles(360);
const tapeAt = (under: number, bust: number) => {
  const s = solveShape({ under, bust });
  return { s, fold: underTape(s, phis), full: bustTape(s, phis) };
};

describe('chest model', () => {
  it('measures back to the two numbers it was built from', () => {
    for (const [under, bust] of [
      [65, 80],
      [75, 92],
      [85, 102],
      [95, 120],
      [110, 150],
    ]) {
      const t = tapeAt(under, bust);
      expect(Math.abs(t.fold - under)).toBeLessThan(0.1);
      expect(Math.abs(t.full - bust)).toBeLessThan(0.15);
    }
  });

  it('is flat when the bust is no bigger than the bare chest', () => {
    const { s } = tapeAt(76, 78);
    expect(s.projection).toBe(0);
    expect(breastVolume(s)).toBe(0);
  });

  it('agrees with women who were both taped and scanned', () => {
    // Coltman 2022, 97 soldiers: under-bust 76.9 cm, bust 89.7 cm, and breasts that stood
    // 4.35 cm out from the chest wall, were 15.2 cm tall and held 365 mL each, on average.
    const s = solveShape({ under: 76.9, bust: 89.7 });
    expect(Math.abs(s.projection - 4.35)).toBeLessThan(0.4);
    expect(Math.abs(s.rUp + s.rDown - 15.2)).toBeLessThan(1);
    expect(breastVolume(s)).toBeGreaterThan(310);
    expect(breastVolume(s)).toBeLessThan(400);
  });

  it('steps up through the cups at a 75 band', () => {
    const vol = (bust: number) => breastVolume(solveShape({ under: 75, bust }));
    expect(vol(88)).toBeGreaterThan(290);
    expect(vol(88)).toBeLessThan(410);
    expect(vol(92)).toBeGreaterThan(470);
    expect(vol(92)).toBeLessThan(630);
    expect(vol(96)).toBeGreaterThan(680);
    expect(vol(96)).toBeLessThan(870);
  });

  it('keeps the slope above the breast inside the section', () => {
    for (const [under, bust] of [
      [75, 104],
      [70, 120],
      [100, 160],
    ]) {
      const s = solveShape({ under, bust });
      expect(s.apex + s.rUp).toBeLessThanOrEqual(s.top + 1e-9);
    }
  });

  it('grows steadily with the bust measurement', () => {
    let last = -1;
    for (let bust = 82; bust <= 120; bust += 2) {
      const v = breastVolume(solveShape({ under: 75, bust }));
      expect(v).toBeGreaterThan(last);
      last = v;
    }
  });
});

describe('the bust for a given volume', () => {
  const holds = (under: number, bust: number) => breastVolume(solveShape({ under, bust }));

  it('undoes the volume of a shape', () => {
    for (const [under, bust] of [
      [70, 84],
      [78, 95],
      [90, 112],
    ]) {
      expect(bustForVolume(under, holds(under, bust))).toBeCloseTo(bust, 1);
    }
  });

  it('gives a bigger bust for more volume, by about a cup for each 100 mL at this size', () => {
    const start = bustForVolume(75, 500);
    const more = bustForVolume(75, 800);
    expect(more).toBeGreaterThan(start);
    // Cups step every 2 cm; 300 mL comes to between two and four of them here.
    expect(more - start).toBeGreaterThan(4);
    expect(more - start).toBeLessThan(8);
  });

  it('comes down to the bare chest when nothing is left', () => {
    const flat = bustForVolume(76, 0);
    expect(holds(76, flat)).toBeLessThan(2);
    // The bare chest is a little bigger round at the fullest part than under the bust.
    expect(flat).toBeGreaterThan(79);
    expect(flat).toBeLessThan(84);
    // A hair more than nothing sits right beside it, not somewhere else on the flat part.
    expect(bustForVolume(76, 3) - flat).toBeLessThan(0.6);
    expect(bustForVolume(76, 3)).toBeGreaterThan(flat);
  });

  it('stops at the largest bust it is allowed', () => {
    expect(bustForVolume(60, 50000, undefined, 170)).toBe(170);
  });
});

describe('how they sit', () => {
  it('keeps the tape measurements whatever the sag', () => {
    for (const sag of [-1, -0.5, 0.5, 1]) {
      const s = solveShape({ under: 78, bust: 98 }, { skew: 0, spread: 0, sag });
      expect(Math.abs(bustTape(s, phis) - 98)).toBeLessThan(0.15);
    }
  });

  it('hangs lower with more and higher with less', () => {
    const at = (sag: number) => solveShape({ under: 78, bust: 104 }, { skew: 0, spread: 0, sag });
    expect(at(1).sagL).toBeGreaterThan(at(0).sagL);
    expect(at(-1).sagL).toBeLessThan(at(0).sagL * 0.2);
  });

  it('gives the model as much body as its breasts hang down in front of', () => {
    for (const [under, bust, sag] of [
      [76.9, 89.7, 0],
      [78, 104, 1],
      [70, 125, 1],
      [100, 170, 1],
    ]) {
      const s = solveShape({ under, bust }, { skew: 0, spread: 0, sag });
      // The lowest point of a breast is clear of the foot of the model.
      expect(survey(s).lowest).toBeGreaterThan(2);
    }
    // A model whose breasts sit high is cut at the waist; one whose breasts hang low reaches further down.
    const high = solveShape({ under: 78, bust: 104 }, { skew: 0, spread: 0, sag: -1 });
    const low = solveShape({ under: 78, bust: 104 }, { skew: 0, spread: 0, sag: 1 });
    expect(low.fold).toBeGreaterThan(high.fold + 3);
  });
});

/** What the left breast of a model covers: how wide it is, its lowest point, and how many of its points are on the wrong side of the chest. */
function survey(s: Shape) {
  const cols = angles(240);
  let minX = Infinity;
  let maxX = -Infinity;
  let lowest = Infinity;
  let astray = 0;
  for (let k = 0; k <= 240; k++) {
    const ring = ringAt(s, (s.top * k) / 240, cols, { plain: true });
    for (let i = 0; i < cols.length; i++) {
      const x = ring.xyz[i * 3];
      if (ring.left[i] > 0.02) {
        minX = Math.min(minX, x);
        maxX = Math.max(maxX, x);
        lowest = Math.min(lowest, ring.xyz[i * 3 + 1]);
      }
      if ((ring.left[i] > 0 && x <= 0) || (ring.right[i] > 0 && x >= 0)) astray++;
    }
  }
  return { width: maxX - minX, lowest, astray };
}

describe('the shape of a breast as it grows', () => {
  const even: BustForm = { skew: 0, spread: 0 };

  it('gets wider as well as deeper, and does not draw out into a cone', () => {
    // Through the ordinary sizes a breast is well over as wide as it stands out.
    for (const bust of [84, 88, 92, 96, 100]) {
      const s = solveShape({ under: 75, bust }, even);
      expect(survey(s).width).toBeGreaterThan(1.4 * s.projection);
    }
    // And still wider than deep at a size few bras are made in.
    const big = solveShape({ under: 70, bust: 105 }, even);
    expect(survey(big).width).toBeGreaterThan(1.1 * big.projection);
  });

  it('is a shallow cap when small and a bulb that overhangs what it stands on when full', () => {
    // Held high, so that what hangs below the under-bust line is the bulge and not the sag.
    const firm: BustForm = { skew: 0, spread: 0, sag: -1 };
    const small = solveShape({ under: 75, bust: 84 }, firm);
    expect(survey(small).lowest).toBeGreaterThan(small.fold - 0.3);
    const full = solveShape({ under: 70, bust: 112 }, firm);
    expect(survey(full).lowest).toBeLessThan(full.fold - 1);
  });

  it('keeps each breast on its own side of the chest, however full', () => {
    for (const [under, bust] of [
      [75, 96],
      [70, 125],
      [60, 110],
      [100, 170],
    ]) {
      expect(survey(solveShape({ under, bust }, { skew: 0, spread: -1, sag: 1 })).astray).toBe(0);
    }
  });

  it('holds more on the larger side, and the two average out', () => {
    const s = solveShape({ under: 78, bust: 95 }, { skew: 0.2, spread: 0 });
    const [l, r] = sideVolumes(s);
    expect(l).toBeGreaterThan(r * 1.15);
    expect((l + r) / 2).toBeCloseTo(breastVolume(s), 6);
  });
});

describe('where the nipples are', () => {
  it('puts them on the chest of a flat model, pointing forward and a little outward', () => {
    const s = solveShape({ under: 76, bust: 78 });
    const left = peakOf(s, 1);
    const right = peakOf(s, -1);
    expect(left.x).toBeGreaterThan(6);
    expect(right.x).toBeCloseTo(-left.x, 1);
    expect(left.y).toBeCloseTo(s.apex, 0);
    expect(left.nz).toBeGreaterThan(0.85);
    expect(left.nx).toBeGreaterThan(0.1);
    expect(right.nx).toBeLessThan(-0.1);
  });

  it('puts them at the front of a breast that stands up, and lower, pointing down, on one that hangs', () => {
    const up = solveShape({ under: 78, bust: 104 }, { skew: 0, spread: 0, sag: -1 });
    const down = solveShape({ under: 78, bust: 104 }, { skew: 0, spread: 0, sag: 1 });
    const a = peakOf(up, 1);
    const b = peakOf(down, 1);
    expect(Math.abs(a.ny)).toBeLessThan(0.15);
    expect(b.ny).toBeLessThan(-0.3);
    // Measured from the under-bust line, which sits at a different height on the two models.
    expect(b.y - down.fold).toBeLessThan(a.y - up.fold - 5);
  });
});

describe('a level cut through the model', () => {
  it('is the bare outline on a flat chest', () => {
    const s = solveShape({ under: 76, bust: 78 });
    expect(sectionAt(s, s.fold, angles(120))).toHaveLength(240);
  });

  it('finds the breast below the row it started from when it hangs', () => {
    const s = solveShape({ under: 78, bust: 104 }, { skew: 0, spread: 0, sag: 1 });
    // Level with the peaks, which have come down well below the middle of the footprint.
    const xz = sectionAt(s, s.apex - s.sagL, angles(120));
    let front = -Infinity;
    for (let i = 1; i < xz.length; i += 2) front = Math.max(front, xz[i]);
    expect(front).toBeGreaterThan(s.b + s.projection * 0.9);
  });
});

describe('measuring each side', () => {
  it('splits an even chest down the middle', () => {
    const [l, r] = sideTapes(solveShape({ under: 78, bust: 95 }));
    expect(l + r).toBeCloseTo(95, 0);
    expect(Math.abs(l - r)).toBeLessThan(0.05);
  });

  it('gives the larger side the longer tape', () => {
    const [l, r] = sideTapes(solveShape({ under: 78, bust: 95 }, { skew: 0.2, spread: 0 }));
    expect(l).toBeGreaterThan(r + 0.4);
    expect(l + r).toBeCloseTo(95, 0);
  });

  it('finds the difference in size from the two measured sides', () => {
    for (const skew of [0.25, 0.1, -0.15]) {
      const [l, r] = sideTapes(solveShape({ under: 80, bust: 100 }, { skew, spread: 0 }));
      expect(skewForSides(80, l, r)).toBeCloseTo(skew, 1);
    }
    expect(skewForSides(80, 50, 50)).toBeCloseTo(0, 2);
  });

  it('gives the most it can for sides further apart than the model can be', () => {
    expect(skewForSides(80, 58, 42)).toBe(0.6);
  });
});
