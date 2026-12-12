import * as THREE from 'three';
import type { Guides } from './guides';
import type { Drag, Exhibit, Frame, Kit } from './stage';
import { Torso } from './torso';
import { breastVolume, EVEN, type BustForm, type BustSize } from './torso-shape';
import { len, type Unit } from '../lib/units';
import { t } from '../i18n';

export type BustView = 'front' | 'profile' | 'facing' | 'overlay' | 'above';

export const BUST_VIEWS: { id: BustView; label: string }[] = [
  { id: 'front', label: t('Side by side') },
  { id: 'profile', label: t('Profile') },
  { id: 'facing', label: t('Face to face') },
  { id: 'overlay', label: t('Overlay') },
  { id: 'above', label: t('From above') },
];

export interface BustData {
  user: BustSize;
  ref: BustSize;
  /** Applies to the user's model only; the reference stays even. */
  form: BustForm;
  unit: Unit;
  view: BustView;
  tone: string;
  guides: boolean;
}

/** Thickness of the coloured base each model stands on. */
const PLINTH = 0.6;
const STEP = 1 / 120;

/** One breast's give: where it has been pushed to, and how fast it is moving. */
interface Spring {
  q: THREE.Vector3;
  v: THREE.Vector3;
  target: THREE.Vector3;
  held: boolean;
}

interface Rig {
  torso: Torso;
  group: THREE.Group;
  plinth: THREE.Mesh;
  pos: THREE.Vector3;
  yaw: number;
  goalPos: THREE.Vector3;
  goalYaw: number;
  /** Left (+x) then right. */
  springs: [Spring, Spring];
  lastPos: THREE.Vector3;
  lastVel: THREE.Vector3;
  /** How hard the model was last shoved, in its own axes (cm/s²). */
  push: THREE.Vector3;
  /** Natural frequency in rad/s and the furthest a breast may be pushed, from its size. */
  omega: number;
  reach: number;
  dirty: boolean;
}

const spring = (): Spring => ({
  q: new THREE.Vector3(),
  v: new THREE.Vector3(),
  target: new THREE.Vector3(),
  held: false,
});

/** Two chest models, yours and the reference, with breasts that give when touched. */
export class BustExhibit implements Exhibit {
  readonly root = new THREE.Group();
  revision = 0;
  viewKey = '';
  onChange: (() => void) | null = null;

  private readonly rigs: [Rig, Rig];
  private readonly skin: THREE.MeshPhysicalMaterial;
  /** The overlay shell, thinner-edged than the shared one: these models have far more surface. */
  private readonly ghost: THREE.ShaderMaterial;
  private readonly tape = new THREE.LineBasicMaterial({ color: 0x222222, transparent: true, opacity: 0.75 });
  private data: BustData | null = null;
  private layout: Frame | null = null;
  private marks: ((g: Guides, unit: Unit) => void) | null = null;
  private readonly shown = { uu: 0, ub: 0, ru: 0, rb: 0 };
  private first = true;
  private acc = 0;

  constructor(kit: Kit) {
    this.skin = kit.skin(0.52, 0.08, 0.3, true);
    this.ghost = kit.ghost.clone();
    this.ghost.uniforms.power.value = 3.4;
    this.ghost.uniforms.floor.value = 0.06;
    const rig = (): Rig => {
      const torso = new Torso(this.skin, this.tape);
      const group = new THREE.Group();
      group.add(torso.mesh, torso.tapes);
      const plinth = new THREE.Mesh(kit.disc, new THREE.MeshStandardMaterial({ roughness: 0.5 }));
      plinth.castShadow = true;
      this.root.add(group, plinth);
      return {
        torso,
        group,
        plinth,
        pos: new THREE.Vector3(),
        yaw: 0,
        goalPos: new THREE.Vector3(),
        goalYaw: 0,
        springs: [spring(), spring()],
        lastPos: new THREE.Vector3(),
        lastVel: new THREE.Vector3(),
        push: new THREE.Vector3(),
        omega: 16,
        reach: 2,
        dirty: true,
      };
    };
    this.rigs = [rig(), rig()];
  }

  set(data: BustData): void {
    const prev = this.data;
    this.data = data;
    if (!prev || prev.tone !== data.tone) {
      for (const r of this.rigs) {
        r.torso.setTone(data.tone);
        r.dirty = true;
      }
    }
    this.viewKey = data.view;
    if (this.first) {
      this.shown.uu = data.user.under;
      this.shown.ub = data.user.bust;
      this.shown.ru = data.ref.under;
      this.shown.rb = data.ref.bust;
    }
    this.arrange();
    this.onChange?.();
  }

