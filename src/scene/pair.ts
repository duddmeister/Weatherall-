import * as THREE from 'three';
import { Body, overhang, reach } from './body';
import { Canal, shellMaterial } from './canal';
import { SUB_DT, substep } from './chain';
import type { Guides } from './guides';
import { computeLayout, MOUNT, riseLayout, type Layout, type Rise, type Size, type ViewId } from './layouts';
import { Sac, sacSize } from './sac';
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
  ref: { length: number; girth: number };
  /** Applies to the user's model only; the reference stays plain. */
  shape: PairShape;
  firmness: Firmness;
  /** Circumcised or not; applies to both models so the comparison is like for like. */
  cut: boolean;
  /** How far the foreskin is drawn back, 0 covering the head to 1 behind it. Both models, and only if they have one. */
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
}

const RAD = Math.PI / 180;
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Two bendable models, yours and the reference, in whichever comparison view is chosen. */
export class PairExhibit implements Exhibit {
  readonly root = new THREE.Group();
  revision = 0;
  viewKey = '';
  onChange: (() => void) | null = null;

  private readonly rigs: [Rig, Rig];
  private readonly slices: [Slice, Slice];
  private readonly skins: THREE.MeshPhysicalMaterial[];
  private readonly sacSkin: THREE.MeshPhysicalMaterial;
  /** What the canal of the inside view is drawn in: its wall, and a fainter second outline for the wall's thickness. */
  private readonly sleeves: [THREE.ShaderMaterial, THREE.ShaderMaterial];
  /** The bar the models hang from when they hang. */
  private readonly rail: THREE.Mesh;
  private readonly capPaint = new THREE.MeshStandardMaterial({ roughness: 0.6, side: THREE.DoubleSide });
  private data: PairData | null = null;
  private colors = { you: '#257de0', ref: '#f47230' };
  private layout: Layout | null = null;
  private rise: Rise | null = null;
  private riseT = 0;
  private readonly shown = { ul: 0, ug: 0, rl: 0, rg: 0, fore: 0 };
  private first = true;
  private acc = 0;

  constructor(private readonly kit: Kit) {
    // Shaft, then head: the head is smoother and catches more light.
    this.skins = [kit.skin(0.54, 0.06, 0.9), kit.skin(0.44, 0.14, 0.22)];
    // Looser, more wrinkled skin.
    this.sacSkin = kit.skin(0.6, 0.03, 1.5);
    this.sleeves = [shellMaterial(1, 2.2), shellMaterial(0.42, 1.5)];
    const rig = (mirror: boolean): Rig => {
      const body = new Body(this.skins, mirror);
      const sac = new Sac(this.sacSkin);
      const canal = new Canal(this.sleeves[0], this.sleeves[1]);
      const paint = new THREE.MeshStandardMaterial({ roughness: 0.5 });
      const mount = new THREE.Mesh(kit.disc, paint);
      const post = new THREE.Mesh(kit.disc, paint);
      mount.castShadow = post.castShadow = true;
      const cap = new THREE.Mesh(CAP, this.capPaint);
      cap.visible = false;
      const group = new THREE.Group();
      group.add(body.mesh, sac.mesh, mount, post, canal.group, cap);
      this.root.add(group);
      return {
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
      };
    };
    this.rigs = [rig(false), rig(true)];
    this.rigs[0].body.chain.floorY = this.rigs[1].body.chain.floorY = 0;
    this.slices = [new Slice(kit.bump), new Slice(kit.bump)];
    for (const s of this.slices) {
      s.group.visible = false;
      this.root.add(s.group);
    }
    this.rail = new THREE.Mesh(kit.disc, new THREE.MeshStandardMaterial({ color: 0x8a949c, roughness: 0.45, metalness: 0.2 }));
    this.rail.rotation.z = Math.PI / 2;
    this.rail.scale.set(0.2, 400, 0.2);
    this.rail.castShadow = true;
    this.rail.visible = false;
    this.root.add(this.rail);
  }

