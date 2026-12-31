/**
 * The demo viewport: a small studio, not a game engine. Three lights, a shadow
 * catcher and an environment map, so the skin's specular reads correctly.
 */

import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { BokehPass } from 'three/examples/jsm/postprocessing/BokehPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import type { BuiltCharacter } from '../core/character';
import type { ClipName } from '../core/animations';

export type ViewAngle = 'front' | 'three-quarter' | 'side' | 'back' | 'face' | 'face-three-quarter' | 'hands';

export class Viewer {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  readonly controls: OrbitControls;
  private mixer: THREE.AnimationMixer | null = null;
  private actions = new Map<ClipName, THREE.AnimationAction>();
  private current: BuiltCharacter | null = null;
  private active: ClipName | null = null;
  private clock = new THREE.Clock();
  private container: HTMLElement;
  private observer: ResizeObserver;
  private composer: EffectComposer;
  private bokeh: BokehPass;
  private greyMaterials = new Map<THREE.Mesh, THREE.Material | THREE.Material[]>();

  constructor(container: HTMLElement) {
    this.container = container;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(container.clientWidth, container.clientHeight);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.76;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.8;
    RectAreaLightUniformsLib.init();

    this.camera = new THREE.PerspectiveCamera(34, container.clientWidth / container.clientHeight, 0.05, 60);
    this.camera.position.set(1.35, 1.5, 2.9);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.06;
    this.controls.minDistance = 0.8;
    this.controls.maxDistance = 7;
    this.controls.maxPolarAngle = Math.PI * 0.52;
    this.controls.target.set(0, 1.0, 0);

    // Soft-box key. A directional light is a sun: it gives one hard specular
    // dot and no catchlight shape. A large area light in front-right is what
    // puts a window in the eye and a gradient across the cheek.
    const softbox = new THREE.RectAreaLight(0xfff6ef, 4.0, 1.8, 1.3);
    softbox.position.set(1.6, 2.15, 1.9);
    softbox.lookAt(0, 1.55, 0);
    this.scene.add(softbox);

    const key = new THREE.DirectionalLight(0xfff4ea, 1.1);
    key.position.set(2.4, 3.6, 2.6);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.near = 0.5;
    key.shadow.camera.far = 12;
    key.shadow.camera.left = -1.6;
    key.shadow.camera.right = 1.6;
    key.shadow.camera.top = 2.6;
    key.shadow.camera.bottom = -0.4;
    key.shadow.bias = -0.0009;
    key.shadow.normalBias = 0.012;
    key.shadow.radius = 3;
    this.scene.add(key);

    const fill = new THREE.RectAreaLight(0xd6e4f2, 1.9, 2.2, 1.8);
    fill.position.set(-2.2, 1.9, 1.4);
    fill.lookAt(0, 1.5, 0);
    this.scene.add(fill);

    const rim = new THREE.DirectionalLight(0xffe8c8, 1.1);
    rim.position.set(-0.8, 2.4, -3.2);
    this.scene.add(rim);

    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(7, 64).rotateX(-Math.PI / 2),
      new THREE.ShadowMaterial({ color: 0x000000, opacity: 0.42 }),
    );
    floor.receiveShadow = true;
    floor.position.y = 0.001;
    this.scene.add(floor);

