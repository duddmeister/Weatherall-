import * as THREE from 'three';
import { Body, reach } from './body';
import { SUB_DT, substep } from './chain';
import type { Guides } from './guides';
import { computeLayout, MOUNT, type Layout, type Size, type ViewId } from './layouts';
import { Slice } from './slice';
import type { Drag, Exhibit, Frame, Kit } from './stage';
import type { Firmness } from '../data/studies';
import type { Unit } from '../lib/units';

export interface PairData {
  user: { length: number; girth: number };
  ref: { length: number; girth: number };
  firmness: Firmness;
  unit: Unit;
  view: ViewId;
  tone: string;
}

interface Rig {
  body: Body;
  mount: THREE.Mesh;
  base: THREE.Vector3;
  quat: THREE.Quaternion;
  goalBase: THREE.Vector3;
  goalQuat: THREE.Quaternion;
}

/** Two bendable models, yours and the reference, in whichever comparison view is chosen. */
export class PairExhibit implements Exhibit {
  readonly root = new THREE.Group();
  revision = 0;
  viewKey = '';
  onChange: (() => void) | null = null;

  private readonly rigs: [Rig, Rig];
  private readonly slices: [Slice, Slice];
  private readonly skins: THREE.MeshPhysicalMaterial[];
  private data: PairData | null = null;
  private layout: Layout | null = null;
  private readonly shown = { ul: 0, ug: 0, rl: 0, rg: 0 };
  private first = true;
  private acc = 0;

  constructor(private readonly kit: Kit) {
    // Shaft, then head: the head is smoother and catches more light.
    this.skins = [kit.skin(0.52, 0.08, 0.7), kit.skin(0.38, 0.26, 0.16)];
    const rig = (): Rig => {
      const body = new Body(this.skins);
      const mount = new THREE.Mesh(kit.disc, new THREE.MeshStandardMaterial({ roughness: 0.5 }));
      mount.castShadow = true;
      this.root.add(body.mesh, mount);
      return {
        body,
        mount,
        base: new THREE.Vector3(),
        quat: new THREE.Quaternion(),
        goalBase: new THREE.Vector3(),
        goalQuat: new THREE.Quaternion(),
      };
    };
    this.rigs = [rig(), rig()];
    this.rigs[0].body.chain.floorY = this.rigs[1].body.chain.floorY = 0;
    this.slices = [new Slice(kit.bump), new Slice(kit.bump)];
    for (const s of this.slices) {
      s.group.visible = false;
      this.root.add(s.group);
    }
  }

  set(data: PairData): void {
    const prev = this.data;
    this.data = data;
    if (!prev || prev.tone !== data.tone) {
      for (const r of this.rigs) r.body.setTone(data.tone);
      for (const s of this.slices) s.setTone(data.tone);
    }
    this.viewKey = data.view;
    if (this.first) {
      this.shown.ul = data.user.length;
      this.shown.ug = data.user.girth;
      this.shown.rl = data.ref.length;
      this.shown.rg = data.ref.girth;
    }
    this.arrange();
    this.onChange?.();
  }

  theme(colors: { you: string; ref: string }): void {
    (this.rigs[0].mount.material as THREE.MeshStandardMaterial).color.set(colors.you);
    (this.rigs[1].mount.material as THREE.MeshStandardMaterial).color.set(colors.ref);
  }

  frame(): Frame | null {
    return this.layout;
  }

  draw(guides: Guides): void {
    if (this.layout && this.data) this.layout.draw(guides, this.data.unit);
  }

  /** Recompute everything that depends on sizes, view or units. */
  private arrange(): void {
    const d = this.data;
    if (!d) return;
    const s = this.shown;
    this.rigs[0].body.setShape(s.ul, s.ug, d.firmness);
    this.rigs[1].body.setShape(s.rl, s.rg, d.firmness);
    this.slices[0].setShape(s.ug, d.firmness);
    this.slices[1].setShape(s.rg, d.firmness);
    const size = (length: number, girth: number, slice: Slice): Size => ({
      length,
      girth,
      reach: reach(girth, d.firmness),
      half: slice.half,
      below: slice.below,
      above: slice.above,
    });
    const layout = (this.layout = computeLayout(
      d.view,
      size(s.ul, s.ug, this.slices[0]),
      size(s.rl, s.rg, this.slices[1]),
    ));

    const cut = layout.slices !== null;
    this.rigs.forEach((r, i) => {
      const pose = layout.poses[i];
      r.goalBase.copy(pose.base);
      basis.makeBasis(pose.under, pose.dir, tmp.crossVectors(pose.under, pose.dir));
      r.goalQuat.setFromRotationMatrix(basis);
      const ghosted = layout.ghost && i === 1;
      r.body.mesh.visible = !cut;
      r.body.mesh.material = ghosted ? this.kit.ghost : this.skins;
      r.body.mesh.castShadow = !ghosted;
      r.body.mesh.renderOrder = ghosted ? 2 : 0;
      r.mount.visible = !cut;
      const rad = reach(r.body.girth, d.firmness) * 1.22 + 0.55 + (ghosted ? 0.5 : 0);
      r.mount.scale.set(rad, ghosted ? MOUNT * 0.6 : MOUNT, rad);
    });
    this.slices.forEach((sl, i) => {
      sl.group.visible = cut;
      if (layout.slices) sl.group.position.copy(layout.slices[i]);
    });
    this.revision++;

    if (this.first) this.settle();
    this.first = false;
  }

