import * as THREE from 'three';
import { Body, overhang, reach } from './body';
import { Canal, shellMaterial } from './canal';
import { SUB_DT, substep } from './chain';
import { WHO, type Guides } from './guides';
import { computeLayout, MOUNT, riseLayout, SHOWS_ALL, type Layout, type Rise, type Size, type ViewId } from './layouts';
import { Sac, sacScale, sacSize, slackOf } from './sac';
import { Slice } from './slice';
import type { Drag, Exhibit, Frame, Kit } from './stage';
import type { Firmness } from '../data/studies';
import type { Unit } from '../lib/units';

/** The things about one's own shape that a tape measure does not capture. */
export interface PairShape {
  /** Curve along the length, in degrees: up is positive, down negative. */
  curve: number;
  /** Curve to one side, in degrees. */
  side: number;
  /** -1 thicker at the base, +1 thicker toward the tip. */
  taper: number;
}

export interface PairData {
  user: { length: number; girth: number };
  /** What it is compared against, the main one first: one to six. Each is circumcised or not, and has a skin tone, in its own right. */
  refs: { length: number; girth: number; cut: boolean; tone: string }[];
  /** Which of those stands beside the person's own in the views that have room for only one, counted from 0. */
  lead: number;
  /** Applies to the user's model only; the others stay plain. */
  shape: PairShape;
  firmness: Firmness;
  /** Whether the person's own model is circumcised. */
  cut: boolean;
  /** How far the foreskin is drawn back, 0 covering the head to 1 behind it. Every model that has one. */
  fore: number;
  unit: Unit;
  view: ViewId;
  tone: string;
  /** The two ends of the flaccid-to-erect view. */
  rise: { soft: { length: number; girth: number }; hard: { length: number; girth: number } };
  /** Which way it points in the view from the person's own eyes, in degrees above level. */
  angle: number;
  /** A depth for the inside view other than the average, in centimetres, or null. */
  depth: number | null;
}

interface Rig {
  /** Everything of this model. Normally it sits square in the scene; one view turns it as a whole. */
  group: THREE.Group;
  goalAt: THREE.Vector3;
  goalTurn: THREE.Quaternion;
  turned: boolean;
  /** A disc that closes the open end of the shaft, for the views in which that end can be seen. */
  cap: THREE.Mesh;
  body: Body;
  sac: Sac;
  /** The see-through sleeve it is shown inside, in the inside view. */
  canal: Canal;
  /** The coloured disc it is mounted on, and the post that lifts it when it stands upright. */
  mount: THREE.Mesh;
  post: THREE.Mesh;
  base: THREE.Vector3;
  quat: THREE.Quaternion;
  stand: number;
  goalBase: THREE.Vector3;
  goalQuat: THREE.Quaternion;
  /** Which way the front of the body faces, if the pose says. */
  front: THREE.Vector3 | null;
  /** Not yet shown in the view in use: when it is, it starts in its place. */
  fresh: boolean;
  /** The skin tone it was last given. */
  tone: string;
}

const RAD = Math.PI / 180;
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Bendable models, yours and whatever it is compared against, in whichever comparison view is chosen. */
export class PairExhibit implements Exhibit {
  readonly root = new THREE.Group();
  revision = 0;
  viewKey = '';
  onChange: (() => void) | null = null;

  /** The person's own model first, then one for each comparison. More are made as they are needed. */
  private readonly rigs: Rig[] = [];
  private readonly slices: Slice[] = [];
  /** The rigs the view in use shows. */
  private live: Rig[] = [];
  private readonly skins: THREE.MeshPhysicalMaterial[];
  private readonly sacSkin: THREE.MeshPhysicalMaterial;
  /** What the canal of the inside view is drawn in: its wall, and a fainter second outline for the wall's thickness. */
  private readonly sleeves: [THREE.ShaderMaterial, THREE.ShaderMaterial];
  /** The see-through shell of the overlay view, in the colour of whichever comparison it is showing. */
  private readonly ghost: THREE.ShaderMaterial;
  /** The bar the models hang from when they hang. */
  private readonly rail: THREE.Mesh;
  private data: PairData | null = null;
  private colors = { you: '#257de0', refs: ['#f47230'] };
  private layout: Layout | null = null;
  private rise: Rise | null = null;
  private riseT = 0;
  /** The sizes as drawn, which glide toward the ones asked for. */
  private readonly shown = { ul: 0, ug: 0, fore: 0, refs: [] as { l: number; g: number }[] };
  private first = true;
  private acc = 0;
  /** Whether the phone is pushing the models just now. */
  private leaning = false;

