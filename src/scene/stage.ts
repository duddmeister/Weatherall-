import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { Body, reach } from './body';
import { SUB_DT, substep } from './chain';
import { Guides } from './guides';
import { computeLayout, MOUNT, type Layout, type Size, type ViewId } from './layouts';
import { makeSkinBump } from './skin';
import { Slice } from './slice';
import type { Firmness } from '../data/studies';
import type { Unit } from '../lib/units';

export interface StageData {
  user: { length: number; girth: number };
  ref: { length: number; girth: number };
  firmness: Firmness;
  unit: Unit;
  view: ViewId;
  tone: string;
  guides: boolean;
}

/** How far back the camera sits. With no perspective this only has to clear the scene. */
const DISTANCE = 160;
const PAD = { top: 56, bottom: 76, side: 14 };

interface Rig {
  body: Body;
  mount: THREE.Mesh;
  base: THREE.Vector3;
  quat: THREE.Quaternion;
  goalBase: THREE.Vector3;
  goalQuat: THREE.Quaternion;
}

interface Grab {
  rig: Rig;
  plane: THREE.Plane;
  offset: THREE.Vector3;
  hit: THREE.Vector3;
  startX: number;
  startY: number;
  startT: number;
  moved: boolean;
}

/** The 3D view: two models, their marks, a camera you can orbit, and touch. */
export class Stage {
  /** Called once, the first time someone touches the scene. */
  onTouch: (() => void) | null = null;

  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  // No perspective: a model nearer the viewer must not look bigger than one further away.
  private readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 600);
  private readonly rigs: [Rig, Rig];
  private readonly slices: [Slice, Slice];
  private readonly guides: Guides;
  private readonly skins: THREE.MeshPhysicalMaterial[];
  private readonly ghost: THREE.ShaderMaterial;
  private readonly raycaster = new THREE.Raycaster();

  private data: StageData | null = null;
  private layout: Layout | null = null;
  private readonly shown = { ul: 0, ug: 0, rl: 0, rg: 0 };
  private width = 1;
  private height = 1;

  /** `span` is the height of the scene the view shows, in cm. */
  private readonly cam = { az: 0.3, pol: 1.42, span: 20, target: new THREE.Vector3(0, 7, 0) };
  private readonly goal = { az: 0.3, pol: 1.42, span: 20, target: new THREE.Vector3(0, 7, 0) };
  private readonly orbit = { az: 0, pol: 0, zoom: 1 };

  private readonly pointers = new Map<number, { x: number; y: number }>();
  private grab: Grab | null = null;
  private drag: { x: number; y: number } | null = null;
  private pinch: { dist: number; zoom: number } | null = null;

  private running = false;
  private last = 0;
  private acc = 0;
  private idle = 0;
  private first = true;
  private touched = false;
  private readonly still = matchMedia('(prefers-reduced-motion: reduce)');

  constructor(
    private readonly canvas: HTMLCanvasElement,
    labelHost: HTMLElement,
  ) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.05;

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.5;
    pmrem.dispose();

    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x9a8f88, 0.6));
    const key = new THREE.DirectionalLight(0xfff3e6, 2.3);
    key.position.set(-9, 24, 16);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    const sc = key.shadow.camera;
    sc.left = sc.bottom = -24;
    sc.right = sc.top = 24;
    sc.near = 1;
    sc.far = 80;
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = 0.06;
    key.shadow.radius = 6;
    this.scene.add(key);
    const rim = new THREE.DirectionalLight(0xcfe2ff, 1.2);
    rim.position.set(12, 9, -16);
    this.scene.add(rim);

    const floor = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.ShadowMaterial({ opacity: 0.2 }));
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.scene.add(floor);

    const bump = makeSkinBump();
    const skin = (roughness: number, clearcoat: number, bumpScale: number) =>
      new THREE.MeshPhysicalMaterial({
        vertexColors: true,
        roughness,
        metalness: 0,
        sheen: 0.5,
        sheenRoughness: 0.55,
        sheenColor: new THREE.Color(0.55, 0.2, 0.16),
        clearcoat,
        clearcoatRoughness: 0.55,
        bumpMap: bump,
        bumpScale,
      });
    // Shaft, then head: the head is smoother and catches more light.
    this.skins = [skin(0.52, 0.08, 0.7), skin(0.38, 0.26, 0.16)];
    // The overlay's reference: a shell that is nearly clear face-on and solid at its edge,
    // drawn over everything so its outline shows whether it is inside or outside the other model.
    this.ghost = new THREE.ShaderMaterial({
      uniforms: { tint: { value: new THREE.Color() } },
      vertexShader: /* glsl */ `
        varying vec3 vNormal;
        void main() {
          vNormal = normalize(normalMatrix * normal);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 tint;
        varying vec3 vNormal;
        void main() {
          float edge = pow(1.0 - abs(normalize(vNormal).z), 1.8);
          gl_FragColor = vec4(tint, mix(0.14, 0.96, edge));
          #include <colorspace_fragment>
        }`,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    });

    const disc = new THREE.CylinderGeometry(1, 1, 1, 64);
    const rig = (): Rig => {
      const body = new Body(this.skins);
      const mount = new THREE.Mesh(disc, new THREE.MeshStandardMaterial({ roughness: 0.5 }));
      mount.castShadow = true;
      this.scene.add(body.mesh, mount);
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

    this.slices = [new Slice(bump), new Slice(bump)];
    for (const s of this.slices) {
      s.group.visible = false;
      this.scene.add(s.group);
    }

    this.guides = new Guides(labelHost);
    this.scene.add(this.guides.object);

    this.bind();
    new ResizeObserver(() => this.resize()).observe(canvas.parentElement!);
    const retheme = () => {
      this.theme();
      this.wake();
    };
    matchMedia('(prefers-color-scheme: dark)').addEventListener('change', retheme);
    new MutationObserver(retheme).observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme'],
    });
    this.theme();
    this.resize();
  }

  set(data: StageData): void {
    const prev = this.data;
    this.data = data;
    if (!prev || prev.tone !== data.tone) {
      for (const r of this.rigs) r.body.setTone(data.tone);
      for (const s of this.slices) s.setTone(data.tone);
    }
    if (!prev || prev.view !== data.view) {
      this.orbit.az = this.orbit.pol = 0;
      this.orbit.zoom = 1;
    }
    this.guides.setVisible(data.guides);
    if (this.first) {
      this.shown.ul = data.user.length;
      this.shown.ug = data.user.girth;
      this.shown.rl = data.ref.length;
      this.shown.rg = data.ref.girth;
    }
    this.arrange();
    this.wake();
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
      r.body.mesh.material = ghosted ? this.ghost : this.skins;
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

    this.guides.begin();
    layout.draw(this.guides, d.unit);
    this.guides.end();
    this.frameCamera();

    if (this.first || this.still.matches) this.settle();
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
    this.cam.az = this.goal.az;
    this.cam.pol = this.goal.pol;
    this.cam.span = this.goal.span;
    this.cam.target.copy(this.goal.target);
  }

  private place(r: Rig): void {
    const dir = tmpDir.set(0, 1, 0).applyQuaternion(r.quat);
    const under = tmpUnder.set(1, 0, 0).applyQuaternion(r.quat);
    r.body.setFrame(r.base, dir, under);
    // A ghosted model's disc sits just under the solid one's, so the two never fight for the same surface.
    const sunk = r.body.mesh.material === this.ghost ? 0.14 : 0;
    r.mount.position.copy(r.base).addScaledVector(dir, -r.mount.scale.y / 2 - sunk);
    r.mount.quaternion.copy(r.quat);
  }

  private frameCamera(): void {
    const l = this.layout;
    if (!l) return;
    const usableH = Math.max(80, this.height - PAD.top - PAD.bottom);
    const usableW = Math.max(80, this.width - (PAD.side + l.padX) * 2);
    const spanH = l.box.h * (this.height / usableH);
    const spanW = (l.box.w * (this.width / usableW)) / (this.width / this.height);
    const span = Math.max(spanH, spanW) * 1.03;
    const perPixel = span / this.height;
    this.goal.az = l.azimuth;
    this.goal.pol = l.polar;
    this.goal.span = span;
    this.goal.target.set(l.box.cx, l.box.cy - ((PAD.bottom - PAD.top) / 2) * perPixel, 0);
  }

  private theme(): void {
    const css = getComputedStyle(this.canvas);
    const token = (name: string, fallback: string) => css.getPropertyValue(name).trim() || fallback;
    const you = token('--you', '#257de0');
    const ref = token('--ref', '#f47230');
    (this.rigs[0].mount.material as THREE.MeshStandardMaterial).color.set(you);
    (this.rigs[1].mount.material as THREE.MeshStandardMaterial).color.set(ref);
    this.ghost.uniforms.tint.value.set(ref);
    this.guides.setColor(token('--ink', '#121a20'));
  }

  private resize(): void {
    const host = this.canvas.parentElement!;
    const w = Math.max(1, host.clientWidth);
    const h = Math.max(1, host.clientHeight);
    if (w === this.width && h === this.height) return;
    this.width = w;
    this.height = h;
    this.renderer.setSize(w, h, false);
    this.frameCamera();
    if (this.still.matches) this.settle();
    this.wake();
  }

  private wake(): void {
    this.idle = 0;
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    requestAnimationFrame(this.tick);
  }

  private readonly tick = (now: number): void => {
    const dt = Math.min((now - this.last) / 1000, 0.05);
    this.last = now;
    const d = this.data;
    if (!d || !this.layout) {
      this.running = false;
      return;
    }
    let busy = this.pointers.size > 0;

    // Sizes glide to their new values.
    const s = this.shown;
    const k = this.still.matches ? 1 : 1 - Math.exp(-dt * 14);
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
    const kp = this.still.matches ? 1 : 1 - Math.exp(-dt * 7);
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

    // Camera
    const c = this.cam;
    const g = this.goal;
    const kc = this.still.matches ? 1 : 1 - Math.exp(-dt * 8);
    const az = g.az + this.orbit.az;
    const pol = THREE.MathUtils.clamp(g.pol + this.orbit.pol, 0.25, 1.62);
    const span = g.span * this.orbit.zoom;
    if (
      Math.abs(az - c.az) + Math.abs(pol - c.pol) > 1e-4 ||
      Math.abs(span - c.span) > 1e-3 ||
      c.target.distanceToSquared(g.target) > 1e-6
    ) {
      busy = true;
    }
    c.az += (az - c.az) * kc;
    c.pol += (pol - c.pol) * kc;
    c.span += (span - c.span) * kc;
    c.target.lerp(g.target, kc);
    this.camera.position.set(
      c.target.x + DISTANCE * Math.sin(c.pol) * Math.sin(c.az),
      c.target.y + DISTANCE * Math.cos(c.pol),
      c.target.z + DISTANCE * Math.sin(c.pol) * Math.cos(c.az),
    );
    const halfH = c.span / 2;
    const halfW = halfH * (this.width / this.height);
    this.camera.left = -halfW;
    this.camera.right = halfW;
    this.camera.top = halfH;
    this.camera.bottom = -halfH;
    this.camera.updateProjectionMatrix();
    this.camera.lookAt(c.target);
    this.camera.updateMatrixWorld();

    this.guides.project(this.camera, this.width, this.height);
    this.renderer.render(this.scene, this.camera);

    this.idle = busy ? 0 : this.idle + 1;
    if (this.idle < 12) requestAnimationFrame(this.tick);
    else this.running = false;
  };

  // ── Touch ────────────────────────────────────────────────────────────────

  private bind(): void {
    const el = this.canvas;
    el.addEventListener('pointerdown', (e) => this.down(e));
    el.addEventListener('pointermove', (e) => this.move(e));
    el.addEventListener('pointerup', (e) => this.up(e));
    el.addEventListener('pointercancel', (e) => this.up(e));
    el.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        this.orbit.zoom = THREE.MathUtils.clamp(this.orbit.zoom * Math.exp(e.deltaY * 0.0012), 0.45, 2.4);
        this.wake();
      },
      { passive: false },
    );
    el.addEventListener('dblclick', () => this.resetView());
    el.addEventListener('keydown', (e) => {
      const step = 0.12;
      if (e.key === 'ArrowLeft') this.orbit.az -= step;
      else if (e.key === 'ArrowRight') this.orbit.az += step;
      else if (e.key === 'ArrowUp') this.orbit.pol -= step;
      else if (e.key === 'ArrowDown') this.orbit.pol += step;
      else if (e.key === '+' || e.key === '=') this.orbit.zoom = Math.max(0.45, this.orbit.zoom * 0.9);
      else if (e.key === '-') this.orbit.zoom = Math.min(2.4, this.orbit.zoom * 1.1);
      else if (e.key === '0') this.resetView();
      else if (e.key === ' ' || e.key === 'Enter') this.nudge();
      else return;
      e.preventDefault();
      this.wake();
    });
  }

  resetView(): void {
    this.orbit.az = this.orbit.pol = 0;
    this.orbit.zoom = 1;
    this.wake();
  }

  /** Give both models a push, for keyboard users and the first-run flourish. */
  nudge(strength = 1): void {
    if (!this.layout || this.layout.slices) return;
    const right = tmp.set(1, 0, 0).applyQuaternion(this.camera.quaternion);
    this.rigs.forEach((r, i) => {
      const side = (i === 0 ? 1 : -1) * 38 * strength;
      r.body.chain.kick(r.body.tip, tmpDir.copy(right).multiplyScalar(side), r.body.length * 0.45);
    });
    this.wake();
  }

  private ray(e: PointerEvent): THREE.Ray {
    const rect = this.canvas.getBoundingClientRect();
    ndc.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.camera);
    return this.raycaster.ray;
  }

  private down(e: PointerEvent): void {
    this.canvas.setPointerCapture(e.pointerId);
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (!this.touched) {
      this.touched = true;
      this.onTouch?.();
    }
    if (this.pointers.size === 2) {
      this.release(false);
      this.drag = null;
      const [a, b] = [...this.pointers.values()];
      this.pinch = { dist: Math.hypot(a.x - b.x, a.y - b.y) || 1, zoom: this.orbit.zoom };
    } else if (this.pointers.size === 1) {
      this.ray(e);
      const bodies = this.layout?.slices ? [] : this.rigs.filter((r) => r.body.mesh.visible);
      // The see-through shell is drawn last but should not steal the touch from the solid model inside it.
      const hits = this.raycaster.intersectObjects(bodies.map((r) => r.body.mesh), false);
      const hit = hits.find((h) => (h.object as THREE.Mesh).material !== this.ghost) ?? hits[0];
      if (hit) {
        const rig = bodies.find((r) => r.body.mesh === hit.object)!;
        const chain = rig.body.chain;
        const i = chain.nearest(hit.point);
        const node = new THREE.Vector3(chain.pos[i * 3], chain.pos[i * 3 + 1], chain.pos[i * 3 + 2]);
        const normal = this.camera.getWorldDirection(new THREE.Vector3());
        chain.grabIndex = i;
        chain.grabTarget.copy(node);
        this.grab = {
          rig,
          plane: new THREE.Plane().setFromNormalAndCoplanarPoint(normal, hit.point),
          offset: node.sub(hit.point),
          hit: hit.point.clone(),
          startX: e.clientX,
          startY: e.clientY,
          startT: performance.now(),
          moved: false,
        };
        this.canvas.classList.add('is-grabbing');
      } else {
        this.drag = { x: e.clientX, y: e.clientY };
      }
    }
    this.wake();
  }

  private move(e: PointerEvent): void {
    const p = this.pointers.get(e.pointerId);
    if (!p) return;
    p.x = e.clientX;
    p.y = e.clientY;
    if (this.pinch && this.pointers.size >= 2) {
      const [a, b] = [...this.pointers.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y) || 1;
      this.orbit.zoom = THREE.MathUtils.clamp((this.pinch.zoom * this.pinch.dist) / dist, 0.45, 2.4);
    } else if (this.grab) {
      const g = this.grab;
      if (Math.hypot(e.clientX - g.startX, e.clientY - g.startY) > 6) g.moved = true;
      const at = this.ray(e).intersectPlane(g.plane, tmp);
      if (at) {
        const t = g.rig.body.chain.grabTarget.copy(at).add(g.offset);
        t.y = Math.max(t.y, 0.4);
      }
    } else if (this.drag) {
      this.orbit.az -= (e.clientX - this.drag.x) * 0.007;
      this.orbit.pol -= (e.clientY - this.drag.y) * 0.007;
      this.orbit.pol = THREE.MathUtils.clamp(this.orbit.pol, 0.25 - this.goal.pol, 1.62 - this.goal.pol);
      this.drag.x = e.clientX;
      this.drag.y = e.clientY;
    }
    this.wake();
  }

  private up(e: PointerEvent): void {
    if (!this.pointers.delete(e.pointerId)) return;
    if (this.pointers.size < 2) this.pinch = null;
    if (this.pointers.size === 0) {
      this.release(true);
      this.drag = null;
    }
    this.wake();
  }

  /** Let go; a touch that never moved counts as a tap and knocks the model sideways. */
  private release(allowTap: boolean): void {
    const g = this.grab;
    if (!g) return;
    this.grab = null;
    this.canvas.classList.remove('is-grabbing');
    const chain = g.rig.body.chain;
    const i = chain.grabIndex;
    chain.grabIndex = -1;
    if (!allowTap || g.moved || performance.now() - g.startT > 350 || i < 2) return;

    const node = tmp.set(chain.pos[i * 3], chain.pos[i * 3 + 1], chain.pos[i * 3 + 2]);
    const forward = this.camera.getWorldDirection(tmpDir);
    const through = node.clone().sub(g.hit);
    const lateral = through.clone().addScaledVector(forward, -through.dot(forward));
    if (lateral.lengthSq() < 0.04) {
      lateral.set(1, 0, 0).applyQuaternion(this.camera.quaternion).multiplyScalar(Math.random() < 0.5 ? -1 : 1);
    }
    lateral.normalize();
    const speed = g.rig.body.firmness === 'erect' ? 70 : 55;
    const push = lateral.multiplyScalar(speed).addScaledVector(forward, speed * 0.35);
    chain.kick(g.hit, push, g.rig.body.length * 0.4);
  }
}

const basis = new THREE.Matrix4();
const tmp = new THREE.Vector3();
const tmpDir = new THREE.Vector3();
const tmpUnder = new THREE.Vector3();
const ndc = new THREE.Vector2();

