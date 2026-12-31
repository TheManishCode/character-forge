/**
 * Materials. Skin is a physical material with sheen and a light clearcoat,
 * which reads as the soft specular of skin without the cost of true subsurface
 * scattering. That limitation is real and is stated in the README.
 */

import * as THREE from 'three';

export function skinMaterial(hex: string, vertexColors = false): THREE.MeshPhysicalMaterial {
  const colour = new THREE.Color(hex);
  return new THREE.MeshPhysicalMaterial({
    color: colour,
    roughness: 0.52,
    metalness: 0,
    clearcoat: 0.08,
    clearcoatRoughness: 0.65,
    sheen: 0.35,
    sheenRoughness: 0.8,
    sheenColor: new THREE.Color(hex).lerp(new THREE.Color('#ffffff'), 0.35),
    specularIntensity: 0.55,
    vertexColors,
  });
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
