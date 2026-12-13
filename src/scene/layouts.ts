import { Matrix4, Quaternion, Vector3 } from 'three';
import { WHO, type Guides, type Who } from './guides';
import { CANAL } from '../data/vagina';
import { sight } from '../lib/sight';
import { len, type Unit } from '../lib/units';
import { t } from '../i18n';

export type ViewId = 'side' | 'stack' | 'tips' | 'overlay' | 'girth' | 'rise' | 'inside' | 'own';

export const VIEWS: { id: ViewId; label: string }[] = [
  { id: 'side', label: t('Side by side') },
  { id: 'stack', label: t('Stacked') },
  { id: 'tips', label: t('Tip to tip') },
  { id: 'overlay', label: t('Overlay') },
  { id: 'girth', label: t('Cross-section') },
  { id: 'rise', label: t('Flaccid to erect') },
  { id: 'inside', label: t('Inside view') },
  { id: 'own', label: t('Your own view') },
];

/** What a layout needs to know about one model. */
export interface Size {
  length: number;
  girth: number;
  /** Widest radius of the model. */
  reach: number;
  /** How far a foreskin reaches beyond the tip of the head. Length is measured to the tip of the head, so this is extra. */
  over: number;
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
  /** Which way the front of the body faces, when it is not simply the level one of `dir` and `under`. */
  front?: Vector3;
}

export interface Placement {
  at: Vector3;
  q: Quaternion;
}

export interface Layout {
  /** One pose for each model the view shows: the person's own first, then what it is compared against. */
  poses: Pose[];
  slices: Vector3[] | null;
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
  /** Height of the rail the models hang from, when they hang. */
  rail?: number;
  /** Height at which an object put beside the models for scale should stand. */
  floor?: number;
  /** The middle of the person's own model, for a real-size view that cannot show everything. */
  focus?: [number, number];
  /**
   * The inside view: the person's model alone, drawn in a see-through canal of this depth
   * whose entrance sits `gap` along from the model's base.
   */
  inside?: { depth: number; cervix: number; gap: number };
  /** Extra pixels to keep clear above the box, for names that sit over it. */
  padTop?: number;
  /**
   * A model that is shown turned as a whole, as if seen from somewhere else: where its own
   * space sits in the scene. Its pose is then given in that space, where down is still down.
   */
  turn?: (Placement | null)[];
  /** Both models are the person's own, at the same size. */
  twin?: boolean;
  /** The models are fixed to a plate at the side, as a body seen in profile. */
  profile?: boolean;
  draw(g: Guides, unit: Unit): void;
}

/** Thickness of the coloured disc each model stands on. */
export const MOUNT = 0.4;

const v = (x: number, y: number, z = 0) => new Vector3(x, y, z);

/** The views that can show every comparison at once. The others show the person's own model and one comparison. */
export const SHOWS_ALL: ViewId[] = ['side', 'stack', 'girth'];

/**
 * Where everything goes for a view. `sizes` is the person's own model and then each one it is
 * compared against. With `hanging`, the standing views hang the models from a rail instead, the
 * way a soft penis actually sits. `second` is which comparison the second of a pair is, so that
 * its figures are written in its own colour.
 */
