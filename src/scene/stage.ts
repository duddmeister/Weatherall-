import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { Guides, WHO, type Inks } from './guides';
import { buildProp, propById, type Prop } from './props';
import { makePoreBump, makeSkinBump } from './skin';
import { len, type Unit } from '../lib/units';

/** What must stay in frame, and from where the view starts. */
export interface Frame {
  /** A rectangle in the plane facing the viewer. */
  box: { cx: number; cy: number; w: number; h: number };
  /** Pixels to keep clear on each side for value labels that sit outside the box. */
  padX: number;
  /** Pixels to keep clear above the box, for labels stacked over the models. */
  padTop?: number;
  /** Depth of the point to look at, when it is not on the z = 0 plane. */
  cz?: number;
  /** Height at which an object put beside the models for scale should stand. */
  floor?: number;
  /** The middle of the person's own model: where a real-size view starts when not everything fits. */
  focus?: [number, number];
  azimuth: number;
  polar: number;
}

/** A touch that took hold of something in the scene. */
export interface Drag {
  move(ray: THREE.Ray): void;
  /** `tap` is true when the finger never really moved. */
  end(tap: boolean, camera: THREE.Camera): void;
}

/** Materials and shapes every exhibit shares. */
export interface Kit {
  bump: THREE.Texture;
  /** A shell that is nearly clear face-on and solid at its edge, drawn over everything. */
  ghost: THREE.ShaderMaterial;
  /** A skin material. `smooth` leaves out the creases, for the skin of the body. */
  skin(roughness: number, clearcoat: number, bumpScale: number, smooth?: boolean): THREE.MeshPhysicalMaterial;
  disc: THREE.BufferGeometry;
}

/** One thing the stage can show: a set of models with their own layout, marks and touch. */
export interface Exhibit {
  readonly root: THREE.Group;
  /** Goes up whenever the framing or the marks change. */
  revision: number;
  /** Changes when the camera should forget how it was turned. */
  viewKey: string;
  /** Set by the stage: call it when something changed and a frame is needed. */
  onChange: (() => void) | null;
  /** `refs` are the colours of the models being compared against, in order; `ref` is the first of them. */
  theme(colors: { you: string; ref: string; refs: string[]; canal: string }): void;
  /** Advance by `dt` seconds. Returns true while anything is still moving. */
  update(dt: number, still: boolean): boolean;
  /** A push on every model, in cm/s² in the scene's own directions: the phone being tilted or shaken. Nothing, to stop. */
  sway(push: THREE.Vector3): void;
  frame(): Frame | null;
  draw(guides: Guides): void;
  pick(raycaster: THREE.Raycaster, camera: THREE.Camera): Drag | null;
  nudge(camera: THREE.Camera, strength: number): void;
}

/** How far back the camera sits. With no perspective this only has to clear the scene. */
const DISTANCE = 220;
const PAD = { top: 56, bottom: 76, side: 14 };
/** The colours of the models, yours and then each comparison, if the page's own cannot be read. */
const FALLBACK = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2'];

/** The 3D view: lights, a camera you can orbit, touch, and whichever exhibit is on show. */
/**
 * Lay the grain of the skin by where a point is in space and not by texture coordinates, so it is
 * the same size all over a body whose surface swells and narrows: no stretching over a breast,
 * no bunching at the neck. Each point reads the grain along whichever axis its surface faces
 * most, which costs no more than reading it by coordinates; where one axis hands over to the
 * next the grain changes, but grain this fine shows no join.
 */
