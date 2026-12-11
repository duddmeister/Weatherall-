import * as THREE from 'three';
import { sectionOutline } from './body';
import { drawSection } from './skin';
import type { Firmness } from '../data/studies';

const POINTS = 96;
const THICKNESS = 1.1;

/**
 * A coin cut from mid-shaft, standing on edge and facing the viewer, with the
 * anatomy drawn on the cut face. Its outline has exactly the given girth.
 */
export class Slice {
  readonly group = new THREE.Group();
  /** Half-width, and how far the outline reaches below and above its centre. */
  half = 1;
  below = 1;
  above = 1;

  private readonly wall: THREE.Mesh;
  private readonly cap: THREE.Mesh;
  private readonly canvas = document.createElement('canvas');
  private readonly texture: THREE.CanvasTexture;
  private readonly wallMaterial: THREE.MeshPhysicalMaterial;
  private girth = 0;
  private firmness: Firmness | null = null;

  constructor(bump: THREE.Texture) {
    this.canvas.width = this.canvas.height = 512;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 4;
    this.wallMaterial = new THREE.MeshPhysicalMaterial({
      roughness: 0.5,
      sheen: 0.5,
      sheenRoughness: 0.55,
      sheenColor: new THREE.Color(0.55, 0.2, 0.16),
      bumpMap: bump,
      bumpScale: 1.2,
    });
    this.wall = new THREE.Mesh(new THREE.BufferGeometry(), this.wallMaterial);
    this.cap = new THREE.Mesh(
      new THREE.BufferGeometry(),
      new THREE.MeshStandardMaterial({ map: this.texture, roughness: 0.62 }),
    );
    this.wall.castShadow = this.cap.castShadow = true;
    this.group.add(this.wall, this.cap);
  }

  setTone(tone: string): void {
    this.wallMaterial.color.set(tone);
    drawSection(this.canvas, tone);
    this.texture.needsUpdate = true;
  }

  setShape(girth: number, firmness: Firmness): void {
    if (girth === this.girth && firmness === this.firmness) return;
    this.girth = girth;
    this.firmness = firmness;
    // Outline in (toward underside, sideways); the underside points down.
    const o = sectionOutline(girth, firmness, POINTS);
    const xs = new Float32Array(POINTS);
    const ys = new Float32Array(POINTS);
    let half = 0;
    let below = 0;
    let above = 0;
    for (let i = 0; i < POINTS; i++) {
      xs[i] = o[i * 2 + 1];
      ys[i] = -o[i * 2];
      half = Math.max(half, Math.abs(xs[i]));
      below = Math.max(below, -ys[i]);
      above = Math.max(above, ys[i]);
    }
    this.half = half;
    this.below = below;
    this.above = above;
    const extent = Math.max(half, below, above);
    const z = THICKNESS / 2;

    // Rim: two rings with outward normals.
    const wp: number[] = [];
    const wn: number[] = [];
    const wu: number[] = [];
    const wi: number[] = [];
    for (let i = 0; i <= POINTS; i++) {
      const a = i % POINTS;
      const p = (a + POINTS - 1) % POINTS;
      const n = (a + 1) % POINTS;
      const tx = xs[n] - xs[p];
      const ty = ys[n] - ys[p];
      const tl = Math.hypot(tx, ty) || 1;
      // The outline runs anticlockwise seen from the front, so the outward normal is (ty, -tx).
      const nx = ty / tl;
      const ny = -tx / tl;
      wp.push(xs[a], ys[a], z, xs[a], ys[a], -z);
      wn.push(nx, ny, 0, nx, ny, 0);
      wu.push((i / POINTS) * Math.round(girth / 3), 0, (i / POINTS) * Math.round(girth / 3), THICKNESS / 3);
      if (i < POINTS) {
        const k = i * 2;
        wi.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
      }
    }
    const wg = this.wall.geometry;
    wg.setAttribute('position', new THREE.Float32BufferAttribute(wp, 3));
    wg.setAttribute('normal', new THREE.Float32BufferAttribute(wn, 3));
    wg.setAttribute('uv', new THREE.Float32BufferAttribute(wu, 2));
    wg.setIndex(wi);
    wg.computeBoundingSphere();

    // Faces: a fan each side.
    const cp: number[] = [];
    const cn: number[] = [];
    const cu: number[] = [];
    const ci: number[] = [];
    for (const side of [1, -1]) {
      const start = cp.length / 3;
      cp.push(0, 0, z * side);
      cn.push(0, 0, side);
      cu.push(0.5, 0.5);
      for (let i = 0; i < POINTS; i++) {
        cp.push(xs[i], ys[i], z * side);
        cn.push(0, 0, side);
        cu.push(0.5 + (xs[i] / extent) * 0.5 * side, 0.5 + (ys[i] / extent) * 0.5);
      }
      for (let i = 0; i < POINTS; i++) {
        const a = start + 1 + i;
        const b = start + 1 + ((i + 1) % POINTS);
        if (side === 1) ci.push(start, a, b);
        else ci.push(start, b, a);
      }
    }
    const cg = this.cap.geometry;
    cg.setAttribute('position', new THREE.Float32BufferAttribute(cp, 3));
    cg.setAttribute('normal', new THREE.Float32BufferAttribute(cn, 3));
    cg.setAttribute('uv', new THREE.Float32BufferAttribute(cu, 2));
    cg.setIndex(ci);
    cg.computeBoundingSphere();
  }
}
