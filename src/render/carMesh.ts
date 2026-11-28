// Builds a top-down-readable car from its body type, paint and extra.
// Local axes: +X = forward, Z = across the car, Y = up. Everything is tunable via config
// (bodyTypes for proportions, carPaints / carDetail for colors).

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { bodyTypes, type BodyType, type Config } from '../config';
import { contrastFor } from '../sim/carLook';

const RIDE = 0.28; // body bottom height off the ground
const WHEEL_R = 0.36;

export interface CarLook {
  body: BodyType;
  paint: string;
  extra: string | null;
}

const geoCache = new Map<string, THREE.BufferGeometry>();
function rounded(w: number, h: number, d: number, r: number): THREE.BufferGeometry {
  const key = `${w.toFixed(3)}|${h.toFixed(3)}|${d.toFixed(3)}|${r.toFixed(3)}`;
  let g = geoCache.get(key);
  if (!g) {
    g = new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2, h / 2, d / 2) * 0.999);
    geoCache.set(key, g);
  }
  return g;
}

export function buildCar(look: CarLook, cfg: Config): { group: THREE.Group; topY: number; roofX: number; footprint: number } {
  const spec = bodyTypes[look.body];
  const D = cfg.carDetail;
  const paintHex = cfg.carPaints[look.paint] ?? '#888888';
  const contrast = contrastFor(paintHex) === 'white' ? D.lightStripe : D.darkStripe;
  const paint = new THREE.MeshStandardMaterial({ color: paintHex, roughness: 0.45, metalness: 0.1 });
  const glass = new THREE.MeshStandardMaterial({ color: D.glass, roughness: 0.15, metalness: 0.3 });
  const dark = (c: string) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.8 });
  const g = new THREE.Group();
  const L = spec.length;
  const W = spec.width;
  const H = spec.height;
  const bodyTop = RIDE + H;

  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z = 0, shadow = true) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = shadow;
    g.add(m);
    return m;
  };

  // Wheels poke out just past the body so the corners read from above.
  const wheelGeo = new THREE.CylinderGeometry(WHEEL_R, WHEEL_R, 0.3, 14);
  wheelGeo.rotateX(Math.PI / 2);
  const tire = dark(D.tire);
  const axle = L / 2 - Math.min(0.85, L * 0.19);
  for (const ax of [axle, -axle]) for (const side of [-1, 1]) add(wheelGeo, tire, ax, WHEEL_R, side * (W / 2 - 0.07), false);

  // Lower body
  add(rounded(L, H, W, 0.16), paint, 0, RIDE + H / 2);

  // Pickup bed: a dark recessed rectangle behind the cab.
  if (spec.bed) {
    const bedLen = spec.bed;
    add(rounded(bedLen, 0.06, W - 0.32, 0.03), dark(D.bed), -L / 2 + 0.16 + bedLen / 2, bodyTop + 0.005, 0, false);
  }

  // Glass cabin with a painted roof panel; the glass ring around the roof reads as windows.
  const cabX = spec.cabinOffset;
  add(rounded(spec.cabinLength, spec.cabinHeight, W * 0.86, 0.14), glass, cabX, bodyTop + spec.cabinHeight / 2);
  const roofLen = spec.cabinLength * (look.body === 'van' ? 0.86 : 0.62);
  const roofX = cabX - spec.cabinLength * (look.body === 'van' ? 0.04 : 0.1); // windshield longer than rear glass
  const roofTop = bodyTop + spec.cabinHeight;
  const roofMat = look.extra === 'contrastRoof' ? new THREE.MeshStandardMaterial({ color: contrast, roughness: 0.45 }) : paint;
  add(rounded(roofLen, 0.08, W * 0.78, 0.06), roofMat, roofX, roofTop + 0.02);
  let topY = roofTop + 0.06;

  // Lights: front white, rear red, at the corners.
  const lampGeo = new THREE.BoxGeometry(0.1, 0.18, 0.36);
  const head = new THREE.MeshBasicMaterial({ color: D.headlight });
  const tail = new THREE.MeshBasicMaterial({ color: D.taillight });
  for (const side of [-1, 1]) {
    add(lampGeo, head, L / 2 - 0.02, RIDE + H * 0.65, side * (W / 2 - 0.3), false);
    add(lampGeo, tail, -L / 2 + 0.02, RIDE + H * 0.65, side * (W / 2 - 0.3), false);
  }

  switch (look.extra) {
    case 'roofRack': {
      const rack = dark(D.rack);
      for (const side of [-1, 1]) add(new THREE.BoxGeometry(roofLen * 1.05, 0.1, 0.1), rack, roofX, topY + 0.07, side * W * 0.34);
      for (const dx of [-0.32, 0, 0.32]) add(new THREE.BoxGeometry(0.1, 0.08, W * 0.72), rack, roofX + dx * roofLen, topY + 0.13);
      topY += 0.2;
      break;
    }
    case 'roofBox': {
      // Roof box contrasts with the paint so it shows on dark cars too.
      add(rounded(roofLen * 0.85, 0.32, W * 0.52, 0.14), dark(contrastFor(paintHex) === 'white' ? D.roofBoxLight : D.roofBox), roofX, topY + 0.18);
      topY += 0.36;
      break;
    }
    case 'spoiler': {
      const sp = new THREE.MeshStandardMaterial({ color: contrast, roughness: 0.5 });
      add(rounded(0.42, 0.08, W * 0.98, 0.04), sp, -L / 2 + 0.3, bodyTop + 0.32);
      for (const side of [-1, 1]) add(new THREE.BoxGeometry(0.1, 0.3, 0.08), sp, -L / 2 + 0.3, bodyTop + 0.15, side * W * 0.3);
      break;
    }
    case 'stripes': {
      const st = new THREE.MeshBasicMaterial({ color: contrast });
      for (const side of [-1, 1]) {
        add(new THREE.BoxGeometry(L * 0.98, 0.02, 0.2), st, 0, bodyTop + 0.012, side * 0.2, false);
        add(new THREE.BoxGeometry(roofLen * 0.98, 0.02, 0.2), st, roofX, topY + 0.012, side * 0.2, false);
      }
      break;
    }
  }

  return { group: g, topY, roofX, footprint: Math.max(L, W) };
}