function grainBySpace(material: THREE.MeshPhysicalMaterial): void {
  material.customProgramCacheKey = () => 'grain-by-space';
  material.onBeforeCompile = (shader) => {
    const shared = '#include <common>\nvarying vec3 vBodyPos;\nvarying vec3 vBodyFacing;';
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', shared)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBodyPos = position;\nvBodyFacing = normal;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', shared).replace(
      '#include <bumpmap_pars_fragment>',
      /* glsl */ `
      #ifdef USE_BUMPMAP
        uniform sampler2D bumpMap;
        uniform float bumpScale;
        vec2 bodyFace( vec3 v, vec3 n ) {
          return n.x > n.y && n.x > n.z ? v.yz : ( n.y > n.z ? v.zx : v.xy );
        }
        vec2 dHdxy_fwd() {
          // One repeat of the grain every 3.2 cm.
          vec3 p = vBodyPos / 3.2;
          vec3 n = abs( vBodyFacing );
          vec2 at = bodyFace( p, n );
          float h = texture2D( bumpMap, at ).x;
          return bumpScale * vec2(
            texture2D( bumpMap, at + bodyFace( dFdx( p ), n ) ).x - h,
            texture2D( bumpMap, at + bodyFace( dFdy( p ), n ) ).x - h );
        }
        vec3 perturbNormalArb( vec3 surf_pos, vec3 surf_norm, vec2 dHdxy, float faceDirection ) {
          vec3 vSigmaX = normalize( dFdx( surf_pos.xyz ) );
          vec3 vSigmaY = normalize( dFdy( surf_pos.xyz ) );
          vec3 vN = surf_norm;
          vec3 R1 = cross( vSigmaY, vN );
          vec3 R2 = cross( vN, vSigmaX );
          float fDet = dot( vSigmaX, R1 ) * faceDirection;
          vec3 vGrad = sign( fDet ) * ( dHdxy.x * R1 + dHdxy.y * R2 );
          return normalize( abs( fDet ) * surf_norm - vGrad );
        }
      #endif`,
    );
  };
}

