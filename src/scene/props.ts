import * as THREE from 'three';
import { comma, t } from '../i18n';

/**
 * Everyday objects: to stand beside the models for scale, and to say what a measurement is
 * about as long as, as thick as, or holds as much as. Sizes are in cm; each object is built
 * with its base at the origin, standing on its end, so its height is its longest side.
 *
 * Where a size is fixed, this is where it comes from:
 * - batteries: IEC 60086, the largest each size may be (AAA 10.5 × 44.5 mm, AA 14.5 × 50.5,
 *   C 26.2 × 50, D 34.2 × 61.5);
 * - balls: the rules of each game (table tennis 40 mm; golf no less than 42.67 mm; pool
 *   57.15 mm; tennis 65.4 to 68.6 mm; baseball 22.9 to 23.5 cm round; softball 30.5 cm round);
 * - bank card: ISO/IEC 7810 ID-1, 85.60 × 53.98 mm;
 * - banknotes: euro notes from the European Central Bank's specification, sterling notes from
 *   the Bank of England's pages for its polymer series, the US bill from the Treasury;
 * - CD or DVD: 120 mm across.
 * The rest are typical sizes, and brands differ: drinks cans, corks, bottles, pencils, phones.
 * A toilet roll's tube has no standard at all (see lib/like.ts).
 */
export interface Prop {
  id: string;
  label: string;
  /** How tall it stands, which is its longest side. */
  height: number;
  /** Widest extent across, for making room beside the models. */
  width: number;
  /** How far round it is, if it is round: a ball, or something that stands as a cylinder. */
  around?: number;
  /** What it holds or, for a ball, its own volume, in millilitres. */
  volume?: number;
  /** True when its size is fixed by a standard or by the rules of a game; otherwise it is a typical one. */
  fixed: boolean;
  /** Its drawn size is only a guide, so it is not offered as a match for a length. */
  rough?: boolean;
  /** How it is built, for those that are one of a kind of shape. */
  shape?: Shape;
}

type Shape =
  | { kind: 'ball'; color: number; rough: number; seam?: number }
  | { kind: 'cell'; color: number }
  | { kind: 'cork' }
  | { kind: 'roll' }
  | { kind: 'can' }
  | { kind: 'note'; color: number }
  | { kind: 'disc' }
  | { kind: 'pencil' }
  | { kind: 'water' };

const round = (across: number) => Math.PI * across;
/** A ball: as tall as it is wide, with the volume of a sphere. */
const ball = (across: number) => ({ height: across, width: across, around: round(across), volume: (Math.PI * across ** 3) / 6 });
/** Something that stands as a cylinder. */
const post = (height: number, across: number) => ({ height, width: across, around: round(across) });
/** A banknote, standing on its short edge. */
const note = (long: number, short: number, color: number) => ({ height: long, width: short, fixed: true, shape: { kind: 'note', color } as Shape });
/** "1.5" as the language in use writes it. */
const litres = (n: number) => (comma ? String(n).replace('.', ',') : String(n));

