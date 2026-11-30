// Emberwild — tuning constants. One place for every number the game balances on,
// so a reader can see the whole design at a glance.
export const WORLD = {
  width: 2600,
  height: 1900,
  tile: 52,
  trees: 46,
  rocks: 30,
  bushes: 20,
  ponds: 2,
};

export const DAY = {
  /** Seconds for one full day/night cycle. */
  lengthSeconds: 150,
  /** Day time at the start of a fresh game: early morning. */
  startTime: 0.06,
  /** Nights the player must survive to win. */
  nightsToWin: 3,
};

export const PLAYER = {
  radius: 16,
  speed: 175,
  maxHealth: 100,
  maxHunger: 100,
  /** Hunger drained per second. */
  hungerDrain: 0.34,
  /** Health regained per second while well fed. */
  regenPerSecond: 1.6,
  /** Health lost per second while starving. */
  starvePerSecond: 2.2,
  gatherReach: 92,
  attackReach: 96,
  attackCooldown: 0.45,
  attackDamage: 5,
  axeAttackDamage: 12,
};

/** Gathering: seconds per node, and what each node yields. */
export const GATHER = {
  treeSeconds: 2.4,
  treeSecondsWithAxe: 1.2,
  rockSeconds: 2.8,
  rockSecondsWithAxe: 1.5,
  bushSeconds: 0.9,
  treeYield: { wood: 3 },
  rockYield: { stone: 3 },
  bushYield: { berry: 2 },
  /** Seconds before a harvested node grows back somewhere new. */
  regrowSeconds: 110,
};

export const ENEMY = {
  baseHealth: 20,
  baseSpeed: 92,
  speedPerNight: 9,
  damage: 8,
  attackCooldown: 1.0,
  touchRadius: 34,
  /** How many gloomlings a night can hold, plus one per night survived. */
  baseCount: 3,
  /** Campfire light radius that hurts and repels gloomlings. */
  fireRepelRadius: 130,
  fireDamagePerSecond: 14,
};

export const BUILD = {
  campfireLightRadius: 190,
  placeReach: 280,
  wallSize: 46,
};

export const FOOD = {
  berryHunger: 18,
  berryHealth: 4,
  mealHunger: 48,
  mealHealth: 12,
};

/** Viewport the game is designed around; the canvas scales to the window. */
export const VIEW = { width: 1280, height: 800 };
