/**
 * Export. The GLB carries the skeleton, the four-influence skin weights and
 * every garment as a separate node, which is what an engine or DCC tool needs
 * to retarget the character and swap clothing.
 */

import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';

export interface ExportResult {
  buffer: ArrayBuffer;
  bytes: number;
  filename: string;
}

export async function exportGLB(root: THREE.Object3D, filename = 'character.glb'): Promise<ExportResult> {
  const exporter = new GLTFExporter();
  const result = await exporter.parseAsync(root, {
    binary: true,
    onlyVisible: true,
    includeCustomExtensions: false,
  });
  const buffer = result as ArrayBuffer;
  return { buffer, bytes: buffer.byteLength, filename };
}

export function downloadBuffer(buffer: ArrayBuffer, filename: string, mime = 'model/gltf-binary'): void {
  const blob = new Blob([buffer], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
