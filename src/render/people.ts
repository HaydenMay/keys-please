// People on the lot, built from the Producers character model (src/characters).
// Valets wear their valet color; customers get a look generated from their car, so the person
// who walks in, the face on the ticket and the person who comes back out are the same.

import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { disposeSource, makeLabCharacter } from '../characters/character';
import { generateTraits, type Traits } from '../characters/traits';
import { walkPose } from '../characters/walk';
import type { Config } from '../config';

const MODEL_URL = new URL('../characters/assets/worker-lab.glb', import.meta.url).href;

let sourcePromise: Promise<THREE.Object3D> | null = null;

/** Load the shared character model once (all people clone from it). */
export function loadCharacterSource(): Promise<THREE.Object3D> {
  if (!sourcePromise) {
    sourcePromise = new GLTFLoader().loadAsync(MODEL_URL).then((g) => g.scene);
    sourcePromise.catch(() => { sourcePromise = null; }); // allow a retry later
  }
  return sourcePromise;
}

export function customerTraits(seed: number, carId: number): Traits {
  return generateTraits(`kp-customer-${seed}-${carId}`);
}

export function valetTraits(index: number): Traits {
  return generateTraits(`kp-valet-${index}`);
}

export interface Person {
  group: THREE.Group;
  /** Advance the walk cycle (moving) or settle to standing. */
  animate(dt: number, moving: boolean, speed: number): void;
  /** Turn to face a world-space direction on the ground. */
  face(dx: number, dz: number): void;
  setColor(region: 'shirt' | 'pants', hex: string): void;
  dispose(): void;
}

export function makePerson(source: THREE.Object3D, traits: Traits, cfg: Config): Person {
  const ch = makeLabCharacter(source, traits);
  // The source model is ~1.2 units tall; scale to the configured person height.
  const box = new THREE.Box3().setFromObject(source);
  const height = Math.max(0.01, box.max.y - box.min.y);
  const scale = cfg.characters.height / height;
  const outer = new THREE.Group();
  ch.group.scale.setScalar(scale);
  ch.group.position.y = -box.min.y * scale;
  outer.add(ch.group);
  const pivots = {
    legL: ch.group.getObjectByName('leg_l_pivot')!,
    legR: ch.group.getObjectByName('leg_r_pivot')!,
    armL: ch.group.getObjectByName('arm_l_pivot')!,
    armR: ch.group.getObjectByName('arm_r_pivot')!,
    root: ch.group.getObjectByName('worker_root')!,
  };
  const rest = { y: pivots.root.position.y };
  let phase = Math.random() * Math.PI * 2;
  let heading = 0;
  return {
    group: outer,
    animate(dt, moving, speed) {
      if (moving) {
        phase += dt * speed * cfg.characters.strideRate;
        const p = walkPose(phase);
        pivots.legL.rotation.x = p.leftLeg;
        pivots.legR.rotation.x = p.rightLeg;
        pivots.armL.rotation.x = p.leftArm;
        pivots.armR.rotation.x = p.rightArm;
        pivots.root.position.y = rest.y + p.bob;
      } else {
        for (const k of ['legL', 'legR', 'armL', 'armR'] as const) pivots[k].rotation.x *= Math.max(0, 1 - dt * 10);
        pivots.root.position.y = rest.y;
      }
      outer.rotation.y = heading;
    },
    face(dx, dz) {
      if (Math.hypot(dx, dz) > 1e-4) heading = Math.atan2(dx, dz); // model faces +Z
    },
    setColor: ch.setColor,
    dispose: ch.dispose,
  };
}

export { disposeSource };

/**
 * Renders character faces to small images for tickets. One shared offscreen renderer;
 * results are cached per customer.
 */
export class PortraitService {
  private renderer: THREE.WebGLRenderer | null = null;
  private scene = new THREE.Scene();
  private camera = new THREE.OrthographicCamera(-0.42, 0.42, 0.42, -0.42, 0.1, 100);
  private person: ReturnType<typeof makeLabCharacter> | null = null;
  private cache = new Map<string, string>();
  private headY = 1;

  constructor(source: THREE.Object3D) {
    try {
      this.renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, alpha: true, powerPreference: 'low-power' });
    } catch {
      this.renderer = null; // no second WebGL context available: tickets just show no face
      return;
    }
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(96, 96, false);
    this.renderer.setClearColor(0x000000, 0);
    this.scene.add(new THREE.HemisphereLight(0xfff4e6, 0x78818e, 2.2));
    const key = new THREE.DirectionalLight(0xffe3c1, 2.4);
    key.position.set(-2, 10, 5);
    this.scene.add(key);
    this.person = makeLabCharacter(source, generateTraits('kp-portrait'));
    this.scene.add(this.person.group);
    const head = this.person.group.getObjectByName('head_pivot');
    const p = new THREE.Vector3();
    head?.getWorldPosition(p);
    this.headY = p.y + 0.06;
    this.camera.position.set(0.9, this.headY + 0.25, 3);
    this.camera.lookAt(0, this.headY, 0);
  }

  image(key: string, traits: Traits): string | null {
    if (!this.renderer || !this.person) return null;
    const hit = this.cache.get(key);
    if (hit) return hit;
    this.person.update(traits);
    this.renderer.render(this.scene, this.camera);
    const url = this.renderer.domElement.toDataURL('image/png');
    this.cache.set(key, url);
    if (this.cache.size > 200) this.cache.delete(this.cache.keys().next().value as string);
    return url;
  }
}
