// Every tunable number and color for the sandbox lives here.
// The in-game Tuning panel edits this object live; "Save" stores it in localStorage.
// Values marked (restart) only take effect after pressing Restart.

export const defaultConfig = {
  sim: {
    /** 1 = real time. Lower to study a rush in slow motion, raise to fast-forward. */
    timeScale: 1,
  },
  controls: {
    /**
     * 'queue' = tap a car, then tap where it goes: that's one numbered order. Tap a queued car to cancel it.
     * 'draw'  = drag a path from a valet to a car, then drag the car to a spot.
     * 'tap'   = tap a car (nearest free valet runs there), then drag the car to a spot.
     */
    valetMode: 'queue' as 'queue' | 'draw' | 'tap',
    /** In queue mode, how close a tap must be to an empty stall or curb spot to pick it. */
    destTapRadius: 3.2,
    /** How close (world units) a drawn line must pass to a lane node to snap onto it. */
    snapRadius: 3.2,
    /** How close the end of a drive line must be to a stall/curb spot to target it. */
    destSnapRadius: 4.5,
    /** How close a touch must be to grab a car or valet. */
    pickRadius: 2.6,
    /** Shorter drags than this count as a tap. */
    minDragDistance: 0.8,
  },
  valet: {
    count: 2, // (restart)
    walkSpeed: 5.5,
    boardTime: 0.5,
    keyFailTime: 1.4,
    /** When a valet runs out of orders, walk back to the desk after waiting returnDelay seconds. */
    autoReturnToDesk: true,
    returnDelay: 2.5,
    /** Queue mode: max orders waiting for a free valet. */
    maxPendingOrders: 6,
  },
  car: {
    driveSpeed: 9,
    reverseSpeed: 4.5,
    turnRate: 9,
    yieldDistance: 5.5,
    yieldTimeout: 2.5,
    arrivalSpeed: 10,
  },
  traffic: {
    /** Average seconds between arrivals. */
    spawnInterval: 10,
    spawnJitter: 4,
    startParked: 4, // (restart)
  },
  customers: {
    pickupPatience: 45,
    dropoffPatience: 40,
    /** How long an arriving driver waits on the street for a curb spot before leaving. */
    streetPatience: 30,
    maxTip: 20,
    minTip: 2,
    handoffTime: 0.8,
    /** If every curb spot stays busy this long, the customer walks out to their car in the curb lane. */
    laneHandoffAfter: 4,
  },
  lot: {
    /** Grass strip with trees past the last row of stalls. (restart) */
    planterStrip: 3.5,
    stallsPerRow: 8, // (restart)
    rowPairs: 2, // (restart) each pair = two stall rows sharing one aisle
    stallWidth: 3, // (restart)
    stallDepth: 5.5, // (restart)
    aisleWidth: 7, // (restart)
    sideLaneWidth: 7, // (restart)
    curbSpots: 3, // (restart)
    /** Distance between neighboring curb spots (they're centered on the desk). (restart) */
    curbSpacing: 6.4,
    /** Rows are drawn at least this many stalls long; unopened stalls are coned off. (restart) */
    layoutRowLength: 12,
    /** How much of the mall building is in frame (world units). Less = bigger cars. (restart) */
    mallVisible: 2.2,
    /** Curb spots (from the exit end) that arrivals never use, so pickups always have somewhere to go. */
    pickupOnlySpots: 0, // (restart)
  },
  view: {
    /** In a portrait window, rotate the lot so its long side runs vertically. */
    rotateInPortrait: true,
    /** Name on a sign over the main entrance (empty = no sign). */
    mallName: '',
    /** Valet podium distance from the entrance (keeps it out from under the canopy). */
    podiumOffset: 6,
    /** Trees along the far edge: spacing in world units (0 = none). */
    treeSpacing: 6,
    /** Camera lean from straight down, in degrees. 0 = flat top-down; ~35 shows car sides and depth. */
    cameraTiltDeg: 35,
    padding: 0.6,
    /** Debug: ring the car a pickup ticket belongs to (turn off to test identification). */
    highlightRequestedCars: false,
    /** Small store-colored dot on parked cars' roofs (off = you have to remember). */
    storeDotOnParked: true,
    /** Store label + stay estimate over cars waiting at the curb. */
    storeLabelAtCurb: true,
    showGraph: false,
  },
  colors: {
    background: '#7fa862',
    grass: '#86ad68',
    grassDark: '#76a05a',
    treeLeaves: '#4f8a4a',
    treeLeavesAlt: '#6a9e45',
    treeTrunk: '#7a5a3c',
    planterEdge: '#b9b3a5',
    asphalt: '#545a64',
    stallLine: '#f1eee5',
    laneMark: '#e2c25a',
    arrow: '#efece2',
    sidewalk: '#cfc9bc',
    curbEdge: '#e8e4da',
    mall: '#e6dac8',
    mallTrim: '#b9a78f',
    mallDoor: '#9fd3e8',
    canopy: '#2f5d7c',
    signBack: '#2f5d7c',
    signText: '#fff7e6',
    desk: '#6b4f3a',
    podium: '#2f5d7c',
    umbrella: '#e0b84a',
    curbSpot: '#66717f',
    valetZone: '#e2c25a',
    closedStall: '#4c5059',
    cone: '#f07b2a',
    pickupSpot: '#4f7a5f',
    valet: '#d9473f',
    valetSelected: '#ffffff',
    rawLine: '#ffffff',
    routeLine: '#5ad1ff',
    routeInvalid: '#ff5a5a',
    walkLine: '#ffd166',
    awaitingRing: '#5ad1ff',
    waitingMarker: '#ffd166',
    requestedRing: '#ff4fd8',
    pendingRing: '#ffffff',
  },
  /**
   * Why customers come. Stay times are in seconds; the ticket shows the min–max range as the estimate.
   * weight = how often this store's customers show up. tipMultiplier scales their tips.
   */
  stores: {
    Gym: { stayMin: 10, stayMax: 20, weight: 3, tipMultiplier: 0.7, color: '#4fc3f7' },
    Diner: { stayMin: 22, stayMax: 40, weight: 3, tipMultiplier: 1, color: '#ffb74d' },
    Steakhouse: { stayMin: 55, stayMax: 85, weight: 2, tipMultiplier: 1.6, color: '#e57373' },
    Movie: { stayMin: 70, stayMax: 100, weight: 2, tipMultiplier: 1.1, color: '#ba68c8' },
  } as Record<string, { stayMin: number; stayMax: number; weight: number; tipMultiplier: number; color: string }>,
  economy: {
    /** Parking fee in $ per minute a car spends parked. */
    parkingRatePerMinute: 4,
  },
  /**
   * Career mode: start tiny, earn money each shift, buy upgrades between shifts.
   * Each upgrade's `costs` has one price per level; buying the last level maxes it out.
   */
  career: {
    enabled: true,
    /** The career's finish line: the shift after you buy the last upgrade is the big one. Beat it to win (you can keep playing after). */
    finalShiftName: 'Black Friday',
    /** The final shift has this many times the usual customers, arriving this much more often (lower = faster). */
    finalCustomerMultiplier: 1.2,
    finalSpawnMultiplier: 0.85,
    /** Stars per shift by share of customers served: 2 stars at the first value, 3 at the second. */
    starThresholds: [0.85, 0.95] as [number, number],
    /** Customers in shift 1, and how many more each shift after. */
    baseCustomers: 8,
    customersPerShift: 2,
    /** Seconds between arrivals in shift 1, how much faster each shift, and the floor. */
    baseSpawnInterval: 7.5,
    spawnIntervalStep: 0.5,
    minSpawnInterval: 3,
    /** Once the last customer is parked, everyone still inside leaves within this window (seconds). */
    closingMin: 3,
    /**
     * Seconds of valet work per closing-time pickup. Exits are spaced by this divided by the
     * number of valets (1 valet: every 12s, 2 valets: every 6s), so the end of a shift flows
     * at the pace your crew can actually handle, like the start does.
     */
    closingSecondsPerPickup: 12,
    /** Nobody stays later than this after closing starts. */
    closingMax: 150,
    /** After closing, pickup customers are this much more patient (it's late, nobody's rushing). */
    closingPatienceMultiplier: 1.5,
    /** Speed the game up while nothing needs you (no tickets, orders or cars at the curb). 1 = off. */
    idleFastForward: 4,
    /**
     * Cars start plain ("Red sedan") and gain identifying extras as shifts go on.
     * Shift number at which each extra starts appearing (sandbox mode always uses all of them).
     */
    extraUnlocks: { contrastRoof: 3, stripes: 3, roofRack: 6, roofBox: 6, spoiler: 10 } as Record<string, number>,
    /** Chance a car has an extra in the first shift extras appear, and how much it rises per shift after (capped at carExtras.extraChance). */
    extraChanceStart: 0.2,
    extraChancePerShift: 0.04,
    startValets: 1,
    startCurbSpots: 2,
    /** Lot layouts by level: [stalls per row, row pairs]. Level 0 = 4×1 = 8 stalls. */
    /** Longer rows (not more rows) keep cars big on a phone. 8 → 32 stalls. */
    lotLevels: [[4, 1], [6, 1], [8, 1], [10, 1], [12, 1], [14, 1], [16, 1]] as [number, number][],
    upgrades: {
      valet: { name: 'Hire a valet', description: '+1 valet', costs: [100, 280, 600] },
      lot: {
    /** Grass strip with trees past the last row of stalls. (restart) */
    planterStrip: 3.5, name: 'Expand the lot', description: 'Opens 4 more stalls', costs: [80, 140, 220, 360, 520, 720] },
      curb: { name: 'Widen the curb', description: '+1 curb spot', costs: [90, 200, 360] },
      shoes: { name: 'Running shoes', description: '+15% valet walking speed', costs: [60, 120, 200] },
      keyboard: { name: 'Key board', description: "Parked cars show their store's color on the roof", costs: [70] },
      express: { name: 'Express curb spot', description: 'Turns one curb spot into pickups-only', costs: [110] },
    } as Record<string, { name: string; description: string; costs: number[] }>,
  },
  /** Sound effects (synthesized). Each sound's volume is 0–2; 0 turns it off. */
  audio: {
    enabled: true,
    volume: 0.8,
    /** iPhone: keep playing sounds with the ringer switch on silent (may pause other audio). */
    ignoreSilentSwitch: false,
    /** Honk when a waiting drop-off has used this share of their patience (0 = never). */
    honkAt: 0.6,
    sounds: {
      tap: 0.6, queue: 1, cancel: 1, invalid: 1,
      keys: 1, wrongKeys: 1, tip: 1, noTip: 1,
      ticket: 1, arrival: 0.7, honk: 1, angry: 1,
      closing: 1, shiftEnd: 1, purchase: 1,
    },
  },
  /**
   * UI icons: PNGs in public/icons/. Swap a file name to use different art; clear it (or set
   * enabled false) to fall back to text. Store and upgrade icons are keyed by their config id.
   */
  icons: {
    enabled: true,
    /** Icon size in the top bar and stats, in px. */
    size: 20,
    /** Icon size on tickets, curb labels and the shop. */
    largeSize: 28,
    files: {
      pause: 'pause.png', play: 'play.png', soundOn: 'sound-on.png', soundOff: 'sound-off.png',
      restart: 'restart.png', tune: 'tune.png', help: 'help.png',
      modeQueue: 'mode-queue.png', modeTap: 'mode-tap.png', modeDraw: 'mode-draw.png',
      fastForward: 'fast-forward.png', more: 'more.png', unlock: 'unlock.png', shop: 'shop.png',
      clock: 'clock.png', cash: 'cash.png', tip: 'tip.png', parking: 'parking.png', served: 'served.png',
      lost: 'lost.png', wrongKeys: 'wrong-keys.png', stalls: 'stalls.png', street: 'street.png',
      customers: 'customers.png', bank: 'bank.png', keys: 'keys.png', ticket: 'ticket.png',
    } as Record<string, string>,
    stores: { Gym: 'store-gym.png', Diner: 'store-diner.png', Steakhouse: 'store-steakhouse.png', Movie: 'store-movie.png' } as Record<string, string>,
    upgrades: {
      valet: 'upgrade-valet.png', lot: 'upgrade-lot.png', curb: 'upgrade-curb.png',
      shoes: 'upgrade-shoes.png', keyboard: 'upgrade-keyboard.png', express: 'upgrade-express.png',
    } as Record<string, string>,
  },
  /** One color per valet; their order badges use the same color. */
  valetColors: {
    valet1: '#d9473f',
    valet2: '#3f8fd9',
    valet3: '#e0a030',
    valet4: '#9b59b6',
    valet5: '#2eb872',
  } as Record<string, string>,
  /** Car paint names shown on tickets, and their colors. */
  // Paints are spread in brightness as well as hue, so neighbors stay apart for colorblind players too.
  carPaints: {
    Red: '#c8352f',
    Blue: '#2a63c9',
    Green: '#2e8f4e',
    Yellow: '#f4d23c',
    White: '#f4f3ee',
    Black: '#1e1f24',
    Orange: '#f08a24',
    Purple: '#7b4cc0',
    Silver: '#9aa4af',
  } as Record<string, string>,
  /**
   * Identifying extras. A car gets at most one; it's named on its ticket.
   * extraChance = how often a car has any extra; weight = which one.
   */
  carExtras: {
    extraChance: 0.45,
    roofRack: { label: 'with a roof rack', weight: 1 },
    roofBox: { label: 'with a roof box', weight: 1 },
    spoiler: { label: 'with a spoiler', weight: 1 },
    stripes: { label: 'with racing stripes', weight: 1 },
    contrastRoof: { label: 'with a {color} roof', weight: 1 },
  } as { extraChance: number } & Record<string, any>,
  /** Colors for car details. */
  carDetail: {
    glass: '#253a52',
    tire: '#16171a',
    headlight: '#fff3c4',
    taillight: '#e0392f',
    bed: '#3b3d42',
    rack: '#24262b',
    roofBox: '#2c3038',
    roofBoxLight: '#c3c9d1',
    lightStripe: '#f6f5f0',
    darkStripe: '#1c1d22',
  },
};

