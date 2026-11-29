import type { Config } from './config';
import type { LotRenderer } from './render/renderer';
import type { World } from './sim/world';

const DONE_KEY = 'keys-please.tutorial.v1';

type Step = 'dropoff' | 'stall' | 'queued' | 'waitTicket' | 'ticket' | 'curb' | 'done' | 'off';

/**
 * First-shift coaching: one hint bubble at a time, pointing at the thing to tap.
 * Advances by watching game state, so the player is always the one doing it.
 */
export class Tutorial {
  private step: Step = 'off';
  private timer = 0;
  private ticketCar: number | null = null;
  private el: HTMLElement;
  private text: HTMLElement;

  constructor(private cfg: Config) {
    this.el = document.createElement('div');
    this.el.id = 'coach';
    this.el.innerHTML = `<div class="coach-text"></div><button class="coach-skip">Skip tutorial</button>`;
    this.text = this.el.querySelector('.coach-text')!;
    this.el.querySelector('.coach-skip')!.addEventListener('click', () => this.finish());
    document.body.appendChild(this.el);
    this.hide();
  }

  static isDone(): boolean {
    try { return localStorage.getItem(DONE_KEY) === '1'; } catch { return false; }
  }

  static reset() {
    try { localStorage.removeItem(DONE_KEY); } catch { /* ignore */ }
  }

  /** Call when a shift starts. */
  start(shift: number) {
    this.step = this.cfg.career.enabled && shift === 1 && !Tutorial.isDone() ? 'dropoff' : 'off';
    this.ticketCar = null;
    if (this.step === 'off') this.hide();
  }

  get active() { return this.step !== 'off'; }

  finish() {
    this.step = 'off';
    try { localStorage.setItem(DONE_KEY, '1'); } catch { /* ignore */ }
    this.hide();
  }

  private hide() { this.el.style.display = 'none'; }

  private show(msg: string, x: number, y: number, below = false) {
    if (this.text.textContent !== msg) this.text.textContent = msg;
    this.el.style.display = 'block';
    // Keep the bubble on screen.
    const w = this.el.offsetWidth || 220;
    const left = Math.min(window.innerWidth - w / 2 - 8, Math.max(w / 2 + 8, x));
    this.el.style.left = `${left}px`;
    this.el.style.top = `${y}px`;
    this.el.classList.toggle('below', below);
    this.el.style.setProperty('--arrow-x', `${x - left}px`);
  }

  private atWorld(view: LotRenderer, msg: string, p: { x: number; z: number }) {
    const s = view.worldToScreen(p);
    // Bubble above the point, or below if that would leave the top of the screen.
    const below = s.y < 140;
    this.show(msg, s.x, below ? s.y + 26 : s.y - 26, below);
  }

  update(dt: number, w: World, view: LotRenderer) {
    if (this.step === 'off') return;
    const queuedOrBusy = w.orders.length > 0 || w.valets.some((v) => v.current);
    switch (this.step) {
      case 'dropoff': {
        if (view.pendingCar !== null) { this.step = 'stall'; break; }
        if (queuedOrBusy) { this.step = 'queued'; this.timer = 0; break; }
        const car = [...w.cars.values()].find((c) => c.state === 'waitingDropoff' && !w.isQueued(c));
        if (car) this.atWorld(view, 'A customer just pulled up. Tap their car.', car);
        else this.hide();
        break;
      }
      case 'stall': {
        if (view.pendingCar === null) { this.step = queuedOrBusy ? 'queued' : 'dropoff'; this.timer = 0; break; }
        const car = w.cars.get(view.pendingCar);
        if (!car) { this.step = 'dropoff'; break; }
        const free = w.lot.stalls.map((id) => w.lot.nodes[id]).filter((n) => n.occupant === null && n.reservedFor === null);
        free.sort((a, b) => Math.hypot(a.x - car.x, a.z - car.z) - Math.hypot(b.x - car.x, b.z - car.z));
        const store = car.store;
        const quick = (w.cfg.stores[store]?.stayMax ?? 0) < 45;
        const msg = `Now tap an empty stall. ${store} visits are ${quick ? 'quick, so park close' : 'long, so park deeper in the lot'}.`;
        if (free[0]) this.atWorld(view, msg, quick ? free[0] : free[free.length - 1]);
        break;
      }
      case 'queued': {
        this.timer += dt;
        const v = w.valets[0];
        const p = v ? { x: v.x, z: v.z } : null;
        if (p) this.atWorld(view, 'Your valet takes it from here. Line up more cars anytime.', p);
        if (this.timer > 4) { this.step = 'waitTicket'; this.hide(); }
        break;
      }
      case 'waitTicket': {
        const t = [...w.tickets.values()][0];
        if (t) { this.step = 'ticket'; this.ticketCar = t.carId; }
        break;
      }
      case 'ticket': {
        const car = this.ticketCar !== null ? w.cars.get(this.ticketCar) : undefined;
        if (!car || !w.tickets.size) { this.step = 'done'; this.timer = 0; break; }
        if (view.pendingCar === car.id) { this.step = 'curb'; break; }
        if (w.isQueued(car)) { this.step = 'done'; this.timer = 0; break; }
        const el = document.querySelector('#tickets .ticket');
        if (!el) { this.hide(); break; }
        const r = el.getBoundingClientRect();
        const below = r.top < 140;
        this.show('Someone wants their car back. Read the ticket, then tap that car in the lot.', r.left + r.width / 2, below ? r.bottom + 10 : r.top - 10, below);
        break;
      }
      case 'curb': {
        const car = this.ticketCar !== null ? w.cars.get(this.ticketCar) : undefined;
        if (!car || w.isQueued(car)) { this.step = 'done'; this.timer = 0; break; }
        if (view.pendingCar !== car.id) { this.step = 'ticket'; break; }
        const curb = w.lot.nodes[w.lot.curbs[0]];
        this.atWorld(view, 'Tap a curb spot to bring it out.', curb);
        break;
      }
      case 'done': {
        this.timer += dt;
        const curb = w.lot.nodes[w.lot.curbs[0]];
        this.atWorld(view, "That's the job! Faster pickups earn bigger tips. Good luck.", curb);
        if (this.timer > 4) this.finish();
        break;
      }
    }
  }
}
