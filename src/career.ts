// Career mode: a run of shifts. Money earned in a shift is banked and spent on fixed,
// always-available upgrades between shifts. No randomness in what's offered.

import type { Config } from './config';
import { extraIds } from './sim/carLook';
import type { World } from './sim/world';

export interface CareerState {
  shift: number;
  bank: number;
  levels: Record<string, number>;
  /** Beat the final shift. */
  won: boolean;
  /** The shift that is the finale, set when the last upgrade is bought. */
  finalAt: number | null;
  /** Best stars earned per shift number. */
  stars: Record<number, number>;
  totals: { earned: number; served: number; lost: number };
}

const KEY = 'keys-please.career.v1';

export function newCareer(): CareerState {
  return { shift: 1, bank: 0, levels: {}, won: false, finalAt: null, stars: {}, totals: { earned: 0, served: 0, lost: 0 } };
}

export function loadCareer(): CareerState {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const s = JSON.parse(raw);
      if (typeof s.shift === 'number' && typeof s.bank === 'number')
        return { ...newCareer(), ...s, finalAt: s.finalAt ?? null, levels: s.levels ?? {}, stars: s.stars ?? {}, totals: { ...newCareer().totals, ...(s.totals ?? {}) } };
    }
  } catch {
    /* storage unavailable */
  }
  return newCareer();
}

export function saveCareer(state: CareerState) {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    /* ignore */
  }
}

export function level(state: CareerState, id: string): number {
  return state.levels[id] ?? 0;
}

/** Next price for an upgrade, or null when it's maxed out. */
export function nextCost(cfg: Config, state: CareerState, id: string): number | null {
  const up = cfg.career.upgrades[id];
  if (!up) return null;
  const lv = level(state, id);
  if (id === 'lot') {
    // Lot levels are capped by how many layouts exist.
    if (lv >= cfg.career.lotLevels.length - 1) return null;
  }
  return lv < up.costs.length ? up.costs[lv] : null;
}

export function buy(cfg: Config, state: CareerState, id: string): boolean {
  const cost = nextCost(cfg, state, id);
  if (cost === null || state.bank < cost) return false;
  state.bank -= cost;
  state.levels[id] = level(state, id) + 1;
  // Last upgrade bought: the next shift is the finale.
  if (!state.won && state.finalAt === null && allMaxed(cfg, state)) state.finalAt = state.shift;
  saveCareer(state);
  return true;
}

/** Highest level an upgrade can reach. */
export function maxLevel(cfg: Config, id: string): number {
  const n = cfg.career.upgrades[id]?.costs.length ?? 0;
  return id === 'lot' ? Math.min(n, cfg.career.lotLevels.length - 1) : n;
}

/** Upgrade levels bought so far, out of the total. */
export function upgradeProgress(cfg: Config, state: CareerState): { owned: number; total: number } {
  let owned = 0, total = 0;
  for (const id of Object.keys(cfg.career.upgrades)) {
    const max = maxLevel(cfg, id);
    total += max;
    owned += Math.min(level(state, id), max);
  }
  return { owned, total };
}

export function allMaxed(cfg: Config, state: CareerState): boolean {
  const p = upgradeProgress(cfg, state);
  return p.owned >= p.total;
}

export function isFinalShift(state: CareerState, shift: number): boolean {
  return state.finalAt === shift;
}

export function shiftName(cfg: Config, state: CareerState, shift: number): string {
  return isFinalShift(state, shift) ? cfg.career.finalShiftName : `Shift ${shift}`;
}

export function customersThisShift(cfg: Config, state: CareerState): number {
  const base = cfg.career.baseCustomers + cfg.career.customersPerShift * (state.shift - 1);
  return Math.max(1, Math.round(base * (isFinalShift(state, state.shift) ? cfg.career.finalCustomerMultiplier : 1)));
}

