import { describe, expect, it } from 'vitest';
import { angles, breastVolume, bustForVolume, bustTape, solveShape, underTape } from './torso-shape';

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