  /** Jump to the goal with nothing in motion. */
  private settle(): void {
    for (const r of this.rigs) {
      r.base.copy(r.goalBase);
      r.quat.copy(r.goalQuat);
      this.place(r);
      r.body.chain.snap();
    }
  }

  private place(r: Rig): void {
    const dir = tmpDir.set(0, 1, 0).applyQuaternion(r.quat);
    const under = tmpUnder.set(1, 0, 0).applyQuaternion(r.quat);
    r.body.setFrame(r.base, dir, under);
    // A ghosted model's disc sits just under the solid one's, so the two never fight for the same surface.
    const sunk = r.body.mesh.material === this.kit.ghost ? 0.14 : 0;
    r.mount.position.copy(r.base).addScaledVector(dir, -r.mount.scale.y / 2 - sunk);
    r.mount.quaternion.copy(r.quat);
  }

  update(dt: number, still: boolean): boolean {
    const d = this.data;
    if (!d || !this.layout) return false;
    let busy = false;

    // Sizes glide to their new values.
    const s = this.shown;
    const k = still ? 1 : 1 - Math.exp(-dt * 14);
    const glide = (cur: number, to: number) => (Math.abs(to - cur) < 0.004 ? to : cur + (to - cur) * k);
    const next = {
      ul: glide(s.ul, d.user.length),
      ug: glide(s.ug, d.user.girth),
      rl: glide(s.rl, d.ref.length),
      rg: glide(s.rg, d.ref.girth),
    };
    if (next.ul !== s.ul || next.ug !== s.ug || next.rl !== s.rl || next.rg !== s.rg) {
      Object.assign(s, next);
      this.arrange();
      busy = true;
    }

    // Models travel to their places; the chains trail behind and settle.
    const kp = still ? 1 : 1 - Math.exp(-dt * 7);
    for (const r of this.rigs) {
      if (r.base.distanceToSquared(r.goalBase) > 1e-6 || r.quat.angleTo(r.goalQuat) > 1e-3) {
        r.base.lerp(r.goalBase, kp);
        r.quat.slerp(r.goalQuat, kp);
        busy = true;
      } else {
        r.base.copy(r.goalBase);
        r.quat.copy(r.goalQuat);
      }
      this.place(r);
      if (still && r.body.chain.grabIndex < 0) r.body.chain.snap();
    }

    const chains = [this.rigs[0].body.chain, this.rigs[1].body.chain];
    this.acc += dt;
    while (this.acc >= SUB_DT) {
      substep(chains, this.layout.collide);
      this.acc -= SUB_DT;
    }
    if (!this.layout.slices) {
      for (const r of this.rigs) r.body.deform();
      if (chains[0].unrest() > 0.004 || chains[1].unrest() > 0.004) busy = true;
    }
    return busy;
  }

  nudge(camera: THREE.Camera, strength: number): void {
    if (!this.layout || this.layout.slices) return;
    const right = tmp.set(1, 0, 0).applyQuaternion(camera.quaternion);
    this.rigs.forEach((r, i) => {
      const side = (i === 0 ? 1 : -1) * 38 * strength;
      r.body.chain.kick(r.body.tip, tmpDir.copy(right).multiplyScalar(side), r.body.length * 0.45);
    });
  }

  pick(raycaster: THREE.Raycaster, camera: THREE.Camera): Drag | null {
    if (!this.layout || this.layout.slices) return null;
    const bodies = this.rigs.filter((r) => r.body.mesh.visible);
    const hits = raycaster.intersectObjects(
      bodies.map((r) => r.body.mesh),
      false,
    );
    // The see-through shell is drawn last but should not steal the touch from the solid model inside it.
    const hit = hits.find((h) => (h.object as THREE.Mesh).material !== this.kit.ghost) ?? hits[0];
    if (!hit) return null;
    const rig = bodies.find((r) => r.body.mesh === hit.object)!;
    const chain = rig.body.chain;
    const index = chain.nearest(hit.point);
    const node = new THREE.Vector3(chain.pos[index * 3], chain.pos[index * 3 + 1], chain.pos[index * 3 + 2]);
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(
      camera.getWorldDirection(new THREE.Vector3()),
      hit.point,
    );
    const point = hit.point.clone();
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

const basis = new THREE.Matrix4();
const tmp = new THREE.Vector3();
const tmpDir = new THREE.Vector3();
const tmpUnder = new THREE.Vector3();
