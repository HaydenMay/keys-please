import { shiftName, type CareerState } from './career';
import type { Sfx } from './audio';
import { Icons } from './icons';
import type { Config } from './config';
import type { Point } from './sim/graph';
import type { World } from './sim/world';
import type { LotRenderer } from './render/renderer';

/** HUD, pickup tickets, toasts and the first-run help card. Plain DOM over the canvas. */
export class Hud {
  private stats = document.getElementById('stats')!;
  private tickets = document.getElementById('tickets')!;
  private toasts = document.getElementById('toasts')!;
  private modeBtn = document.getElementById('mode-btn') as HTMLButtonElement;
  private pauseBtn = document.getElementById('pause-btn') as HTMLButtonElement;
  private ticketEls = new Map<number, HTMLElement>();
  private badgeLayer = document.getElementById('badges')!;
  private badgePool: HTMLElement[] = [];
  private labelPool: HTMLElement[] = [];
  paused = false;
  private icons: Icons;

  constructor(
    private cfg: Config,
    private world: () => World,
    private view: () => LotRenderer,
    handlers: { restart: () => void; tune: () => void },
    private career: () => CareerState | null = () => null,
  ) {
    this.icons = new Icons(cfg);
    this.setIconButton('restart-btn', 'restart', 'Restart shift', 'New shift');
    this.setIconButton('tune-btn', 'tune', 'Tuning', 'Tune');
    this.setIconButton('help-btn', 'help', 'How to play', '?');
    document.getElementById('ff')!.innerHTML = `${this.icons.ui('fastForward', '', '')} Fast-forwarding: nothing needs you`;
    const title = document.querySelector('#side .side-title')!;
    title.insertAdjacentHTML('afterbegin', this.icons.ui('ticket', '', ''));
    this.modeBtn.addEventListener('click', () => {
      const order = ['queue', 'tap', 'draw'] as const;
      cfg.controls.valetMode = order[(order.indexOf(cfg.controls.valetMode) + 1) % order.length];
      this.view().pendingCar = null;
      this.refreshMode();
    });
    this.pauseBtn.addEventListener('click', () => this.togglePause());
    document.getElementById('restart-btn')!.addEventListener('click', handlers.restart);
    document.getElementById('tune-btn')!.addEventListener('click', handlers.tune);
    const help = document.getElementById('help')!;
    document.getElementById('help-btn')!.addEventListener('click', () => help.classList.toggle('hidden'));
    help.addEventListener('click', () => help.classList.add('hidden'));
    window.addEventListener('keydown', (e) => { if (e.code === 'Space') { e.preventDefault(); this.togglePause(); } });
    this.refreshMode();
  }

  private setIconButton(id: string, icon: string, title: string, fallback: string) {
    const b = document.getElementById(id)!;
    b.innerHTML = this.icons.ui(icon, title, fallback);
    b.title = title;
    b.setAttribute('aria-label', title);
  }

  attachSound(sfx: Sfx) {
    const btn = document.getElementById('mute-btn') as HTMLButtonElement;
    const show = () => {
      btn.innerHTML = sfx.muted ? this.icons.ui('soundOff', 'Sound off', 'Sound off') : this.icons.ui('soundOn', 'Sound on', 'Sound on');
      btn.title = sfx.muted ? 'Sound off' : 'Sound on';
    };
    btn.addEventListener('click', () => { sfx.setMuted(!sfx.muted); show(); });
    show();
  }

  togglePause() {
    this.paused = !this.paused;
    this.pauseBtn.innerHTML = this.paused ? this.icons.ui('play', 'Resume', '▶') : this.icons.ui('pause', 'Pause', '❚❚');
    this.pauseBtn.title = this.paused ? 'Resume' : 'Pause';
  }

  refreshMode() {
    const names = { queue: 'Queue', tap: 'Tap', draw: 'Draw' } as const;
    const icon = { queue: 'modeQueue', tap: 'modeTap', draw: 'modeDraw' } as const;
    const m = this.cfg.controls.valetMode;
    const ic = this.icons.ui(icon[m], '');
    this.modeBtn.innerHTML = ic ? `${ic}<span>${names[m]}</span>` : `Valets: ${names[m]}`;
    this.modeBtn.title = `Valet controls: ${names[m]} (tap to switch)`;
  }

