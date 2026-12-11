import * as THREE from 'three';

const RINGS = 64;
const SIDES = 44;
const TAU = Math.PI * 2;

export interface CanalShape {
  /** Widest radius of the model inside it, and its mid-shaft radius. */
  reach: number;
  shaft: number;
  /** How much of the model's length is inside, and how deep the canal goes. */
  inside: number;
  depth: number;
  /** How far in the cervix sits, on the front wall. */
  cervix: number;
}

/** How far the wall stands off the model, how narrow the empty part is, and how far past `depth` it closes. */
const WALL = 0.26;
const EMPTY = 0.5;
const CLOSE = 0.35;
/** Thickness of the wall itself: the second outline. */
const THICK = 0.5;
/** The cervix, drawn as a dome on the front wall: its radius and how far it stands up. */
const NUB_R = 1.15;
const NUB_H = 1.9;

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Total length of the sleeve, entrance to closed end. */
export const canalLength = (s: CanalShape): number => s.depth + CLOSE;

/** The radius before the end is rounded off. */
function open(x: number, s: CanalShape): number {
  const full = s.reach + WALL;
  // With depth left over past the tip, the walls come back together there. Filled to the end, they do not.
  const unused = s.depth - s.inside;
  const rest = EMPTY + (full - EMPTY) * (1 - smooth(0.2, 1.6, unused));
  return rest + (full - rest) * (1 - smooth(s.inside - 0.35 * s.shaft, s.inside + 0.9, x));
}

/**
 * Radius of the sleeve at a distance in from the entrance. It fits round the
 * model as far as the model goes, and carries on to its full depth as a
 * narrow passage: the walls rest together where nothing holds them apart.
 * The far end is rounded, like the pocket it is. `grow` gives the same shape
 * that much further out all round: the outside of the wall.
 */
export function canalRadius(x: number, s: CanalShape, grow = 0): number {
  const end = canalLength(s) + grow;
  const lip = 1 + 0.1 * Math.exp(-((x / 0.4) ** 2));
  const cap = Math.max(0.45, 0.85 * (open(end, s) + grow));
  const over = (x - (end - cap)) / cap;
  return (open(x, s) + grow) * lip * (over <= 0 ? 1 : Math.sqrt(Math.max(0, 1 - over * over)));
}

/** A see-through shell that shows its edges: `strength` fades the whole thing, for the outer of two outlines. */
export function shellMaterial(strength: number, power: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      tint: { value: new THREE.Color() },
      power: { value: power },
      floor: { value: 0.09 },
      strength: { value: strength },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormal;
      void main() {
        vNormal = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 tint;
      uniform float power;
      uniform float floor;
      uniform float strength;
      varying vec3 vNormal;
      void main() {
        float edge = pow(1.0 - abs(normalize(vNormal).z), power);
        gl_FragColor = vec4(tint, mix(floor, 0.96, edge) * strength);
        #include <colorspace_fragment>
      }`,
    transparent: true,
    depthTest: false,
    depthWrite: false,
  });
}

function tube(material: THREE.Material): { mesh: THREE.Mesh; positions: Float32Array; normals: Float32Array } {
  const count = (RINGS + 1) * (SIDES + 1);
  const positions = new Float32Array(count * 3);
  const normals = new Float32Array(count * 3);
  const index: number[] = [];
  for (let i = 0; i < RINGS; i++) {
    for (let j = 0; j < SIDES; j++) {
      const a = i * (SIDES + 1) + j;
      const b = a + SIDES + 1;
      index.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('normal', new THREE.BufferAttribute(normals, 3).setUsage(THREE.DynamicDrawUsage));
  g.setIndex(index);
  const mesh = new THREE.Mesh(g, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;
  return { mesh, positions, normals };
}

/**
 * The canal a model is shown inside, as a see-through drawing: the passage
 * itself, a second outline for the thickness of its wall, and the cervix as a
 * dome on the front wall. It shares the model's axes: y runs along the shaft
 * from the base, and the front wall is on the side away from the underside (-x).
 */
export class Canal {
  readonly group = new THREE.Group();
  private readonly inner;
  private readonly outer;
  private readonly nub: THREE.Mesh;
  private key = '';

  constructor(wall: THREE.Material, faint: THREE.Material) {
    this.inner = tube(wall);
    this.outer = tube(faint);
    // A dome open at the bottom, so it sits on the wall as one outline with it.
    const profile: THREE.Vector2[] = [];
    for (let i = 0; i <= 18; i++) {
      const t = i / 18;
      const flat = NUB_H - NUB_R;
      const h = t * NUB_H;
      const r = h <= flat ? NUB_R : NUB_R * Math.sqrt(Math.max(0, 1 - ((h - flat) / NUB_R) ** 2));
      profile.push(new THREE.Vector2(Math.max(r, 0.001), h));
    }
    this.nub = new THREE.Mesh(new THREE.LatheGeometry(profile, 32), wall);
    this.nub.renderOrder = 3;
    // Standing out from the front wall, leaning a little back toward the entrance, as the womb does.
    this.nub.rotation.z = Math.PI / 2 + 0.18;
    this.group.add(this.inner.mesh, this.outer.mesh, this.nub);
    this.group.visible = false;
  }

  /** `start` is how far along the model's axis, from its base, the entrance sits. */
  setShape(start: number, shape: CanalShape): void {
    const key = `${start.toFixed(3)}|${shape.reach.toFixed(3)}|${shape.shaft.toFixed(3)}|${shape.inside.toFixed(3)}|${shape.depth}|${shape.cervix}`;
    if (key === this.key) return;
    this.key = key;
    const end = canalLength(shape);
    for (const [part, grow] of [
      [this.inner, 0],
      [this.outer, THICK],
    ] as const) {
      const p = part.positions;
      const n = part.normals;
      const radius = (x: number) => canalRadius(x, shape, grow);
      const far = end + grow;
      let k = 0;
      for (let i = 0; i <= RINGS; i++) {
        // Rings crowd toward the closed end, where the outline turns fastest.
        const x = far * (1 - Math.pow(1 - i / RINGS, 1.7));
        const r = i === RINGS ? 0 : radius(x);
        const slope = (radius(Math.min(far, x + 0.01)) - radius(Math.max(0, x - 0.01))) / 0.02;
        const inv = 1 / Math.hypot(1, slope);
        for (let j = 0; j <= SIDES; j++) {
          const a = (j / SIDES) * TAU;
          const c = Math.cos(a);
          const s = Math.sin(a);
          p[k] = c * r;
          p[k + 1] = start + x;
          p[k + 2] = s * r;
          n[k] = c * inv;
          n[k + 1] = -slope * inv;
          n[k + 2] = s * inv;
          k += 3;
        }
      }
      part.mesh.geometry.attributes.position.needsUpdate = true;
      part.mesh.geometry.attributes.normal.needsUpdate = true;
    }
    // The cervix: its near edge is where the front wall ends.
    const at = Math.min(shape.cervix + NUB_R, end - 0.4);
    this.nub.position.set(-(canalRadius(at, shape) + THICK * 0.6), start + at, 0);
  }
}