  constructor(private readonly kit: Kit) {
    // Shaft, then head: the head is smoother and catches more light.
    this.skins = [kit.skin(0.54, 0.06, 0.9), kit.skin(0.44, 0.14, 0.22)];
    // The scrotum and the root it shares with the shaft: the same skin as the shaft, a little looser.
    this.sacSkin = kit.skin(0.55, 0.05, 1.05);
    this.sleeves = [shellMaterial(1, 2.2), shellMaterial(0.42, 1.5)];
    this.ghost = kit.ghost.clone();
    this.ensure(2);
    this.rail = new THREE.Mesh(kit.disc, new THREE.MeshStandardMaterial({ color: 0x8a949c, roughness: 0.45, metalness: 0.2 }));
    this.rail.rotation.z = Math.PI / 2;
    this.rail.scale.set(0.2, 400, 0.2);
    this.rail.castShadow = true;
    this.rail.visible = false;
    this.root.add(this.rail);
  }

  /** Make models until there are `count` of them. */
  private ensure(count: number): void {
    while (this.rigs.length < count) {
      // Every other one has its veins on the other side, so that neighbours are not copies.
      const body = new Body(this.skins, this.rigs.length % 2 === 1);
      const sac = new Sac(this.sacSkin);
      const canal = new Canal(this.sleeves[0], this.sleeves[1]);
      const paint = new THREE.MeshStandardMaterial({ roughness: 0.5 });
      const mount = new THREE.Mesh(this.kit.disc, paint);
      const post = new THREE.Mesh(this.kit.disc, paint);
      mount.castShadow = post.castShadow = true;
      // The flat end where a model is cut off at the body: its own, since each has its own skin tone.
      const cap = new THREE.Mesh(CAP, new THREE.MeshStandardMaterial({ roughness: 0.6, side: THREE.DoubleSide }));
      cap.visible = false;
      const group = new THREE.Group();
      group.add(body.mesh, sac.mesh, mount, post, canal.group, cap);
      this.root.add(group);
      body.chain.floorY = 0;
      const slice = new Slice(this.kit.bump);
      slice.group.visible = false;
      this.root.add(slice.group);
      this.slices.push(slice);
      this.rigs.push({
        group,
        goalAt: new THREE.Vector3(),
        goalTurn: new THREE.Quaternion(),
        turned: false,
        cap,
        body,
        sac,
        canal,
        mount,
        post,
        base: new THREE.Vector3(),
        quat: new THREE.Quaternion(),
        stand: 0,
        goalBase: new THREE.Vector3(),
        goalQuat: new THREE.Quaternion(),
        front: null,
        fresh: true,
        tone: '',
      });
    }
  }

  set(data: PairData): void {
    this.data = data;
    this.ensure(1 + Math.max(1, data.refs.length));
    // A comparison that has just been added appears at its size; only a change to one glides.
    const drawn = this.shown.refs;
    while (drawn.length < data.refs.length) drawn.push({ l: data.refs[drawn.length].length, g: data.refs[drawn.length].girth });
    drawn.length = data.refs.length;
    this.viewKey = data.view;
    if (this.first) {
      this.shown.ul = data.user.length;
      this.shown.ug = data.user.girth;
      this.shown.fore = this.foreGoal();
    }
    this.arrange();
    this.onChange?.();
  }

