import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { Sac, sacSize } from './sac';

/** The mesh of a scrotum under a shaft of a given girth, as x, y, z triples. */
function built(girth: number, slack = 0): Float32Array {
  const sac = new Sac(new THREE.MeshBasicMaterial());
  sac.setShape(girth, slack);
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

describe('the scrotum', () => {
  it('is the same size whatever the girth above it', () => {
    expect(sacSize(8)).toEqual(sacSize(20));
    const thin = extent(built(9));
    const thick = extent(built(16));
    expect(thin.width).toBeCloseTo(thick.width, 1);
    expect(thin.low).toBeCloseTo(thick.low, 1);
  });

  it('is about as wide as two testes side by side', () => {
    const { width } = extent(built(12));
    expect(width).toBeGreaterThan(5);
    expect(width).toBeLessThan(6.2);
    expect(width).toBeCloseTo(2 * sacSize(12).halfWidth, 0);
  });

  it('has two lobes: a cleft between them, and one hanging lower than the other', () => {
    const e = extent(built(12));
    // The bottom of each side is lower than the bottom in the middle.
    expect(e.lowMiddle).toBeGreaterThan(Math.max(e.lowLeft, e.lowRight) + 0.15);
    expect(Math.abs(e.lowLeft - e.lowRight)).toBeGreaterThan(0.25);
  });

  it('hangs lower when soft, and reaches as far as it says it does', () => {
    expect(sacSize(12, 'flaccid').height).toBeGreaterThan(sacSize(12, 'erect').height + 0.8);
    expect(sacSize(12, 'stretched').height).toBeGreaterThan(sacSize(12, 'erect').height);
    expect(-extent(built(12, 0)).low).toBeCloseTo(sacSize(12, 'erect').height, 0);
    expect(-extent(built(12, 1)).low).toBeCloseTo(sacSize(12, 'flaccid').height, 0);
  });

  it('narrows to a neck no wider than the shaft it joins, with nothing standing up above where it hangs from', () => {
    for (const girth of [8, 12, 18]) {
      const p = built(girth);
      const R = girth / (2 * Math.PI);
      for (let k = 0; k < p.length; k += 3) {
        expect(p[k + 1]).toBeLessThan(0.05);
        // The top centimetre is narrower than the shaft.
        if (p[k + 1] > -1) expect(Math.abs(p[k])).toBeLessThan(R);
      }
    }
  });
});
