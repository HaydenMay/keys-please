import GUI from 'lil-gui';
import './style.css';
import { clearSavedConfig, defaultConfig, loadConfig, saveConfig } from './config';
import { applyCareer, buy, currentLevelText, customersThisShift, allMaxed, finishShift, isFinalShift, loadCareer, newCareer, nextCost, saveCareer, setupWorld, shiftName, upgradeProgress } from './career';
import { Sfx, type SoundName } from './audio';
import { InputController } from './input';
import { LotRenderer } from './render/renderer';
import { randomSeed } from './sim/rng';
import { World } from './sim/world';
import { Hud } from './ui';
import { Tutorial } from './tutorial';

const cfg = loadConfig();
const stage = document.getElementById('stage')!;

const params = new URLSearchParams(location.search);
let seed = Number(params.get('seed')) || randomSeed();
// Dev tools (Tune panel, seed): ?dev turns them on and remembers it on this device, ?dev=0 turns them off.
const DEV_KEY = 'keys-please.dev';
if (params.has('dev')) { try { params.get('dev') === '0' ? localStorage.removeItem(DEV_KEY) : localStorage.setItem(DEV_KEY, '1'); } catch { /* ignore */ } }
let dev = false;
try { dev = localStorage.getItem(DEV_KEY) === '1'; } catch { /* ignore */ }
document.body.classList.toggle('dev', dev);

let career = loadCareer();
if (!career.won && career.finalAt === null && allMaxed(cfg, career)) { career.finalAt = career.shift; saveCareer(career); }
let shopOpen = false;

function makeWorld(): World {
  if (cfg.career.enabled) applyCareer(cfg, career);
  const w = new World(cfg, seed);
  if (cfg.career.enabled) setupWorld(w, cfg, career);
  return w;
}

let world = makeWorld();
let view = new LotRenderer(stage, world, cfg);
const hud = new Hud(cfg, () => world, () => view, { restart: () => restart(true), tune: () => toggleGui() }, () => (cfg.career.enabled ? career : null));
const toast = hud.toast.bind(hud);
const sfx = new Sfx(cfg);
const play = (name: SoundName) => sfx.play(name);
hud.attachSound(sfx);
const onWorldEvent = (e: import('./sim/world').SimEvent) => {
  if (e.type === 'sfx') play(e.name);
  else toast(e.text, e.tone, e.x !== undefined ? { x: e.x, z: e.z! } : undefined);
};
const tutorial = new Tutorial(cfg);
new InputController(stage, () => world, () => view, cfg, toast, play);
world.on(onWorldEvent);

function restart(newSeed: boolean) {
  if (newSeed) seed = randomSeed();
  view.dispose();
  world = makeWorld();
  gui?.controllersRecursive().forEach((c) => c.updateDisplay());
  view = new LotRenderer(stage, world, cfg);
  world.on(onWorldEvent);
  hud.reset();
  tutorial.start(career.shift);
}

new ResizeObserver(() => view.resize()).observe(stage);

// Debug handle for the console and automated play tests.
(window as any).kp = { get world() { return world; }, get view() { return view; }, cfg, sfx, hud };