export function computeLayout(view: ViewId, sizes: Size[], hanging = false, angle = 0, ownDepth: number | null = null, second: Who = 'ref'): Layout {
  const [a, b] = sizes;
  if (view === 'own') return ownLayout(a, angle);
  if (sizes.length > 2) {
    if (view === 'side') return rowLayout(sizes, hanging);
    if (view === 'stack') return pileLayout(sizes);
    if (view === 'girth') return cutLayout(sizes);
  }

  const maxL = Math.max(a.length, b.length);
  const maxR = Math.max(a.reach, b.reach);
  // The furthest either reaches from its base, with whatever foreskin lies beyond the tip.
  const maxEnd = Math.max(a.length + a.over, b.length + b.over);
  const rulerLength = Math.ceil(maxL + 0.4) + 0.01;

  // The scrotum hangs from the underside at the very base, its neck ending just inside the end of the shaft (see pair.ts).
  // Upright, that needs the model lifted by `lift`; lying down, `hang` is how far it reaches below the axis.
  const lift = Math.max(a.sacH - 0.2 * a.sacD, b.sacH - 0.2 * b.sacD) + 0.5;
  const hang = (m: Size) => 0.52 * m.reach + m.sacH;

  if (hanging && (view === 'side' || view === 'overlay')) {
    // Hanging from a rail, bases level at the top. The scrotum hangs behind.
    const over = view === 'overlay';
    const s = over ? 0 : Math.max(maxR + 1.35, Math.max(a.sacD, b.sacD) * 1.5 + 0.9);
    const y0 = Math.max(maxEnd + 1.6, Math.max(a.sacH + 0.55 * a.sacD, b.sacH + 0.55 * b.sacD) + 0.9);
    const down = v(0, -1);
    const under = v(0, 0, -1);
    const h = y0 + 1.8;
    return {
      poses: [
        { base: v(-s, y0), dir: down, under, front: v(0, 0, 1) },
        { base: v(s, y0), dir: down, under, front: v(0, 0, 1) },
      ],
      slices: null,
      box: { cx: 0, cy: h / 2, w: over ? 2 * maxR + 6.4 : 2 * (s + maxR + 0.9), h },
      padX: 82,
      azimuth: over ? 0.42 : 0.2,
      polar: 1.45,
      ghost: over,
      collide: !over,
      stand: 0,
      rail: y0 + MOUNT + 0.22,
      focus: [-s, y0 - a.length / 2],
      draw(g, unit) {
        if (over) {
          g.ruler(v(maxR + 1.9, y0), down, v(1, 0), rulerLength, unit);
          g.dimension(v(0, y0), v(0, y0 - a.length), v(-(maxR + 1.1), 0), len(a.length, unit), 'you', 'l', 0.3);
          g.dimension(v(0, y0), v(0, y0 - b.length), v(-(maxR + 2.0), 0), len(b.length, unit), second, 'l', 0.7);
        } else {
          g.ruler(v(0, y0), down, v(1, 0), rulerLength, unit);
          g.dimension(v(-s, y0), v(-s, y0 - a.length), v(-(a.reach + 0.65), 0), len(a.length, unit), 'you', 'l');
          g.dimension(v(s, y0), v(s, y0 - b.length), v(b.reach + 0.65, 0), len(b.length, unit), second, 'r');
        }
      },
    };
  }

  if (view === 'side') {
    // Standing, seen from the front, with a ruler between the two and the values outside.
    const s = Math.max(maxR + 1.35, Math.max(a.sacD, b.sacD) * 1.5 + 0.9);
    const y0 = MOUNT + lift;
    const up = v(0, 1);
    const cross = v(1, 0);
    const under = v(0, 0, 1);
    const h = maxEnd + 2 + lift;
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
      floor: y0,
      focus: [-s, y0 + a.length / 2],
      draw(g, unit) {
        g.ruler(v(0, y0), up, cross, rulerLength, unit);
        g.dimension(v(-s, y0), v(-s, y0 + a.length), v(-(a.reach + 0.65), 0), len(a.length, unit), 'you', 'l');
        g.dimension(v(s, y0), v(s, y0 + b.length), v(b.reach + 0.65, 0), len(b.length, unit), second, 'r');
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
      box: { cx: (maxEnd - maxL) / 2, cy: h / 2, w: maxEnd + 3, h },
      padX: 0,
      azimuth: 0.16,
      polar: 1.47,
      ghost: false,
      collide: true,
      stand: 0,
      focus: [x0 + a.length / 2, ya],
      draw(g, unit) {
        g.ruler(v(x0, 0.95), dir, v(0, -1), rulerLength, unit);
        g.dimension(v(x0, ya), v(x0 + a.length, ya), v(0, a.reach + 0.9), len(a.length, unit), 'you');
        g.dimension(v(x0, yb), v(x0 + b.length, yb), v(0, b.reach + 0.9), len(b.length, unit), second);
      },
    };
  }

  if (view === 'inside') {
    // The person's own model lying inside a canal the depth of an average vagina at rest, entrance at x = 0.
    // A model longer than the canal is deep goes in as far as it can; the rest stays outside. The comparison
    // is not drawn as a second model: its length is marked off underneath, from where its base would be.
    // The average, or a depth of the person's own choosing with the cervix the same share of the way in.
    const depth = ownDepth ?? CANAL.back.mean;
    const cervix = (depth * CANAL.front.mean) / CANAL.back.mean;
    const gapA = Math.max(0, a.length - depth);
    const gapB = Math.max(0, b.length - depth);
    const out = Math.max(gapA, gapB);
    // Room round the model for the wall of the canal, above it for the cervix, below it for the two lengths.
    const r = a.reach + 0.8;
    const y = r + 3.2;
    const marks = y + r + 2.4;
    const left = -(out + 1.3);
    // Wide enough on the right for the name over the last line, however far the view has to zoom out.
    const right = depth + Math.max(2.6, 0.2 * (out + depth + 1.3));
    const dir = v(1, 0);
    const under = v(0, -1);
    const pose: Pose = { base: v(-gapA, y), dir, under };
    return {
      poses: [pose, pose],
      slices: null,
      box: { cx: (left + right) / 2, cy: (marks + 0.3) / 2, w: right - left, h: marks + 0.3 },
      padX: 0,
      // The names of the three marks sit above the box, in two rows.
      padTop: 50,
      azimuth: 0.14,
      polar: 1.47,
      ghost: false,
      collide: false,
      stand: 0,
      focus: [a.length / 2 - gapA, y],
      inside: { depth, cervix, gap: gapA },
      draw(g, unit) {
        // The ruler counts from the entrance: inward to the right, and back out to the left if anything is left over.
        g.ruler(v(0, 0.95), dir, v(0, -1), Math.ceil(depth + 0.2) + 0.01, unit, out > 0.05 ? Math.ceil(out) + 0.01 : 0);
        for (const x of [0, cervix, depth]) g.line(v(x, 1.55), v(x, marks));
        // Each name sits over its own line. The middle one goes a row higher, so the three never
        // run into each other on a narrow screen.
        g.label(v(0, marks), t('entrance'), 'note', 'c', 0, -13);
        g.label(v(cervix, marks), t`cervix ${len(cervix, unit)}`, 'note', 'c', 0, -37);
        g.label(v(depth, marks), t`deepest point ${len(depth, unit)}`, 'note', 'c', 0, -13);
        g.dimension(v(-gapA, y), v(a.length - gapA, y), v(0, -(r + 0.3)), len(a.length, unit), 'you', 'c', 0.3);
        g.dimension(v(-gapB, y), v(b.length - gapB, y), v(0, -(r + 1.15)), len(b.length, unit), second, 'c', 0.72);
      },
    };
  }

  if (view === 'tips') {
    // The two nearly touch. Each is measured to the tip of its head, so a foreskin that reaches
    // beyond it pushes the two heads apart by that much, and each side's scale starts at its own head.
    const gap = 0.24;
    const ta = -(gap / 2 + a.over);
    const tb = gap / 2 + b.over;
    const y = Math.max(hang(a), hang(b)) + 1.9;
    const under = v(0, -1);
    const dimY = maxR + 0.9;
    const h = y + maxR + 2.2;
    const apart = tb - ta > 0.6;
    return {
      poses: [
        { base: v(ta - a.length, y), dir: v(1, 0), under },
        { base: v(tb + b.length, y), dir: v(-1, 0), under },
      ],
      slices: null,
      box: { cx: (tb + b.length + ta - a.length) / 2, cy: h / 2, w: a.length + b.length + (tb - ta) + 2.16, h },
      padX: 0,
      azimuth: 0.12,
      polar: 1.47,
      ghost: false,
      collide: true,
      stand: 0,
      focus: [ta - a.length / 2, y],
      draw(g, unit) {
        if (apart) {
          g.ruler(v(ta, 0.95), v(-1, 0), v(0, -1), Math.ceil(a.length + 0.4) + 0.01, unit);
          g.ruler(v(tb, 0.95), v(1, 0), v(0, -1), Math.ceil(b.length + 0.4) + 0.01, unit);
        } else {
          g.ruler(
            v(0, 0.95),
            v(1, 0),
            v(0, -1),
            Math.ceil(b.length + 0.4) + 0.01,
            unit,
            Math.ceil(a.length + 0.4) + 0.01,
          );
        }
        g.dimension(v(ta - a.length, y), v(ta, y), v(0, dimY), len(a.length, unit), 'you');
        g.dimension(v(tb, y), v(tb + b.length, y), v(0, dimY), len(b.length, unit), second);
      },
    };
  }

  if (view === 'overlay') {
    const y0 = MOUNT + lift;
    const base = v(0, y0);
    const dir = v(0, 1);
    const under = v(0, 0, 1);
    const h = maxEnd + 2 + lift;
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
      floor: y0,
      focus: [0, y0 + a.length / 2],
      draw(g, unit) {
        g.ruler(v(maxR + 1.9, y0), dir, v(1, 0), rulerLength, unit);
        g.dimension(base, v(0, y0 + a.length), v(-(maxR + 1.1), 0), len(a.length, unit), 'you', 'l', 0.7);
        g.dimension(base, v(0, y0 + b.length), v(-(maxR + 2.0), 0), len(b.length, unit), second, 'l', 0.3);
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
      g.dimension(v(-s - a.half, wa), v(-s + a.half, wa), v(0, 0.8), t`${len(a.half * 2, unit)} wide`, 'you');
      g.dimension(v(s - b.half, wb), v(s + b.half, wb), v(0, 0.8), t`${len(b.half * 2, unit)} wide`, second);
      g.label(v(-s, top + 2.2), t`${len(a.girth, unit)} around`, 'you');
      g.label(v(s, top + 2.2), t`${len(b.girth, unit)} around`, second);
    },
  };
}

