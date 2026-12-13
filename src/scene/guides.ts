import * as THREE from 'three';
import { CM_PER_IN, type Unit } from '../lib/units';

/** Whose a label is: the person's own model, or one of the six it can be compared against, in order. */
export const WHO = ['you', 'ref', 'ref2', 'ref3', 'ref4', 'ref5', 'ref6'] as const;
export type Who = (typeof WHO)[number];
export type LabelKind = 'tick' | 'note' | Who;
/** Where a label sits relative to its point: centred on it, or clear of it to the left or right. */
export type Anchor = 'c' | 'l' | 'r';

/** How tall a label is on screen, near enough, in pixels. */
const TALL = 24;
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
  /** Where it last landed on screen, and what it says. */
  sx: number;
  sy: number;
  text: string;
  kind: LabelKind;
  /** Slid sideways when it would otherwise run off the edge of the picture. */
  keep: boolean;
  /** Its width on screen, measured when that is needed; 0 until then. */
  w: number;
}

export interface Inks {
  ink: string;
  soft: string;
  surface: string;
  line: string;
  /** The colour of each model's dot. */
  who: Record<Who, string>;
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

  /** With `keep`, a label whose point is in the picture is slid sideways rather than run off its edge. */
  label(pos: THREE.Vector3, text: string, kind: LabelKind, anchor: Anchor = 'c', dx = 0, dy = 0, keep = false): void {
    let l = this.labels[this.used];
    if (!l) {
      const el = document.createElement('span');
      this.host.appendChild(el);
      l = { el, pos: new THREE.Vector3(), used: false, anchor, dx: 0, dy: 0, sx: 0, sy: 0, text, kind, keep, w: 0 };
      this.labels.push(l);
    }
    l.keep = keep;
    l.pos.copy(pos);
    l.anchor = anchor;
    l.dx = dx;
    l.dy = dy;
    l.text = text;
    l.kind = kind;
    const cls = `mark mark-${kind}`;
    if (l.el.className !== cls || l.el.textContent !== text) l.w = 0;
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
      l.sx = (this.v.x * 0.5 + 0.5) * width + l.dx;
      l.sy = (-this.v.y * 0.5 + 0.5) * height + l.dy;
      if (!l.keep) l.el.style.transform = `translate(${l.sx.toFixed(1)}px, ${l.sy.toFixed(1)}px) ${SHIFT[l.anchor]}`;
    }
    // A label that is to be kept in the picture: slid in from the edge, then lifted clear of any other it lands on.
    for (const l of this.labels) {
      if (!l.used || !l.keep) continue;
      if (l.sx - l.dx >= 0 && l.sx - l.dx <= width) {
        const left = this.left(l);
        if (left + l.w > width - 6) l.sx -= left + l.w - (width - 6);
        if (this.left(l) < 6) l.sx += 6 - this.left(l);
        for (const o of this.labels) {
          if (o === l || !o.used || o.kind === 'tick') continue;
          const apart = this.left(l) > this.left(o) + o.w + 4 || this.left(o) > this.left(l) + l.w + 4;
          if (!apart && Math.abs(l.sy - o.sy) < TALL + 3) l.sy = o.sy - TALL - 3;
        }
      }
      l.el.style.transform = `translate(${l.sx.toFixed(1)}px, ${l.sy.toFixed(1)}px) ${SHIFT[l.anchor]}`;
    }
  }

  /** Where a label's left-hand edge is on screen, measuring it the first time that is asked. */
  private left(l: Label): number {
    if (!l.w) l.w = l.el.offsetWidth;
    return l.anchor === 'c' ? l.sx - l.w / 2 : l.anchor === 'l' ? l.sx - l.w - 9 : l.sx + 9;
  }

  /**
   * Draw the labels onto a picture of the scene, as they sit on screen.
   * `scale` is picture pixels per screen pixel.
   */
  paint(ctx: CanvasRenderingContext2D, scale: number, inks: Inks, mono: string): void {
    if (!this.visible) return;
    ctx.textBaseline = 'middle';
    for (const l of this.labels) {
      if (!l.used) continue;
      const x = l.sx * scale;
      const y = l.sy * scale;
      if (l.kind === 'tick') {
        ctx.font = `500 ${10 * scale}px ${mono}`;
        ctx.fillStyle = inks.soft;
        ctx.textAlign = 'center';
        ctx.fillText(l.text, x, y);
        continue;
      }
      // A pill: a dot in the model's colour (none for a plain note), then the text.
      const dot = l.kind === 'note' ? 0 : 8 * scale;
      ctx.font = `${l.kind === 'note' ? 500 : 600} ${11.5 * scale}px ${mono}`;
      const pad = 8 * scale;
      const gap = dot ? 6 * scale : 0;
      const w = pad * 2 + dot + gap + ctx.measureText(l.text).width;
      const h = 22 * scale;
      const left = l.anchor === 'c' ? x - w / 2 : l.anchor === 'l' ? x - w - 9 * scale : x + 9 * scale;
      ctx.beginPath();
      ctx.roundRect(left, y - h / 2, w, h, h / 2);
      ctx.fillStyle = inks.surface;
      ctx.fill();
      ctx.lineWidth = scale;
      ctx.strokeStyle = inks.line;
      ctx.stroke();
      if (dot) {
        ctx.beginPath();
        ctx.arc(left + pad + dot / 2, y, dot / 2, 0, Math.PI * 2);
        ctx.fillStyle = inks.who[l.kind as Who];
        ctx.fill();
      }
      ctx.fillStyle = l.kind === 'note' ? inks.soft : inks.ink;
      ctx.textAlign = 'left';
      ctx.fillText(l.text, left + pad + dot + gap, y + scale * 0.5);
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
    this.bracket(a, b, out);
    this.label(a.clone().add(out).lerp(b.clone().add(out), at), text, kind, anchor);
  }

  /** The same line and end caps with no value on it, for when the value is written somewhere else. */
  bracket(a: THREE.Vector3, b: THREE.Vector3, out: THREE.Vector3): void {
    const p = a.clone().add(out);
    const q = b.clone().add(out);
    const cap = out.clone().normalize().multiplyScalar(0.28);
    this.line(p, q);
    this.line(p.clone().sub(cap), p.clone().add(cap));
    this.line(q.clone().sub(cap), q.clone().add(cap));
  }
}
