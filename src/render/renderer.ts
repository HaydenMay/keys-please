import * as THREE from 'three';
import { bodyTypes, type Config } from '../config';
import { shortestPath, type Point } from '../sim/graph';
import type { Car, World } from '../sim/world';
import { buildCar } from './carMesh';
import { ribbonGeometry, smoothCorners } from './ribbon';

interface CarView {
  group: THREE.Group;
  awaitRing: THREE.Mesh;
  marker: THREE.Mesh;
  requestedRing: THREE.Mesh;
  storeDot: THREE.Mesh;
}

interface ValetView {
  group: THREE.Group;
  ring: THREE.Mesh;
  path: THREE.Mesh;
}

/** Draws the World from above. Owns nothing gameplay-related. */
export class LotRenderer {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.OrthographicCamera(-10, 10, 10, -10, 0.1, 200);
  private staticGroup = new THREE.Group();
  private dynamicGroup = new THREE.Group();
  private cars = new Map<number, CarView>();
  private valets: ValetView[] = [];
  private routeLines = new Map<number, THREE.Mesh>();
  private orderLines = new Map<number, THREE.Mesh>();
  private pendingRing: THREE.Mesh;
  private previewRaw: THREE.Mesh;
  private previewRoute: THREE.Mesh;
  private raycaster = new THREE.Raycaster();
  private ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private clock = 0;
  portrait = false;
  private sign: THREE.Sprite | null = null;
  selectedValet: number | null = null;
  pendingCar: number | null = null;

  constructor(private container: HTMLElement, private world: World, private cfg: Config) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    container.appendChild(this.renderer.domElement);

    this.scene.add(this.staticGroup, this.dynamicGroup);
    const hemi = new THREE.HemisphereLight(0xffffff, 0x445566, 1.6);
    const sun = new THREE.DirectionalLight(0xffffff, 1.6);
    const b = world.lot.bounds;
    const cx = (b.minX + b.maxX) / 2;
    const cz = (b.minZ + b.maxZ) / 2;
    sun.position.set(cx - 12, 40, cz - 18);
    sun.target.position.set(cx, 0, cz);
    sun.castShadow = true;
    const span = Math.max(b.maxX - b.minX, b.maxZ - b.minZ) * 0.75;
    Object.assign(sun.shadow.camera, { left: -span, right: span, top: span, bottom: -span, near: 1, far: 120 });
    sun.shadow.mapSize.set(2048, 2048);
    this.scene.add(hemi, sun, sun.target);