  showShop(o: {
    title: string;
    stars: number;
    summary: [string, string, string][];
    bank: number;
    nextLabel: string;
    note: string;
    items: { id: string; name: string; description: string; current: string; cost: number | null; affordable: boolean }[];
    onBuy: (id: string) => void;
    onNext: () => void;
  }) {
    const shop = document.getElementById('shop')!;
    shop.classList.remove('hidden');
    const rows = o.summary.map(([k, v, ic]) => `<div class="row"><span>${this.icons.ui(ic, '')}${k}</span><b>${v}</b></div>`).join('');
    const items = o.items
      .map((it) => {
        const label = it.cost === null ? 'Maxed' : `$${it.cost}`;
        return `<div class="upgrade">${this.icons.upgrade(it.id)}<div class="u-text"><div class="u-name">${it.name}</div><div class="u-desc">${it.description} · now ${it.current}</div></div>
          <button data-id="${it.id}" ${it.affordable ? '' : 'disabled'}>${label}</button></div>`;
      })
      .join('');
    shop.innerHTML = `<div class="card">
      <h2>${o.title}</h2>
      ${starsHtml(o.stars)}
      <div class="summary">${rows}</div>
      <div class="bank">${this.icons.ui('bank', '', '', true)}Bank: <b>$${o.bank}</b></div>
      ${o.note ? `<div class="note">${o.note}</div>` : ''}
      <h3>${this.icons.ui('shop', '')}Upgrades</h3>
      <div class="upgrades">${items}</div>
      <button class="next">${o.nextLabel}</button>
    </div>`;
    shop.querySelectorAll<HTMLButtonElement>('.upgrade button').forEach((b) => b.addEventListener('click', () => o.onBuy(b.dataset.id!)));
    shop.querySelector<HTMLButtonElement>('.next')!.addEventListener('click', o.onNext);
  }

  showWin(o: {
    title: string;
    stars: number;
    totals: { earned: number; served: number; lost: number };
    shifts: number;
    totalStars: number;
    maxStars: number;
    onContinue: () => void;
    onNewCareer: () => void;
  }) {
    const shop = document.getElementById('shop')!;
    shop.classList.remove('hidden');
    const row = (ic: string, k: string, v: string) => `<div class="row"><span>${this.icons.ui(ic, '')}${k}</span><b>${v}</b></div>`;
    shop.innerHTML = `<div class="card win">
      ${this.icons.ui('unlock', '', '', true).replace('class="ico"', 'class="ico win-badge"')}
      <h2>${o.title}</h2>
      ${starsHtml(o.stars)}
      <p class="dim">The mall made it through its busiest day, and your valet stand ran it.</p>
      <h3>Your career</h3>
      <div class="summary">
        ${row('clock', 'Shifts worked', `${o.shifts}`)}
        ${row('cash', 'Total earned', `$${o.totals.earned}`)}
        ${row('served', 'Customers served', `${o.totals.served}`)}
        ${row('lost', 'Customers lost', `${o.totals.lost}`)}
        <div class="row"><span>Stars</span><b>${o.totalStars} / ${o.maxStars}</b></div>
      </div>
      <button class="next">Keep playing (endless)</button>
      <button class="secondary">New career</button>
    </div>`;
    shop.querySelector<HTMLButtonElement>('.next')!.addEventListener('click', o.onContinue);
    shop.querySelector<HTMLButtonElement>('.secondary')!.addEventListener('click', o.onNewCareer);
  }

  showTitle(o: {
    progress: string | null;
    onContinue: () => void;
    onNew: () => void;
    onHelp: () => void;
  }) {
    const el = document.getElementById('title')!;
    el.classList.remove('hidden');
    el.innerHTML = `<div class="card">
      <img class="title-badge app" src="${import.meta.env.BASE_URL}icons/app-icon.png" alt="" draggable="false">
      <h1>Keys Please</h1>
      <p class="tagline">Run the valet stand. Find the right car. Keep the tips coming.</p>
      ${o.progress ? `<button class="next t-continue">Continue<small>${o.progress}</small></button>` : ''}
      <button class="${o.progress ? 'secondary' : 'next'} t-new">${o.progress ? 'New career' : 'Start your first shift'}</button>
      <button class="secondary t-help">How to play</button>
    </div>`;
    const close = () => el.classList.add('hidden');
    el.querySelector('.t-continue')?.addEventListener('click', () => { close(); o.onContinue(); });
    const newBtn = el.querySelector<HTMLButtonElement>('.t-new')!;
    newBtn.addEventListener('click', () => {
      // Starting over erases progress, so ask with a second tap.
      if (o.progress && !newBtn.dataset.armed) { newBtn.dataset.armed = '1'; newBtn.textContent = 'Tap again to erase your progress'; newBtn.classList.add('danger'); return; }
      close(); o.onNew();
    });
    el.querySelector('.t-help')!.addEventListener('click', o.onHelp);
  }