    // Post chain: the film layer the build order asks for. ACES tone mapping and
    // sRGB output happen in OutputPass at the end, depth of field is focused on
    // the eyes, which is what a real 85 mm portrait lens does at this distance.
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bokeh = new BokehPass(this.scene, this.camera, { focus: 1.2, aperture: 0.00022, maxblur: 0.011 });
    this.composer.addPass(this.bokeh);
    this.composer.addPass(new OutputPass());
    this.composer.setSize(container.clientWidth, container.clientHeight);

    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(container);
    this.renderer.setAnimationLoop(() => this.tick());
  }

  private resize(): void {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    if (w === 0 || h === 0) return;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.composer.setSize(w, h);
  }

  private tick(): void {
    const dt = this.clock.getDelta();
    if (this.mixer) this.mixer.update(dt);
    this.controls.update();
    const bokehUniforms = (this.bokeh as unknown as { uniforms: Record<string, { value: number }> }).uniforms;
    bokehUniforms['focus'].value = this.camera.position.distanceTo(this.controls.target);
    this.composer.render();
  }

  setCharacter(built: BuiltCharacter, keepCamera = true): void {
    if (this.current) {
      this.scene.remove(this.current.root);
      this.current.dispose();
    }
    this.current = built;
    this.scene.add(built.root);
    this.mixer = new THREE.AnimationMixer(built.root);
    this.actions.clear();
    for (const [name, clip] of Object.entries(built.clips)) {
      this.actions.set(name as ClipName, this.mixer.clipAction(clip));
    }
    const height = built.params.height;
    if (!keepCamera) {
      this.camera.position.set(height * 0.8, height * 0.95, height * 1.85);
    }
    this.controls.target.set(0, height * 0.55, 0);
    this.controls.update();
    if (this.active) this.playClip(this.active);
  }

  playClip(name: ClipName): void {
    if (!this.mixer) return;
    const action = this.actions.get(name);
    if (!action) return;
    for (const [key, other] of this.actions) {
      if (key !== name && other.isRunning()) other.fadeOut(0.18);
    }
    const loop = name === 'idle' || name === 'walk' || name === 'run';
    action.reset();
    action.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, loop ? Infinity : 1);
    action.clampWhenFinished = !loop;
    action.fadeIn(0.18).play();
    this.active = name;
  }

  activeClip(): ClipName | null {
    return this.active;
  }

  stopClip(): void {
    if (!this.mixer) return;
    this.mixer.stopAllAction();
    this.active = null;
    this.mixer.setTime(0);
  }

  /** A real lens: the vertical field of view a lens of this focal length gives on a 24 mm sensor. */
  setLens(focalMm: number): void {
    this.camera.fov = (2 * Math.atan(12 / focalMm) * 180) / Math.PI;
    this.camera.updateProjectionMatrix();
  }

  /** Grey-box mode: swap every surface for a neutral clay so the form is judged on its own. */
  setGreybox(on: boolean): void {
    if (!this.current) return;
    this.current.root.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      if (on) {
        if (this.greyMaterials.has(mesh)) return;
        this.greyMaterials.set(mesh, mesh.material);
        mesh.material = new THREE.MeshStandardMaterial({ color: 0x9a9a9a, roughness: 0.62, metalness: 0 });
      } else {
        const original = this.greyMaterials.get(mesh);
        if (original) { mesh.material = original; this.greyMaterials.delete(mesh); }
      }
    });
  }

  /** Where the camera actually is, so a capture can be checked instead of hoped for. */
  cameraState(): { position: [number, number, number]; target: [number, number, number]; distance: number; fov: number } {
    return {
      position: [this.camera.position.x, this.camera.position.y, this.camera.position.z],
      target: [this.controls.target.x, this.controls.target.y, this.controls.target.z],
      distance: this.camera.position.distanceTo(this.controls.target),
      fov: this.camera.fov,
    };
  }

  /** A still frame at a fixed angle, used by the README screenshots. */
  setView(angle: ViewAngle): void {
    const h = this.current?.params.height ?? 1.75;
    const r = h * 2.45;
    const headY = this.current ? this.current.landmarks.chinY + this.current.landmarks.headHeight * 0.5 : h * 0.9;
    const face = h * 0.42;
    const targets: Record<ViewAngle, [number, number, number]> = {
      front: [0, h * 0.55, 0],
      'three-quarter': [0, h * 0.55, 0],
      side: [0, h * 0.55, 0],
      back: [0, h * 0.55, 0],
      face: [0, headY, 0],
      'face-three-quarter': [0, headY, 0],
      hands: [0, h * 0.47, 0],
    };
    const positions: Record<ViewAngle, [number, number, number]> = {
      front: [0, h * 0.55, r],
      'three-quarter': [r * 0.6, h * 0.58, r * 0.78],
      side: [r, h * 0.55, 0.02],
      back: [0, h * 0.55, -r],
      face: [0, headY - h * 0.02, h * 1.02],
      'face-three-quarter': [h * 0.42, headY - h * 0.02, h * 0.93],
      hands: [0, h * 0.46, h * 0.30],
    };
    // An 85 mm portrait lens for the head, a 50 mm for the full figure. Focal
    // length changes the perspective, which is half of why phone shots of faces
    // look wrong.
    this.setLens(angle.startsWith('face') ? 85 : 50);
    this.camera.position.set(...positions[angle]);
    this.controls.target.set(...targets[angle]);
    this.controls.update();
  }
}
