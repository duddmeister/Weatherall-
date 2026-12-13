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

  it('wraps the base of the shaft in a root that hugs it, and closes its end when it stands on a post', () => {
    for (const [girth, scale] of [
      [8, 0.8],
      [12, 1],
      [18, 1.4],
    ]) {
      // Built as it stands by default: upright, the shaft's axis straight up, a little behind where it hangs from.
      const p = built(girth, 0, scale);
      const R = girth / (2 * Math.PI);
      const axisZ = -0.6 * R;
      const baseY = -0.2 * 1.9 * scale;
      let top = -Infinity;
      let widest = 0;
      let under = Infinity;
      for (let k = 0; k < p.length; k += 3) {
        const out = Math.hypot(p[k], p[k + 2] - axisZ);
        // Above the base it is a sleeve, never far outside the shaft.
        if (p[k + 1] > baseY + 0.3 * R) {
          top = Math.max(top, p[k + 1]);
          widest = Math.max(widest, out);
        }
        // Straight under the shaft, the end is closed off below the base.
        if (out < 0.3 * R) under = Math.min(under, p[k + 1]);
      }
      expect(top).toBeGreaterThan(baseY + 0.8 * R);
      expect(top).toBeLessThan(baseY + 2.3 * R);
      expect(widest).toBeGreaterThan(R);
      expect(widest).toBeLessThan(1.3 * R);
      expect(under).toBeLessThan(baseY - 0.5 * R);
    }
  });

  it('swings at the testes while the root stays with the shaft', () => {
    const sac = new Sac(new THREE.MeshBasicMaterial());
    sac.setShape(12, 0, 1);
    sac.setAnchor(new THREE.Vector3(0, 0, 0));
    const R = 12 / (2 * Math.PI);
    const base = new THREE.Vector3(0, -0.2 * 1.9, -0.6 * R);
    const pose = () => sac.pose(new THREE.Vector3(0, 0, 1), base, new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1), 9, false, 1);
    pose();
    const p = sac.geometry.attributes.position.array as Float32Array;
    const still = Float32Array.from(p);
    // Half a radian to one side.
    sac.bob.set(sac.reach * Math.sin(0.5), -sac.reach * Math.cos(0.5), 0);
    pose();
    let rootMoved = 0;
    let lowMoved = Infinity;
    for (let k = 0; k < p.length; k += 3) {
      const moved = Math.hypot(p[k] - still[k], p[k + 1] - still[k + 1], p[k + 2] - still[k + 2]);
      if (still[k + 1] > base.y) rootMoved = Math.max(rootMoved, moved);
      if (still[k + 1] < -sac.height + 1.5) lowMoved = Math.min(lowMoved, moved);
    }
    // Above the base of the shaft nothing moves by more than a millimetre or so.
    expect(rootMoved).toBeLessThan(0.15);
    expect(lowMoved).toBeGreaterThan(1.5);
    // Hanging still again, it is exactly as it was.
    sac.rest();
    pose();
    for (let k = 0; k < p.length; k += 97) expect(p[k]).toBeCloseTo(still[k], 5);
  });

  it('keeps to the front of a plate the base is fixed to', () => {
    const sac = new Sac(new THREE.MeshBasicMaterial());
    sac.setShape(12, 0, 1);
    const R = 12 / (2 * Math.PI);
    // Lying down: the shaft points along +z from a plate at its base, its underside facing down.
    sac.setAnchor(new THREE.Vector3(0, -0.6 * R, sac.behind + 0.15));
    sac.pose(new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, -1, 0), 0.05, true, 1);
    const p = sac.geometry.attributes.position.array as Float32Array;
    for (let k = 0; k < p.length; k += 3) expect(p[k + 2] + sac.anchor.z).toBeGreaterThan(-0.06);
  });
});