  set(data: PairData): void {
    const prev = this.data;
    this.data = data;
    if (!prev || prev.tone !== data.tone) {
      for (const r of this.rigs) {
        r.body.setTone(data.tone);
        r.sac.setTone(data.tone);
      }
      for (const s of this.slices) s.setTone(data.tone);
      this.capPaint.color.set(data.tone).multiplyScalar(0.86);
    }
    this.viewKey = data.view;
    if (this.first) {
      this.shown.ul = data.user.length;
      this.shown.ug = data.user.girth;
      this.shown.rl = data.ref.length;
      this.shown.rg = data.ref.girth;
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

  theme(colors: { you: string; ref: string; canal: string }): void {
    for (const m of this.sleeves) m.uniforms.tint.value.set(colors.canal);
    this.colors = colors;
    this.paintMounts();
  }

  /** Each model's plate is in its owner's colour: the second is the person's own in the view that shows them twice. */
  private paintMounts(): void {
    (this.rigs[0].mount.material as THREE.MeshStandardMaterial).color.set(this.colors.you);
    (this.rigs[1].mount.material as THREE.MeshStandardMaterial).color.set(this.layout?.twin ? this.colors.you : this.colors.ref);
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

  private size(length: number, girth: number, firmness: Firmness, slice: Slice, fore = this.shown.fore): Size {
    const sac = sacSize(girth);
    return {
      length,
      girth,
      reach: reach(girth, firmness),
      over: overhang(length, girth, firmness, this.data!.cut, fore),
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
        this.size(d.rise.soft.length, d.rise.soft.girth, 'flaccid', this.slices[0], d.fore),
        this.size(d.rise.hard.length, d.rise.hard.girth, 'erect', this.slices[0], d.fore),
      );
      this.layout = this.rise.frame;
      this.applyRise();
    } else {
      this.rise = null;
      // One view shows the person's own model twice.
      const twin = d.view === 'own';
      this.rigs[0].body.setShape(s.ul, s.ug, d.firmness, d.cut, d.shape.taper, undefined, s.fore);
      this.rigs[1].body.setShape(twin ? s.ul : s.rl, twin ? s.ug : s.rg, d.firmness, d.cut, twin ? d.shape.taper : 0, undefined, s.fore);
      this.rigs[0].sac.setShape(s.ug);
      this.rigs[1].sac.setShape(twin ? s.ug : s.rg);
      this.slices[0].setShape(s.ug, d.firmness);
      this.slices[1].setShape(s.rg, d.firmness);
      this.layout = computeLayout(
        d.view,
        this.size(s.ul, s.ug, d.firmness, this.slices[0]),
        this.size(s.rl, s.rg, d.firmness, this.slices[1]),
        // A soft penis hangs; stretched, it is being held out straight.
        d.firmness === 'flaccid',
        d.angle,
        d.depth,
      );
    }
    const layout = this.layout;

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
      r.goalBase.copy(pose.base);
      basis.makeBasis(pose.under, pose.dir, tmp.crossVectors(pose.under, pose.dir));
      r.goalQuat.setFromRotationMatrix(basis);
      r.front = pose.front ?? null;
      const ghosted = layout.ghost && i === 1;
      // Two of the views show the person's own model alone.
      const on = !cut && !((rising || layout.inside) && i === 1);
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
      r.body.mesh.material = ghosted ? this.kit.ghost : this.skins;
      r.sac.mesh.material = ghosted ? this.kit.ghost : this.sacSkin;
      r.body.mesh.castShadow = r.sac.mesh.castShadow = !ghosted;
      r.body.mesh.renderOrder = r.sac.mesh.renderOrder = ghosted ? 2 : 0;
      r.mount.visible = on;
      // Only one post is needed when the two stand in the same place.
      r.post.visible = on && !ghosted;
      const rad = reach(r.body.girth, d.firmness) * 1.22 + 0.55 + (ghosted ? 0.5 : 0);
      r.mount.scale.set(rad, ghosted ? MOUNT * 0.6 : MOUNT, rad);
    });
    this.slices.forEach((sl, i) => {
      sl.group.visible = cut;
      if (layout.slices) sl.group.position.copy(layout.slices[i]);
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
    r.sac.setShape(girth);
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
    for (const r of this.rigs) {
      r.base.copy(r.goalBase);
      r.quat.copy(r.goalQuat);
      r.group.position.copy(r.goalAt);
      r.group.quaternion.copy(r.goalTurn);
      r.stand = this.layout?.stand ?? 0;
      this.place(r);
      r.body.chain.snap();
      r.sac.rest();
    }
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

    if (this.rise) {
      // The body it belongs to is not turning, only the shaft: the scrotum and the plate stay put.
      r.sac.setAnchor(tmp.copy(r.base).add(tmp2.set(0.75 * r.sac.halfDepth, -0.6 * radius, 0)));
      r.mount.position.copy(r.base).add(tmp2.set(-r.mount.scale.y / 2, 0, 0));
      r.mount.quaternion.copy(SIDEWAYS);
      r.post.scale.setScalar(0.0001);
      return;
    }
    if (this.layout?.profile) {
      // A body seen in profile. The plate is the front of it above the root, so the space under the root is
      // open, and that is where the scrotum hangs: under an erection, and behind a penis that hangs down.
      const hanging = Math.min(1, Math.max(0, (-dir.y - 0.5) / 0.44));
      r.sac.setAnchor(tmp.copy(r.base).add(tmp2.set(lerp(0.75, -1.15, hanging) * r.sac.halfDepth, -0.6 * radius, 0)));
      r.mount.position.copy(r.base).add(tmp2.set(-r.mount.scale.y / 2, r.mount.scale.x - 1.15 * radius, 0));
      r.mount.quaternion.copy(SIDEWAYS);
      // With the plate out of the way, the open end of the shaft would show from above: close it.
      const end = 1.05 * radius * (1 - 0.14 * d.shape.taper);
      r.cap.scale.set(end, end, 1);
      r.cap.position.copy(r.base).addScaledVector(dir, 0.03);
      r.cap.quaternion.setFromUnitVectors(Z, dir);
      r.post.scale.setScalar(0.0001);
      return;
    }
    // The scrotum hangs from the underside, a little way along from the base.
    r.sac.setAnchor(tmp.copy(r.base).addScaledVector(under, 0.6 * radius).addScaledVector(dir, 0.55 * r.sac.halfDepth));

    // The disc sits at the far end of the post; with no post it is the plate the base is fixed to.
    // A ghosted model's disc sits just under the solid one's, so the two never fight for the same surface.
    const sunk = r.body.mesh.material === this.kit.ghost ? 0.14 : 0;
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
      const next = {
        ul: glide(s.ul, d.user.length),
        ug: glide(s.ug, d.user.girth),
        rl: glide(s.rl, d.ref.length),
        rg: glide(s.rg, d.ref.girth),
        fore: glide(s.fore, this.foreGoal()),
      };
      if (next.ul !== s.ul || next.ug !== s.ug || next.rl !== s.rl || next.rg !== s.rg || next.fore !== s.fore) {
        Object.assign(s, next);
        this.arrange();
        busy = true;
      }
    }

    // Models travel to their places; the chains trail behind and settle.
    const kp = still ? 1 : 1 - Math.exp(-dt * 7);
    const stand = this.layout.stand;
    for (const r of this.rigs) {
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

    const chains = [this.rigs[0].body.chain, this.rigs[1].body.chain];
    this.acc += dt;
    while (this.acc >= SUB_DT) {
      substep(chains, this.layout.collide);
      if (!still) for (const r of this.rigs) r.sac.step(SUB_DT);
      this.acc -= SUB_DT;
    }
    if (!this.layout.slices) {
      for (const r of this.rigs) {
        if (!r.body.mesh.visible) continue;
        r.body.deform();
        // Its front faces whichever of "along the shaft" and "the underside" is level with the ground,
        // unless the pose says which way the body faces.
        const dir = tmpDir.set(0, 1, 0).applyQuaternion(r.quat);
        const forward = r.front ?? tmp.set(1, 0, 0).applyQuaternion(r.quat).add(dir).setY(0);
        r.sac.place(forward);
        if (r.sac.held || r.sac.unrest() > 0.02) busy = true;
      }
      if (chains[0].unrest() > 0.004 || (this.rigs[1].body.mesh.visible && chains[1].unrest() > 0.004)) busy = true;
    }
    return busy;
  }

  nudge(camera: THREE.Camera, strength: number): void {
    if (!this.layout || this.layout.slices || this.layout.inside) return;
    const right = tmp.set(1, 0, 0).applyQuaternion(camera.quaternion);
    this.rigs.forEach((r, i) => {
      const side = (i === 0 ? 1 : -1) * 38 * strength;
      r.body.chain.kick(r.body.tip, tmpDir.copy(right).multiplyScalar(side), r.body.length * 0.45);
      r.sac.kick(tmpDir.copy(right).multiplyScalar(-side * 0.6), SUB_DT);
    });
  }

  pick(raycaster: THREE.Raycaster, camera: THREE.Camera): Drag | null {
    // In the inside view a model cannot be pulled about: it would come through the wall around it.
    if (!this.layout || this.layout.slices || this.layout.inside) return null;
    // A model that is shown turned as a whole lives in its own space, where a touch would land somewhere else.
    const rigs = this.rigs.filter((r) => r.body.mesh.visible && !r.turned);
    const hits = raycaster.intersectObjects(
      rigs.flatMap((r) => [r.body.mesh, r.sac.mesh]),
      false,
    );
    // The see-through shell is drawn last but should not steal the touch from the solid model inside it.
    const hit = hits.find((h) => (h.object as THREE.Mesh).material !== this.kit.ghost) ?? hits[0];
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
const tmpDir = new THREE.Vector3();
const tmpUnder = new THREE.Vector3();
const bend = new THREE.Vector3();