    const mat = (c: string, o = 1) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, side: THREE.DoubleSide, depthWrite: false });
    this.previewRaw = new THREE.Mesh(new THREE.BufferGeometry(), mat(cfg.colors.rawLine, 0.45));
    this.previewRoute = new THREE.Mesh(new THREE.BufferGeometry(), mat(cfg.colors.routeLine, 0.9));
    this.previewRaw.renderOrder = 10;
    this.previewRoute.renderOrder = 11;
    this.scene.add(this.previewRaw, this.previewRoute);
    this.pendingRing = new THREE.Mesh(new THREE.RingGeometry(3.0, 3.35, 48), mat(cfg.colors.pendingRing, 0.9));
    this.pendingRing.rotation.x = -Math.PI / 2;
    this.pendingRing.renderOrder = 12;
    this.scene.add(this.pendingRing);

    this.buildStatic();
    this.resize();
  }

  dispose() {
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }

  // ---------- camera ----------

  resize() {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.renderer.setSize(w, h);
    this.renderer.setClearColor(this.cfg.colors.background);
    // Decide by the phone's orientation, not the canvas: the ticket panel growing must never flip the lot.
    this.portrait = window.innerHeight > window.innerWidth && this.cfg.view.rotateInPortrait;
    // In portrait the mall is a thin strip down the side: run the sign along it (reads bottom to top).
    if (this.sign) (this.sign.material as THREE.SpriteMaterial).rotation = this.portrait ? Math.PI / 2 : 0;
    const b = this.world.lot.bounds;
    const cx = (b.minX + b.maxX) / 2;
    const cz = (b.minZ + b.maxZ) / 2;
    const aspect = w / h;
    // Tilt: lean the camera back toward the bottom of the screen so car sides and depth read.
    const tilt = THREE.MathUtils.degToRad(this.cfg.view.cameraTiltDeg);
    const upVec = this.portrait ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 0, -1);
    const down = upVec.clone().negate();
    const center = new THREE.Vector3(cx, 0, cz);
    this.camera.up.copy(upVec);
    this.camera.position.copy(center).addScaledVector(down, Math.sin(tilt) * 60).add(new THREE.Vector3(0, Math.cos(tilt) * 60, 0));
    this.camera.lookAt(center);
    this.camera.updateMatrixWorld(true);
    // Fit the frustum to the lot's corners (ground and roof height) as seen from this angle.
    const pad = this.cfg.view.padding;
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const x of [b.minX - pad, b.maxX + pad]) for (const z of [b.minZ - pad, b.maxZ + pad]) for (const y of [0, 2]) {
      const v = new THREE.Vector3(x, y, z).applyMatrix4(this.camera.matrixWorldInverse);
      minX = Math.min(minX, v.x); maxX = Math.max(maxX, v.x); minY = Math.min(minY, v.y); maxY = Math.max(maxY, v.y);
    }
    let fw = maxX - minX, fh = maxY - minY;
    const midX = (minX + maxX) / 2, midY = (minY + maxY) / 2;
    if (fw / fh > aspect) fh = fw / aspect; else fw = fh * aspect;
    Object.assign(this.camera, { left: midX - fw / 2, right: midX + fw / 2, top: midY + fh / 2, bottom: midY - fh / 2 });
    this.camera.updateProjectionMatrix();
  }

  screenToWorld(clientX: number, clientY: number): Point | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.camera);
    const hit = new THREE.Vector3();
    if (!this.raycaster.ray.intersectPlane(this.ground, hit)) return null;
    return { x: hit.x, z: hit.z };
  }

  worldToScreen(p: Point): { x: number; y: number } {
    const v = new THREE.Vector3(p.x, 1.5, p.z).project(this.camera);
    const rect = this.renderer.domElement.getBoundingClientRect();
    return { x: rect.left + ((v.x + 1) / 2) * rect.width, y: rect.top + ((1 - v.y) / 2) * rect.height };
  }

  // ---------- static lot ----------

  rebuildStatic() {
    this.buildStatic();
    for (const id of [...this.cars.keys()]) this.removeCar(id);
    for (const v of this.valets) this.dynamicGroup.remove(v.group, v.path);
    this.valets = [];
    for (const m of this.orderLines.values()) this.dynamicGroup.remove(m);
    this.orderLines.clear();
    (this.pendingRing.material as THREE.MeshBasicMaterial).color.set(this.cfg.colors.pendingRing);
    (this.previewRaw.material as THREE.MeshBasicMaterial).color.set(this.cfg.colors.rawLine);
    this.resize();
  }

  private buildStatic() {
    const g = this.staticGroup;
    g.clear();
    const C = this.cfg.colors;
    const lot = this.world.lot;
    const b = lot.bounds;
    const std = (c: string) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.9 });
    const flat = (c: string) => new THREE.MeshBasicMaterial({ color: c });

    const plane = (w: number, d: number, color: string, x: number, z: number, y: number) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), std(color));
      m.rotation.x = -Math.PI / 2;
      m.position.set(x, y, z);
      m.receiveShadow = true;
      g.add(m);
      return m;
    };
    const cx = (b.minX + b.maxX) / 2;
    const side = this.cfg.lot.sideLaneWidth;

    // Grass everywhere; asphalt only for the street and the lot itself.
    plane(600, 600, C.grass, cx, lot.curbLaneZ, -0.01);
    const streetZ0 = lot.sidewalkZ[1];
    const streetZ1 = lot.curbLaneZ + side / 2 + 0.5;
    plane(600, streetZ1 - streetZ0, C.asphalt, cx, (streetZ0 + streetZ1) / 2, 0);
    plane(b.maxX - b.minX, lot.lotEndZ - streetZ1 + 0.2, C.asphalt, cx, (streetZ1 + lot.lotEndZ) / 2, 0.002);
    // Curb along the far edge of the lot, then the planter strip with trees.
    const edge = new THREE.Mesh(new THREE.BoxGeometry(b.maxX - b.minX, 0.18, 0.3), std(C.planterEdge));
    edge.position.set(cx, 0.09, lot.lotEndZ + 0.15);
    edge.receiveShadow = true;
    g.add(edge);
    const spacing = this.cfg.view.treeSpacing;
    if (spacing > 0 && lot.bounds.maxZ - lot.lotEndZ > 1.2) {
      const tz = (lot.lotEndZ + lot.bounds.maxZ) / 2 + 0.2;
      const trunkGeo = new THREE.CylinderGeometry(0.18, 0.24, 1.4, 8);
      const leafGeo = new THREE.IcosahedronGeometry(1.25, 0);
      const trunk = std(C.treeTrunk);
      const leaves = [std(C.treeLeaves), std(C.treeLeavesAlt)];
      let i = 0;
      for (let x = b.minX + spacing / 2; x < b.maxX; x += spacing, i++) {
        const jitter = ((i * 37) % 10) / 10 - 0.5; // deterministic, so the lot looks the same every time
        const tx = x + jitter * spacing * 0.3;
        const t = new THREE.Mesh(trunkGeo, trunk);
        t.position.set(tx, 0.7, tz);
        t.castShadow = true;
        g.add(t);
        const crown = new THREE.Mesh(leafGeo, leaves[i % 2]);
        crown.position.set(tx, 2.1, tz);
        crown.rotation.set(i, i * 0.7, 0);
        crown.scale.setScalar(0.85 + ((i * 53) % 10) / 30);
        crown.castShadow = true;
        g.add(crown);
      }
    }

    // Sidewalk with a light curb edge on the street side.
    const sidewalk = new THREE.Mesh(new THREE.BoxGeometry(600, 0.16, lot.sidewalkZ[1] - lot.sidewalkZ[0]), std(C.sidewalk));
    sidewalk.position.set(cx, 0.08, (lot.sidewalkZ[0] + lot.sidewalkZ[1]) / 2);
    sidewalk.receiveShadow = true;
    g.add(sidewalk);
    const curb = new THREE.Mesh(new THREE.BoxGeometry(600, 0.2, 0.22), std(C.curbEdge));
    curb.position.set(cx, 0.1, lot.sidewalkZ[1] - 0.11);
    g.add(curb);

    // The mall: one long building with a single main entrance (it's an indoor mall).
    const mallDepth = 40;
    const mall = new THREE.Mesh(new THREE.BoxGeometry(600, 3.2, mallDepth), std(C.mall));
    mall.position.set(cx, 1.6, lot.mallFront - mallDepth / 2);
    mall.castShadow = true;
    mall.receiveShadow = true;
    g.add(mall);
    const trim = new THREE.Mesh(new THREE.BoxGeometry(600, 0.35, 0.3), std(C.mallTrim));
    trim.position.set(cx, 3.05, lot.mallFront + 0.05);
    g.add(trim);
    const ex = lot.desk.x;
    for (const dx of [-1.05, 1.05]) {
      const pane = new THREE.Mesh(new THREE.BoxGeometry(1.9, 2.3, 0.12), new THREE.MeshStandardMaterial({ color: C.mallDoor, roughness: 0.1, metalness: 0.3 }));
      pane.position.set(ex + dx, 1.15, lot.mallFront + 0.06);
      g.add(pane);
    }
    // Entrance canopy over the sidewalk, on two posts.
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(8.5, 0.28, 2.2), std(C.canopy));
    canopy.position.set(ex, 2.75, lot.mallFront + 1.1);
    canopy.castShadow = true;
    g.add(canopy);
    for (const dx of [-3.9, 3.9]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 2.7, 8), std(C.mallTrim));
      post.position.set(ex + dx, 1.35, lot.mallFront + 2.0);
      g.add(post);
    }
    // Mall name sign above the entrance (a sprite, so it reads upright in both orientations).
    // Optional mall name sign (empty name = no sign).
    this.sign = this.cfg.view.mallName.trim() ? this.makeSign(this.cfg.view.mallName, ex, 4.3, lot.mallFront - 0.3) : null;
    if (this.sign) g.add(this.sign);

    // Valet stand: podium under its own umbrella, out past the entrance canopy.
    const px = ex + this.cfg.view.podiumOffset;
    const podium = new THREE.Mesh(new THREE.BoxGeometry(1.0, 1.15, 0.75), std(C.podium));
    podium.position.set(px, 0.66, lot.desk.z);
    podium.castShadow = true;
    g.add(podium);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.6, 6), std(C.mallTrim));
    pole.position.set(px, 1.4, lot.desk.z + 0.45);
    g.add(pole);
    const umbrella = new THREE.Mesh(new THREE.ConeGeometry(1.3, 0.55, 10), std(C.umbrella));
    umbrella.position.set(px, 2.75, lot.desk.z + 0.45);
    umbrella.castShadow = true;
    g.add(umbrella);

    // Painted valet zone around the curb spots.
    if (lot.curbs.length) {
      const xs = lot.curbs.map((id) => lot.nodes[id].x);
      const x0 = Math.min(...xs) - 3.3, x1 = Math.max(...xs) + 3.3;
      const z0 = lot.curbSpotZ - 1.7, z1 = lot.curbSpotZ + 1.7;
      const zoneMat = new THREE.MeshBasicMaterial({ color: C.valetZone });
      const bar = (w: number, d: number, x: number, z: number) => {
        const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), zoneMat);
        m.rotation.x = -Math.PI / 2;
        m.position.set(x, 0.022, z);
        g.add(m);
      };
      bar(x1 - x0, 0.16, (x0 + x1) / 2, z1);
      bar(0.16, z1 - z0, x0, (z0 + z1) / 2);
      bar(0.16, z1 - z0, x1, (z0 + z1) / 2);
    }

    // Stall lines
    const lineMat = flat(C.stallLine);
    const line = (x: number, z: number, w: number, d: number) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), lineMat);
      m.rotation.x = -Math.PI / 2;
      m.position.set(x, 0.02, z);
      g.add(m);
    };
    // Unopened stalls: darker pad, faded lines and a traffic cone (the lot expands into these).
    const closedMat = flat(C.closedStall);
    const fadedLine = new THREE.MeshBasicMaterial({ color: C.stallLine, transparent: true, opacity: 0.25 });
    const coneGeo = new THREE.ConeGeometry(0.38, 0.9, 12);
    const coneMat = new THREE.MeshStandardMaterial({ color: C.cone, roughness: 0.6 });
    for (const s of lot.stallRects) {
      if (s.closed) {
        const pad = new THREE.Mesh(new THREE.PlaneGeometry(s.w - 0.2, s.d - 0.2), closedMat);
        pad.rotation.x = -Math.PI / 2;
        pad.position.set(s.x, 0.012, s.z);
        g.add(pad);
        for (const dx of [-s.w / 2, s.w / 2]) {
          const m = new THREE.Mesh(new THREE.PlaneGeometry(0.12, s.d), fadedLine);
          m.rotation.x = -Math.PI / 2;
          m.position.set(s.x + dx, 0.02, s.z);
          g.add(m);
        }
        const cone = new THREE.Mesh(coneGeo, coneMat);
        cone.position.set(s.x, 0.45, s.z + (s.heading < 0 ? s.d * 0.25 : -s.d * 0.25));
        cone.castShadow = true;
        g.add(cone);
        continue;
      }
      line(s.x - s.w / 2, s.z, 0.12, s.d);
      line(s.x + s.w / 2, s.z, 0.12, s.d);
      // Back line on the far side from the aisle
      const back = s.heading < 0 ? s.z - s.d / 2 : s.z + s.d / 2;
      line(s.x, back, s.w, 0.12);
    }
    // Lane centre dashes
    const dashMat = flat(C.laneMark);
    const dashRow = (x0: number, x1: number, z: number) => {
      for (let x = x0; x < x1; x += 2.4) {
        const m = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.12), dashMat);
        m.rotation.x = -Math.PI / 2;
        m.position.set(x + 0.6, 0.02, z);
        g.add(m);
      }
    };
    dashRow(b.minX - 6, b.maxX + 6, lot.curbLaneZ);
    // One-way lot: arrows instead of lane lines. In through the near lane, along each aisle, out the far lane.
    const arrowShape = new THREE.Shape();
    arrowShape.moveTo(-1.3, 0.22); arrowShape.lineTo(0.2, 0.22); arrowShape.lineTo(0.2, 0.6); arrowShape.lineTo(1.3, 0);
    arrowShape.lineTo(0.2, -0.6); arrowShape.lineTo(0.2, -0.22); arrowShape.lineTo(-1.3, -0.22); arrowShape.closePath();
    const arrowGeo = new THREE.ShapeGeometry(arrowShape);
    arrowGeo.rotateX(-Math.PI / 2);
    const arrowMat = new THREE.MeshBasicMaterial({ color: C.arrow, transparent: true, opacity: 0.85 });
    const arrow = (x: number, z: number, heading: number) => {
      const m = new THREE.Mesh(arrowGeo, arrowMat);
      m.position.set(x, 0.025, z);
      m.rotation.y = -heading;
      g.add(m);
    };
    for (const a of lot.aisles) {
      arrow(lot.laneLeftX + side * 0.5 + 1.6, a.z, 0); // entering the aisle
      arrow(lot.laneRightX - side * 0.5 - 1.6, a.z, 0); // leaving the aisle
    }
    const firstAisle = lot.aisles[0]?.z ?? lot.curbLaneZ + 10;
    const midZ = (lot.curbLaneZ + firstAisle) / 2;
    arrow(lot.laneLeftX, midZ, Math.PI / 2); // in-lane: into the lot
    arrow(lot.laneRightX, midZ, -Math.PI / 2); // out-lane: back to the street

    // Curb pickup/drop-off pads
    for (const id of lot.curbs) {
      const n = lot.nodes[id];
      const pickupOnly = !lot.dropoffCurbs.includes(id);
      const pad = new THREE.Mesh(new THREE.PlaneGeometry(5.4, 2.8), flat(pickupOnly ? C.pickupSpot : C.curbSpot));
      pad.rotation.x = -Math.PI / 2;
      pad.position.set(n.x, 0.015, n.z);
      g.add(pad);
    }

    if (this.cfg.view.showGraph) {
      const pts: THREE.Vector3[] = [];
      for (const n of lot.nodes) for (const m of n.neighbors) if (m > n.id) pts.push(new THREE.Vector3(n.x, 0.1, n.z), new THREE.Vector3(lot.nodes[m].x, 0.1, lot.nodes[m].z));
      g.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0x00ff88 })));
    }
  }

  private makeSign(text: string, x: number, y: number, z: number): THREE.Sprite {
    const C = this.cfg.colors;
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d')!;
    const font = '700 72px system-ui, -apple-system, Segoe UI, sans-serif';
    ctx.font = font;
    const w = Math.ceil(ctx.measureText(text).width) + 80;
    canvas.width = w;
    canvas.height = 120;
    ctx.fillStyle = C.signBack;
    ctx.beginPath();
    ctx.roundRect(0, 0, w, 120, 26);
    ctx.fill();
    ctx.font = font;
    ctx.fillStyle = C.signText;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, w / 2, 64);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false }));
    const h = 1.5;
    sprite.scale.set((h * w) / 120, h, 1);
    sprite.position.set(x, y, z);
    sprite.renderOrder = 20;
    return sprite;
  }

  // ---------- dynamic ----------

  setPreview(raw: Point[], route: Point[] | null, valid: boolean, kind: 'drive' | 'walk') {
    this.previewRaw.geometry.dispose();
    this.previewRaw.geometry = ribbonGeometry(raw, 0.35, 0.09);
    const rm = this.previewRoute.material as THREE.MeshBasicMaterial;
    this.previewRoute.geometry.dispose();
    if (kind === 'walk') {
      this.previewRoute.geometry = ribbonGeometry(raw, 0.5, 0.1);
      rm.color.set(this.cfg.colors.walkLine);
    } else {
      this.previewRoute.geometry = route && route.length > 1 ? ribbonGeometry(smoothCorners(route, 2.2), 1.1, 0.1) : new THREE.BufferGeometry();
      rm.color.set(valid ? this.cfg.colors.routeLine : this.cfg.colors.routeInvalid);
    }
  }

  clearPreview() {
    this.setPreview([], null, true, 'drive');
  }

  private makeCar(car: Car): CarView {
    const built = buildCar({ body: car.body, paint: car.paint, extra: car.extra }, this.cfg);
    const group = built.group;
    const spec = bodyTypes[car.body];
    const ringGeo = new THREE.RingGeometry(Math.max(spec.length, spec.width) * 0.62, Math.max(spec.length, spec.width) * 0.72, 40);
    const ringMat = (c: string) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false });
    const awaitRing = new THREE.Mesh(ringGeo, ringMat(this.cfg.colors.awaitingRing));
    awaitRing.rotation.x = -Math.PI / 2;
    awaitRing.position.y = 0.05;
    const requestedRing = new THREE.Mesh(ringGeo, ringMat(this.cfg.colors.requestedRing));
    requestedRing.rotation.x = -Math.PI / 2;
    requestedRing.position.y = 0.04;
    const marker = new THREE.Mesh(new THREE.OctahedronGeometry(0.55), new THREE.MeshBasicMaterial({ color: this.cfg.colors.waitingMarker }));
    marker.position.y = 3.2;
    const storeColor = this.cfg.stores[car.store]?.color ?? '#ffffff';
    const storeDot = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.08, 20), new THREE.MeshBasicMaterial({ color: storeColor }));
    storeDot.position.set(built.roofX, built.topY + 0.05, 0);
    group.add(storeDot);
    const view: CarView = { group, awaitRing, marker, requestedRing, storeDot };
    this.dynamicGroup.add(group, awaitRing, requestedRing, marker);
    return view;
  }

  private removeCar(id: number) {
    const v = this.cars.get(id);
    if (!v) return;
    this.dynamicGroup.remove(v.group, v.awaitRing, v.marker, v.requestedRing);
    this.cars.delete(id);
    const r = this.routeLines.get(id);
    if (r) { this.dynamicGroup.remove(r); this.routeLines.delete(id); }
  }

  valetColor(i: number): string {
    const list = Object.values(this.cfg.valetColors);
    return list.length ? list[i % list.length] : this.cfg.colors.valet;
  }

  private makeValet(i: number): ValetView {
    const group = new THREE.Group();
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 1.3, 16), new THREE.MeshStandardMaterial({ color: this.valetColor(i) }));
    torso.position.y = 0.8;
    torso.castShadow = true;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.32, 16, 12), new THREE.MeshStandardMaterial({ color: '#e8c39e' }));
    head.position.y = 1.75;
    head.castShadow = true;
    group.add(torso, head);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.75, 0.95, 32), new THREE.MeshBasicMaterial({ color: this.cfg.colors.valetSelected, side: THREE.DoubleSide, transparent: true, opacity: 0.9, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.05;
    group.add(ring);
    const path = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: this.cfg.colors.walkLine, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }));
    this.dynamicGroup.add(group, path);
    return { group, ring, path };
  }

  sync(dt: number) {
    this.clock += dt;
    const w = this.world;
    for (const id of [...this.cars.keys()]) if (!w.cars.has(id)) this.removeCar(id);
    for (const car of w.cars.values()) {
      let v = this.cars.get(car.id);
      if (!v) { v = this.makeCar(car); this.cars.set(car.id, v); }
      v.group.position.set(car.x, 0, car.z);
      v.group.rotation.y = -car.heading;
      const awaiting = car.state === 'awaitingDrive';
      v.awaitRing.visible = awaiting;
      if (awaiting) {
        const s = 1 + Math.sin(this.clock * 6) * 0.06;
        v.awaitRing.scale.set(s, s, s);
        v.awaitRing.position.set(car.x, 0.05, car.z);
      }
      v.storeDot.visible = this.cfg.view.storeDotOnParked && w.showStoreDots && (car.state === 'parked' || car.state === 'curbQueue' || car.state === 'driving');
      v.requestedRing.visible = this.cfg.view.highlightRequestedCars && car.requested && car.state === 'parked';
      v.requestedRing.position.set(car.x, 0.04, car.z);
      v.marker.visible = car.state === 'waitingDropoff' && car.claimedBy === null;
      if (v.marker.visible) {
        v.marker.position.set(car.x, 3.2 + Math.sin(this.clock * 4 + car.id) * 0.25, car.z);
        v.marker.rotation.y += dt * 2;
        const urgency = Math.min(1, car.curbWait / this.cfg.customers.dropoffPatience);
        (v.marker.material as THREE.MeshBasicMaterial).color.set(this.cfg.colors.waitingMarker).lerp(new THREE.Color(this.cfg.colors.routeInvalid), urgency);
      }

      // Remaining route for cars the player sent somewhere.
      let line = this.routeLines.get(car.id);
      if (car.state === 'driving') {
        if (!line) {
          line = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: this.cfg.colors.routeLine, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false }));
          this.routeLines.set(car.id, line);
          this.dynamicGroup.add(line);
        }
        line.geometry.dispose();
        line.geometry = ribbonGeometry(smoothCorners([{ x: car.x, z: car.z }, ...car.route.slice(car.routeIdx)], 2.2), 0.8, 0.07);
      } else if (line) {
        this.dynamicGroup.remove(line);
        this.routeLines.delete(car.id);
      }
    }

    while (this.valets.length < w.valets.length) this.valets.push(this.makeValet(this.valets.length));
    w.valets.forEach((valet, i) => {
      const v = this.valets[i];
      v.group.visible = valet.state !== 'inCar';
      v.group.position.set(valet.x, 0, valet.z);
      const bob = valet.state === 'walking' || valet.state === 'returning' ? Math.abs(Math.sin(this.clock * 12)) * 0.12 : 0;
      v.group.children[0].position.y = 0.8 + bob;
      v.group.children[1].position.y = 1.75 + bob;
      const shake = valet.state === 'keyFail' ? Math.sin(this.clock * 40) * 0.12 : 0;
      v.group.position.x += shake;
      v.ring.visible = this.selectedValet === valet.id;
      v.path.geometry.dispose();
      if (valet.state === 'walking') v.path.geometry = ribbonGeometry([{ x: valet.x, z: valet.z }, ...valet.path.slice(valet.pathIdx)], 0.3, 0.08);
      else v.path.geometry = new THREE.BufferGeometry();
    });

    // Pending (tapped, waiting for a destination) car
    const pending = this.pendingCar !== null ? w.cars.get(this.pendingCar) : undefined;
    this.pendingRing.visible = !!pending;
    if (pending) {
      const s = 1 + Math.sin(this.clock * 8) * 0.05;
      this.pendingRing.scale.set(s, s, s);
      this.pendingRing.position.set(pending.x, 0.12, pending.z);
    }

    // Queued orders: faint route from each queued car to its spot, in its valet's color.
    const live = new Set<number>();
    const neutral = this.cfg.colors.pendingRing;
    const all: { o: { carId: number; dest: number }; color: string }[] = [
      ...w.valets.filter((v) => v.current && v.state !== 'inCar').map((v) => ({ o: v.current!, color: this.valetColor(v.id) })),
      ...w.orders.map((o) => ({ o, color: neutral })),
    ];
    {
      for (const { o, color } of all) {
        const car = w.cars.get(o.carId);
        if (!car) continue;
        live.add(o.carId);
        let m = this.orderLines.get(o.carId);
        if (!m) {
          m = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.3, side: THREE.DoubleSide, depthWrite: false }));
          this.orderLines.set(o.carId, m);
          this.dynamicGroup.add(m);
        }
        (m.material as THREE.MeshBasicMaterial).color.set(color);
        const nodes = shortestPath(w.lot, car.nodeId, o.dest);
        m.geometry.dispose();
        m.geometry = nodes ? ribbonGeometry(smoothCorners(nodes.map((id) => ({ x: w.lot.nodes[id].x, z: w.lot.nodes[id].z })), 2.2), 0.45, 0.065) : new THREE.BufferGeometry();
      }
    }
    for (const [id, m] of this.orderLines) if (!live.has(id)) { this.dynamicGroup.remove(m); m.geometry.dispose(); this.orderLines.delete(id); }

    this.renderer.render(this.scene, this.camera);
  }
}