  get titleOpen() { return !document.getElementById('title')!.classList.contains('hidden'); }

  setFastForward(on: boolean) {
    document.getElementById('ff')!.classList.toggle('hidden', !on);
  }

  hideShop() {
    document.getElementById('shop')!.classList.add('hidden');
  }

  reset() {
    this.tickets.innerHTML = '';
    this.ticketEls.clear();
  }

  toast(text: string, tone: 'good' | 'bad' | 'info', at?: Point) {
    const el = document.createElement('div');
    el.className = `toast ${tone}`;
    el.textContent = text;
    if (at) {
      const s = this.view().worldToScreen(at);
      el.classList.add('float');
      el.style.left = `${s.x}px`;
      el.style.top = `${s.y}px`;
      document.body.appendChild(el);
    } else {
      // Don't stack identical messages.
      if ([...this.toasts.children].some((c) => c.textContent === text)) return;
      this.toasts.appendChild(el);
    }
    setTimeout(() => el.remove(), 1800);
  }

  /** Numbered order badges on queued cars and their target spots. */
  private updateBadges() {
    const w = this.world();
    const view = this.view();
    let used = 0;
    const badge = (x: number, z: number, text: string, color: string, outline: boolean) => {
      let el = this.badgePool[used];
      if (!el) { el = document.createElement('div'); el.className = 'badge'; this.badgeLayer.appendChild(el); this.badgePool.push(el); }
      used++;
      const s = view.worldToScreen({ x, z });
      el.style.display = 'flex';
      el.style.left = `${s.x}px`;
      el.style.top = `${s.y}px`;
      el.textContent = text;
      el.style.background = outline ? 'rgba(20,22,26,0.75)' : color;
      el.style.borderColor = color;
      el.style.color = outline ? color : '#fff';
    };
    // Orders a valet is on: valet color. Orders waiting for a free valet: numbered in line order.
    for (const v of w.valets) {
      if (!v.current || v.state === 'inCar') continue;
      const color = view.valetColor(v.id);
      const car = w.cars.get(v.current.carId);
      if (car) badge(car.x, car.z, '→', color, false);
      const d = w.lot.nodes[v.current.dest];
      badge(d.x, d.z, '→', color, true);
    }
    const neutral = '#8a93a0';
    w.orders.forEach((o, i) => {
      const car = w.cars.get(o.carId);
      if (car) badge(car.x, car.z, String(i + 1), neutral, false);
      const d = w.lot.nodes[o.dest];
      badge(d.x, d.z, String(i + 1), neutral, true);
    });
    for (let i = used; i < this.badgePool.length; i++) this.badgePool[i].style.display = 'none';

    // Reason-for-visit labels on cars at the curb (the drop-off ticket).
    let usedL = 0;
    if (this.cfg.view.storeLabelAtCurb) {
      for (const car of w.cars.values()) {
        const atCurb = car.state === 'waitingDropoff' || (car.state === 'awaitingDrive' && !car.requested) || car.state === 'arriving';
        if (!atCurb) continue;
        let el = this.labelPool[usedL];
        if (!el) { el = document.createElement('div'); el.className = 'store-label'; this.badgeLayer.appendChild(el); this.labelPool.push(el); }
        usedL++;
        const st = w.storeOf(car);
        const p = view.worldToScreen({ x: car.x, z: car.z });
        el.style.display = 'flex';
        el.style.left = `${p.x}px`;
        el.style.top = `${p.y - 26}px`;
        el.style.borderColor = st.color;
        const html = `${this.icons.store(car.store, false)}<b style="color:${st.color}">${car.store}</b> <span>${formatStay(st.stayMin, st.stayMax)}</span>`;
        if (el.dataset.html !== html) { el.innerHTML = html; el.dataset.html = html; }
      }
    }
    for (let i = usedL; i < this.labelPool.length; i++) this.labelPool[i].style.display = 'none';
  }