const ALL: Prop[] = [
  { id: 'aaa', label: t('AAA battery'), ...post(4.45, 1.05), fixed: true, shape: { kind: 'cell', color: 0x2f4f6b } },
  { id: 'battery', label: t('AA battery'), ...post(5.05, 1.45), fixed: true },
  { id: 'cbat', label: t('C battery'), ...post(5.0, 2.62), fixed: true, shape: { kind: 'cell', color: 0x3a3f45 } },
  { id: 'dbat', label: t('D battery'), ...post(6.15, 3.42), fixed: true, shape: { kind: 'cell', color: 0x6b3a2f } },
  { id: 'cork', label: t('Wine cork'), ...post(4.4, 2.4), fixed: false, shape: { kind: 'cork' } },
  { id: 'pingpong', label: t('Table tennis ball'), ...ball(4.0), fixed: true, shape: { kind: 'ball', color: 0xf4a53a, rough: 0.7 } },
  { id: 'golf', label: t('Golf ball'), ...ball(4.267), fixed: true, shape: { kind: 'ball', color: 0xf3f4f1, rough: 0.55 } },
  { id: 'pool', label: t('Pool ball'), ...ball(5.715), fixed: true, shape: { kind: 'ball', color: 0x8f1d24, rough: 0.12 } },
  { id: 'ball', label: t('Tennis ball'), ...ball(6.7), fixed: true },
  { id: 'baseball', label: t('Baseball'), ...ball(7.4), fixed: true, shape: { kind: 'ball', color: 0xf1ede2, rough: 0.8, seam: 0xb3262b } },
  { id: 'softball', label: t('Softball'), ...ball(9.7), fixed: true, shape: { kind: 'ball', color: 0xdfe24a, rough: 0.8, seam: 0xb3262b } },
  { id: 'card', label: t('Bank card'), height: 8.56, width: 5.4, fixed: true },
  // No distance round is given for the tube: whether something fits inside it is its own question (see lib/like.ts).
  { id: 'tube', label: t('Toilet roll tube'), height: 10, width: 4.4, fixed: false, shape: { kind: 'roll' } },
  { id: 'can', label: t('Drinks can, 330 ml'), ...post(11.5, 6.6), volume: 330, fixed: false },
  { id: 'euro5', label: t`€${5} note`, ...note(12.0, 6.2, 0x9aa39a) },
  { id: 'cd', label: t('CD or DVD'), height: 12.0, width: 12.0, fixed: true, shape: { kind: 'disc' } },
  { id: 'pound5', label: t`£${5} note`, ...note(12.5, 6.5, 0x3f9b9a) },
  { id: 'euro10', label: t`€${10} note`, ...note(12.7, 6.7, 0xc9584f) },
  { id: 'pound10', label: t`£${10} note`, ...note(13.2, 6.9, 0xc47a3a) },
  { id: 'euro20', label: t`€${20} note`, ...note(13.3, 7.2, 0x4f7fc0) },
  { id: 'slimcan', label: t('Slim drinks can, 250 ml'), ...post(13.4, 5.3), volume: 250, fixed: false, shape: { kind: 'can' } },
  { id: 'pound20', label: t`£${20} note`, ...note(13.9, 7.3, 0x7a5aa8) },
  { id: 'euro50', label: t`€${50} note`, ...note(14.0, 7.7, 0xd18a3c) },
  { id: 'pound50', label: t`£${50} note`, ...note(14.6, 7.7, 0xb9484a) },
  { id: 'phone', label: t('Phone, 6.1 in screen'), height: 14.7, width: 7.15, fixed: false },
  { id: 'dollar', label: t('US dollar bill'), ...note(15.6, 6.63, 0x7f9a78) },
  { id: 'tallcan', label: t('Drinks can, 500 ml'), ...post(16.8, 6.6), volume: 500, fixed: false, shape: { kind: 'can' } },
  { id: 'pencil', label: t('New pencil'), height: 19.0, width: 0.7, fixed: false, shape: { kind: 'pencil' } },
  { id: 'water1', label: t`Water bottle, ${litres(1)} l`, height: 26.5, width: 8.0, volume: 1000, fixed: false, rough: true, shape: { kind: 'water' } },
  { id: 'bottle', label: t('Wine bottle'), ...post(30, 7.5), volume: 750, fixed: false },
  { id: 'water15', label: t`Water bottle, ${litres(1.5)} l`, height: 31.5, width: 8.8, volume: 1500, fixed: false, rough: true, shape: { kind: 'water' } },
  { id: 'water2', label: t`Water bottle, ${litres(2)} l`, height: 33, width: 10.0, volume: 2000, fixed: false, rough: true, shape: { kind: 'water' } },
];

/** Every object, shortest first. */
export const PROPS: Prop[] = [...ALL].sort((a, b) => a.height - b.height);

export const propById = (id: string | null): Prop | null => PROPS.find((p) => p.id === id) ?? null;

const paint = (color: number, roughness = 0.55, metalness = 0) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness });

function lathe(profile: [number, number][], material: THREE.Material, segments = 48): THREE.Mesh {
  return new THREE.Mesh(
    new THREE.LatheGeometry(
      profile.map(([r, y]) => new THREE.Vector2(r, y)),
      segments,
    ),
    material,
  );
}

function roundedSlab(width: number, height: number, depth: number, radius: number, material: THREE.Material): THREE.Mesh {
  const w = width / 2;
  const shape = new THREE.Shape();
  shape.moveTo(-w + radius, 0);
  shape.lineTo(w - radius, 0);
  shape.quadraticCurveTo(w, 0, w, radius);
  shape.lineTo(w, height - radius);
  shape.quadraticCurveTo(w, height, w - radius, height);
  shape.lineTo(-w + radius, height);
  shape.quadraticCurveTo(-w, height, -w, height - radius);
  shape.lineTo(-w, radius);
  shape.quadraticCurveTo(-w, 0, -w + radius, 0);
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 8 });
  g.translate(0, 0, -depth / 2);
  return new THREE.Mesh(g, material);
}