  /** Move the flaccid-to-erect view to a stage of the change: 0 soft, 1 erect. */
  setRise(t: number): void {
    this.riseT = Math.max(0, Math.min(1, t));
    if (this.rise) {
      this.applyRise();
      this.onChange?.();
    }
  }

  theme(colors: { you: string; refs: string[]; canal: string }): void {
    for (const m of this.sleeves) m.uniforms.tint.value.set(colors.canal);
    this.colors = { you: colors.you, refs: colors.refs };
    this.paintMounts();
  }

  /**
   * Which comparison the model in place `i` is, counted from 0. In a view with room for only one,
   * the second place goes to the one that was chosen for it.
   */
  private refOf(i: number): number {
    const d = this.data;
    if (!d || i !== 1 || SHOWS_ALL.includes(d.view)) return i - 1;
    return Math.min(Math.max(0, d.lead), d.refs.length - 1);
  }

  /** Each model's plate is in its owner's colour: the second is the person's own in the view that shows them twice. */
  private paintMounts(): void {
    const { you, refs } = this.colors;
    this.rigs.forEach((r, i) => {
      const mine = i === 0 || (i === 1 && this.layout?.twin);
      (r.mount.material as THREE.MeshStandardMaterial).color.set(mine ? you : (refs[this.refOf(i)] ?? refs[0]));
    });
    this.ghost.uniforms.tint.value.set(refs[this.refOf(1)] ?? refs[0]);
  }

  frame(): Frame | null {
    return this.layout;
  }

  draw(guides: Guides): void {
    if (this.layout && this.data) this.layout.draw(guides, this.data.unit);
  }

  /** How far back the foreskin should be shown. Inside the canal it is always drawn back: that is what happens. */
  private foreGoal(): number {
    const d = this.data!;
    return d.view === 'inside' ? 1 : d.fore;
  }

  private size(length: number, girth: number, firmness: Firmness, slice: Slice, cut: boolean, fore = this.shown.fore): Size {
    const sac = sacSize(length, girth, firmness);
    return {
      length,
      girth,
      reach: reach(girth, firmness),
      over: overhang(length, girth, firmness, cut, fore),
      half: slice.half,
      below: slice.below,
      above: slice.above,
      sacH: sac.height,
      sacD: sac.halfDepth,
    };
  }

