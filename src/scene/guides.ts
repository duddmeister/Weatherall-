import * as THREE from 'three';
import { CM_PER_IN, type Unit } from '../lib/units';

export type LabelKind = 'tick' | 'you' | 'ref' | 'note';
/** Where a label sits relative to its point: centred on it, or clear of it to the left or right. */
export type Anchor = 'c' | 'l' | 'r';

const SHIFT: Record<Anchor, string> = {
  c: 'translate(-50%, -50%)',
  l: 'translate(calc(-100% - 9px), -50%)',
  r: 'translate(9px, -50%)',
};

interface Label {
  el: HTMLElement;
  pos: THREE.Vector3;
  used: boolean;
  anchor: Anchor;
  /** Extra shift on screen, in pixels, for stacking labels that share a point. */
  dx: number;
  dy: number;
}

const MAX_SEGMENTS = 1200;

/**
 * Drafting marks: rulers and dimension lines drawn in the scene, with their
 * text as HTML on top so it stays crisp at any zoom.
 */
export class Guides {
  readonly object: THREE.LineSegments;
  private readonly buffer = new Float32Array(MAX_SEGMENTS * 6);
  private count = 0;
  private readonly labels: Label[] = [];
  private used = 0;
  private visible = true;
  private readonly v = new THREE.Vector3();

  constructor(private readonly host: HTMLElement) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.buffer, 3).setUsage(THREE.DynamicDrawUsage));
    this.object = new THREE.LineSegments(
      g,
      new THREE.LineBasicMaterial({ color: 0x222222, transparent: true, opacity: 0.7, depthWrite: false }),
    );
    this.object.frustumCulled = false;
  }

  setColor(color: string): void {
    (this.object.material as THREE.LineBasicMaterial).color.set(color);
  }

  setVisible(v: boolean): void {
    this.visible = v;
    this.object.visible = v;
    this.host.hidden = !v;
  }

  begin(): void {
    this.count = 0;
    this.used = 0;
  }

  line(a: THREE.Vector3, b: THREE.Vector3): void {
    if (this.count >= MAX_SEGMENTS) return;
    const k = this.count * 6;
    this.buffer[k] = a.x;
    this.buffer[k + 1] = a.y;
    this.buffer[k + 2] = a.z;
    this.buffer[k + 3] = b.x;
    this.buffer[k + 4] = b.y;
    this.buffer[k + 5] = b.z;
    this.count++;
  }

  label(pos: THREE.Vector3, text: string, kind: LabelKind, anchor: Anchor = 'c', dx = 0, dy = 0): void {
    let l = this.labels[this.used];
    if (!l) {
      const el = document.createElement('span');
      this.host.appendChild(el);
      l = { el, pos: new THREE.Vector3(), used: false, anchor, dx: 0, dy: 0 };
      this.labels.push(l);
    }
    l.pos.copy(pos);
    l.anchor = anchor;
    l.dx = dx;
    l.dy = dy;
    const cls = `mark mark-${kind}`;
    if (l.el.className !== cls) l.el.className = cls;
    if (l.el.textContent !== text) l.el.textContent = text;
    l.used = true;
    this.used++;
  }

  end(): void {
    const attr = this.object.geometry.attributes.position as THREE.BufferAttribute;
    attr.needsUpdate = true;
    this.object.geometry.setDrawRange(0, this.count * 2);
    for (let i = 0; i < this.labels.length; i++) {
      const on = i < this.used;
      this.labels[i].used = on;
      this.labels[i].el.hidden = !on;
    }
  }

  /** Move every label to where its point lands on screen. */
  project(camera: THREE.Camera, width: number, height: number): void {
    if (!this.visible) return;
    for (const l of this.labels) {
      if (!l.used) continue;
      this.v.copy(l.pos).project(camera);
      const x = (this.v.x * 0.5 + 0.5) * width + l.dx;
      const y = (-this.v.y * 0.5 + 0.5) * height + l.dy;
      l.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) ${SHIFT[l.anchor]}`;
    }
  }

  /**
   * A ruler from `origin` along `axis`, ticks across `across`. Numbers sit
   * beside each major tick. With `mirrorCm`, it also runs the other way from
   * the same zero.
   */
  ruler(
    origin: THREE.Vector3,
    axis: THREE.Vector3,
    across: THREE.Vector3,
    lengthCm: number,
    unit: Unit,
    mirrorCm = 0,
  ): void {
    const step = unit === 'cm' ? 1 : CM_PER_IN / 2;
    const majorEvery = unit === 'cm' ? 5 : 2;
    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    const run = (sign: number, total: number) => {
      const ticks = Math.floor(total / step + 1e-6);
      const end = ticks * step;
      this.line(a.copy(origin), b.copy(origin).addScaledVector(axis, end * sign));
      for (let i = sign === 1 ? 0 : 1; i <= ticks; i++) {
        const major = i % majorEvery === 0;
        const half = major ? 0.42 : 0.2;
        a.copy(origin).addScaledVector(axis, i * step * sign);
        this.line(b.copy(a).addScaledVector(across, -half), a.clone().addScaledVector(across, half));
        if (major && i > 0) {
          const value = unit === 'cm' ? i : i / 2;
          this.label(a.clone().addScaledVector(across, 0.95), String(value), 'tick');
        }
      }
    };
    run(1, lengthCm);
    if (mirrorCm > 0) run(-1, mirrorCm);
    this.label(origin.clone().addScaledVector(across, 0.95), '0', 'tick');
  }

  /**
   * A dimension line from a to b, pushed out sideways by `out`, with end caps
   * and its value `at` a fraction of the way along.
   */
  dimension(
    a: THREE.Vector3,
    b: THREE.Vector3,
    out: THREE.Vector3,
    text: string,
    kind: LabelKind,
    anchor: Anchor = 'c',
    at = 0.5,
  ): void {
    const p = a.clone().add(out);
    const q = b.clone().add(out);
    const cap = out.clone().normalize().multiplyScalar(0.28);
    this.line(p, q);
    this.line(p.clone().sub(cap), p.clone().add(cap));
    this.line(q.clone().sub(cap), q.clone().add(cap));
    this.label(p.clone().lerp(q, at), text, kind, anchor);
  }
}