export type Config = typeof defaultConfig;

export type BodyType = 'sedan' | 'SUV' | 'pickup' | 'hatchback' | 'van';

/**
 * Footprint and silhouette per body type (length along the car's forward axis, meters-ish).
 * From above, the glass cabin's size and position is what tells body types apart:
 * sedan = cabin in the middle, hatchback = short with cabin at the back, SUV = long cabin to the back,
 * van = cabin nearly end to end, pickup = cabin up front with an open bed behind.
 */
export const bodyTypes: Record<BodyType, { length: number; width: number; height: number; cabinLength: number; cabinHeight: number; cabinOffset: number; bed?: number }> = {
  sedan: { length: 4.5, width: 1.8, height: 0.62, cabinLength: 2.1, cabinHeight: 0.5, cabinOffset: -0.2 },
  SUV: { length: 4.8, width: 2.0, height: 0.85, cabinLength: 3.0, cabinHeight: 0.6, cabinOffset: -0.7 },
  pickup: { length: 5.3, width: 2.0, height: 0.85, cabinLength: 1.6, cabinHeight: 0.6, cabinOffset: 0.75, bed: 2.35 },
  hatchback: { length: 3.8, width: 1.75, height: 0.65, cabinLength: 2.1, cabinHeight: 0.52, cabinOffset: -0.75 },
  van: { length: 5.0, width: 2.0, height: 1.05, cabinLength: 4.0, cabinHeight: 0.5, cabinOffset: -0.4 },
};

const STORAGE_KEY = 'keys-please.config.v1';

function deepMerge<T>(base: T, patch: unknown): T {
  if (typeof base !== 'object' || base === null || typeof patch !== 'object' || patch === null) return base;
  const out: any = Array.isArray(base) ? [...(base as any)] : { ...(base as any) };
  for (const [k, v] of Object.entries(patch as Record<string, unknown>)) {
    if (!(k in out)) continue;
    const cur = out[k];
    if (typeof cur === 'object' && cur !== null) out[k] = deepMerge(cur, v);
    else if (typeof v === typeof cur) out[k] = v;
  }
  return out;
}

export function loadConfig(): Config {
  const fresh = structuredClone(defaultConfig);
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return deepMerge(fresh, JSON.parse(raw));
  } catch {
    /* storage unavailable: use defaults */
  }
  return fresh;
}

export function saveConfig(cfg: Config): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(cfg));
    return true;
  } catch {
    return false;
  }
}

export function clearSavedConfig(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* ignore */
  }
}
