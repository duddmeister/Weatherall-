import * as THREE from 'three';
import { WHO, type Guides } from './guides';
import type { Drag, Exhibit, Frame, Kit } from './stage';
import { Torso } from './torso';
import { breastVolume, EVEN, type BustForm, type BustSize } from './torso-shape';
import { len, num, type Unit } from '../lib/units';
import { t } from '../i18n';

export type BustView = 'front' | 'profile' | 'facing' | 'overlay' | 'above';

export const BUST_VIEWS: { id: BustView; label: string }[] = [
  { id: 'front', label: t('Side by side') },
  { id: 'profile', label: t('Profile') },
  { id: 'facing', label: t('Face to face') },
  { id: 'overlay', label: t('Overlay') },
  { id: 'above', label: t('From above') },
];

/** The views that can show every comparison at once. The others show the person's own model and one comparison. */
export const BUST_SHOWS_ALL: BustView[] = ['front', 'profile', 'above'];

export interface BustData {
  user: BustSize;
  /** What it is compared against, the main one first: one to six. */
  refs: BustSize[];
  /** The skin tone of each of those, in the same order. */
  tones: string[];
  /** Which of them stands beside the person's own in the views that have room for only one, counted from 0. */
  lead: number;
  /** Applies to the user's model only; the others stay even. */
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
  /** Not yet shown in the view in use: when it is, it starts in its place. */
  fresh: boolean;
  /** The skin tone it was last given. */
  tone: string;
}

const spring = (): Spring => ({
  q: new THREE.Vector3(),
  v: new THREE.Vector3(),
  target: new THREE.Vector3(),
  held: false,
});

/** Chest models, yours and whatever it is compared against, with breasts that give when touched. */
export class BustExhibit implements Exhibit {
  readonly root = new THREE.Group();
  revision = 0;
  viewKey = '';
  onChange: (() => void) | null = null;

  /** The person's own model first, then one for each comparison. More are made as they are needed. */
  private readonly rigs: Rig[] = [];
  /** The rigs the view in use shows. */
  private live: Rig[] = [];
  private colors = { you: '#257de0', refs: ['#f47230'] };
  private readonly skin: THREE.MeshPhysicalMaterial;
  /** The overlay shell, thinner-edged than the shared one: these models have far more surface. */
  private readonly ghost: THREE.ShaderMaterial;
  private readonly tape = new THREE.LineBasicMaterial({ color: 0x222222, transparent: true, opacity: 0.75 });
  private data: BustData | null = null;
  private layout: Frame | null = null;
  private marks: ((g: Guides, unit: Unit) => void) | null = null;
  /** The sizes as drawn, which glide toward the ones asked for: the person's own, then each comparison. */
  private readonly shown: BustSize[] = [];
  private first = true;
  private acc = 0;
  /** A push from the phone being tilted or shaken, in cm/s² in the scene's own directions. */
  private readonly lean = new THREE.Vector3();

  constructor(private readonly kit: Kit) {
    this.skin = kit.skin(0.52, 0, 0.3, true);
    this.ghost = kit.ghost.clone();
    this.ghost.uniforms.power.value = 3.4;
    this.ghost.uniforms.floor.value = 0.06;
    this.ensure(2);
  }

  /** Make models until there are `count` of them. */
  private ensure(count: number): void {
    while (this.rigs.length < count) {
      // The two that are always there are drawn in full; further ones, seen smaller, more lightly.
      const torso = new Torso(this.skin, this.tape, this.rigs.length < 2 ? 'full' : 'light');
      const group = new THREE.Group();
      group.add(torso.mesh, torso.tapes);
      const plinth = new THREE.Mesh(this.kit.disc, new THREE.MeshStandardMaterial({ roughness: 0.5 }));
      plinth.castShadow = true;
      this.root.add(group, plinth);
      this.rigs.push({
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
        fresh: true,
        tone: '',
      });
    }
    this.paint();
  }