  theme(colors: { you: string; ref: string }): void {
    (this.rigs[0].plinth.material as THREE.MeshStandardMaterial).color.set(colors.you);
    (this.rigs[1].plinth.material as THREE.MeshStandardMaterial).color.set(colors.ref);
    this.ghost.uniforms.tint.value.set(colors.ref);
    const ink = getComputedStyle(document.documentElement).getPropertyValue('--ink').trim();
    if (ink) this.tape.color.set(ink);
  }

  frame(): Frame | null {
    return this.layout;
  }

  draw(guides: Guides): void {
    if (this.marks && this.data) this.marks(guides, this.data.unit);
  }

  /** Rebuild the shapes and work out where everything goes for the chosen view. */
  private arrange(): void {
    const d = this.data;
    if (!d) return;
    const s = this.shown;
    const sizes: BustSize[] = [
      { under: s.uu, bust: s.ub },
      { under: s.ru, bust: s.rb },
    ];
    this.rigs.forEach((r, i) => {
      const before = r.torso.shape;
      r.torso.setShape(sizes[i], i === 0 ? d.form : EVEN);
      if (r.torso.shape !== before) {
        const vol = breastVolume(r.torso.shape);
        // Bigger breasts swing slower and further.
        r.omega = 2 * Math.PI * Math.max(1.5, Math.min(3.4, 2.9 * Math.pow(300 / (vol + 60), 0.3)));
        r.reach = 0.7 + 0.5 * r.torso.shape.projection;
        r.dirty = true;
      }
      r.torso.tapes.visible = d.guides;
    });

    const [a, b] = [this.rigs[0].torso, this.rigs[1].torso];
    const W = Math.max(a.halfWidth, b.halfWidth);
    const F = Math.max(a.front, b.front);
    const K = Math.max(a.back, b.back);
    const H = Math.max(a.height, b.height) + PLINTH;
    const gap = 2.4;
    const ghost = d.view === 'overlay';
    const place = (i: number, x: number, yaw: number) => {
      this.rigs[i].goalPos.set(x, 0, 0);
      this.rigs[i].goalYaw = yaw;
    };
    /** The two values for one model, stacked above the point `at`. */
    const chips = (g: Guides, unit: Unit, i: number, at: THREE.Vector3, anchor: 'c' | 'l' | 'r' = 'c') => {
      const kind = i === 0 ? 'you' : 'ref';
      const z = sizes[i];
      g.label(at, t`${len(z.bust, unit)} bust`, kind, anchor, 0, -42);
      g.label(at, t`${len(z.under, unit)} under`, kind, anchor, 0, -16);
    };
    const top = (i: number) => this.rigs[i].torso.height + PLINTH + 0.4;
    const common = { padX: 0, padTop: 64 };

    if (d.view === 'front' || d.view === 'above') {
      const x = W + gap / 2;
      place(0, -x, 0);
      place(1, x, 0);
      if (d.view === 'front') {
        this.layout = {
          ...common,
          box: { cx: 0, cy: H / 2, w: 4 * W + gap + 2, h: H + 1 },
          // At real size, start on a breast: the whole model is far wider than a phone.
          focus: [-x + a.peaks[0].x, PLINTH + a.peaks[0].y],
          azimuth: 0.12,
          polar: 1.45,
        };
        this.marks = (g, unit) => {
          chips(g, unit, 0, new THREE.Vector3(-x, top(0), 0));
          chips(g, unit, 1, new THREE.Vector3(x, top(1), 0));
        };
      } else {
        // Looking down over the shoulders from in front, as one looks down at oneself in a mirror:
        // straight down, the shoulders would hide all but the tips.
        const tilt = 0.55;
        this.layout = {
          ...common,
          box: { cx: 0, cy: H / 2, w: 4 * W + gap + 2, h: H * Math.sin(tilt) + (F + K) * Math.cos(tilt) + 2 },
          cz: (F - K) / 2,
          azimuth: 0,
          polar: tilt,
        };
        this.marks = (g, unit) => {
          chips(g, unit, 0, new THREE.Vector3(-x, H, -K - 0.4));
          chips(g, unit, 1, new THREE.Vector3(x, H, -K - 0.4));
        };
      }
    } else if (d.view === 'profile' || d.view === 'facing') {
      // Turned side-on. In profile both look the same way; face to face they look at each other.
      const facing = d.view === 'facing';
      const g0 = facing ? 1.2 : 3.6;
      const right = facing ? [b.front, b.back] : [b.back, b.front];
      const total = a.back + a.front + g0 + right[0] + right[1];
      const c0 = -total / 2 + a.back;
      const c1 = c0 + a.front + g0 + right[0];
      place(0, c0, Math.PI / 2);
      place(1, c1, facing ? -Math.PI / 2 : Math.PI / 2);
      this.layout = {
        ...common,
        box: { cx: 0, cy: H / 2, w: total + 2, h: H + 1 },
        focus: [c0 + a.peaks[0].z, PLINTH + a.peaks[0].y],
        azimuth: 0.1,
        polar: 1.47,
      };
      this.marks = (g, unit) => {
        chips(g, unit, 0, new THREE.Vector3(c0 + (a.front - a.back) / 2, top(0), 0));
        chips(g, unit, 1, new THREE.Vector3(c1 + ((facing ? -1 : 1) * (b.front - b.back)) / 2, top(1), 0));
      };
    } else {
      place(0, 0, 0);
      place(1, 0, 0);
      this.layout = { ...common, box: { cx: 0, cy: H / 2, w: 2 * W + 2, h: H + 1 }, azimuth: 0.85, polar: 1.42 };
      this.marks = (g, unit) => {
        const at = new THREE.Vector3(0, Math.max(top(0), top(1)), 0);
        chips(g, unit, 0, at, 'l');
        chips(g, unit, 1, at, 'r');
      };
    }

    this.rigs.forEach((r, i) => {
      const ghosted = ghost && i === 1;
      r.torso.mesh.material = ghosted ? this.ghost : this.skin;
      r.torso.mesh.castShadow = !ghosted;
      r.torso.mesh.renderOrder = ghosted ? 2 : 0;
      // The base is the footprint of the torso itself, not of the breasts above it.
      const grow = ghosted ? 0.7 : 0;
      const sh = r.torso.shape;
      r.plinth.scale.set(sh.a * 0.9 + 0.9 + grow, ghosted ? PLINTH * 0.6 : PLINTH, sh.b * 0.93 + 0.9 + grow);
    });
    this.revision++;

    if (this.first) {
      for (const r of this.rigs) {
        r.pos.copy(r.goalPos);
        r.yaw = r.goalYaw;
        r.lastPos.copy(r.pos);
      }
    }
    this.first = false;
  }