/** Each value sits over its own model, alternately in two rows, so that neighbours on a narrow screen never run into each other. */
const tiered = (i: number) => (i % 2 ? -40 : -15);

/** Three or more in a row, standing or hanging, with the scale at the left and each length over its model. */
function rowLayout(m: Size[], hanging: boolean): Layout {
  const n = m.length;
  const maxL = Math.max(...m.map((x) => x.length));
  const maxR = Math.max(...m.map((x) => x.reach));
  const maxEnd = Math.max(...m.map((x) => x.length + x.over));
  const rulerLength = Math.ceil(maxL + 0.4) + 0.01;
  // Closer together than a pair stands: there are more of them to fit.
  const pitch = 2 * Math.max(maxR + 0.7, Math.max(...m.map((x) => x.sacD)) * 1.5 + 0.45);
  const xs = m.map((_, i) => (i - (n - 1) / 2) * pitch);
  const scale = xs[0] - maxR - 1.5;
  const left = scale - 1.5;
  const right = xs[n - 1] + maxR + 0.9;
  if (hanging) {
    const y0 = Math.max(maxEnd + 1.6, Math.max(...m.map((x) => x.sacH + 0.55 * x.sacD)) + 0.9);
    const down = v(0, -1);
    const under = v(0, 0, -1);
    const h = y0 + 1.8;
    return {
      poses: xs.map((x) => ({ base: v(x, y0), dir: down, under, front: v(0, 0, 1) })),
      slices: null,
      box: { cx: (left + right) / 2, cy: h / 2, w: right - left, h },
      padX: 14,
      padTop: 50,
      azimuth: 0.14,
      polar: 1.45,
      ghost: false,
      collide: true,
      stand: 0,
      rail: y0 + MOUNT + 0.22,
      focus: [xs[0], y0 - m[0].length / 2],
      draw(g, unit) {
        g.ruler(v(scale, y0), down, v(-1, 0), rulerLength, unit);
        m.forEach((x, i) => g.label(v(xs[i], y0 + MOUNT + 0.6), len(x.length, unit), WHO[i], 'c', 0, tiered(i)));
      },
    };
  }
  const lift = Math.max(...m.map((x) => x.sacH - 0.2 * x.sacD)) + 0.5;
  const y0 = MOUNT + lift;
  const up = v(0, 1);
  const under = v(0, 0, 1);
  const h = maxEnd + 2 + lift;
  return {
    poses: xs.map((x) => ({ base: v(x, y0), dir: up, under })),
    slices: null,
    box: { cx: (left + right) / 2, cy: h / 2 - 0.3, w: right - left, h },
    padX: 14,
    padTop: 50,
    azimuth: 0.14,
    polar: 1.42,
    ghost: false,
    collide: true,
    stand: lift,
    floor: y0,
    focus: [xs[0], y0 + m[0].length / 2],
    draw(g, unit) {
      g.ruler(v(scale, y0), up, v(-1, 0), rulerLength, unit);
      // All in one band above the tallest, where no label lands on a neighbour's shaft.
      m.forEach((x, i) => g.label(v(xs[i], y0 + maxEnd + 0.3), len(x.length, unit), WHO[i], 'c', 0, tiered(i)));
    },
  };
}