/** Two rings of stitching round a ball, tilted, a hair proud of its surface. */
function seams(radius: number, material: THREE.Material): THREE.Mesh[] {
  const ring = (tilt: number) => {
    const m = new THREE.Mesh(new THREE.TorusGeometry(radius * 1.003, radius * 0.018, 8, 64, Math.PI * 1.25), material);
    m.position.y = radius;
    m.rotation.set(tilt, 0.5, 0.9 * Math.sign(tilt));
    return m;
  };
  return [ring(0.95), ring(-0.95)];
}

/** The objects that are one of a kind of shape, each to its own size. */
function shaped(prop: Prop, shape: Shape): THREE.Object3D[] {
  const h = prop.height;
  const r = prop.width / 2;
  switch (shape.kind) {
    case 'ball': {
      const glossy = shape.rough < 0.2;
      const material = glossy
        ? new THREE.MeshPhysicalMaterial({ color: shape.color, roughness: shape.rough, clearcoat: 0.9, clearcoatRoughness: 0.08 })
        : paint(shape.color, shape.rough);
      const sphere = new THREE.Mesh(new THREE.SphereGeometry(r, 48, 32), material);
      sphere.position.y = r;
      return [sphere, ...(shape.seam === undefined ? [] : seams(r, paint(shape.seam, 0.8)))];
    }
    case 'cell':
      // A battery: its jacket, then the bare metal of its top with the button on it.
      return [
        lathe(
          [
            [0, 0],
            [r * 0.94, 0],
            [r, r * 0.07],
            [r, h * 0.85],
            [0, h * 0.85],
          ],
          paint(shape.color, 0.45, 0.3),
        ),
        lathe(
          [
            [r, h * 0.85],
            [r, h * 0.95],
            [r * 0.94, h * 0.96],
            [r * 0.38, h * 0.96],
            [r * 0.38, h],
            [0, h],
          ],
          paint(0xc9ccd0, 0.35, 0.8),
        ),
      ];
    case 'cork':
      return [
        lathe(
          [
            [0, 0],
            [r * 0.93, 0],
            [r, r * 0.08],
            [r, h - r * 0.08],
            [r * 0.93, h],
            [0, h],
          ],
          paint(0xc7a171, 0.95),
        ),
      ];
    case 'roll': {
      // A cardboard tube, open at both ends: the wall only.
      const wall = paint(0xb69a76, 0.95);
      wall.side = THREE.DoubleSide;
      const inner = r - 0.08;
      return [
        lathe(
          [
            [inner, 0],
            [r, 0],
            [r, h],
            [inner, h],
            [inner, 0],
          ],
          wall,
        ),
      ];
    }
    case 'can': {
      // The 330 ml can's outline, drawn to this one's height and width.
      const x = r / 3.3;
      const y = h / 11.5;
      const outline: [number, number][] = [
        [0, 0.25],
        [2.3, 0.25],
        [2.6, 0],
        [3.0, 0.35],
        [3.3, 1.0],
        [3.3, 10.2],
        [2.75, 11.25],
        [2.75, 11.5],
        [2.55, 11.5],
        [2.5, 11.3],
        [0, 11.3],
      ];
      return [
        lathe(
          outline.map(([px, py]) => [px * x, py * y]),
          paint(0xc5ccd1, 0.32, 0.9),
        ),
      ];
    }
    case 'note': {
      // A plain sheet in the note's colour with a paler panel: its size is the point, not its design.
      const sheet = roundedSlab(prop.width, h, 0.05, 0.08, paint(shape.color, 0.85));
      const panel = new THREE.Mesh(new THREE.BoxGeometry(prop.width * 0.56, h * 0.3, 0.02), paint(0xf1efe6, 0.9));
      panel.position.set(0, h * 0.68, 0.03);
      return [sheet, panel];
    }
    case 'disc': {
      // Standing on its edge, facing the viewer.
      const face = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.12, 72), paint(0xcdd5db, 0.22, 0.9));
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.32, r * 0.32, 0.14, 48), paint(0xe9edf0, 0.5, 0.2));
      const hole = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.125, r * 0.125, 0.16, 32), paint(0x20272d, 0.8));
      for (const m of [face, hub, hole]) {
        m.rotation.x = Math.PI / 2;
        m.position.y = r;
      }
      return [face, hub, hole];
    }
    case 'pencil':
      return [
        lathe(
          [
            [0, 0],
            [r, 0],
            [r, h * 0.9],
            [0, h * 0.9],
          ],
          paint(0xe0b23a, 0.5),
          6,
        ),
        lathe(
          [
            [r * 1.04, h * 0.9],
            [r * 1.04, h * 0.955],
            [0, h * 0.955],
          ],
          paint(0xb9c0c5, 0.3, 0.9),
          24,
        ),
        lathe(
          [
            [r * 0.96, h * 0.955],
            [r * 0.96, h * 0.99],
            [r * 0.7, h],
            [0, h],
          ],
          paint(0xd98a94, 0.9),
          24,
        ),
      ];
    case 'water': {
      const clear = new THREE.MeshPhysicalMaterial({ color: 0xa9d3ea, roughness: 0.12, transparent: true, opacity: 0.62, clearcoat: 0.6, clearcoatRoughness: 0.1 });
      return [
        lathe(
          [
            [0, h * 0.02],
            [r * 0.86, h * 0.02],
            [r, h * 0.06],
            [r, h * 0.62],
            [r * 0.95, h * 0.7],
            [r * 0.5, h * 0.86],
            [r * 0.36, h * 0.9],
            [r * 0.36, h * 0.95],
            [0, h * 0.95],
          ],
          clear,
        ),
        lathe(
          [
            [r * 0.41, h * 0.935],
            [r * 0.41, h],
            [0, h],
          ],
          paint(0x2f6fb0, 0.5),
          32,
        ),
      ];
    }
  }
}