  update(dt: number, still: boolean): boolean {
    const d = this.data;
    if (!d || !this.layout) return false;
    let busy = false;

    // Sizes glide to their new values.
    const s = this.shown;
    const k = still ? 1 : 1 - Math.exp(-dt * 14);
    const glide = (cur: number, to: number) => (Math.abs(to - cur) < 0.01 ? to : cur + (to - cur) * k);
    const next = {
      uu: glide(s.uu, d.user.under),
      ub: glide(s.ub, d.user.bust),
      ru: glide(s.ru, d.ref.under),
      rb: glide(s.rb, d.ref.bust),
    };
    if (next.uu !== s.uu || next.ub !== s.ub || next.ru !== s.ru || next.rb !== s.rb) {
      Object.assign(s, next);
      this.arrange();
      busy = true;
    }

    const kp = still ? 1 : 1 - Math.exp(-dt * 7);
    for (const r of this.rigs) {
      // Models travel and turn to their places.
      if (r.pos.distanceToSquared(r.goalPos) > 1e-5 || Math.abs(r.yaw - r.goalYaw) > 1e-3) {
        r.pos.lerp(r.goalPos, kp);
        r.yaw += (r.goalYaw - r.yaw) * kp;
        busy = true;
      } else {
        r.pos.copy(r.goalPos);
        r.yaw = r.goalYaw;
      }
      const ghosted = r.torso.mesh.material === this.ghost;
      r.plinth.position.set(r.pos.x, r.plinth.scale.y / 2 - (ghosted ? 0.05 : 0), r.pos.z);
      r.plinth.rotation.y = r.yaw;
      r.group.position.set(r.pos.x, PLINTH, r.pos.z);
      r.group.rotation.y = r.yaw;

      // How hard the model was just shoved, seen from its own point of view: the breasts lag behind.
      const vel = tmpA.copy(r.pos).sub(r.lastPos).divideScalar(Math.max(dt, 1e-4));
      r.push.copy(vel).sub(r.lastVel).divideScalar(Math.max(dt, 1e-4)).clampLength(0, 900).applyAxisAngle(UP, -r.yaw);
      r.lastPos.copy(r.pos);
      r.lastVel.copy(vel);
      if (still) r.push.set(0, 0, 0);

      if (still) {
        for (const sp of r.springs) {
          if (!sp.held && (sp.q.lengthSq() > 0 || sp.v.lengthSq() > 0)) {
            sp.q.set(0, 0, 0);
            sp.v.set(0, 0, 0);
            r.dirty = true;
          }
        }
      }
    }

    this.acc += dt;
    while (this.acc >= STEP) {
      this.acc -= STEP;
      for (const r of this.rigs) {
        for (const sp of r.springs) {
          if (sp.held) {
            const follow = 1 - Math.exp(-STEP * 30);
            tmpA.copy(sp.target).sub(sp.q).multiplyScalar(follow);
            sp.v.copy(tmpA).divideScalar(STEP);
            sp.q.add(tmpA);
          } else if (!still) {
            // A damped spring back to rest; each direction at its own pace so the motion is not a straight line.
            const w = r.omega;
            const damp = 2 * 0.17 * w;
            sp.v.x += (-w * w * 1.25 * sp.q.x - damp * sp.v.x) * STEP;
            sp.v.y += (-w * w * sp.q.y - damp * sp.v.y) * STEP;
            sp.v.z += (-w * w * 1.6 * sp.q.z - damp * sp.v.z) * STEP;
            sp.v.addScaledVector(r.push, -0.5 * STEP);
            sp.q.addScaledVector(sp.v, STEP);
          }
          sp.q.clampLength(0, r.reach);
        }
      }
    }

    for (const r of this.rigs) {
      const [l, rt] = r.springs;
      const moving =
        l.held || rt.held || l.q.lengthSq() + rt.q.lengthSq() > 1e-6 || l.v.lengthSq() + rt.v.lengthSq() > 1e-3;
      if (moving || r.dirty) {
        if (!moving) {
          l.q.set(0, 0, 0);
          rt.q.set(0, 0, 0);
        }
        r.torso.apply(l.q, rt.q);
        r.dirty = moving;
        if (moving) busy = true;
      }
    }
    return busy;
  }

