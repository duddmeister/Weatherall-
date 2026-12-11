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
  /** The scrotum: how far it hangs and half its depth. */
  sacH: number;
  sacD: number;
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
  /** How far upright models are lifted on a post, so the scrotum has room to hang. */
  stand: number;
  draw(g: Guides, unit: Unit): void;
}

/** Thickness of the coloured disc each model stands on. */
export const MOUNT = 0.4;

const v = (x: number, y: number, z = 0) => new Vector3(x, y, z);

export function computeLayout(view: ViewId, a: Size, b: Size): Layout {
  const maxL = Math.max(a.length, b.length);
  const maxR = Math.max(a.reach, b.reach);
  const rulerLength = Math.ceil(maxL + 0.4) + 0.01;

  // The scrotum hangs from a point a little way along the underside of the base (see pair.ts).
  // Upright, that needs the model lifted by `lift`; lying down, `hang` is how far it reaches below the axis.
  const lift = Math.max(a.sacH - 0.55 * a.sacD, b.sacH - 0.55 * b.sacD) + 0.5;
  const hang = (m: Size) => 0.52 * m.reach + m.sacH;

  if (view === 'side') {
    // Standing, seen from the front, with a ruler between the two and the values outside.
    const s = Math.max(maxR + 1.35, Math.max(a.sacD, b.sacD) * 1.5 + 0.9);
    const y0 = MOUNT + lift;
    const up = v(0, 1);
    const cross = v(1, 0);
    const under = v(0, 0, 1);
    const h = maxL + 2 + lift;
    return {
      poses: [
        { base: v(-s, y0), dir: up, under },
        { base: v(s, y0), dir: up, under },
      ],
      slices: null,
      box: { cx: 0, cy: h / 2 - 0.3, w: 2 * (s + maxR + 0.9), h },
      padX: 82,
      azimuth: 0.2,
      polar: 1.42,
      ghost: false,
      collide: true,
      stand: lift,
      draw(g, unit) {
        g.ruler(v(0, y0), up, cross, rulerLength, unit);
        g.dimension(v(-s, y0), v(-s, y0 + a.length), v(-(a.reach + 0.65), 0), len(a.length, unit), 'you', 'l');
        g.dimension(v(s, y0), v(s, y0 + b.length), v(b.reach + 0.65, 0), len(b.length, unit), 'ref', 'r');
      },
    };
  }

  if (view === 'stack') {
    // Lying one above the other, bases in line. The ruler runs along the bottom, clear of everything that hangs.
    const x0 = -maxL / 2;
    const yb = hang(b) + 1.9;
    const ya = yb + b.reach + 2.0 + hang(a);
    const dir = v(1, 0);
    const under = v(0, -1);
    const h = ya + a.reach + 2.2;
    return {
      poses: [
        { base: v(x0, ya), dir, under },
        { base: v(x0, yb), dir, under },
      ],
      slices: null,
      box: { cx: 0, cy: h / 2, w: maxL + 3, h },
      padX: 0,
      azimuth: 0.16,
      polar: 1.47,
      ghost: false,
      collide: true,
      stand: 0,
      draw(g, unit) {
        g.ruler(v(x0, 0.95), dir, v(0, -1), rulerLength, unit);
        g.dimension(v(x0, ya), v(x0 + a.length, ya), v(0, a.reach + 0.9), len(a.length, unit), 'you');
        g.dimension(v(x0, yb), v(x0 + b.length, yb), v(0, b.reach + 0.9), len(b.length, unit), 'ref');
      },
    };
  }

  if (view === 'tips') {
    const gap = 0.24;
    const y = Math.max(hang(a), hang(b)) + 1.9;
    const under = v(0, -1);
    const dimY = maxR + 0.9;
    const h = y + maxR + 2.2;
    return {
      poses: [
        { base: v(-a.length - gap / 2, y), dir: v(1, 0), under },
        { base: v(b.length + gap / 2, y), dir: v(-1, 0), under },
      ],
      slices: null,
      box: { cx: (b.length - a.length) / 2, cy: h / 2, w: a.length + b.length + 2.4, h },
      padX: 0,
      azimuth: 0.12,
      polar: 1.47,
      ghost: false,
      collide: true,
      stand: 0,
      draw(g, unit) {
        g.ruler(
          v(0, 0.95),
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
    const y0 = MOUNT + lift;
    const base = v(0, y0);
    const dir = v(0, 1);
    const under = v(0, 0, 1);
    const h = maxL + 2 + lift;
    return {
      poses: [
        { base, dir, under },
        { base: base.clone(), dir, under },
      ],
      slices: null,
      box: { cx: 0, cy: h / 2 - 0.3, w: 2 * maxR + 6.4, h },
      padX: 82,
      azimuth: 0.42,
      polar: 1.42,
      ghost: true,
      collide: false,
      stand: lift,
      draw(g, unit) {
        g.ruler(v(maxR + 1.9, y0), dir, v(1, 0), rulerLength, unit);
        g.dimension(base, v(0, y0 + a.length), v(-(maxR + 1.1), 0), len(a.length, unit), 'you', 'l', 0.7);
        g.dimension(base, v(0, y0 + b.length), v(-(maxR + 2.0), 0), len(b.length, unit), 'ref', 'l', 0.3);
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
    stand: 0,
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
