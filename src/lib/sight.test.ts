import { describe, expect, it } from 'vitest';
import { EYE, pointing, sight } from './sight';

describe('how long it looks from above', () => {
  it('shows nearly all of a shaft held out level', () => {
    expect(sight(13, 0).ratio).toBeGreaterThan(0.99);
  });

  it('hides most of one that hangs down, which is seen almost end-on', () => {
    const s = sight(9.2, pointing('flaccid', 20));
    expect(s.ratio).toBeGreaterThan(0.25);
    expect(s.ratio).toBeLessThan(0.45);
    expect(s.looks).toBeCloseTo(9.2 * s.ratio, 9);
  });

  it('loses more of an erection the more steeply it points up', () => {
    let last = 2;
    for (const angle of [0, 20, 40, 60]) {
      const r = sight(14, angle).ratio;
      expect(r).toBeLessThan(last);
      last = r;
    }
    expect(sight(14, 20).ratio).toBeGreaterThan(0.85);
    expect(sight(14, 60).ratio).toBeLessThan(0.5);
  });

  it('would show nothing of one pointing straight at the eyes', () => {
    const towards = (Math.atan2(EYE.up, EYE.forward) * 180) / Math.PI;
    expect(sight(0.001, towards).ratio).toBeLessThan(0.001);
  });

  it('looks down and a little back toward the body', () => {
    const [x, y] = sight(14, 20).dir;
    expect(y).toBeLessThan(-0.98);
    expect(x).toBeLessThan(0);
    expect(Math.hypot(x, y)).toBeCloseTo(1, 9);
  });

  it('uses the chosen angle only when erect', () => {
    expect(pointing('erect', 35)).toBe(35);
    expect(pointing('flaccid', 35)).toBe(-75);
    expect(pointing('stretched', 35)).toBe(0);
  });
});