  nudge(_camera: THREE.Camera, strength: number): void {
    this.rigs.forEach((r, i) => {
      r.springs.forEach((sp, j) => {
        sp.v.y -= 22 * strength * (0.6 + 0.12 * r.torso.shape.projection);
        sp.v.x += (j === 0 ? 1 : -1) * (i === 0 ? 1 : -1) * 6 * strength;
      });
    });
  }

  pick(raycaster: THREE.Raycaster, camera: THREE.Camera): Drag | null {
    const hits = raycaster.intersectObjects(
      this.rigs.map((r) => r.torso.mesh),
      false,
    );
    const hit = hits.find((h) => (h.object as THREE.Mesh).material !== this.ghost) ?? hits[0];
    if (!hit || !hit.face) return null;
    const rig = this.rigs.find((r) => r.torso.mesh === hit.object)!;
    const side = rig.torso.sideOf(hit.face.a) || rig.torso.sideOf(hit.face.b) || rig.torso.sideOf(hit.face.c);
    if (side === 0) return null;
    const sp = rig.springs[side === 1 ? 0 : 1];
    const start = hit.point.clone();
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(camera.getWorldDirection(new THREE.Vector3()), start);
    const from = sp.q.clone();
    sp.held = true;
    sp.target.copy(sp.q);

    return {
      move: (ray) => {
        const at = ray.intersectPlane(plane, tmpA);
        if (!at) return;
        // The pull, turned into the model's own axes.
        sp.target.copy(at).sub(start).applyAxisAngle(UP, -rig.yaw).multiplyScalar(0.85).add(from).clampLength(0, rig.reach);
      },
      end: (tap) => {
        sp.held = false;
        if (!tap) return;
        // A tap bounces it: away from where it was touched, and mostly downward.
        const local = rig.group.worldToLocal(start.clone());
        const at = rig.torso.peaks[side === 1 ? 0 : 1];
        const peak = new THREE.Vector3(at.x, at.y, at.z);
        const away = peak.sub(local).setZ(0);
        if (away.lengthSq() < 0.25) away.set(0, -1, 0);
        away.normalize().multiplyScalar(0.6).add(tmpB.set(0, -0.8, 0));
        const speed = 30 + 5 * rig.torso.shape.projection;
        sp.v.addScaledVector(away.normalize(), speed);
      },
    };
  }
}

const UP = new THREE.Vector3(0, 1, 0);
const tmpA = new THREE.Vector3();
const tmpB = new THREE.Vector3();