  set(data: BustData): void {
    this.data = data;
    this.ensure(1 + Math.max(1, data.refs.length));
    // Each model in its own skin tone.
    this.rigs.forEach((r, i) => {
      const tone = i === 0 ? data.tone : (data.tones[this.refOf(i)] ?? data.tone);
      if (tone === r.tone) return;
      r.tone = tone;
      r.torso.setTone(tone);
      r.dirty = true;
    });
    this.viewKey = data.view;
    // One that has just been added appears at its size; only a change to one glides.
    const wanted = [data.user, ...data.refs];
    if (this.first) this.shown.length = 0;
    while (this.shown.length < wanted.length) this.shown.push({ ...wanted[this.shown.length] });
    this.shown.length = wanted.length;
    this.arrange();
    this.onChange?.();
  }

  theme(colors: { you: string; refs: string[] }): void {
    this.colors = { you: colors.you, refs: colors.refs };
    this.paint();
    const ink = getComputedStyle(document.documentElement).getPropertyValue('--ink').trim();
    if (ink) this.tape.color.set(ink);
  }

  /**
   * Which comparison the model in place `i` is, counted from 0. In a view with room for only one,
   * the second place goes to the one that was chosen for it. That place has the finer of the two
   * meshes, which is why the chosen one moves into it and its own model is not brought forward.
   */
  private refOf(i: number): number {
    const d = this.data;
    if (!d || i !== 1 || BUST_SHOWS_ALL.includes(d.view)) return i - 1;
    return Math.min(Math.max(0, d.lead), d.refs.length - 1);
  }