/** Build one object, standing on the ground at the origin and facing the viewer. */
export function buildProp(id: string): THREE.Group {
  const group = new THREE.Group();
  const add = (...meshes: THREE.Object3D[]) => {
    for (const m of meshes) {
      m.traverse((o) => {
        if (o instanceof THREE.Mesh) o.castShadow = true;
      });
      group.add(m);
    }
  };

  const shape = propById(id)?.shape;
  if (shape) {
    add(...shaped(propById(id)!, shape));
    return group;
  }

  if (id === 'battery') {
    add(
      lathe(
        [
          [0, 0],
          [0.68, 0],
          [0.725, 0.05],
          [0.725, 4.3],
          [0, 4.3],
        ],
        paint(0x23303a, 0.45, 0.3),
      ),
      lathe(
        [
          [0.725, 4.3],
          [0.725, 4.8],
          [0.68, 4.85],
          [0.28, 4.85],
          [0.28, 5.05],
          [0, 5.05],
        ],
        paint(0xc98a3c, 0.35, 0.8),
      ),
    );
  } else if (id === 'ball') {
    const ball = new THREE.Mesh(new THREE.SphereGeometry(3.35, 48, 32), paint(0xcfdc3f, 0.95));
    ball.position.y = 3.35;
    // The seam: two rings, tilted, a hair proud of the felt.
    const seam = paint(0xf4f4ec, 0.9);
    const ring = (tilt: number) => {
      const t = new THREE.Mesh(new THREE.TorusGeometry(3.36, 0.06, 8, 64, Math.PI * 1.25), seam);
      t.position.y = 3.35;
      t.rotation.set(tilt, 0.5, 0.9 * Math.sign(tilt));
      return t;
    };
    add(ball, ring(0.95), ring(-0.95));
  } else if (id === 'card') {
    const card = roundedSlab(5.398, 8.56, 0.076, 0.32, paint(0x2c4a63, 0.5, 0.1));
    const chip = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.15, 0.02), paint(0xd4b25a, 0.3, 0.8));
    chip.position.set(0, 6.0, 0.045);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.34, 0.02), paint(0xdfe6ea, 0.6));
    stripe.position.set(0, 2.2, 0.045);
    add(card, chip, stripe);
  } else if (id === 'can') {
    add(
      lathe(
        [
          [0, 0.25],
          [2.3, 0.25],
          [2.6, 0],
          [3.0, 0.35],
          [3.3, 1.0],
          [3.3, 10.2],
          [2.75, 11.25],
          [2.75, 11.5],
          [2.55, 11.5],
          [2.5, 11.3],
          [0, 11.3],
        ],
        paint(0xc5ccd1, 0.32, 0.9),
      ),
    );
  } else if (id === 'phone') {
    const body = roundedSlab(7.15, 14.7, 0.78, 0.95, paint(0x1c2228, 0.4, 0.5));
    const screen = roundedSlab(6.75, 14.3, 0.02, 0.8, paint(0x0d1318, 0.12, 0.2));
    screen.position.set(0, 0.2, 0.39);
    add(body, screen);
  } else {
    add(
      lathe(
        [
          [0, 0.6],
          [2.6, 0.6],
          [3.2, 0],
          [3.75, 0.4],
          [3.75, 17.5],
          [3.5, 19.5],
          [2.4, 22],
          [1.55, 24],
          [1.45, 28.6],
          [1.6, 28.7],
          [1.6, 30],
          [0, 30],
        ],
        new THREE.MeshPhysicalMaterial({ color: 0x1f3a2a, roughness: 0.12, clearcoat: 0.8, clearcoatRoughness: 0.1 }),
      ),
    );
  }
  return group;
}