/** Three or more lying one above the other, bases in line, the person's own at the top. */
function pileLayout(m: Size[]): Layout {
  const n = m.length;
  const maxL = Math.max(...m.map((x) => x.length));
  const maxEnd = Math.max(...m.map((x) => x.length + x.over));
  const hang = (x: Size) => 0.52 * x.reach + x.sacH;
  const x0 = -maxL / 2;
  const dir = v(1, 0);
  const under = v(0, -1);
  // From the bottom up, each with room under it for what hangs.
  const ys: number[] = new Array(n);
  let y = 1.9;
  for (let i = n - 1; i >= 0; i--) {
    y += hang(m[i]);
    ys[i] = y;
    y += m[i].reach + 0.9;
  }
  const h = y + 0.6;
  return {
    poses: ys.map((yy) => ({ base: v(x0, yy), dir, under })),
    slices: null,
    box: { cx: (maxEnd - maxL) / 2, cy: h / 2, w: maxEnd + 3, h },
    // The lengths are written in a column down the right, clear of the models however small they are drawn.
    padX: 46,
    azimuth: 0.16,
    polar: 1.47,
    ghost: false,
    collide: true,
    stand: 0,
    focus: [x0 + m[0].length / 2, ys[0]],
    draw(g, unit) {
      g.ruler(v(x0, 0.95), dir, v(0, -1), Math.ceil(maxL + 0.4) + 0.01, unit);
      const column = x0 + maxEnd + 0.4;
      m.forEach((x, i) => g.label(v(column, ys[i]), len(x.length, unit), WHO[i], 'r'));
    },
  };
}