export class Stage {
  /** Called once, the first time someone touches the scene. */
  onTouch: (() => void) | null = null;
  readonly kit: Kit;

  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  // No perspective: a model nearer the viewer must not look bigger than one further away.
  private readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 900);
  private readonly guides: Guides;
  private readonly raycaster = new THREE.Raycaster();

  private exhibit: Exhibit | null = null;
  /** An everyday object standing beside the models for scale, and the plinth that lifts it to their level. */
  private prop: { info: Prop; group: THREE.Group; unit: Unit } | null = null;
  /** How the phone is pushing the models, in g along the screen's axes. */
  private readonly tilt = new THREE.Vector3();
  /** Called when a model is tapped. */
  onTap: (() => void) | null = null;
  private readonly plinth: THREE.Mesh;
  /** Screen pixels per centimetre when the view is locked to real size, or null when it fits to the canvas. */
  private trueScale: number | null = null;
  /** Room kept clear under the models: more when the hint under them runs to a second line. */
  private padBottom = PAD.bottom;
  private compact = false;
  private padLegend = 0;
  /** How far the real-size view has been dragged, in cm across and up the screen. */
  private readonly pan = new THREE.Vector2();
  private seenRevision = -1;
  private seenView = '';
  private snap = true;
  /** How far, in pixels, the framed box sits above the middle of the canvas. */
  private lift = 0;
  private width = 1;
  private height = 1;

  /** `span` is the height of the scene the view shows, in cm. */
  private readonly cam = { az: 0.3, pol: 1.42, span: 20, target: new THREE.Vector3(0, 7, 0) };
  private readonly goal = { az: 0.3, pol: 1.42, span: 20, target: new THREE.Vector3(0, 7, 0) };
  private readonly orbit = { az: 0, pol: 0, zoom: 1 };

  private readonly pointers = new Map<number, { x: number; y: number }>();
  private grab: { drag: Drag; x: number; y: number; t: number; moved: boolean } | null = null;
  private turning: { x: number; y: number } | null = null;
  private pinch: { dist: number; zoom: number } | null = null;

  private running = false;
  private last = 0;
  private idle = 0;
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
    key.position.set(-18, 48, 32);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    const sc = key.shadow.camera;
    sc.left = sc.bottom = -60;
    sc.right = sc.top = 60;
    sc.near = 1;
    sc.far = 160;
    key.shadow.bias = -0.0005;
    key.shadow.normalBias = 0.08;
    key.shadow.radius = 5;
    this.scene.add(key);
    const rim = new THREE.DirectionalLight(0xcfe2ff, 1.2);
    rim.position.set(12, 9, -16);
    this.scene.add(rim);

    const floor = new THREE.Mesh(new THREE.PlaneGeometry(800, 800), new THREE.ShadowMaterial({ opacity: 0.2 }));
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.scene.add(floor);

    const bump = makeSkinBump();
    let pores: THREE.CanvasTexture | null = null;
    this.kit = {
      bump,
      skin: (roughness, clearcoat, bumpScale, smooth = false) => {
        const material = new THREE.MeshPhysicalMaterial({
          vertexColors: true,
          roughness,
          metalness: 0,
          sheen: 0.5,
          sheenRoughness: 0.55,
          sheenColor: new THREE.Color(0.55, 0.2, 0.16),
          clearcoat,
          clearcoatRoughness: 0.55,
          bumpMap: smooth ? (pores ??= makePoreBump()) : bump,
          bumpScale,
        });
        if (smooth) grainBySpace(material);
        return material;
      },
      ghost: new THREE.ShaderMaterial({
        // `power` sets how thin the solid edge is, `floor` how much tint the face-on parts keep.
        uniforms: { tint: { value: new THREE.Color() }, power: { value: 1.8 }, floor: { value: 0.14 } },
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
          varying vec3 vNormal;
          void main() {
            float edge = pow(1.0 - abs(normalize(vNormal).z), power);
            gl_FragColor = vec4(tint, mix(floor, 0.96, edge));
            #include <colorspace_fragment>
          }`,
        transparent: true,
        depthTest: false,
        depthWrite: false,
      }),
      disc: new THREE.CylinderGeometry(1, 1, 1, 64),
    };

    this.plinth = new THREE.Mesh(this.kit.disc, new THREE.MeshStandardMaterial({ color: 0x8a949c, roughness: 0.6 }));
    this.plinth.castShadow = true;
    this.plinth.visible = false;
    this.scene.add(this.plinth);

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
    this.resize();
  }

  /** Put an exhibit on the stage in place of whatever was there. */
  show(exhibit: Exhibit): void {
    if (this.exhibit === exhibit) return;
    this.release(false);
    if (this.exhibit) {
      this.scene.remove(this.exhibit.root);
      this.exhibit.onChange = null;
    }
    this.exhibit = exhibit;
    this.scene.add(exhibit.root);
    exhibit.onChange = () => this.wake();
    this.seenRevision = -1;
    this.seenView = '';
    this.snap = true;
    this.theme();
    this.wake();
  }

  /** Stand an everyday object beside the models, or take it away with null. */
  setProp(id: string | null, unit: Unit): void {
    const info = propById(id);
    if (this.prop && info && this.prop.info.id === info.id) {
      if (this.prop.unit === unit) return;
      this.prop.unit = unit;
    } else {
      if (this.prop) this.scene.remove(this.prop.group);
      this.prop = info ? { info, group: buildProp(info.id), unit } : null;
      if (this.prop) this.scene.add(this.prop.group);
    }
    this.seenRevision = -1;
    this.wake();
  }

  /**
   * Shown small, with nothing over the models: they may then fill the canvas edge to edge.
   */
  setCompact(on: boolean): void {
    if (on === this.compact) return;
    this.compact = on;
    this.frameCamera();
    this.wake();
  }

  /** Tell the stage how tall the legend over the models is, in pixels: with several comparisons it runs to more than a line. */
  setLegendHeight(px: number): void {
    const next = Math.max(0, Math.round(px) - 20);
    if (next === this.padLegend) return;
    this.padLegend = next;
    this.frameCamera();
    this.wake();
  }

  /** Tell the stage how tall the hint under the models is, in pixels, so that they stay clear of it. */
  setHintHeight(px: number): void {
    const next = PAD.bottom + Math.max(0, Math.round(px) - 18);
    if (next === this.padBottom) return;
    this.padBottom = next;
    this.frameCamera();
    this.wake();
  }

  /**
   * Lock the view to real size, given how many screen pixels make a centimetre,
   * or pass null to go back to fitting everything on the canvas.
   */
  setTrueScale(pixelsPerCm: number | null): void {
    if (pixelsPerCm === this.trueScale) return;
    this.trueScale = pixelsPerCm;
    this.pan.set(0, 0);
    this.frameCamera();
    this.wake();
  }

  /**
   * A picture of the scene as it is on screen: the models on the stage's own
   * background, the labels unless `bare`, and the caption lines underneath.
   */
  snapshot(caption: string[], bare: boolean): HTMLCanvasElement {
    const css = getComputedStyle(this.canvas);
    const token = (name: string, fallback: string) => css.getPropertyValue(name).trim() || fallback;
    const inks: Inks = {
      ink: token('--ink', '#131c22'),
      soft: token('--ink-2', '#55626c'),
      surface: token('--surface', '#fbfcfc'),
      line: token('--line-2', '#b3bdc5'),
      who: Object.fromEntries(WHO.map((w, i) => [w, token(`--${w}`, FALLBACK[i])])) as Inks['who'],
    };
    const scale = this.renderer.getPixelRatio();
    const w = Math.round(this.width * scale);
    const h = Math.round(this.height * scale);
    const foot = caption.length ? Math.round((26 + caption.length * 21) * scale) : 0;
    const out = document.createElement('canvas');
    out.width = w;
    out.height = h + foot;
    const ctx = out.getContext('2d')!;

    const glow = ctx.createRadialGradient(w / 2, h * 0.38, 0, w / 2, h * 0.38, Math.max(w, h) * 0.85);
    glow.addColorStop(0, token('--stage-hi', '#fbfcfd'));
    glow.addColorStop(1, token('--stage-lo', '#cdd5db'));
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);

    // The drawing buffer is only readable in the same breath as it is drawn.
    this.renderer.render(this.scene, this.camera);
    ctx.drawImage(this.canvas, 0, 0, w, h);
    const mono = token('--font-mono', 'monospace');
    if (!bare) this.guides.paint(ctx, scale, inks, mono);

    if (foot) {
      ctx.fillStyle = inks.surface;
      ctx.fillRect(0, h, w, foot);
      ctx.fillStyle = inks.line;
      ctx.fillRect(0, h, w, scale);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      const body = token('--font-body', 'sans-serif');
      caption.forEach((line, i) => {
        ctx.font = `${i === 0 ? 600 : 400} ${13 * scale}px ${body}`;
        ctx.fillStyle = i === 0 ? inks.ink : inks.soft;
        ctx.fillText(line, 16 * scale, h + (24 + i * 21) * scale);
      });
    }
    return out;
  }

  setGuides(visible: boolean): void {
    this.guides.setVisible(visible);
    this.wake();
  }

  resetView(): void {
    this.orbit.az = this.orbit.pol = 0;
    this.orbit.zoom = 1;
    this.pan.set(0, 0);
    this.wake();
  }

  /**
   * Lean the models the way the phone is tilted, or shake them as it is shaken: which way things
   * fall beyond straight down the screen, in g along the screen's own axes (see lib/tilt).
   */
  lean(x: number, y: number, z: number): void {
    this.tilt.set(x, y, z);
    this.wake();
  }

  /** Give the models a push, for keyboard users and the first-run flourish. */
  nudge(strength = 1): void {
    this.exhibit?.nudge(this.camera, strength);
    this.wake();
  }

  wake(): void {
    this.idle = 0;
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    requestAnimationFrame(this.tick);
  }

  /** The exhibit's frame, widened to take in the scale object when there is one, which this also places. */
  private framed(): Frame | null {
    const f = this.exhibit?.frame();
    if (!f) return null;
    const p = this.prop;
    this.plinth.visible = false;
    if (!p) return f;
    // Value labels sit outside the models in some views; leave them room.
    const gap = f.padX > 0 ? 3.4 : 1.6;
    const floor = f.floor ?? 0;
    const x = f.box.cx + f.box.w / 2 + gap + p.info.width / 2;
    p.group.position.set(x, floor, f.cz ?? 0);
    if (floor > 0.3) {
      // Lift it to the level the models are measured from, so heights compare directly.
      const r = Math.max(1.3, p.info.width * 0.42);
      this.plinth.visible = true;
      this.plinth.scale.set(r, floor, r);
      this.plinth.position.set(x, floor / 2, f.cz ?? 0);
    }
    const bottom = f.box.cy - f.box.h / 2;
    const top = Math.max(f.box.cy + f.box.h / 2, floor + p.info.height + 1.4);
    const extra = gap + p.info.width + 0.8;
    return {
      ...f,
      box: { cx: f.box.cx + extra / 2, cy: (bottom + top) / 2, w: f.box.w + extra, h: top - bottom },
    };
  }

  private frameCamera(): void {
    const f = this.framed();
    if (!f) return;
    // On a phone the buttons run along the top with the legend under them, which takes a little more room.
    const padTop = this.compact ? 8 : PAD.top + (this.width < 620 ? 10 : 0) + (f.padTop ?? 0) + this.padLegend;
    const padBottom = this.compact ? 8 : this.padBottom;
    const usableH = Math.max(this.compact ? 40 : 80, this.height - padTop - padBottom);
    const usableW = Math.max(80, this.width - (this.compact ? 8 : PAD.side + f.padX) * 2);
    const spanH = f.box.h * (this.height / usableH);
    const spanW = (f.box.w * (this.width / usableW)) / (this.width / this.height);
    if (this.trueScale) {
      // Real size: a fixed number of pixels to the centimetre, seen square-on so nothing is foreshortened.
      this.goal.az = 0;
      this.goal.pol = f.polar < 0.6 ? 0.02 : Math.PI / 2 - 0.001;
      this.goal.span = this.height / this.trueScale;
      // When it does not all fit, start on the person's own model instead of the gap between the two.
      const wide = f.box.w > (usableW / this.trueScale) * 1.02;
      const tall = f.box.h > (usableH / this.trueScale) * 1.02;
      this.goal.target.set(
        wide && f.focus ? f.focus[0] : f.box.cx,
        tall && f.focus ? f.focus[1] : f.box.cy,
        f.cz ?? 0,
      );
      this.lift = (padBottom - padTop) / 2;
      return;
    } else {
      this.goal.az = f.azimuth;
      this.goal.pol = f.polar;
      this.goal.span = Math.max(spanH, spanW) * 1.03;
    }
    this.goal.target.set(f.box.cx, f.box.cy, f.cz ?? 0);
    this.lift = (padBottom - padTop) / 2;
  }

  private theme(): void {
    const css = getComputedStyle(this.canvas);
    const token = (name: string, fallback: string) => css.getPropertyValue(name).trim() || fallback;
    const [you, ...refs] = WHO.map((w, i) => token(`--${w}`, FALLBACK[i]));
    this.kit.ghost.uniforms.tint.value.set(refs[0]);
    this.guides.setColor(token('--ink', '#121a20'));
    this.exhibit?.theme({ you, ref: refs[0], refs, canal: token('--canal', '#bf4a74') });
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
    if (this.still.matches) this.snap = true;
    this.wake();
  }

  private readonly tick = (now: number): void => {
    const dt = Math.min((now - this.last) / 1000, 0.05);
    this.last = now;
    const ex = this.exhibit;
    if (!ex) {
      this.running = false;
      return;
    }
    const still = this.still.matches;
    let busy = this.pointers.size > 0;
    // The phone's push is along the screen; the models feel it along whichever way the view is turned.
    ex.sway(still ? sway.set(0, 0, 0) : sway.copy(this.tilt).applyQuaternion(this.camera.quaternion).multiplyScalar(981));
    if (ex.update(dt, still)) busy = true;

    if (ex.viewKey !== this.seenView) {
      this.seenView = ex.viewKey;
      this.orbit.az = this.orbit.pol = 0;
      this.orbit.zoom = 1;
      this.pan.set(0, 0);
    }
    if (ex.revision !== this.seenRevision) {
      this.seenRevision = ex.revision;
      this.frameCamera();
      this.guides.begin();
      ex.draw(this.guides);
      const p = this.prop;
      if (p) {
        const at = p.group.position;
        // It stands at the edge of the picture, where a long name centred over it would run off the screen.
        this.guides.label(new THREE.Vector3(at.x, at.y + p.info.height, at.z), `${p.info.label}, ${len(p.info.height, p.unit)}`, 'note', 'c', 0, -16, true);
      }
      this.guides.end();
      busy = true;
    }

    const c = this.cam;
    const g = this.goal;
    // At real size the view can be slid about but not turned or zoomed.
    const fixed = this.trueScale !== null;
    const az = fixed ? g.az : g.az + this.orbit.az;
    const pol = fixed ? g.pol : THREE.MathUtils.clamp(g.pol + this.orbit.pol, 0.12, 1.62);
    const span = fixed ? g.span : g.span * this.orbit.zoom;
    if (this.snap || still) {
      this.snap = false;
      c.az = az;
      c.pol = pol;
      c.span = span;
      c.target.copy(g.target);
    } else {
      if (
        Math.abs(az - c.az) + Math.abs(pol - c.pol) > 1e-4 ||
        Math.abs(span - c.span) > 1e-3 ||
        c.target.distanceToSquared(g.target) > 1e-6
      ) {
        busy = true;
      }
      const kc = 1 - Math.exp(-dt * 8);
      c.az += (az - c.az) * kc;
      c.pol += (pol - c.pol) * kc;
      c.span += (span - c.span) * kc;
      c.target.lerp(g.target, kc);
    }
    // Look a little below the box's centre (along the screen's own up), so the box sits in the
    // part of the canvas that the legend and the view buttons leave free.
    look
      .set(-Math.cos(c.pol) * Math.sin(c.az), Math.sin(c.pol), -Math.cos(c.pol) * Math.cos(c.az))
      .multiplyScalar(-this.lift * (c.span / this.height) + (fixed ? this.pan.y : 0))
      .add(c.target);
    if (fixed) {
      look.x += Math.cos(c.az) * this.pan.x;
      look.z -= Math.sin(c.az) * this.pan.x;
    }
    this.camera.position.set(
      look.x + DISTANCE * Math.sin(c.pol) * Math.sin(c.az),
      look.y + DISTANCE * Math.cos(c.pol),
      look.z + DISTANCE * Math.sin(c.pol) * Math.cos(c.az),
    );
    const halfH = c.span / 2;
    const halfW = halfH * (this.width / this.height);
    this.camera.left = -halfW;
    this.camera.right = halfW;
    this.camera.top = halfH;
    this.camera.bottom = -halfH;
    this.camera.updateProjectionMatrix();
    this.camera.lookAt(look);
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
        if (this.trueScale) {
          // No zoom at real size; the wheel slides the view instead.
          this.pan.x += e.deltaX / this.trueScale;
          this.pan.y -= e.deltaY / this.trueScale;
        } else {
          this.orbit.zoom = THREE.MathUtils.clamp(this.orbit.zoom * Math.exp(e.deltaY * 0.0012), 0.45, 2.4);
        }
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
      this.turning = null;
      const [a, b] = [...this.pointers.values()];
      this.pinch = { dist: Math.hypot(a.x - b.x, a.y - b.y) || 1, zoom: this.orbit.zoom };
    } else if (this.pointers.size === 1) {
      this.ray(e);
      const drag = this.exhibit?.pick(this.raycaster, this.camera) ?? null;
      if (drag) {
        this.grab = { drag, x: e.clientX, y: e.clientY, t: performance.now(), moved: false };
        this.canvas.classList.add('is-grabbing');
      } else {
        this.turning = { x: e.clientX, y: e.clientY };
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
      if (!this.trueScale) {
        this.orbit.zoom = THREE.MathUtils.clamp((this.pinch.zoom * this.pinch.dist) / dist, 0.45, 2.4);
      }
    } else if (this.grab) {
      if (Math.hypot(e.clientX - this.grab.x, e.clientY - this.grab.y) > 6) this.grab.moved = true;
      this.grab.drag.move(this.ray(e));
    } else if (this.turning && this.trueScale) {
      this.pan.x -= (e.clientX - this.turning.x) / this.trueScale;
      this.pan.y += (e.clientY - this.turning.y) / this.trueScale;
      this.turning.x = e.clientX;
      this.turning.y = e.clientY;
    } else if (this.turning) {
      this.orbit.az -= (e.clientX - this.turning.x) * 0.007;
      this.orbit.pol -= (e.clientY - this.turning.y) * 0.007;
      this.orbit.pol = THREE.MathUtils.clamp(this.orbit.pol, 0.12 - this.goal.pol, 1.62 - this.goal.pol);
      this.turning.x = e.clientX;
      this.turning.y = e.clientY;
    }
    this.wake();
  }

  private up(e: PointerEvent): void {
    if (!this.pointers.delete(e.pointerId)) return;
    if (this.pointers.size < 2) this.pinch = null;
    if (this.pointers.size === 0) {
      this.release(true);
      this.turning = null;
    }
    this.wake();
  }

  private release(allowTap: boolean): void {
    const g = this.grab;
    if (!g) return;
    this.grab = null;
    this.canvas.classList.remove('is-grabbing');
    const tap = allowTap && !g.moved && performance.now() - g.t < 350;
    g.drag.end(tap, this.camera);
    if (tap) this.onTap?.();
  }
}

const ndc = new THREE.Vector2();
const look = new THREE.Vector3();
const sway = new THREE.Vector3();