  /** Recompute everything that depends on sizes, view or units. */
  private arrange(): void {
    const d = this.data;
    if (!d) return;
    const s = this.shown;
    const rising = d.view === 'rise';

    if (rising) {
      // One model, seen from the side, changing between the two sets of numbers.
      this.rise = riseLayout(
        this.size(d.rise.soft.length, d.rise.soft.girth, 'flaccid', this.slices[0], d.cut, d.fore),
        this.size(d.rise.hard.length, d.rise.hard.girth, 'erect', this.slices[0], d.cut, d.fore),
      );
      this.layout = this.rise.frame;
      this.applyRise();
    } else {
      this.rise = null;
      // One view shows the person's own model twice.
      const twin = d.view === 'own';
      this.rigs[0].body.setShape(s.ul, s.ug, d.firmness, d.cut, d.shape.taper, undefined, s.fore);
      this.rigs[0].sac.setShape(s.ug, slackOf(d.firmness), sacScale(s.ul, s.ug, d.firmness));
      this.slices[0].setShape(s.ug, d.firmness);
      s.refs.forEach((_, i) => {
        const mine = twin && i === 0;
        // The comparison this model is showing: its own, or in a view of a pair, the one chosen.
        const at = this.refOf(i + 1);
        const r = s.refs[at];
        const rig = this.rigs[i + 1];
        rig.body.setShape(mine ? s.ul : r.l, mine ? s.ug : r.g, d.firmness, mine ? d.cut : d.refs[at].cut, mine ? d.shape.taper : 0, undefined, s.fore);
        rig.sac.setShape(mine ? s.ug : r.g, slackOf(d.firmness), sacScale(mine ? s.ul : r.l, mine ? s.ug : r.g, d.firmness));
        this.slices[i + 1].setShape(r.g, d.firmness);
      });
      this.layout = computeLayout(
        d.view,
        [
          this.size(s.ul, s.ug, d.firmness, this.slices[0], d.cut),
          ...s.refs.map((_, i) => {
            const at = this.refOf(i + 1);
            return this.size(s.refs[at].l, s.refs[at].g, d.firmness, this.slices[i + 1], d.refs[at].cut);
          }),
        ],
        // A soft penis hangs; stretched, it is being held out straight.
        d.firmness === 'flaccid',
        d.angle,
        d.depth,
        WHO[1 + this.refOf(1)],
      );
    }
    const layout = this.layout;
    // Each model in its own skin tone: the person's own, and in the view that shows it twice, the second too.
    this.rigs.forEach((r, i) => {
      const tone = i === 0 || (layout.twin && i === 1) ? d.tone : (d.refs[this.refOf(i)]?.tone ?? d.tone);
      if (tone === r.tone) return;
      r.tone = tone;
      r.body.setTone(tone);
      r.sac.setTone(tone);
      this.slices[i].setTone(tone);
      (r.cap.material as THREE.MeshStandardMaterial).color.set(tone).multiplyScalar(0.86);
    });
    // Some views show every comparison, some one of them, some none.
    this.live = this.rigs.slice(0, rising ? 1 : layout.poses.length);

    const cut = layout.slices !== null;
    this.paintMounts();
    this.rigs.forEach((r, i) => {
      const where = layout.turn?.[i] ?? null;
      r.turned = where !== null;
      if (where) {
        r.goalAt.copy(where.at);
        r.goalTurn.copy(where.q);
      } else {
        r.goalAt.set(0, 0, 0);
        r.goalTurn.identity();
      }
      const pose = rising ? this.rise!.pose(this.riseT) : layout.poses[i];
      if (!pose) {
        // Not part of this view.
        r.body.mesh.visible = r.sac.mesh.visible = r.canal.group.visible = r.cap.visible = r.mount.visible = r.post.visible = false;
        r.fresh = true;
        return;
      }
      r.goalBase.copy(pose.base);
      basis.makeBasis(pose.under, pose.dir, tmp.crossVectors(pose.under, pose.dir));
      r.goalQuat.setFromRotationMatrix(basis);
      r.front = pose.front ?? null;
      const ghosted = layout.ghost && i === 1;
      // Two of the views show the person's own model alone.
      const on = !cut && !((rising || layout.inside) && i >= 1);
      r.body.mesh.visible = on;
      // Inside the canal there is no room to show the scrotum hanging: it would sit in the wall.
      r.sac.mesh.visible = on && !layout.inside;
      r.canal.group.visible = on && !!layout.inside;
      r.cap.visible = on && !!layout.profile;
      if (layout.inside && i === 0) {
        r.canal.setShape(layout.inside.gap, {
          reach: reach(s.ug, d.firmness),
          shaft: s.ug / (2 * Math.PI),
          inside: Math.min(s.ul, layout.inside.depth),
          depth: layout.inside.depth,
          cervix: layout.inside.cervix,
        });
      }
      r.body.mesh.material = ghosted ? this.ghost : this.skins;
      r.sac.mesh.material = ghosted ? this.ghost : this.sacSkin;
      r.body.mesh.castShadow = r.sac.mesh.castShadow = !ghosted;
      r.body.mesh.renderOrder = r.sac.mesh.renderOrder = ghosted ? 2 : 0;
      r.mount.visible = on;
      // Only one post is needed when the two stand in the same place.
      r.post.visible = on && !ghosted;
      const rad = reach(r.body.girth, d.firmness) * 1.22 + 0.55 + (ghosted ? 0.5 : 0);
      r.mount.scale.set(rad, ghosted ? MOUNT * 0.6 : MOUNT, rad);
      // One that has just come into view starts in its place: it does not fly in from wherever it was last.
      if (r.fresh && !this.first) {
        r.fresh = false;
        this.settleOne(r);
      }
      r.fresh = false;
    });
    this.slices.forEach((sl, i) => {
      const at = layout.slices?.[i];
      sl.group.visible = !!at;
      if (at) sl.group.position.copy(at);
    });
    this.rail.visible = layout.rail !== undefined && !cut;
    if (layout.rail !== undefined) this.rail.position.set(0, layout.rail, 0);
    this.revision++;

    if (this.first) this.settle();
    this.first = false;
  }

