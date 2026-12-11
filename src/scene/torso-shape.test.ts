import { describe, expect, it } from 'vitest';
import { angles, breastVolume, bustTape, solveShape, underTape } from './torso-shape';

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

  it('gives volumes in the range published for each cup at a 75 band', () => {
    // Commonly quoted figures run from about 240 mL at A to about 700 mL at E.
    const vol = (bust: number) => breastVolume(solveShape({ under: 75, bust }));
    expect(vol(88)).toBeGreaterThan(180);
    expect(vol(88)).toBeLessThan(320);
    expect(vol(92)).toBeGreaterThan(360);
    expect(vol(92)).toBeLessThan(500);
    expect(vol(96)).toBeGreaterThan(540);
    expect(vol(96)).toBeLessThan(720);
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