// ---------- career: end of shift + shop ----------
function endShift() {
  shopOpen = true;
  play('shiftEnd');
  const s = world.stats;
  const finished = career.shift;
  const stars = finishShift(cfg, career, s);
  const wonNow = isFinalShift(career, finished) && !career.won;
  if (wonNow) { career.won = true; saveCareer(career); }
  const render = () => {
    hud.showShop({
      title: `${shiftName(cfg, career, finished)} complete`,
      stars,
      summary: [
        ['Earned', `$${s.earnings}`, 'cash'],
        ['Tips', `$${s.tips}`, 'tip'],
        ['Parking', `$${s.fees}`, 'parking'],
        ['Customers served', `${s.served}`, 'served'],
        ['Customers lost', `${s.lost}`, 'lost'],
        ['Wrong keys', `${s.wrongKeys}`, 'wrongKeys'],
      ],
      bank: career.bank,
      nextLabel: `Start ${isFinalShift(career, career.shift) ? cfg.career.finalShiftName : `shift ${career.shift}`} (${customersThisShift(cfg, career)} customers)`,
      note: shopNote(),
      items: Object.entries(cfg.career.upgrades).map(([id, u]) => {
        const cost = nextCost(cfg, career, id);
        return { id, name: u.name, description: u.description, current: currentLevelText(cfg, career, id), cost, affordable: cost !== null && career.bank >= cost };
      }),
      onBuy: (id) => { if (buy(cfg, career, id)) { play('purchase'); render(); } },
      onNext: () => {
        shopOpen = false;
        hud.hideShop();
        restart(true);
      },
    });
  };
  if (wonNow) {
    hud.showWin({
      title: `You survived ${cfg.career.finalShiftName}!`,
      stars,
      totals: career.totals,
      shifts: finished,
      totalStars: Object.values(career.stars).reduce((a, b) => a + b, 0),
      maxStars: finished * 3,
      onContinue: render,
      onNewCareer: resetCareer,
    });
  } else render();
}

/** What's left before the finale, for the shop. */
function shopNote(): string {
  const name = cfg.career.finalShiftName;
  if (isFinalShift(career, career.shift)) return `Every upgrade bought. Next up: ${name}, the busiest shift of the year.`;
  if (career.won) return '';
  const p = upgradeProgress(cfg, career);
  return `Upgrades ${p.owned}/${p.total}. Buy them all to unlock ${name}.`;
}

function showTitle() {
  const totalStars = Object.values(career.stars).reduce((a, b) => a + b, 0);
  const started = career.shift > 1 || career.bank > 0;
  hud.showTitle({
    progress: cfg.career.enabled && started ? `${shiftName(cfg, career, career.shift)} · $${career.bank} banked · ${totalStars} ★` : null,
    onContinue: () => restart(true),
    onNew: () => resetCareer(),
    onHelp: () => document.getElementById('help')!.classList.remove('hidden'),
  });
}
showTitle();

function resetCareer() {
  career = newCareer();
  saveCareer(career);
  shopOpen = false;
  hud.hideShop();
  restart(true);
}

// ---------- tuning panel ----------
var gui = new GUI({ title: 'Tuning' });
gui.hide();
function toggleGui() {
  if (gui._hidden) gui.show();
  else gui.hide();
}
const ranges: Record<string, [number, number, number]> = {
  timeScale: [0.1, 4, 0.1], snapRadius: [0.5, 8, 0.1], destSnapRadius: [1, 10, 0.1], pickRadius: [1, 6, 0.1], destTapRadius: [1, 8, 0.1], maxPendingOrders: [1, 15, 1], minDragDistance: [0, 4, 0.1],
  count: [1, 5, 1], walkSpeed: [1, 15, 0.5], boardTime: [0, 3, 0.1], keyFailTime: [0, 5, 0.1], returnDelay: [0, 15, 0.5],
  driveSpeed: [2, 25, 0.5], reverseSpeed: [1, 15, 0.5], turnRate: [1, 30, 0.5], yieldDistance: [1, 12, 0.5], yieldTimeout: [0.5, 10, 0.5], arrivalSpeed: [2, 25, 0.5],
  spawnInterval: [2, 40, 0.5], spawnJitter: [0, 15, 0.5], startParked: [0, 30, 1],
  pickupPatience: [5, 180, 5], dropoffPatience: [5, 180, 5], streetPatience: [5, 180, 5], maxTip: [0, 100, 1], minTip: [0, 50, 1], handoffTime: [0, 5, 0.1], laneHandoffAfter: [0, 30, 0.5],
  stallsPerRow: [2, 16, 1], rowPairs: [1, 3, 1], stallWidth: [2.4, 4, 0.1], stallDepth: [4.5, 7, 0.1], aisleWidth: [5, 10, 0.5], sideLaneWidth: [5, 10, 0.5], curbSpots: [1, 6, 1], pickupOnlySpots: [0, 3, 1], layoutRowLength: [2, 20, 1], planterStrip: [0, 8, 0.5], treeSpacing: [0, 20, 0.5], curbSpacing: [5, 12, 0.2], mallVisible: [0, 8, 0.2],
  padding: [0, 6, 0.5], volume: [0, 1.5, 0.05], honkAt: [0, 1, 0.05], podiumOffset: [-12, 12, 0.5], cameraTiltDeg: [0, 60, 1], extraChanceStart: [0, 1, 0.05], extraChancePerShift: [0, 0.5, 0.05], extraChance: [0, 1, 0.05], closingMin: [0, 60, 1], closingSecondsPerPickup: [0, 30, 0.5], closingMax: [0, 300, 5], closingPatienceMultiplier: [1, 4, 0.1], idleFastForward: [1, 8, 0.5], stayMin: [5, 400, 5], stayMax: [5, 600, 5], weight: [0, 10, 0.5], tipMultiplier: [0, 4, 0.1], parkingRatePerMinute: [0, 20, 0.5],
};
const needsRestart = new Set(['count', 'startParked', 'stallsPerRow', 'rowPairs', 'stallWidth', 'stallDepth', 'aisleWidth', 'sideLaneWidth', 'curbSpots', 'pickupOnlySpots', 'layoutRowLength', 'mallVisible', 'curbSpacing', 'planterStrip']);