  /** Size and point the one model for the current stage of the flaccid-to-erect view. */
  private applyRise(): void {
    const d = this.data;
    const rise = this.rise;
    if (!d || !rise) return;
    const t = this.riseT;
    const r = this.rigs[0];
    const girth = lerp(d.rise.soft.girth, d.rise.hard.girth, t);
    r.body.setShape(lerp(d.rise.soft.length, d.rise.hard.length, t), girth, t > 0.5 ? 'erect' : 'flaccid', d.cut, d.shape.taper, t, d.fore);
    // It draws up as the erection comes. It is the same man throughout, so its size holds steady between the two ends.
    const size = lerp(sacScale(d.rise.soft.length, d.rise.soft.girth, 'flaccid'), sacScale(d.rise.hard.length, d.rise.hard.girth, 'erect'), t);
    r.sac.setShape(girth, 1 - t, size);
    const pose = rise.pose(t);
    // It follows the control directly; the chain behind it supplies the lag.
    r.goalBase.copy(pose.base);
    basis.makeBasis(pose.under, pose.dir, tmp.crossVectors(pose.under, pose.dir));
    r.goalQuat.setFromRotationMatrix(basis);
    r.base.copy(r.goalBase);
    r.quat.copy(r.goalQuat);
  }

  /** Jump to the goal with nothing in motion. */
  private settle(): void {
    for (const r of this.live) this.settleOne(r);
  }

  private settleOne(r: Rig): void {
    r.base.copy(r.goalBase);
    r.quat.copy(r.goalQuat);
    r.group.position.copy(r.goalAt);
    r.group.quaternion.copy(r.goalTurn);
    r.stand = this.layout?.stand ?? 0;
    this.place(r);
    r.body.chain.snap();
    r.sac.rest();
  }

