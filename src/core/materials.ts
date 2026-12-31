/**
 * Materials. Skin is a physical material with sheen and a light clearcoat,
 * which reads as the soft specular of skin without the cost of true subsurface
 * scattering. That limitation is real and is stated in the README.
 */

import * as THREE from 'three';
import { IRIS_UV_RADIUS } from './eyes';

export function skinMaterial(hex: string, vertexColors = false, scatter = false, sssMap: THREE.Texture | null = null): THREE.MeshPhysicalMaterial {
  const colour = new THREE.Color(hex);
  const mat = new THREE.MeshPhysicalMaterial({
    color: colour,
    roughness: 0.44,
    metalness: 0,
    clearcoat: 0.03,
    clearcoatRoughness: 0.5,
    sheen: 0.12,
    sheenRoughness: 0.9,
    sheenColor: new THREE.Color(hex).lerp(new THREE.Color('#ffd9c4'), 0.5),
    specularIntensity: 0.5,
    vertexColors,
  });
  if (scatter) {
    // A backlight term standing in for subsurface scattering. three.js has no
    // scattering model in MeshPhysicalMaterial any more, so thin, edge-on areas
    // (ears, nostril wings, the shadow side of the nose) get a warm rim term
    // where light would otherwise be lost. It is an approximation and the README
    // says so.
    mat.onBeforeCompile = (shader) => {
      // The CC0 sss map says how much light leaves each patch of skin: thin
      // areas such as ears and the nose wings carry the term, dense areas do not.
      shader.uniforms.sssMap = { value: sssMap };
      shader.uniforms.hasSssMap = { value: sssMap ? 1 : 0 };
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `float sssAmount = 1.0;
         #ifdef USE_UV
           if (hasSssMap > 0.5) sssAmount = texture2D(sssMap, vUv).r;
         #endif
         float scatterRim = pow(1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0), 2.2);
         float scatterFlat = clamp(0.35 - normal.y * 0.0, 0.0, 1.0);
         outgoingLight += vec3(0.55, 0.16, 0.10) * scatterRim * sssAmount * 0.16;
         outgoingLight += vec3(0.30, 0.06, 0.04) * sssAmount * scatterFlat * 0.05;
         #include <opaque_fragment>`,
      );
      shader.fragmentShader = shader.fragmentShader.replace(
        'void main() {',
        'uniform sampler2D sssMap;\nuniform float hasSssMap;\nvoid main() {',
      );
    };
    mat.customProgramCacheKey = () => 'skin-scatter';
  }
  return mat;
}

export function fabricMaterial(hex: string): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color: new THREE.Color(hex), roughness: 0.86, metalness: 0 });
}

export function hairCapMaterial(hex: string): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(hex),
    roughness: 0.38,
    metalness: 0,
    sheen: 0.8,
    sheenRoughness: 0.45,
    sheenColor: new THREE.Color(hex).lerp(new THREE.Color('#ffffff'), 0.25),
  });
}

/** A soft streak, used as the alpha for hair cards. */
export function strandAlphaTexture(): THREE.Texture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);
  for (let i = 0; i < 26; i++) {
    const x = Math.random() * size;
    const w = 0.7 + Math.random() * 1.6;
    const grad = ctx.createLinearGradient(x, 0, x + w, 0);
    grad.addColorStop(0, 'rgba(255,255,255,0)');
    grad.addColorStop(0.5, `rgba(255,255,255,${0.55 + Math.random() * 0.45})`);
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(x, 0, w, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

export function hairCardMaterial(alpha: THREE.Texture): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.42,
    metalness: 0,
    alphaMap: alpha,
    transparent: true,
    alphaTest: 0.28,
    side: THREE.DoubleSide,
    depthWrite: true,
  });
}

/** Iris and pupil as a flat disc that faces forward, so the eye reads centred. */
export function irisMaterial(irisHex = '#5b4331'): THREE.MeshPhysicalMaterial {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size / 2, cy = size / 2, R = size / 2;
  const iris = new THREE.Color(irisHex);
  ctx.clearRect(0, 0, size, size);
  const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, R);
  grad.addColorStop(0.0, '#060606');
  grad.addColorStop(0.34, '#080808');
  grad.addColorStop(0.37, `#${iris.clone().multiplyScalar(0.45).getHexString()}`);
  grad.addColorStop(0.62, `#${iris.getHexString()}`);
  grad.addColorStop(0.90, `#${iris.clone().multiplyScalar(0.42).getHexString()}`);
  grad.addColorStop(0.97, '#20160f');
  grad.addColorStop(1.0, '#0d0a08');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, R, 0, Math.PI * 2);
  ctx.fill();
  // Radial iris fibres, kept faint so they read at half a metre without striping.
  ctx.globalAlpha = 0.16;
  ctx.strokeStyle = '#ffffff';
  for (let i = 0; i < 72; i++) {
    const a = (i / 72) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * R * 0.4, cy + Math.sin(a) * R * 0.4);
    ctx.lineTo(cx + Math.cos(a) * R * 0.9, cy + Math.sin(a) * R * 0.9);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshPhysicalMaterial({
    map: tex,
    transparent: true,
    roughness: 0.08,
    clearcoat: 1,
    clearcoatRoughness: 0.03,
    metalness: 0,
  });
}

