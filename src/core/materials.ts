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

/** Sclera plus a procedural iris and pupil. */
export function eyeMaterial(irisHex = '#5b4331'): THREE.MeshPhysicalMaterial {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#efeae3';
  ctx.fillRect(0, 0, size, size);
  const cx = size / 2, cy = size / 2;
  const iris = new THREE.Color(irisHex);
  const grad = ctx.createRadialGradient(cx, cy, size * 0.06, cx, cy, size * 0.30);
  grad.addColorStop(0, '#050505');
  grad.addColorStop(0.34, '#0a0a0a');
  grad.addColorStop(0.36, `#${iris.getHexString()}`);
  grad.addColorStop(0.72, `#${iris.clone().multiplyScalar(0.55).getHexString()}`);
  grad.addColorStop(0.92, `#${iris.clone().multiplyScalar(0.3).getHexString()}`);
  grad.addColorStop(1, '#d9d3ca');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.31, 0, Math.PI * 2);
  ctx.fill();
  // Radial iris fibres.
  ctx.globalAlpha = 0.25;
  ctx.strokeStyle = '#ffffff';
  for (let i = 0; i < 90; i++) {
    const a = (i / 90) * Math.PI * 2;
    const r0 = size * 0.13, r1 = size * 0.30;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
    ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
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