  private place(r: Rig): void {
    const d = this.data!;
    const dir = tmpDir.set(0, 1, 0).applyQuaternion(r.quat);
    const under = tmpUnder.set(1, 0, 0).applyQuaternion(r.quat);
    const radius = r.body.girth / (2 * Math.PI);

    r.canal.group.position.copy(r.base);
    r.canal.group.quaternion.copy(r.quat);

    // The user's own curve; the reference is straight. A soft one also droops, in the view that shows it change.
    // Inside the canal it is drawn straight: it is the canal that takes the shape of what is in it.
    // So are the two in the view from the person's own eyes, so that their lengths can be read off.
    bend.set(0, 0, 0);
    if (r === this.rigs[0] && !this.layout?.inside && !this.layout?.twin) {
      const share = this.rise ? this.riseT : 1;
      bend.addScaledVector(under, -d.shape.curve * RAD * share);
      bend.addScaledVector(tmp.crossVectors(under, dir), d.shape.side * RAD * share);
      if (this.rise) bend.addScaledVector(under, this.rise.droop(this.riseT));
    }
    r.body.setFrame(r.base, dir, under, bend.lengthSq() > 1e-8 ? bend : undefined);

    if (this.rise || this.layout?.profile) {
      // A body seen in profile. The plate is the front of it above the root, so the space under the root is
      // open, and that is where the scrotum hangs: under an erection, and behind a penis that hangs down in
      // front of it. As the shaft lifts, the scrotum is left where it was and comes into view beneath it.
      const hanging = Math.min(1, Math.max(0, (-dir.y - 0.1) / 0.8));
      // Under an erection it hangs from the very root, its back against the body.
      r.sac.setAnchor(tmp.copy(r.base).add(tmp2.set(lerp(r.sac.behind + 0.15, -1.15 * r.sac.halfDepth, hanging), -0.6 * radius, 0)));
      r.mount.position.copy(r.base).add(tmp2.set(-r.mount.scale.y / 2, r.mount.scale.x - 1.15 * radius, 0));
      r.mount.quaternion.copy(SIDEWAYS);
      r.post.scale.setScalar(0.0001);
      if (this.rise) return;
      // With the plate out of the way, the open end of the shaft would show from above: close it.
      const end = 1.05 * radius * (1 - 0.14 * d.shape.taper);
      r.cap.scale.set(end, end, 1);
      r.cap.position.copy(r.base).addScaledVector(dir, 0.03);
      r.cap.quaternion.setFromUnitVectors(Z, dir);
      r.post.scale.setScalar(0.0001);
      return;
    }
    // The scrotum hangs from the underside at the very base. Standing or hanging, its neck ends a hair inside
    // the end of the shaft. Lying down, the base is fixed to a plate, so it sits as near that as its own depth allows.
    const upright = Math.min(1, Math.max(0, (Math.abs(dir.y) - 0.5) / 0.4));
    const along = lerp(r.sac.behind + 0.15, 0.2 * r.sac.halfDepth, upright * upright * (3 - 2 * upright));
    // A penis that hangs down lies in front of the scrotum, which then hangs from further back.
    const hangs = Math.min(1, Math.max(0, (-dir.y - 0.5) / 0.4));
    const out = lerp(0.6 * radius, radius + 0.25 * r.sac.halfDepth, hangs * hangs * (3 - 2 * hangs));
    r.sac.setAnchor(tmp.copy(r.base).addScaledVector(under, out).addScaledVector(dir, along));

    // The disc sits at the far end of the post; with no post it is the plate the base is fixed to.
    // A ghosted model's disc sits just under the solid one's, so the two never fight for the same surface.
    const sunk = r.body.mesh.material === this.ghost ? 0.14 : 0;
    r.mount.position.copy(r.base).addScaledVector(dir, -r.stand - r.mount.scale.y / 2 - sunk);
    r.mount.quaternion.copy(r.quat);
    const lifted = r.stand > 0.05;
    r.post.scale.set(0.55 * radius, Math.max(r.stand, 0.01), 0.55 * radius);
    r.post.position.copy(r.base).addScaledVector(dir, -r.stand / 2);
    r.post.quaternion.copy(r.quat);
    if (!lifted) r.post.scale.setScalar(0.0001);
  }

