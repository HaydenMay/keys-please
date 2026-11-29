// Customers walking between their car and the mall. Purely visual: it watches the World's
// car states and never changes them.
//   drop-off: when a valet takes the keys, the driver gets out and walks into the mall.
//   pickup:   when the ticket appears, the customer walks out and waits on the sidewalk;
//             when the car is handed over, they walk to it and drive off.

import * as THREE from 'three';
import { bodyTypes, type Config } from '../config';
import type { Point } from '../sim/graph';
import type { Car, World } from '../sim/world';
import { customerTraits, makePerson, type Person } from './people';

type Mode = 'toMall' | 'toWait' | 'waiting' | 'toCar';

interface Walker {
  carId: number;
  person: Person;
  mode: Mode;
  path: Point[];
  x: number;
  z: number;
}

export class Customers {
  private walkers = new Map<number, Walker>(); // by car id
  private droppedOff = new Set<number>();
  private pickedUp = new Set<number>();

  constructor(private group: THREE.Group, private source: THREE.Object3D, private world: World, private cfg: Config) {}

  dispose() {
    for (const w of this.walkers.values()) this.remove(w);
    this.walkers.clear();
  }

  private remove(w: Walker) {
    this.group.remove(w.person.group);
    w.person.dispose();
    this.walkers.delete(w.carId);
  }

  private spawn(car: Car, from: Point, mode: Mode, path: Point[]) {
    const person = makePerson(this.source, customerTraits(this.world.seed, car.id), this.cfg);
    this.group.add(person.group);
    const w: Walker = { carId: car.id, person, mode, path, x: from.x, z: from.z };
    person.group.position.set(from.x, 0, from.z);
    this.walkers.set(car.id, w);
  }

  /** Where a customer steps out of / into a car: the driver's side (toward the sidewalk at the curb). */
  private carSide(car: Car): Point {
    const side = bodyTypes[car.body].width / 2 + 0.55;
    return { x: car.x + Math.sin(car.heading) * side, z: car.z - Math.cos(car.heading) * side };
  }

  private mallDoor(id: number): Point {
    const d = this.world.lot.desk;
    return { x: d.x + ((id * 37) % 5) * 0.45 - 0.9, z: -0.4 };
  }

  /** Waiting customers stand in a line along the sidewalk, left of the doors. */
  private waitSpot(index: number): Point {
    const d = this.world.lot.desk;
    return { x: d.x - 3.2 - index * 1.15, z: 1.25 };
  }

  update(dt: number) {
    const world = this.world;
    const lot = world.lot;
    for (const car of world.cars.values()) {
      // Drop-off: keys handed over at the curb → driver walks inside.
      if (!car.requested && !this.droppedOff.has(car.id) && (car.state === 'awaitingDrive' || car.state === 'driving') && lot.nodes[car.nodeId]?.kind === 'curb') {
        this.droppedOff.add(car.id);
        const from = this.carSide(car);
        this.spawn(car, from, 'toMall', [{ x: from.x, z: 1.2 }, this.mallDoor(car.id)]);
      }
      // Pickup ticket → customer comes out to wait.
      if (car.requested && !this.pickedUp.has(car.id) && !this.walkers.has(car.id)) {
        this.pickedUp.add(car.id);
        const door = this.mallDoor(car.id);
        this.spawn(car, door, 'toWait', []);
      }
      // Car handed over (curb or curb lane) → walk to it.
      const w = this.walkers.get(car.id);
      if (w && (w.mode === 'waiting' || w.mode === 'toWait') && (car.state === 'handoff' || car.state === 'leaving')) {
        w.mode = 'toCar';
        const side = this.carSide(car);
        w.path = [{ x: w.x, z: Math.min(w.z, 1.3) }, side];
      }
    }

    // Keep the waiting line tidy: oldest ticket first.
    const waiting = [...this.walkers.values()].filter((w) => w.mode === 'toWait' || w.mode === 'waiting').sort((a, b) => a.carId - b.carId);
    waiting.forEach((w, i) => {
      const spot = this.waitSpot(i);
      if (Math.hypot(spot.x - w.x, spot.z - w.z) > 0.05) { w.path = [spot]; w.mode = 'toWait'; }
    });

    const baseSpeed = this.cfg.characters.customerWalkSpeed;
    for (const w of [...this.walkers.values()]) {
      const car = world.cars.get(w.carId);
      // A car that left without its customer (or a customer who gave up) cleans up.
      if (!car && w.mode !== 'toMall') { this.remove(w); continue; }
      const target = w.path[0];
      // Hurrying to a car that's ready.
      const speed = w.mode === 'toCar' ? baseSpeed * 1.6 : baseSpeed;
      let moving = false;
      if (target) {
        // Walking to a moving car: track it.
        if (w.mode === 'toCar' && car && w.path.length === 1) w.path[0] = this.carSide(car);
        const dx = w.path[0].x - w.x;
        const dz = w.path[0].z - w.z;
        const d = Math.hypot(dx, dz);
        const step = speed * dt;
        moving = d > 1e-3;
        w.person.face(dx, dz);
        if (step >= d) {
          w.x = w.path[0].x;
          w.z = w.path[0].z;
          w.path.shift();
        } else {
          w.x += (dx / d) * step;
          w.z += (dz / d) * step;
        }
      }
      if (!w.path.length) {
        if (w.mode === 'toMall' || w.mode === 'toCar') { this.remove(w); continue; }
        if (w.mode === 'toWait') { w.mode = 'waiting'; w.person.face(0, 1); }
      }
      w.person.group.position.set(w.x, 0, w.z);
      w.person.animate(dt, moving, w.mode === 'toCar' ? baseSpeed * 1.6 : baseSpeed);
    }
  }

  /** Is this car's customer standing at the curb right now? */
  isWaiting(carId: number): boolean {
    return this.walkers.get(carId)?.mode === 'waiting';
  }
}
