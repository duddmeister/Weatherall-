import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { DEFAULT_STUDY, resolveReference } from '../data/studies';
import { Sac, sacScale, sacSize } from './sac';

const average = (state: 'erect' | 'flaccid') => {
  const ref = resolveReference(DEFAULT_STUDY, state);
  return { length: ref.length.mean, girth: ref.girth.mean };
};

/** The mesh of a scrotum under a shaft of a given girth, as x, y, z triples. */
function built(girth: number, slack = 0, scale = 1): Float32Array {
  const sac = new Sac(new THREE.MeshBasicMaterial());
  sac.setShape(girth, slack, scale);
  return sac.geometry.attributes.position.array as Float32Array;
}

function extent(p: Float32Array) {
  let minX = Infinity;
  let maxX = -Infinity;
  let low = Infinity;
  let lowLeft = Infinity;
  let lowRight = Infinity;
  let lowMiddle = Infinity;
  for (let k = 0; k < p.length; k += 3) {
    expect(Number.isFinite(p[k] + p[k + 1] + p[k + 2])).toBe(true);
    minX = Math.min(minX, p[k]);
    maxX = Math.max(maxX, p[k]);
    low = Math.min(low, p[k + 1]);
    if (p[k] > 1) lowLeft = Math.min(lowLeft, p[k + 1]);
    if (p[k] < -1) lowRight = Math.min(lowRight, p[k + 1]);
    if (Math.abs(p[k]) < 0.15) lowMiddle = Math.min(lowMiddle, p[k + 1]);
  }
  return { width: maxX - minX, low, lowLeft, lowRight, lowMiddle };
}

describe('how big the scrotum is drawn', () => {
  it('is life size under a penis of average size, erect or soft', () => {
    const hard = average('erect');
    const soft = average('flaccid');
    expect(sacScale(hard.length, hard.girth, 'erect')).toBeCloseTo(1, 6);
    expect(sacScale(soft.length, soft.girth, 'flaccid')).toBeCloseTo(1, 6);
  });

  it('grows and shrinks with the penis above it, mostly with its girth', () => {
    const a = average('erect');
    const at = (length: number, girth: number) => sacScale(length, girth, 'erect');
    expect(at(a.length, 5 * 2.54)).toBeGreaterThan(at(a.length, 4 * 2.54) * 1.12);
    expect(at(a.length + 4, a.girth)).toBeGreaterThan(1.05);
    // A quarter more girth counts for more than a quarter more length.
    expect(at(a.length, a.girth * 1.25)).toBeGreaterThan(at(a.length * 1.25, a.girth));
    // Twice the size all round is about twice the scrotum.
    expect(at(a.length * 2, a.girth * 2)).toBeCloseTo(2, 5);
  });

  it('stays within sensible bounds at the ends of what can be entered', () => {
    expect(sacScale(3, 5, 'flaccid')).toBeGreaterThanOrEqual(0.55);
    expect(sacScale(35.5, 35.5, 'erect')).toBeLessThanOrEqual(2.4);
  });

  it('gives the layouts the size the model is built at', () => {
    for (const [length, girth] of [
      [8, 9],
      [13.1, 11.7],
      [20, 16],
    ]) {
      const k = sacScale(length, girth, 'erect');
      const e = extent(built(girth, 0, k));
      const says = sacSize(length, girth, 'erect');
      expect(e.width).toBeCloseTo(2 * says.halfWidth, 0);
      expect(-e.low).toBeCloseTo(says.height, 0);
    }
  });
});

describe('the scrotum', () => {
  it('is about as wide as two testes side by side', () => {
    const { width } = extent(built(11.7));
    expect(width).toBeGreaterThan(5);
    expect(width).toBeLessThan(6.2);
  });

  it('has two lobes: a cleft between them, and one hanging lower than the other', () => {
    const e = extent(built(12));
    // The bottom of each side is lower than the bottom in the middle.
    expect(e.lowMiddle).toBeGreaterThan(Math.max(e.lowLeft, e.lowRight) + 0.15);
    expect(Math.abs(e.lowLeft - e.lowRight)).toBeGreaterThan(0.25);
  });

  it('hangs lower when soft', () => {
    const a = average('erect');
    expect(-extent(built(a.girth, 1)).low).toBeGreaterThan(-extent(built(a.girth, 0)).low + 0.8);
    expect(-extent(built(a.girth, 0.55)).low).toBeGreaterThan(-extent(built(a.girth, 0)).low);
  });

  it('narrows to a neck no wider than the shaft it joins, with nothing standing up above where it hangs from', () => {
    for (const [girth, scale] of [
      [8, 0.8],
      [12, 1],
      [18, 1.4],
    ]) {
      const p = built(girth, 0, scale);
      const R = girth / (2 * Math.PI);
      for (let k = 0; k < p.length; k += 3) {
        expect(p[k + 1]).toBeLessThan(0.05);
        // The top of it is narrower than the shaft.
        if (p[k + 1] > -0.9 * scale) expect(Math.abs(p[k])).toBeLessThan(R);
      }
    }
  });
});