function addFolder(parent: GUI, name: string, obj: Record<string, any>) {
  const folder = parent.addFolder(name);
  folder.close();
  for (const key of Object.keys(obj)) {
    const val = obj[key];
    if (typeof val === 'object' && val !== null) { addFolder(folder, key, val); continue; }
    let ctrl;
    if (name === 'colors' || name === 'carPaints' || name === 'valetColors' || name === 'carDetail' || key === 'color') ctrl = folder.addColor(obj, key);
    else if (key === 'valetMode') ctrl = folder.add(obj, key, ['queue', 'tap', 'draw']);
    else if (typeof val === 'number' && ranges[key]) ctrl = folder.add(obj, key, ...ranges[key]);
    else ctrl = folder.add(obj, key);
    if (needsRestart.has(key)) ctrl.name(`${key} ↻`);
    ctrl.onFinishChange(() => {
      if (name === 'colors' || name === 'carPaints' || name === 'valetColors' || name === 'carDetail' || key === 'color' || key === 'showGraph' || key === 'mallName' || key === 'treeSpacing' || key === 'podiumOffset') view.rebuildStatic();
      if (name === 'view') view.resize();
      if (key === 'valetMode') hud.refreshMode();
    });
  }
}
for (const [name, obj] of Object.entries(cfg)) addFolder(gui, name, obj as Record<string, any>);
const actions = {
  'New career': () => resetCareer(),
  'Restart (same seed) ↻': () => restart(false),
  'Restart (new seed)': () => restart(true),
  'Save tuning': () => toast(saveConfig(cfg) ? 'Tuning saved on this device' : "Couldn't save here", 'info'),
  'Reset to defaults': () => {
    clearSavedConfig();
    const fresh = structuredClone(defaultConfig);
    for (const k of Object.keys(fresh) as (keyof typeof fresh)[]) Object.assign(cfg[k], fresh[k]);
    gui.controllersRecursive().forEach((c) => c.updateDisplay());
    hud.refreshMode();
    restart(false);
  },
};
for (const k of Object.keys(actions) as (keyof typeof actions)[]) gui.add(actions, k);

// ---------- loop ----------
const STEP = 1 / 60;
let acc = 0;
let last = performance.now();
function frame(now: number) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (cfg.career.enabled && !shopOpen && world.shiftOver) endShift();
  if (!hud.paused && !shopOpen && !hud.titleOpen) {
    const ff = cfg.career.enabled && world.idle ? Math.max(1, cfg.career.idleFastForward) : 1;
    hud.setFastForward(ff > 1);
    acc += dt * cfg.sim.timeScale * ff;
    while (acc >= STEP) { world.update(STEP); acc -= STEP; }
    tutorial.update(dt, world, view);
  }
  view.sync(hud.paused ? 0 : dt);
  hud.update();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