/** 1–3 stars from the share of customers served. */
export function starsFor(cfg: Config, served: number, lost: number): number {
  const total = served + lost;
  const share = total ? served / total : 1;
  const [two, three] = cfg.career.starThresholds;
  return share >= three ? 3 : share >= two ? 2 : 1;
}

/** Bank a finished shift: money, totals and best stars. Returns the stars earned. */
export function finishShift(cfg: Config, state: CareerState, s: { earnings: number; served: number; lost: number }): number {
  const stars = starsFor(cfg, s.served, s.lost);
  state.bank += s.earnings;
  state.totals.earned += s.earnings;
  state.totals.served += s.served;
  state.totals.lost += s.lost;
  state.stars[state.shift] = Math.max(state.stars[state.shift] ?? 0, stars);
  state.shift++;
  saveCareer(state);
  return stars;
}

/** Write the career's lot, valets and pacing into the live config before a shift starts. */
export function applyCareer(cfg: Config, state: CareerState) {
  const C = cfg.career;
  const lotLv = Math.min(level(state, 'lot'), C.lotLevels.length - 1);
  const [perRow, pairs] = C.lotLevels[lotLv];
  cfg.lot.stallsPerRow = perRow;
  cfg.lot.rowPairs = pairs;
  cfg.lot.curbSpots = C.startCurbSpots + level(state, 'curb');
  // Express curb spot converts an existing curb spot (always leaves at least one for drop-offs).
  cfg.lot.pickupOnlySpots = Math.min(level(state, 'express'), Math.max(0, cfg.lot.curbSpots - 1));
  cfg.valet.count = C.startValets + level(state, 'valet');
  cfg.traffic.spawnInterval = Math.max(C.minSpawnInterval, C.baseSpawnInterval - C.spawnIntervalStep * (state.shift - 1)) * (isFinalShift(state, state.shift) ? C.finalSpawnMultiplier : 1);
  cfg.traffic.startParked = 0;
}

/** Per-world settings that aren't plain config (shift length, shoe speed). */
export function setupWorld(world: World, cfg: Config, state: CareerState) {
  world.maxArrivals = customersThisShift(cfg, state);
  world.walkMultiplier = 1 + 0.15 * level(state, 'shoes');
  world.showStoreDots = level(state, 'keyboard') > 0;
  const ex = extrasForShift(cfg, state.shift);
  world.allowedExtras = ex.allowed;
  world.extraChance = ex.chance;
}

/** Short "what you have now" text for the shop. */
export function currentLevelText(cfg: Config, state: CareerState, id: string): string {
  switch (id) {
    case 'valet': { const n = cfg.career.startValets + level(state, 'valet'); return `${n} valet${n === 1 ? '' : 's'}`; }
    case 'lot': {
      const [a, b] = cfg.career.lotLevels[Math.min(level(state, 'lot'), cfg.career.lotLevels.length - 1)];
      return `${a * b * 2} stalls`;
    }
    case 'curb': return `${cfg.career.startCurbSpots + level(state, 'curb')} curb spots`;
    case 'shoes': return `+${15 * level(state, 'shoes')}% speed`;
    case 'keyboard': return level(state, 'keyboard') ? 'roof colors on' : 'memory only';
    case 'express': return level(state, 'express') ? '1 express spot' : 'none';
    default: return `level ${level(state, id)}`;
  }
}

/** Car extras that can appear in a given shift, and how often. */
export function extrasForShift(cfg: Config, shift: number): { allowed: string[]; chance: number } {
  const unlocks = cfg.career.extraUnlocks;
  const allowed = extraIds(cfg).filter((id) => (unlocks[id] ?? 1) <= shift);
  if (!allowed.length) return { allowed, chance: 0 };
  const first = Math.min(...allowed.map((id) => unlocks[id] ?? 1));
  const chance = Math.min(cfg.carExtras.extraChance, cfg.career.extraChanceStart + cfg.career.extraChancePerShift * (shift - first));
  return { allowed, chance };
}
