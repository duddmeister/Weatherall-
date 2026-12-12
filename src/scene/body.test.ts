import { describe, expect, it } from 'vitest';
import { MeshBasicMaterial } from 'three';
import { Body, overhang, reach, sectionOutline } from './body';
import type { Firmness } from '../data/studies';

const TAU = Math.PI * 2;
const body = () => new Body(new MeshBasicMaterial());
const STATES: Firmness[] = ['erect', 'flaccid', 'stretched'];
const SIZES: [number, number][] = [
  [5, 6],
  [9.6, 9.6],
  [14, 12],
  [30, 22],
  [5, 30],
];

describe('the model', () => {
  it('measures exactly the girth it was given round the middle of the shaft, veins and all', () => {
    const b = body();
    for (const [length, girth] of SIZES) {
      for (const firmness of STATES) {
        for (const cut of [true, false]) {
          for (const fore of [0, 0.5, 1]) {
            b.setShape(length, girth, firmness, cut, 0.4, undefined, fore);
            expect(b.midGirth()).toBeCloseTo(girth, 6);
          }
        }
      }
    }
  });

  it('keeps that girth at every stage between soft and erect', () => {
    const b = body();
    for (let t = 0; t <= 1; t += 0.125) {
      b.setShape(10 + 4 * t, 10 + 2 * t, t > 0.5 ? 'erect' : 'flaccid', false, 0, t, 0);
      expect(b.midGirth()).toBeCloseTo(10 + 2 * t, 6);
    }
  });

  it('puts the tip of the head at the length, whatever covers it', () => {
    const b = body();
    for (const [length, girth] of SIZES) {
      for (const firmness of STATES) {
        // Bare: circumcised, or with the foreskin drawn right back.
        for (const [cut, fore] of [
          [true, 0],
          [false, 1],
          [false, 0.6],
        ] as [boolean, number][]) {
          b.setShape(length, girth, firmness, cut, 0, undefined, fore);
          const tip = b.furthest(true);
          expect(tip).toBeLessThanOrEqual(length + 1e-6);
          expect(tip).toBeGreaterThan(length - 0.03 * (girth / TAU) - 0.02);
          expect(b.extent).toBe(length);
        }
      }
    }
  });

  it('carries a covering foreskin on past the tip, by exactly the overhang', () => {
    const b = body();
    for (const [length, girth] of SIZES) {
      for (const firmness of STATES) {
        b.setShape(length, girth, firmness, false, 0, undefined, 0);
        const over = overhang(length, girth, firmness, false, 0);
        expect(over).toBeGreaterThan(0);
        expect(b.extent).toBeCloseTo(length + over, 9);
        // The mesh reaches that far, and no further.
        expect(b.furthest()).toBeLessThanOrEqual(length + over + 1e-6);
        expect(b.furthest()).toBeGreaterThan(length + over * 0.98);
      }
    }
  });

  it('stays within the reach the layouts allow for it, above the root', () => {
    const b = body();
    for (const [length, girth] of SIZES) {
      for (const firmness of STATES) {
        for (const [cut, fore] of [
          [true, 0],
          [false, 0],
          [false, 0.5],
          [false, 1],
        ] as [boolean, number][]) {
          b.setShape(length, girth, firmness, cut, 0, undefined, fore);
          expect(b.widest(0.9 * (girth / TAU))).toBeLessThan(reach(girth, firmness) * 1.005);
        }
      }
    }
  });

  it('never has a vertex that is not a number', () => {
    const b = body();
    for (const [length, girth] of SIZES) {
      for (const fore of [0, 0.02, 0.3, 0.97, 1]) {
        b.setShape(length, girth, 'flaccid', false, -1, undefined, fore);
        expect(Number.isFinite(b.furthest())).toBe(true);
        expect(Number.isFinite(b.widest())).toBe(true);
        expect(Number.isFinite(b.midGirth())).toBe(true);
      }
    }
  });
});

describe('the foreskin beyond the tip', () => {
  it('is nothing on a circumcised model', () => {
    for (const firmness of STATES) expect(overhang(14, 12, firmness, true, 0)).toBe(0);
  });

  it('is there when it covers the head, and longer soft than erect', () => {
    const soft = overhang(14, 12, 'flaccid', false, 0);
    const held = overhang(14, 12, 'stretched', false, 0);
    const hard = overhang(14, 12, 'erect', false, 0);
    expect(hard).toBeGreaterThan(0.2);
    expect(soft).toBeGreaterThan(hard * 1.4);
    expect(held).toBeLessThan(soft);
    // A little tip, not a trunk: under a centimetre and a half at an ordinary size.
    expect(soft).toBeLessThan(1.5);
  });

  it('shortens as it is drawn back, and is gone before the edge reaches the middle of the head', () => {
    let last = Infinity;
    for (let fore = 0; fore <= 1.0001; fore += 0.05) {
      const over = overhang(14, 12, 'erect', false, fore);
      expect(over).toBeLessThanOrEqual(last);
      last = over;
    }
    expect(overhang(14, 12, 'erect', false, 0.5)).toBe(0);
    expect(overhang(14, 12, 'flaccid', false, 0.5)).toBe(0);
    expect(overhang(14, 12, 'erect', false, 1)).toBe(0);
  });

  it('changes without a jump between soft and erect', () => {
    let last = overhang(12, 11, 'flaccid', false, 0, 0);
    for (let t = 0.02; t <= 1.0001; t += 0.02) {
      const now = overhang(12, 11, t > 0.5 ? 'erect' : 'flaccid', false, 0, t);
      expect(Math.abs(now - last)).toBeLessThan(0.03);
      last = now;
    }
  });
});

describe('the cross-section', () => {
  it('has an outline of exactly the girth', () => {
    for (const girth of [6, 12, 22]) {
      const xy = sectionOutline(girth, 'erect', 96);
      let sum = 0;
      for (let i = 0; i < 96; i++) {
        const j = (i + 1) % 96;
        sum += Math.hypot(xy[j * 2] - xy[i * 2], xy[j * 2 + 1] - xy[i * 2 + 1]);
      }
      expect(sum).toBeCloseTo(girth, 6);
    }
  });
});