/** Sclera only: a warm off-white with a soft grey ring toward the rim. */
export function eyeMaterial(): THREE.MeshPhysicalMaterial {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#e9e3d9';
  ctx.fillRect(0, 0, size, size);
  const cx = size / 2, cy = size / 2;
  const vign = ctx.createRadialGradient(cx, cy, size * 0.05, cx, cy, size * 0.5);
  vign.addColorStop(0, '#efe9e0');
  vign.addColorStop(0.55, '#e4ddd2');
  vign.addColorStop(1, '#b9b0a4');
  ctx.fillStyle = vign;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshPhysicalMaterial({
    map: tex,
    roughness: 0.12,
    clearcoat: 1,
    clearcoatRoughness: 0.05,
    metalness: 0,
  });
}

/**
 * A skin albedo map painted in UV space. The MakeHuman base carries UVs but the
 * CC0 texture sets are a separate download, so until they are in, this stands in
 * for scanned albedo: a base tone broken up by low-frequency mottling, a faint
 * flush toward the ears and nose, and fine noise at pore scale. It is not a
 * scan and the README says so.
 */
function valueNoise(seed: number): (x: number, y: number) => number {
  const grid = new Float32Array(64 * 64);
  let s = seed;
  for (let i = 0; i < grid.length; i++) {
    s = (s * 1664525 + 1013904223) % 4294967296;
    grid[i] = s / 4294967296;
  }
  const at = (x: number, y: number) => grid[(y & 63) * 64 + (x & 63)];
  return (x: number, y: number) => {
    const xi = Math.floor(x), yi = Math.floor(y);
    const fx = x - xi, fy = y - yi;
    const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
    const a = at(xi, yi), b = at(xi + 1, yi), c = at(xi, yi + 1), d = at(xi + 1, yi + 1);
    return a * (1 - ux) * (1 - uy) + b * ux * (1 - uy) + c * (1 - ux) * uy + d * ux * uy;
  };
}

