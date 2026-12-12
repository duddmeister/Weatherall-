import * as THREE from 'three';

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Value noise on a lattice that wraps, so the texture tiles. */
function lattice(rx: number, ry: number, rand: () => number) {
  const v = new Float32Array(rx * ry);
  for (let i = 0; i < v.length; i++) v[i] = rand();
  return (u: number, w: number) => {
    const x = u * rx;
    const y = w * ry;
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const fx = x - x0;
    const fy = y - y0;
    const sx = fx * fx * (3 - 2 * fx);
    const sy = fy * fy * (3 - 2 * fy);
    const at = (ix: number, iy: number) => v[(((iy % ry) + ry) % ry) * rx + (((ix % rx) + rx) % rx)];
    const a = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * sx;
    const b = at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * sx;
    return a + (b - a) * sy;
  };
}

/**
 * Height map for skin: fine grain plus shallow creases that run around the
 * shaft (u wraps the circumference, v runs along the length).
 */
export function makeSkinBump(size = 256): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const rand = mulberry32(11);
  const grain = lattice(96, 96, rand);
  const mottle = lattice(14, 14, rand);
  const crease = lattice(5, 44, rand);
  const crease2 = lattice(9, 90, rand);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      const h =
        0.5 +
        0.26 * (grain(u, v) - 0.5) +
        0.3 * (mottle(u, v) - 0.5) +
        0.16 * (crease(u, v) - 0.5) +
        0.1 * (crease2(u, v) - 0.5);
      const c = Math.max(0, Math.min(255, Math.round(h * 255)));
      const k = (y * size + x) * 4;
      img.data[k] = img.data[k + 1] = img.data[k + 2] = c;
      img.data[k + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.NoColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Height map for the skin of the body: fine grain and nothing else. The creases that suit the
 * skin of a shaft read as wrinkles on a chest.
 */
export function makePoreBump(size = 256): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const rand = mulberry32(29);
  const pores = lattice(128, 128, rand);
  const grain = lattice(52, 52, rand);
  const mottle = lattice(11, 11, rand);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      const h = 0.5 + 0.2 * (pores(u, v) - 0.5) + 0.26 * (grain(u, v) - 0.5) + 0.2 * (mottle(u, v) - 0.5);
      const c = Math.max(0, Math.min(255, Math.round(h * 255)));
      const k = (y * size + x) * 4;
      img.data[k] = img.data[k + 1] = img.data[k + 2] = c;
      img.data[k + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.NoColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * The cut face for the cross-section view, drawn as a textbook diagram:
 * skin, the two erectile columns on top, the third underneath with the
 * urethra through it, and the dorsal vessels.
 */
export function drawSection(canvas: HTMLCanvasElement, tone: string): void {
  const s = canvas.width;
  const ctx = canvas.getContext('2d')!;
  const c = s / 2;
  const r = s / 2;
  const skin = new THREE.Color(tone);
  const css = (col: THREE.Color) => `#${col.getHexString()}`;
  const inner = skin.clone().lerp(new THREE.Color('#f3d8d0'), 0.62);
  const rim = new THREE.Color('#f6ebe4');
  const tissue = new THREE.Color('#b85563');
  const tissueDeep = new THREE.Color('#8f3c4b');

  ctx.fillStyle = css(skin);
  ctx.fillRect(0, 0, s, s);

  ctx.fillStyle = css(inner);
  ctx.beginPath();
  ctx.arc(c, c, r * 0.9, 0, Math.PI * 2);
  ctx.fill();

  const column = (x: number, y: number, rad: number, pores: number, seed: number) => {
    const g = ctx.createRadialGradient(c + x * r, c + y * r, rad * r * 0.1, c + x * r, c + y * r, rad * r);
    g.addColorStop(0, css(tissueDeep));
    g.addColorStop(1, css(tissue));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(c + x * r, c + y * r, rad * r, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = r * 0.045;
    ctx.strokeStyle = css(rim);
    ctx.stroke();
    const rand = mulberry32(seed);
    ctx.fillStyle = 'rgba(70, 20, 32, 0.32)';
    for (let i = 0; i < pores; i++) {
      const a = rand() * Math.PI * 2;
      const d = Math.sqrt(rand()) * rad * 0.82;
      ctx.beginPath();
      ctx.arc(c + (x + Math.cos(a) * d) * r, c + (y + Math.sin(a) * d) * r, r * (0.008 + rand() * 0.012), 0, Math.PI * 2);
      ctx.fill();
    }
  };
  column(-0.3, -0.16, 0.34, 70, 3);
  column(0.3, -0.16, 0.34, 70, 5);
  column(0, 0.5, 0.21, 30, 9);

  // Urethra
  ctx.strokeStyle = 'rgba(52, 14, 24, 0.9)';
  ctx.lineWidth = r * 0.03;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(c - r * 0.075, c + r * 0.5);
  ctx.lineTo(c + r * 0.075, c + r * 0.5);
  ctx.stroke();

  // Dorsal vein and arteries
  const dot = (x: number, y: number, rad: number, fill: string) => {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.arc(c + x * r, c + y * r, rad * r, 0, Math.PI * 2);
    ctx.fill();
  };
  dot(0, -0.66, 0.04, '#4d6392');
  dot(-0.11, -0.63, 0.024, '#a9333d');
  dot(0.11, -0.63, 0.024, '#a9333d');
}