/** Three or more cut faces standing in a row, each with its girth over it. */
function cutLayout(m: Size[]): Layout {
  const n = m.length;
  const half = Math.max(...m.map((x) => x.half));
  const pitch = 2 * (half + 0.75);
  const xs = m.map((_, i) => (i - (n - 1) / 2) * pitch);
  const top = Math.max(...m.map((x) => x.below + x.above));
  const side: Pose = { base: v(0, MOUNT), dir: v(0, 1), under: v(0, 0, -1) };
  return {
    poses: xs.map((x) => ({ ...side, base: v(x, MOUNT) })),
    slices: xs.map((x, i) => v(x, m[i].below)),
    box: { cx: 0, cy: top / 2 + 0.5, w: (n - 1) * pitch + 2 * half + 1.6, h: top + 2.4 },
    padX: 0,
    padTop: 50,
    azimuth: 0.2,
    polar: 1.49,
    ghost: false,
    collide: false,
    stand: 0,
    draw(g, unit) {
      m.forEach((x, i) => g.label(v(xs[i], top + 0.5), len(x.girth, unit), WHO[i], 'c', 0, tiered(i)));
      g.label(v(0, 0), t('Girth'), 'note', 'c', 0, 14);
    },
  };
}

/** How far above level an erection points, and how far below it a soft one starts out, in radians. */
const RISE_UP = 0.38;
const RISE_DOWN = -1.25;

export interface Rise {
  /** The fixed frame: it holds both ends of the change, so nothing moves but the model. */
  frame: Layout;
  /** Where the model points at a stage of the change, 0 soft to 1 erect. */
  pose(t: number): Pose;
  /** How much it droops along its length at that stage, in radians. */
  droop(t: number): number;
}

/**
 * The flaccid-to-erect view: one model seen from the side, fixed to a plate
 * on the left, going from hanging down to standing up as it grows.
 */
export function riseLayout(soft: Size, hard: Size): Rise {
  const drop = Math.max(soft.length + soft.over + 0.6, 0.52 * hard.reach + hard.sacH, 0.52 * soft.reach + soft.sacH) + 1.2;
  const x0 = -hard.length / 2;
  const y0 = drop;
  const ease = (t: number) => t * t * (3 - 2 * t);
  const pose = (t: number): Pose => {
    const a = RISE_DOWN + (RISE_UP - RISE_DOWN) * ease(t);
    return { base: v(x0, y0), dir: v(Math.cos(a), Math.sin(a)), under: v(Math.sin(a), -Math.cos(a)), front: v(1, 0) };
  };
  const top = y0 + (hard.length + hard.over) * Math.sin(RISE_UP) + hard.reach + 1.6;
  // Soft, the scrotum hangs behind the root (see pair.ts): the frame takes that in on the left.
  const left = Math.min(x0 - 2, x0 - 2.3 * Math.max(soft.sacD, hard.sacD) - 0.5);
  const right = x0 + hard.length + hard.over + 2.4;
  return {
    pose,
    droop: (t) => 0.3 * (1 - ease(t)),
    frame: {
      poses: [pose(0), pose(0)],
      slices: null,
      box: { cx: (left + right) / 2, cy: top / 2, w: right - left, h: top },
      padX: 0,
      azimuth: 0.1,
      polar: 1.47,
      ghost: false,
      collide: false,
      stand: 0,
      draw() {
        // The numbers for this view sit in the control under the models.
      },
    },
  };
}

