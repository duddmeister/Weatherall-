import { describe, expect, it } from 'vitest';
import { screenGravity, Tilt } from './tilt';

const G = 9.80665;

describe('which way things fall on the screen', () => {
  it('is straight down the screen when the phone is held upright', () => {
    const g = screenGravity({ x: 0, y: G, z: 0 }, 0);
    expect(g.x).toBeCloseTo(0, 9);
    expect(g.y).toBeCloseTo(-1, 9);
    expect(g.z).toBeCloseTo(0, 9);
  });

  it('is into the screen when the phone lies on its back', () => {
    expect(screenGravity({ x: 0, y: 0, z: G }, 0).z).toBeCloseTo(-1, 9);
  });

  it('is toward the side that is lower', () => {
    // Right-hand edge down: the phone is held up along its own left, so the sensor reads to the left.
    expect(screenGravity({ x: -G * Math.SQRT1_2, y: G * Math.SQRT1_2, z: 0 }, 0).x).toBeCloseTo(Math.SQRT1_2, 9);
    expect(screenGravity({ x: G * Math.SQRT1_2, y: G * Math.SQRT1_2, z: 0 }, 0).x).toBeCloseTo(-Math.SQRT1_2, 9);
  });

  it('is still down the screen once the page has turned with the phone', () => {
    // Turned a quarter anticlockwise, top to the left: the phone's own right-hand edge is now up.
    const left = screenGravity({ x: G, y: 0, z: 0 }, 90);
    expect(left.x).toBeCloseTo(0, 9);
    expect(left.y).toBeCloseTo(-1, 9);
    // And a quarter clockwise.
    const right = screenGravity({ x: -G, y: 0, z: 0 }, 270);
    expect(right.x).toBeCloseTo(0, 9);
    expect(right.y).toBeCloseTo(-1, 9);
    // Upside down.
    expect(screenGravity({ x: 0, y: -G, z: 0 }, 180).y).toBeCloseTo(-1, 9);
  });

  it('reads an iPhone, which reports the fall and not the force against it', () => {
    expect(screenGravity({ x: 0, y: -G, z: 0 }, 0, true).y).toBeCloseTo(-1, 9);
  });
});

describe('the push a tilted or shaken phone gives the models', () => {
  const upright = { x: 0, y: -1, z: 0 };

  it('is nothing while the phone is held still, however it is held', () => {
    const t = new Tilt();
    expect(t.read(upright, 0.016)).toBe(false);
    // Leaning back to read: the usual way to hold a phone.
    const reading = new Tilt();
    for (let i = 0; i < 200; i++) reading.read({ x: 0, y: -0.7, z: -0.7 }, 0.016);
    expect(reading.lean).toEqual({ x: 0, y: 0, z: 0 });
  });

  it('leans them to the side the phone is rolled to, for as long as it is held there', () => {
    const t = new Tilt();
    t.read(upright, 0.016);
    expect(t.read({ x: 0.5, y: -0.87, z: 0 }, 0.016)).toBe(true);
    for (let i = 0; i < 400; i++) t.read({ x: 0.5, y: -0.87, z: 0 }, 0.016);
    expect(t.lean.x).toBeCloseTo(0.5, 9);
  });

  it('ignores the small movements of a hand', () => {
    const t = new Tilt();
    t.read(upright, 0.016);
    expect(t.read({ x: 0.02, y: -1, z: 0.01 }, 0.016)).toBe(false);
    expect(t.lean.x).toBe(0);
  });

  it('feels a shake along any axis, and lets a change of pitch fade', () => {
    const t = new Tilt();
    t.read(upright, 0.016);
    expect(t.read({ x: 0, y: -1, z: 0.9 }, 0.016)).toBe(true);
    expect(t.lean.z).toBeGreaterThan(0.8);
    // Held at the new pitch, the push dies away.
    for (let i = 0; i < 600; i++) t.read({ x: 0, y: -1, z: 0.9 }, 0.016);
    expect(Math.abs(t.lean.z)).toBeLessThan(0.06);
  });

  it('is never harder than a firm shake, and ignores readings that are not numbers', () => {
    const t = new Tilt();
    t.read(upright, 0.016);
    t.read({ x: 30, y: -1, z: 0 }, 0.016);
    expect(Math.hypot(t.lean.x, t.lean.y, t.lean.z)).toBeCloseTo(2.5, 6);
    expect(t.read({ x: NaN, y: 0, z: 0 }, 0.016)).toBe(false);
  });

  it('stops when told to', () => {
    const t = new Tilt();
    t.read(upright, 0.016);
    t.read({ x: 0.6, y: -0.8, z: 0 }, 0.016);
    expect(t.rest()).toBe(true);
    expect(t.lean).toEqual({ x: 0, y: 0, z: 0 });
    expect(t.rest()).toBe(false);
  });
});