  /** Each model's base is in its owner's colour, and so is the shell of the overlay. */
  private paint(): void {
    const { you, refs } = this.colors;
    this.rigs.forEach((r, i) => (r.plinth.material as THREE.MeshStandardMaterial).color.set(i === 0 ? you : (refs[this.refOf(i)] ?? refs[0])));
    this.ghost.uniforms.tint.value.set(refs[this.refOf(1)] ?? refs[0]);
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
    // The size of the model in each place: the person's own, then whichever comparison stands there.
    const sizes = this.shown.map((own, i) => (i === 0 ? own : this.shown[1 + this.refOf(i)]));
    /** Whose colour the figures of the model in place `i` are written in. */
    const who = (i: number) => WHO[i === 0 ? 0 : 1 + this.refOf(i)];
    // Three of the views can show every comparison; the other two are about a pair.
    const count = BUST_SHOWS_ALL.includes(d.view) ? sizes.length : 2;
    this.live = this.rigs.slice(0, count);
    this.paint();
    this.live.forEach((r, i) => {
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

    const all = this.live.map((r) => r.torso);
    const [a, b] = all;
    const W = Math.max(...all.map((x) => x.halfWidth));
    const F = Math.max(...all.map((x) => x.front));
    const K = Math.max(...all.map((x) => x.back));
    const H = Math.max(...all.map((x) => x.height)) + PLINTH;
    const many = count > 2;
    const gap = many ? 1.4 : 2.4;
    const ghost = d.view === 'overlay';
    const place = (i: number, x: number, yaw: number) => {
      this.rigs[i].goalPos.set(x, 0, 0);
      this.rigs[i].goalYaw = yaw;
    };
    /** The two values for one model, stacked above the point `at`. With several models, one short label each, in two tiers. */
    const chips = (g: Guides, unit: Unit, i: number, at: THREE.Vector3, anchor: 'c' | 'l' | 'r' = 'c') => {
      const z = sizes[i];
      if (many) {
        g.label(at, `${num(z.under, unit)} / ${num(z.bust, unit)}`, who(i), anchor, 0, i % 2 ? -40 : -15);
        return;
      }
      g.label(at, t`${len(z.bust, unit)} bust`, who(i), anchor, 0, -42);
      g.label(at, t`${len(z.under, unit)} under`, who(i), anchor, 0, -16);
    };
    /** What the short labels are, written once under the row. */
    const key = (g: Guides, unit: Unit, at: THREE.Vector3) => {
      if (many) g.label(at, t`under-bust / bust, ${unit}`, 'note', 'c', 0, 14);
    };
    const top = (i: number) => (many ? H + 0.4 : this.rigs[i].torso.height + PLINTH + 0.4);
    // With several, the outermost labels need a little room at the sides.
    const common = { padX: many ? 26 : 0, padTop: many ? 54 : 64 };

    if (d.view === 'front' || d.view === 'above') {
      const pitch = 2 * W + gap;
      const xs = all.map((_, i) => (i - (count - 1) / 2) * pitch);
      xs.forEach((x, i) => place(i, x, 0));
      const w = count * 2 * W + (count - 1) * gap + 2;
      if (d.view === 'front') {
        this.layout = {
          ...common,
          box: { cx: 0, cy: H / 2, w, h: H + 1 },
          // At real size, start on a breast: the whole model is far wider than a phone.
          focus: [xs[0] + a.peaks[0].x, PLINTH + a.peaks[0].y],
          azimuth: many ? 0.06 : 0.12,
          polar: 1.45,
        };
        this.marks = (g, unit) => {
          xs.forEach((x, i) => chips(g, unit, i, new THREE.Vector3(x, top(i), 0)));
          key(g, unit, new THREE.Vector3(0, 0, F));
        };
      } else {
        // Looking down over the shoulders from in front, as one looks down at oneself in a mirror:
        // straight down, the shoulders would hide all but the tips.
        const tilt = 0.55;
        this.layout = {
          ...common,
          box: { cx: 0, cy: H / 2, w, h: H * Math.sin(tilt) + (F + K) * Math.cos(tilt) + 2 },
          cz: (F - K) / 2,
          azimuth: 0,
          polar: tilt,
        };
        this.marks = (g, unit) => {
          xs.forEach((x, i) => chips(g, unit, i, new THREE.Vector3(x, H, -K - 0.4)));
          key(g, unit, new THREE.Vector3(0, 0, F));
        };
      }
    } else if (d.view === 'profile') {
      // Turned side-on, all looking the same way, one behind the next.
      const g0 = many ? 2.2 : 3.6;
      const total = all.reduce((sum, x) => sum + x.back + x.front, 0) + (count - 1) * g0;
      const cs: number[] = [];
      let x = -total / 2;
      for (const m of all) {
        cs.push(x + m.back);
        x += m.back + m.front + g0;
      }
      cs.forEach((c, i) => place(i, c, Math.PI / 2));
      this.layout = {
        ...common,
        box: { cx: 0, cy: H / 2, w: total + 2, h: H + 1 },
        focus: [cs[0] + a.peaks[0].z, PLINTH + a.peaks[0].y],
        azimuth: 0.1,
        polar: 1.47,
      };
      this.marks = (g, unit) => {
        cs.forEach((c, i) => chips(g, unit, i, new THREE.Vector3(c + (all[i].front - all[i].back) / 2, top(i), 0)));
        key(g, unit, new THREE.Vector3(0, 0, W));
      };
    } else if (d.view === 'facing') {
      // Turned side-on and looking at each other.
      const g0 = 1.2;
      const total = a.back + a.front + g0 + b.front + b.back;
      const c0 = -total / 2 + a.back;
      const c1 = c0 + a.front + g0 + b.front;
      place(0, c0, Math.PI / 2);
      place(1, c1, -Math.PI / 2);
      this.layout = {
        ...common,
        box: { cx: 0, cy: H / 2, w: total + 2, h: H + 1 },
        focus: [c0 + a.peaks[0].z, PLINTH + a.peaks[0].y],
        azimuth: 0.1,
        polar: 1.47,
      };
      this.marks = (g, unit) => {
        chips(g, unit, 0, new THREE.Vector3(c0 + (a.front - a.back) / 2, top(0), 0));
        chips(g, unit, 1, new THREE.Vector3(c1 - (b.front - b.back) / 2, top(1), 0));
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
      const on = i < count;
      r.group.visible = r.plinth.visible = on;
      if (!on) {
        r.fresh = true;
        return;
      }
      const ghosted = ghost && i === 1;
      r.torso.mesh.material = ghosted ? this.ghost : this.skin;
      r.torso.mesh.castShadow = !ghosted;
      r.torso.mesh.renderOrder = ghosted ? 2 : 0;
      // The base is the footprint of the torso itself, not of the breasts above it.
      const grow = ghosted ? 0.7 : 0;
      const sh = r.torso.shape;
      r.plinth.scale.set(sh.a * 0.9 + 0.9 + grow, ghosted ? PLINTH * 0.6 : PLINTH, sh.b * 0.93 + 0.9 + grow);
      // One that has just come into view starts in its place: it does not fly in from wherever it was last.
      if (r.fresh || this.first) {
        r.pos.copy(r.goalPos);
        r.yaw = r.goalYaw;
        r.lastPos.copy(r.pos);
        r.lastVel.set(0, 0, 0);
        r.dirty = true;
      }
      r.fresh = false;
    });
    this.revision++;
    this.first = false;
  }

  update(dt: number, still: boolean): boolean {
    const d = this.data;
    if (!d || !this.layout) return false;
    let busy = false;

    // Sizes glide to their new values.
    const k = still ? 1 : 1 - Math.exp(-dt * 14);
    const glide = (cur: number, to: number) => (Math.abs(to - cur) < 0.01 ? to : cur + (to - cur) * k);
    let moved = false;
    [d.user, ...d.refs].forEach((to, i) => {
      const s = this.shown[i];
      const under = glide(s.under, to.under);
      const bust = glide(s.bust, to.bust);
      if (under !== s.under || bust !== s.bust) moved = true;
      s.under = under;
      s.bust = bust;
    });
    if (moved) {
      this.arrange();
      busy = true;
    }

    const kp = still ? 1 : 1 - Math.exp(-dt * 7);
    for (const r of this.live) {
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
      // The phone being tilted or shaken pulls the other way from a shove: toward where things now fall.
      r.push.sub(tmpA.copy(this.lean).applyAxisAngle(UP, -r.yaw));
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
      for (const r of this.live) {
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

    for (const r of this.live) {
      const [l, rt] = r.springs;
      // Pushed by the phone, a breast rests off its place: then only its speed says whether it has settled.
      const leaning = !still && this.lean.lengthSq() > 0;
      const moving =
        l.held || rt.held || (!leaning && l.q.lengthSq() + rt.q.lengthSq() > 1e-6) || l.v.lengthSq() + rt.v.lengthSq() > 1e-3;
      if (moving || r.dirty) {
        if (!moving && !leaning) {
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

  /** A push on every model from the phone being tilted or shaken. */
  sway(push: THREE.Vector3): void {
    this.lean.copy(push);
  }

  nudge(_camera: THREE.Camera, strength: number): void {
    this.live.forEach((r, i) => {
      r.springs.forEach((sp, j) => {
        sp.v.y -= 22 * strength * (0.6 + 0.12 * r.torso.shape.projection);
        sp.v.x += (j === 0 ? 1 : -1) * (i === 0 ? 1 : -1) * 6 * strength;
      });
    });
  }

  pick(raycaster: THREE.Raycaster, camera: THREE.Camera): Drag | null {
    const hits = raycaster.intersectObjects(
      this.live.map((r) => r.torso.mesh),
      false,
    );
    const hit = hits.find((h) => (h.object as THREE.Mesh).material !== this.ghost) ?? hits[0];
    if (!hit || !hit.face) return null;
    const rig = this.live.find((r) => r.torso.mesh === hit.object)!;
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