  update(dt: number, still: boolean): boolean {
    const d = this.data;
    if (!d || !this.layout) return false;
    let busy = false;

    // Sizes glide to their new values.
    if (!this.rise) {
      const s = this.shown;
      const k = still ? 1 : 1 - Math.exp(-dt * 14);
      const glide = (cur: number, to: number) => (Math.abs(to - cur) < 0.004 ? to : cur + (to - cur) * k);
      const next = { ul: glide(s.ul, d.user.length), ug: glide(s.ug, d.user.girth), fore: glide(s.fore, this.foreGoal()) };
      let moved = next.ul !== s.ul || next.ug !== s.ug || next.fore !== s.fore;
      Object.assign(s, next);
      s.refs.forEach((r, i) => {
        const l = glide(r.l, d.refs[i].length);
        const g = glide(r.g, d.refs[i].girth);
        if (l !== r.l || g !== r.g) moved = true;
        r.l = l;
        r.g = g;
      });
      if (moved) {
        this.arrange();
        busy = true;
      }
    }

    // Models travel to their places; the chains trail behind and settle.
    const kp = still ? 1 : 1 - Math.exp(-dt * 7);
    const stand = this.layout.stand;
    for (const r of this.live) {
      if (
        r.base.distanceToSquared(r.goalBase) > 1e-6 ||
        r.quat.angleTo(r.goalQuat) > 1e-3 ||
        Math.abs(r.stand - stand) > 1e-3 ||
        r.group.position.distanceToSquared(r.goalAt) > 1e-6 ||
        r.group.quaternion.angleTo(r.goalTurn) > 1e-3
      ) {
        r.base.lerp(r.goalBase, kp);
        r.quat.slerp(r.goalQuat, kp);
        r.stand += (stand - r.stand) * kp;
        r.group.position.lerp(r.goalAt, kp);
        r.group.quaternion.slerp(r.goalTurn, kp);
        busy = true;
      } else {
        r.base.copy(r.goalBase);
        r.quat.copy(r.goalQuat);
        r.stand = stand;
        r.group.position.copy(r.goalAt);
        r.group.quaternion.copy(r.goalTurn);
      }
      this.place(r);
      if (still && r.body.chain.grabIndex < 0) r.body.chain.snap();
      if (still && !r.sac.held) r.sac.rest();
    }

    const chains = this.live.map((r) => r.body.chain);
    this.acc += dt;
    while (this.acc >= SUB_DT) {
      substep(chains, this.layout.collide);
      if (!still) for (const r of this.live) r.sac.step(SUB_DT);
      this.acc -= SUB_DT;
    }
    if (!this.layout.slices) {
      for (const r of this.live) {
        if (!r.body.mesh.visible) continue;
        r.body.deform();
        // Its front faces whichever of "along the shaft" and "the underside" is level with the ground,
        // unless the pose says which way the body faces.
        const dir = tmpDir.set(0, 1, 0).applyQuaternion(r.quat);
        const under = tmpUnder.set(1, 0, 0).applyQuaternion(r.quat);
        const forward = r.front ?? tmp.copy(under).add(dir).setY(0);
        // The root it shares with the shaft is shaped to where the shaft is. A plate stands at the base
        // unless the model is lifted on a post; seen in profile the plate is only above the root, and
        // the scrotum hangs behind it.
        const profile = !!this.rise || !!this.layout.profile;
        const back = profile ? 0.05 : lerp(0.05, 9, Math.min(1, r.stand / 0.5));
        const erect = this.rise ? this.riseT : d.firmness === 'erect' ? 1 : 0;
        r.sac.pose(forward, r.base, dir, under, back, !profile, erect);
        // Pushed by the phone, it rests off to one side: then only its speed says whether it has settled.
        if (r.sac.held || (this.leaning ? r.sac.moving() : r.sac.unrest()) > 0.02) busy = true;
      }
      if (this.live.some((r) => r.body.mesh.visible && (this.leaning ? r.body.chain.moving() : r.body.chain.unrest()) > 0.004)) busy = true;
    }
    return busy;
  }

  /**
   * A push on every model, in cm/s² in the scene's own directions: the phone being tilted or
   * shaken. A soft penis and a scrotum take it freely; an erect one only gives a little.
   */
  sway(push: THREE.Vector3): void {
    // Cut faces do not swing, and nor does a model that is inside the canal.
    const fixed = !this.layout || !!this.layout.slices || !!this.layout.inside;
    this.leaning = !fixed && push.lengthSq() > 0;
    for (const r of this.rigs) {
      if (!this.leaning) {
        r.body.chain.push.set(0, 0, 0);
        r.sac.push.set(0, 0, 0);
        continue;
      }
      // A model that is shown turned as a whole lives in its own space: give it the push as it would feel it there.
      const felt = tmp2.copy(push).applyQuaternion(tmpQuat.copy(r.group.quaternion).invert());
      r.body.chain.push.copy(felt).multiplyScalar(0.4);
      r.sac.push.copy(felt).multiplyScalar(0.4);
    }
  }

  nudge(camera: THREE.Camera, strength: number): void {
    if (!this.layout || this.layout.slices || this.layout.inside) return;
    const right = tmp.set(1, 0, 0).applyQuaternion(camera.quaternion);
    this.live.forEach((r, i) => {
      const side = (i % 2 === 0 ? 1 : -1) * 38 * strength;
      r.body.chain.kick(r.body.tip, tmpDir.copy(right).multiplyScalar(side), r.body.length * 0.45);
      r.sac.kick(tmpDir.copy(right).multiplyScalar(-side * 0.6), SUB_DT);
    });
  }