export function skinAlbedoTexture(
  hex: string,
  overlays?: {
    face?: HTMLImageElement | null;
    lips?: HTMLImageElement | null;
    eyelids?: HTMLImageElement | null;
    ears?: HTMLImageElement | null;
    fingernails?: HTMLImageElement | null;
    toenails?: HTMLImageElement | null;
    insideMouth?: HTMLImageElement | null;
  } | null,
  neutral = false,
): THREE.Texture | null {
  if (typeof document === 'undefined') return null;
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  // Skin is not orange. Pull the base toward a neutral, slightly desaturated
  // tone and keep the warmth in the flush, where real blood sits.
  // With the pigment model the map carries detail only: the colour comes from
  // melanin and blood in the shader, so the base is neutral here.
  const base = neutral ? new THREE.Color('#ffffff') : new THREE.Color(hex).lerp(new THREE.Color('#b9a89b'), 0.34);
  const flush = base.clone().lerp(new THREE.Color('#a8635a'), 0.35);
  const cool = base.clone().lerp(new THREE.Color('#8d8480'), 0.30);
  const coarse = valueNoise(7);
  const mid = valueNoise(31);
  const fine = valueNoise(97);
  const img = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size, v = y / size;
      const blotch = coarse(u * 6, v * 6);
      const patch = mid(u * 22, v * 22);
      const grain = fine(u * 220, v * 220);
      const t = new THREE.Color().copy(base);
      if (!neutral) {
        t.lerp(flush, Math.max(0, blotch - 0.58) * 0.11);
        t.lerp(cool, Math.max(0, 0.45 - patch) * 0.07);
      }
      const k = 0.972 + grain * 0.035 + (patch - 0.5) * 0.02;
      const i = (y * size + x) * 4;
      img.data[i] = Math.min(255, Math.round(t.r * 255 * k));
      img.data[i + 1] = Math.min(255, Math.round(t.g * 255 * k));
      img.data[i + 2] = Math.min(255, Math.round(t.b * 255 * k));
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  // The CC0 overlay maps are silhouette masks: white line work on black, no
  // colour of their own. Multiplying them over the skin turns it black, so
  // each one is converted to an alpha mask and used to tint its own feature.
  if (overlays) {
    const layers: [HTMLImageElement | null | undefined, string, number][] = [
      [overlays.face, '#7d6a5e', 0.18],
      [overlays.lips, '#8d4a4c', 0.42],
      [overlays.eyelids, '#6f5b52', 0.3],
      [overlays.ears, '#9a6a5e', 0.24],
      [overlays.fingernails, '#dcbcae', 0.55],
      [overlays.toenails, '#d2b1a3', 0.5],
      [overlays.insideMouth, '#54262a', 0.6],
    ];
    for (const [image, tint, strength] of layers) {
      if (!image || !image.width) continue;
      const tmp = document.createElement('canvas');
      tmp.width = size;
      tmp.height = size;
      const tctx = tmp.getContext('2d');
      if (!tctx) continue;
      tctx.drawImage(image, 0, 0, size, size);
      try {
        const data = tctx.getImageData(0, 0, size, size);
        const px = data.data;
        const c = new THREE.Color(tint);
        const cr = c.r * 255, cg = c.g * 255, cb = c.b * 255;
        for (let i = 0; i < px.length; i += 4) {
          const l = (px[i] * 0.299 + px[i + 1] * 0.587 + px[i + 2] * 0.114) / 255;
          const a = Math.max(0, Math.min(1, (l - 0.12) / 0.55));
          px[i] = cr;
          px[i + 1] = cg;
          px[i + 2] = cb;
          px[i + 3] = a * 255;
        }
        tctx.putImageData(data, 0, 0);
      } catch {
        continue;
      }
      ctx.save();
      ctx.globalAlpha = strength;
      ctx.drawImage(tmp, 0, 0);
      ctx.restore();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

/** Roughness variation: skin is oilier on the nose and forehead, drier elsewhere. */
export function skinRoughnessTexture(): THREE.Texture | null {
  if (typeof document === 'undefined') return null;
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const n1 = valueNoise(11);
  const n2 = valueNoise(53);
  const img = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size, v = y / size;
      const value = 0.45 + n1(u * 9, v * 9) * 0.2 + n2(u * 140, v * 140) * 0.08;
      const i = (y * size + x) * 4;
      const c = Math.min(255, Math.round(value * 255));
      img.data[i] = c; img.data[i + 1] = c; img.data[i + 2] = c; img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/**
 * An iris drawn as a radial map: pupil, fibre streaks, a darker limbus at the
 * rim. Painted rather than scanned, and the README says so. What it buys is a
 * round iris with depth under the cornea instead of a flat brown disc.
 */
export function irisTexture(hex: string): THREE.Texture | null {
  if (typeof document === 'undefined') return null;
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const c = size / 2;
  const base = new THREE.Color(hex);
  const dark = base.clone().multiplyScalar(0.35);
  const light = base.clone().lerp(new THREE.Color('#ffffff'), 0.35);
  const g = ctx.createRadialGradient(c, c, 0, c, c, c);
  g.addColorStop(0, '#000000');
  g.addColorStop(0.24, '#050505');
  g.addColorStop(0.28, `#${base.getHexString()}`);
  g.addColorStop(0.62, `#${light.getHexString()}`);
  g.addColorStop(0.86, `#${base.getHexString()}`);
  g.addColorStop(0.97, `#${dark.getHexString()}`);
  g.addColorStop(1, '#0a0806');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(c, c, c, 0, Math.PI * 2);
  ctx.fill();
  // Fibres: thin radial streaks, brighter toward the middle of the iris.
  let seed = 12345;
  const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  for (let i = 0; i < 420; i++) {
    const a = rnd() * Math.PI * 2;
    const r0 = c * (0.3 + rnd() * 0.1);
    const r1 = c * (0.75 + rnd() * 0.2);
    ctx.strokeStyle = `rgba(${Math.round(light.r * 255)},${Math.round(light.g * 255)},${Math.round(light.b * 255)},${0.05 + rnd() * 0.14})`;
    ctx.lineWidth = 0.6 + rnd() * 1.6;
    ctx.beginPath();
    ctx.moveTo(c + Math.cos(a) * r0, c + Math.sin(a) * r0);
    ctx.lineTo(c + Math.cos(a + (rnd() - 0.5) * 0.06) * r1, c + Math.sin(a + (rnd() - 0.5) * 0.06) * r1);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** The cornea: a clear shell over the iris. What sells it is the specular dot. */
export function corneaMaterial(): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.18,
    roughness: 0.02,
    metalness: 0,
    clearcoat: 1,
    clearcoatRoughness: 0.02,
    ior: 1.376,
    specularIntensity: 1,
    depthWrite: false,
  });
}

/**
 * Pore-scale bump. Skin that is perfectly smooth reads as moulded plastic no
 * matter how good the albedo is; a little high-frequency relief breaks up the
 * specular across the cheek and forehead.
 */
export function skinBumpTexture(): THREE.Texture | null {
  if (typeof document === 'undefined') return null;
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const pore = valueNoise(211);
  const patch = valueNoise(307);
  const img = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size, v = y / size;
      const fine = pore(u * 1400, v * 1400);
      const wave = patch(u * 40, v * 40);
      const value = 0.5 + (fine - 0.5) * 0.14 + (wave - 0.5) * 0.06;
      const i = (y * size + x) * 4;
      const c = Math.min(255, Math.max(0, Math.round(value * 255)));
      img.data[i] = c; img.data[i + 1] = c; img.data[i + 2] = c; img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/**
 * The eye map: sclera, limbus, iris, pupil, drawn for the UV layout in
 * eyes.ts, where the gaze direction sits at the centre of the texture and the
 * iris radius is exactly half the sine of its angular radius.
 *
 * Nothing in the realistic_eyes pack can do this job. Every map in it measures
 * flat grey, median 145, with no iris disc anywhere, which is why the eyes read
 * as white balls with a dot.
 */
export function eyeSurfaceTexture(irisHex = '#6b4a2f'): THREE.Texture | null {
  if (typeof document === 'undefined') return null;
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const cx = 0.5 * size;
  const cy = 0.5 * size;
  const irisR = IRIS_UV_RADIUS * size;

  // Sclera: not white. Measured off the render, ours came out at 230,230,229 -
  // pure white - which is why two eyes read as pale almonds stuck on the face.
  // A real sclera sits around 190-210 and is darkest under the upper lid.
  ctx.fillStyle = '#c9c0b6';
  ctx.fillRect(0, 0, size, size);
  const veins = valueNoise(23);
  const img = ctx.getImageData(0, 0, size, size);
  const px = img.data;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const d = Math.hypot(x - cx, y - cy) / irisR;
      if (d < 1.02) continue;
      const i = (y * size + x) * 4;
      const v = veins((x / size) * 40, (y / size) * 40);
      const far = Math.min(1, Math.max(0, (d - 1.1) / 2.2));
      // v runs 0 at the top of the map, which is the sclera under the upper
      // lid: that is where a real eye is in shadow, and where ours had none.
      const upper = Math.max(0, Math.min(1.4, (cy - y) / irisR));
      const lid = 1 - 0.42 * Math.min(1, upper / 1.15);
      px[i] = Math.min(255, Math.max(0, (198 + v * 16 + far * 10) * lid));
      px[i + 1] = Math.min(255, Math.max(0, (190 + v * 14 - far * 8) * lid));
      px[i + 2] = Math.min(255, Math.max(0, (182 + v * 12 - far * 14) * lid));
    }
  }
  ctx.putImageData(img, 0, 0);

  const base = new THREE.Color(irisHex);
  const dark = base.clone().multiplyScalar(0.35);
  const light = base.clone().lerp(new THREE.Color('#c39a6a'), 0.55);
  const fibres = valueNoise(71);
  const ring = ctx.createRadialGradient(cx, cy, irisR * 0.30, cx, cy, irisR);
  ring.addColorStop(0, `#${light.getHexString()}`);
  ring.addColorStop(0.45, `#${base.getHexString()}`);
  ring.addColorStop(0.86, `#${dark.getHexString()}`);
  ring.addColorStop(1, '#1b1008');
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, irisR, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = ring;
  ctx.fillRect(cx - irisR, cy - irisR, irisR * 2, irisR * 2);
  for (let k = 0; k < 420; k++) {
    const a = (k / 420) * Math.PI * 2 + fibres(k * 0.37, 0.5) * 0.9;
    const r0 = irisR * (0.30 + fibres(k * 0.11, 1.7) * 0.10);
    const r1 = irisR * (0.86 + fibres(k * 0.53, 2.3) * 0.12);
    const shade = fibres(k * 0.19, 3.1);
    ctx.strokeStyle = shade > 0.5 ? 'rgba(232,206,170,0.20)' : 'rgba(30,18,10,0.22)';
    ctx.lineWidth = 1 + shade * 1.6;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
    ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
    ctx.stroke();
  }
  ctx.strokeStyle = '#150c05';
  ctx.lineWidth = irisR * 0.10;
  ctx.beginPath();
  ctx.arc(cx, cy, irisR * 0.95, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#0a0603';
  ctx.beginPath();
  ctx.arc(cx, cy, irisR * 0.33, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}