  update() {
    this.updateBadges();
    const w = this.world();
    const s = w.stats;
    const free = w.lot.stalls.filter((id) => w.lot.nodes[id].occupant === null).length;
    const c = this.career();
    const restartBtn = document.getElementById('restart-btn') as HTMLButtonElement;
    const restartTitle = c ? 'Restart shift' : 'New shift';
    if (restartBtn.title !== restartTitle) this.setIconButton('restart-btn', 'restart', restartTitle, restartTitle);
    // Each stat: icon + value (word as tooltip), or "value word" when icons are off.
    const stat = (icon: string, value: string, word: string, cls = '') => {
      const ic = this.icons.ui(icon, word);
      return `<span class="st ${cls}" title="${word}">${ic ? `${ic}${value}` : `${value} ${word}`}</span>`;
    };
    const parts: string[] = [];
    if (c && w.maxArrivals !== null) {
      parts.push(`<span class="shift">${stat('clock', shiftName(this.cfg, c, c.shift), '')}</span>`);
      parts.push(stat('customers', `${Math.min(w.arrivals, w.maxArrivals)}/${w.maxArrivals}`, 'customers'));
      parts.push(stat('bank', `$${c.bank}`, 'bank'));
    }
    parts.push(`<b>${stat('cash', `$${s.earnings}`, 'earned this shift')}</b>`);
    parts.push(`<span class="dim">${stat('tip', `$${s.tips}`, 'tips')} ${stat('parking', `$${s.fees}`, 'parking')}</span>`);
    parts.push(stat('served', `${s.served}`, 'served'));
    parts.push(stat('lost', `${s.lost}`, 'lost', s.lost ? 'warn' : ''));
    parts.push(stat('wrongKeys', `${s.wrongKeys}`, 'wrong keys', s.wrongKeys ? 'warn' : ''));
    parts.push(stat('stalls', `${free}/${w.lot.stalls.length}`, 'stalls free'));
    if (w.queue) parts.push(stat('street', `${w.queue}`, 'waiting on the street', 'warn'));
    parts.push(`<span class="dim seed">seed ${w.seed}</span>`);
    const html = parts.join(' ');
    if (this.stats.dataset.html !== html) { this.stats.innerHTML = html; this.stats.dataset.html = html; }

    // Pickup tickets: oldest first.
    const live = [...w.tickets.values()].sort((a, b) => b.age - a.age);
    const ids = new Set(live.map((t) => t.id));
    for (const [id, el] of this.ticketEls) if (!ids.has(id)) { el.remove(); this.ticketEls.delete(id); }
    for (const t of live) {
      let el = this.ticketEls.get(t.id);
      if (!el) {
        el = document.createElement('div');
        el.className = 'ticket';
        el.innerHTML = `<div class="t-label">${this.icons.store(t.store, false)}<span class="t-store"></span></div><div class="t-desc"></div><div class="t-bar"><i></i></div>`;
        el.querySelector('.t-desc')!.textContent = t.description;
        const storeEl = el.querySelector('.t-store') as HTMLElement;
        storeEl.textContent = t.store.toUpperCase();
        storeEl.style.color = w.cfg.stores[t.store]?.color ?? '';
        this.tickets.appendChild(el);
        this.ticketEls.set(t.id, el);
      }
      const left = Math.max(0, 1 - t.age / t.patience);
      const bar = el.querySelector('.t-bar i') as HTMLElement;
      bar.style.width = `${left * 100}%`;
      el.classList.toggle('angry', t.angry);
      el.classList.toggle('urgent', !t.angry && left < 0.33);
    }
    document.getElementById('pickup-count')!.textContent = live.length ? `(${live.length})` : '';
    // If some tickets are scrolled out of view, say so.
    const side = document.getElementById('side')!;
    const bottom = side.getBoundingClientRect().bottom;
    const hidden = [...this.ticketEls.values()].filter((e) => e.getBoundingClientRect().bottom > bottom + 1).length;
    const more = document.getElementById('more-tickets')!;
    const moreHtml = hidden ? `${this.icons.ui('more', '', '▼')} ${hidden} more` : '';
    if (more.dataset.html !== moreHtml) { more.innerHTML = moreHtml; more.dataset.html = moreHtml; }
    more.style.display = hidden ? 'block' : 'none';
    // Keep DOM order matching urgency.
    live.forEach((t) => this.tickets.appendChild(this.ticketEls.get(t.id)!));
    if (!live.length) {
      if (!this.tickets.querySelector('.empty')) this.tickets.insertAdjacentHTML('beforeend', '<div class="empty">No pickups yet</div>');
    } else {
      this.tickets.querySelector('.empty')?.remove();
    }
  }
}

function starsHtml(n: number): string {
  return `<div class="stars" aria-label="${n} of 3 stars">${[1, 2, 3].map((i) => `<span class="${i <= n ? 'on' : ''}">★</span>`).join('')}</div>`;
}

/** "~20–40s" or "~2–3 min": an estimate, never an exact timer. */
export function formatStay(min: number, max: number): string {
  if (max < 90) return `~${Math.round(min / 5) * 5}–${Math.round(max / 5) * 5}s`;
  const a = Math.max(1, Math.round(min / 60));
  const b = Math.max(a, Math.round(max / 60));
  return a === b ? `~${a} min` : `~${a}–${b} min`;
}