  pick(raycaster: THREE.Raycaster, camera: THREE.Camera): Drag | null {
    // In the inside view a model cannot be pulled about: it would come through the wall around it.
    if (!this.layout || this.layout.slices || this.layout.inside) return null;
    // A model that is shown turned as a whole lives in its own space, where a touch would land somewhere else.
    const rigs = this.live.filter((r) => r.body.mesh.visible && !r.turned);
    const hits = raycaster.intersectObjects(
      rigs.flatMap((r) => [r.body.mesh, r.sac.mesh]),
      false,
    );
    // The see-through shell is drawn last but should not steal the touch from the solid model inside it.
    const hit = hits.find((h) => (h.object as THREE.Mesh).material !== this.ghost) ?? hits[0];
    if (!hit) return null;
    const point = hit.point.clone();
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(camera.getWorldDirection(new THREE.Vector3()), point);

    const swinging = rigs.find((r) => r.sac.mesh === hit.object);
    if (swinging) {
      const sac = swinging.sac;
      const offset = sac.bob.clone().sub(point);
      sac.held = true;
      sac.target.copy(sac.bob);
      return {
        move: (ray) => {
          const at = ray.intersectPlane(plane, tmp);
          if (at) sac.target.copy(at).add(offset);
        },
        end: (tap, cam) => {
          sac.held = false;
          if (!tap) return;
          const side = new THREE.Vector3(1, 0, 0).applyQuaternion(cam.quaternion);
          sac.kick(side.multiplyScalar(Math.random() < 0.5 ? -32 : 32), SUB_DT);
        },
      };
    }

    const rig = rigs.find((r) => r.body.mesh === hit.object)!;
    const chain = rig.body.chain;
    const index = chain.nearest(point);
    const node = new THREE.Vector3(chain.pos[index * 3], chain.pos[index * 3 + 1], chain.pos[index * 3 + 2]);
    const offset = node.clone().sub(point);
    chain.grabIndex = index;
    chain.grabTarget.copy(node);

    return {
      move: (ray) => {
        const at = ray.intersectPlane(plane, tmp);
        if (!at) return;
        const t = chain.grabTarget.copy(at).add(offset);
        t.y = Math.max(t.y, 0.4);
      },
      // Let go; a touch that never moved counts as a tap and knocks the model sideways.
      end: (tap, cam) => {
        const i = chain.grabIndex;
        chain.grabIndex = -1;
        if (!tap || i < 2) return;
        const at = new THREE.Vector3(chain.pos[i * 3], chain.pos[i * 3 + 1], chain.pos[i * 3 + 2]);
        const forward = cam.getWorldDirection(new THREE.Vector3());
        const through = at.sub(point);
        const lateral = through.clone().addScaledVector(forward, -through.dot(forward));
        if (lateral.lengthSq() < 0.04) {
          lateral.set(1, 0, 0).applyQuaternion(cam.quaternion).multiplyScalar(Math.random() < 0.5 ? -1 : 1);
        }
        lateral.normalize();
        const speed = rig.body.firmness === 'erect' ? 70 : 55;
        chain.kick(point, lateral.multiplyScalar(speed).addScaledVector(forward, speed * 0.35), rig.body.length * 0.4);
      },
    };
  }
}

const CAP = new THREE.CircleGeometry(1, 40);
const Z = new THREE.Vector3(0, 0, 1);
/** A disc turned to face along x: the plate a model is fixed to when seen from the side. */
const SIDEWAYS = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(1, 0, 0));
const basis = new THREE.Matrix4();
const tmp = new THREE.Vector3();
const tmp2 = new THREE.Vector3();
const tmpQuat = new THREE.Quaternion();
const tmpDir = new THREE.Vector3();
const tmpUnder = new THREE.Vector3();
const bend = new THREE.Vector3();
