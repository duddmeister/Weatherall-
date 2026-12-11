import * as THREE from 'three';
import { t } from '../i18n';

/**
 * Everyday objects to stand beside the models for scale. Sizes are the
 * standard or typical ones, in cm; each is built with its base at the origin.
 */
export interface Prop {
  id: string;
  label: string;
  height: number;
  /** Widest extent across, for making room beside the models. */
  width: number;
}

export const PROPS: Prop[] = [
  { id: 'battery', label: t('AA battery'), height: 5.05, width: 1.45 },
  { id: 'ball', label: t('Tennis ball'), height: 6.7, width: 6.7 },
  { id: 'card', label: t('Bank card'), height: 8.56, width: 5.4 },
  { id: 'can', label: t('Drinks can, 330 ml'), height: 11.5, width: 6.6 },
  { id: 'phone', label: t('Phone, 6.1 in screen'), height: 14.7, width: 7.15 },
  { id: 'bottle', label: t('Wine bottle'), height: 30, width: 7.5 },
];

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