/**
 * The person's own model twice over, the same size both times: on the left as
 * he sees it looking down, on the right as anyone else sees it, from the side.
 * `angle` is which way it points, in degrees above level.
 *
 * The left one is the same pose as the right, turned as a whole so that the
 * screen looks along the line from his eyes: forward is up the screen, his
 * right is the screen's right.
 */
function ownLayout(a: Size, angle: number): Layout {
  const rad = (angle * Math.PI) / 180;
  const dir = v(Math.cos(rad), Math.sin(rad));
  const under = v(Math.sin(rad), -Math.cos(rad));
  const L = a.length;
  const seen = sight(L, angle);
  const [sx, sy] = seen.dir;

  // How much of its length lies up the screen once turned, either side of its middle.
  const shows = (L / 2) * (Math.cos(rad) * -sy + Math.sin(rad) * sx);
  // How far each copy reaches from the middle of its shaft: sideways, down (the tip, or the scrotum
  // under the root, or for the turned one the scrotum on the body's side of it) and up (the tip, or
  // the plate that stands for the body above the root).
  const R = a.girth / (2 * Math.PI);
  const rise = (L / 2) * Math.sin(rad);
  const plate = 2 * (a.reach * 1.22 + 0.55) - 1.15 * R;
  const around = L / 2 + a.over + a.reach + 0.6;
  // A foreskin beyond the tip carries on the way the shaft points, in both pictures.
  const tipDown = Math.max(0, -Math.sin(rad)) * a.over;
  const tipUp = Math.max(0, Math.sin(rad)) * a.over;
  const below = Math.max(Math.abs(rise) + a.reach + tipDown, rise + 0.6 * R + a.sacH, shows + 2 * a.sacD + 0.8) + 0.5;
  const above = Math.max(Math.abs(rise) + a.reach + tipUp, plate - rise, shows + a.reach + a.over) + 0.5;
  const X = around + 0.9;
  const foot = 1.2;
  const cy = foot + 1.0 + below;
  const top = cy + above;

  // From the side: the middle of the shaft at (X, cy).
  const sideBase = v(X, cy).addScaledVector(dir, -L / 2);
  // From above: posed well clear of its own floor, then turned and set down at (-X, cy).
  const ownBase = v(0, L + a.sacH + 4);
  const q = new Quaternion().setFromRotationMatrix(
    new Matrix4().makeBasis(new Vector3(0, -sy, -sx), new Vector3(0, sx, -sy), new Vector3(1, 0, 0)),
  );
  const middle = ownBase.clone().addScaledVector(dir, L / 2).applyQuaternion(q);
  const at = v(-X, cy).sub(middle);
  return {
    poses: [
      { base: ownBase, dir, under, front: v(1, 0) },
      { base: sideBase, dir, under, front: v(1, 0) },
    ],
    turn: [{ at, q }, null],
    twin: true,
    profile: true,
    slices: null,
    box: { cx: -0.9, cy: top / 2, w: 4 * around + 3.6, h: top },
    padX: 0,
    padTop: 30,
    azimuth: 0,
    polar: Math.PI / 2,
    ghost: false,
    collide: false,
    stand: 0,
    focus: [X, cy],
    draw(g, unit) {
      g.label(v(-X, top), t('looking down'), 'note', 'c', 0, -13);
      g.label(v(X, top), t('from the side'), 'note', 'c', 0, -13);
      // Each length is marked against its model and written underneath it, where there is room on any screen.
      g.bracket(v(-X, cy - shows), v(-X, cy + shows), v(-(a.reach + 1.1), 0));
      g.label(v(-X, foot), t`looks ${len(seen.looks, unit)}`, 'you');
      // The real length runs along the shaft, on the side away from the scrotum.
      const off = v(-Math.sin(rad), Math.cos(rad)).multiplyScalar(a.reach + 0.9);
      g.bracket(sideBase, sideBase.clone().addScaledVector(dir, L), off);
      g.label(v(X, foot), t`is ${len(L, unit)}`, 'you');
    },
  };
}
