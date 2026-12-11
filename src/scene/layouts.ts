import { Vector3 } from 'three';
import type { Guides } from './guides';
import { len, type Unit } from '../lib/units';

export type ViewId = 'side' | 'stack' | 'tips' | 'overlay' | 'girth';

export const VIEWS: { id: ViewId; label: string }[] = [
  { id: 'side', label: 'Side by side' },
  { id: 'stack', label: 'Stacked' },
  { id: 'tips', label: 'Tip to tip' },
  { id: 'overlay', label: 'Overlay' },
  { id: 'girth', label: 'Cross-section' },
];

/** What a layout needs to know about one model. */
export interface Size {
  length: number;
  girth: number;
  /** Widest radius of the model. */
  reach: number;
  /** Cross-section extents, for the cut view. */
  half: number;
  below: number;
  above: number;
}

export interface Pose {
  base: Vector3;
  dir: Vector3;
  under: Vector3;
}

export interface Layout {
  poses: [Pose, Pose];
  slices: [Vector3, Vector3] | null;
  /** The rectangle, in the plane facing the viewer, that must stay in frame. */
  box: { cx: number; cy: number; w: number; h: number };
  /** Pixels to keep clear on each side for value labels that sit outside the box. */
  padX: number;
  azimuth: number;
  polar: number;
  /** Draw the reference as a see-through shell over the user's model. */
  ghost: boolean;
  collide: boolean;
  draw(g: Guides, unit: Unit): void;
}

/** Thickness of the coloured disc each model stands on. */
export const MOUNT = 0.4;

const v = (x: number, y: number, z = 0) => new Vector3(x, y, z);

export function computeLayout(view: ViewId, a: Size, b: Size): Layout {
  const maxL = Math.max(a.length, b.length);
  const maxR = Math.max(a.reach, b.reach);
  const rulerLength = Math.ceil(maxL + 0.4) + 0.01;

  if (view === 'side' || view === 'stack') {
    // The same arrangement, upright or lying down: a ruler between the two, values outside.
    const upright = view === 'side';
    const s = maxR + (upright ? 1.35 : 1.8);
    const axis = upright ? v(0, 1) : v(1, 0);
    const cross = upright ? v(1, 0) : v(0, -1);
    const under = upright ? v(0, 0, -1) : v(0, -1);
    const origin = upright ? v(0, MOUNT) : v(-maxL / 2, s + b.reach + 2.1);
    const at = (c: number, along = 0) => origin.clone().addScaledVector(cross, c).addScaledVector(axis, along);
    const across = 2 * (s + maxR + (upright ? 0.9 : 2.4));
    const along = maxL + 2;
    return {
      poses: [
        { base: at(-s), dir: axis, under },
        { base: at(s), dir: axis, under },
      ],
      slices: null,
      box: upright
        ? { cx: 0, cy: along / 2 - 0.3, w: across, h: along }
        : { cx: origin.x + maxL / 2, cy: origin.y, w: along + 1, h: across },
      padX: upright ? 82 : 0,
      azimuth: upright ? 0.3 : 0.16,
      polar: upright ? 1.42 : 1.47,
      ghost: false,
      collide: true,
      draw(g, unit) {
        g.ruler(at(0), axis, cross, rulerLength, unit);
        g.dimension(
          at(-s),
          at(-s, a.length),
          cross.clone().multiplyScalar(-(a.reach + (upright ? 0.65 : 0.9))),
          len(a.length, unit),
          'you',
          upright ? 'l' : 'c',
        );
        g.dimension(
          at(s),
          at(s, b.length),
          cross.clone().multiplyScalar(b.reach + (upright ? 0.65 : 0.9)),
          len(b.length, unit),
          'ref',
          upright ? 'r' : 'c',
        );
      },
    };
  }

  if (view === 'tips') {
    const gap = 0.24;
    const y = maxR + 2.3;
    const under = v(0, -1);
    const rulerY = y - maxR - 1.0;
    const dimY = maxR + 0.9;
    return {
      poses: [
        { base: v(-a.length - gap / 2, y), dir: v(1, 0), under },
        { base: v(b.length + gap / 2, y), dir: v(-1, 0), under },
      ],
      slices: null,
      box: {
        cx: (b.length - a.length) / 2,
        cy: y - 0.2,
        w: a.length + b.length + 2.4,
        h: 2 * maxR + 5,
      },
      padX: 0,
      azimuth: 0.12,
      polar: 1.47,
      ghost: false,
      collide: true,
      draw(g, unit) {
        g.ruler(
          v(0, rulerY),
          v(1, 0),
          v(0, -1),
          Math.ceil(b.length + 0.4) + 0.01,
          unit,
          Math.ceil(a.length + 0.4) + 0.01,
        );
        g.dimension(v(-a.length - gap / 2, y), v(-gap / 2, y), v(0, dimY), len(a.length, unit), 'you');
        g.dimension(v(gap / 2, y), v(b.length + gap / 2, y), v(0, dimY), len(b.length, unit), 'ref');
      },
    };
  }

  if (view === 'overlay') {
    const base = v(0, MOUNT);
    const dir = v(0, 1);
    const under = v(0, 0, -1);
    return {
      poses: [
        { base, dir, under },
        { base: base.clone(), dir, under },
      ],
      slices: null,
      box: { cx: 0, cy: (maxL + 2) / 2 - 0.3, w: 2 * maxR + 6.4, h: maxL + 2 },
      padX: 82,
      azimuth: 0.42,
      polar: 1.42,
      ghost: true,
      collide: false,
      draw(g, unit) {
        g.ruler(v(maxR + 1.9, MOUNT), dir, v(1, 0), rulerLength, unit);
        g.dimension(base, v(0, MOUNT + a.length), v(-(maxR + 1.1), 0), len(a.length, unit), 'you', 'l', 0.7);
        g.dimension(base, v(0, MOUNT + b.length), v(-(maxR + 2.0), 0), len(b.length, unit), 'ref', 'l', 0.3);
      },
    };
  }

  // Cross-section: two cut faces standing on the floor, side by side.
  const s = Math.max(a.half, b.half) + 1.1;
  const top = Math.max(a.below + a.above, b.below + b.above);
  const side: Pose = { base: v(0, MOUNT), dir: v(0, 1), under: v(0, 0, -1) };
  return {
    poses: [
      { ...side, base: v(-s, MOUNT) },
      { ...side, base: v(s, MOUNT) },
    ],
    slices: [v(-s, a.below), v(s, b.below)],
    box: { cx: 0, cy: top / 2 + 0.9, w: 4 * s + 1.2, h: top + 3.6 },
    padX: 0,
    azimuth: 0.2,
    polar: 1.49,
    ghost: false,
    collide: false,
    draw(g, unit) {
      const wa = a.below + a.above;
      const wb = b.below + b.above;
      g.dimension(v(-s - a.half, wa), v(-s + a.half, wa), v(0, 0.8), `${len(a.half * 2, unit)} wide`, 'you');
      g.dimension(v(s - b.half, wb), v(s + b.half, wb), v(0, 0.8), `${len(b.half * 2, unit)} wide`, 'ref');
      g.label(v(-s, top + 2.2), `${len(a.girth, unit)} around`, 'you');
      g.label(v(s, top + 2.2), `${len(b.girth, unit)} around`, 'ref');
    },
  };
}
