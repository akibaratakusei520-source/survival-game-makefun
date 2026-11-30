// Emberwild — the world: terrain, ponds, resource nodes (trees, rocks, berry
// bushes) and player-built structures (campfires, wood walls). Generation is
// seeded, so the same seed always grows the same grove.
import { WORLD, GATHER, BUILD } from './config.js';
import { mulberry32, randInt, randRange, randPick, clamp, distance } from './random.js';

export const NODE_TREE = 'tree';
export const NODE_ROCK = 'rock';
export const NODE_BUSH = 'bush';

/** A harvestable node: a tree, a rock or a berry bush. */
class ResourceNode {
  constructor(kind, x, y, rng) {
    this.kind = kind;
    this.x = x;
    this.y = y;
    this.radius = kind === NODE_TREE ? 22 : kind === NODE_ROCK ? 24 : 20;
    /** 1 = full, 0 = harvested (a stump, rubble, a bare bush). */
    this.amount = 1;
    this.regrowAt = 0;
    /** Deterministic visual variety, fixed at generation. */
    this.variant = rng();
    this.swayPhase = rng() * Math.PI * 2;
  }

  get harvested() {
    return this.amount <= 0;
  }
}

export class World {
  constructor(seed) {
    this.seed = seed;
    this.rng = mulberry32(seed);
    this.nodes = [];
    this.ponds = [];
    this.flowers = [];
    this.structures = []; // { kind: 'campfire' | 'wall', x, y, ... }
    this.time = 0;
    this._generate();
  }

  _generate() {
    const rng = this.rng;
    // Ponds first: nodes keep clear of them, and the spawn clearing stays dry.
    for (let i = 0; i < WORLD.ponds; i += 1) {
      let pond = null;
      for (let tries = 0; tries < 40 && !pond; tries += 1) {
        const candidate = {
          x: randRange(rng, 500, WORLD.width - 500),
          y: randRange(rng, 420, WORLD.height - 420),
          rx: randRange(rng, 130, 210),
          ry: randRange(rng, 85, 130),
        };
        if (distance(candidate.x, candidate.y, WORLD.width / 2, WORLD.height / 2) > 320) pond = candidate;
      }
      if (pond) this.ponds.push(pond);
    }
    const clearOfPonds = (x, y, pad) =>
      this.ponds.every((p) => {
        const dx = (x - p.x) / (p.rx + pad);
        const dy = (y - p.y) / (p.ry + pad);
        return dx * dx + dy * dy > 1;
      });
    const farFromSpawn = (x, y) =>
      distance(x, y, WORLD.width / 2, WORLD.height / 2) > 130;

    const place = (kind, count, minGap) => {
      let placed = 0;
      let tries = 0;
      while (placed < count && tries < count * 40) {
        tries += 1;
        const x = randRange(rng, 70, WORLD.width - 70);
        const y = randRange(rng, 70, WORLD.height - 70);
        if (!clearOfPonds(x, y, 60) || !farFromSpawn(x, y)) continue;
        if (this.nodes.some((n) => distance(n.x, n.y, x, y) < minGap)) continue;
        this.nodes.push(new ResourceNode(kind, x, y, rng));
        placed += 1;
      }
    };
    place(NODE_TREE, WORLD.trees, 95);
    place(NODE_ROCK, WORLD.rocks, 90);
    place(NODE_BUSH, WORLD.bushes, 85);

    // Flower speckles for the meadow, purely decorative.
    for (let i = 0; i < 160; i += 1) {
      const x = randRange(rng, 40, WORLD.width - 40);
      const y = randRange(rng, 40, WORLD.height - 40);
      if (!clearOfPonds(x, y, 10)) continue;
      this.flowers.push({
        x, y,
        color: randPick(rng, ['#e8e6f2', '#f2d16b', '#e89bb0', '#b0a6e8']),
        size: randRange(rng, 2, 3.4),
      });
    }
  }

  /** Advance regrowth timers and fire flicker. `now` is world time in seconds. */
  update(dt, now) {
    this.time = now;
    for (const node of this.nodes) {
      if (node.harvested && now >= node.regrowAt) {
        // Grow back in a fresh spot, so the grove never runs dry.
        const spot = this._freeSpot(node.kind);
        node.x = spot.x;
        node.y = spot.y;
        node.amount = 1;
        node.variant = this.rng();
      }
    }
    for (const s of this.structures) {
      if (s.kind === 'campfire') s.flicker = 0.75 + this.rng() * 0.5;
    }
  }

  _freeSpot(kind) {
    for (let tries = 0; tries < 60; tries += 1) {
      const x = randRange(this.rng, 70, WORLD.width - 70);
      const y = randRange(this.rng, 70, WORLD.height - 70);
      const clear = this.nodes.every((n) => distance(n.x, n.y, x, y) > 80)
        && this.ponds.every((p) => {
          const dx = (x - p.x) / (p.rx + 50);
          const dy = (y - p.y) / (p.ry + 50);
          return dx * dx + dy * dy > 1;
        });
      if (clear) return { x, y };
    }
    return { x: WORLD.width / 2 + randRange(this.rng, -300, 300), y: WORLD.height / 2 + randRange(this.rng, -300, 300) };
  }

  /** Nearest unharvested node of any kind within `maxDist` of (x, y). */
  nearestNode(x, y, maxDist) {
    let best = null;
    let bestDist = maxDist;
    for (const node of this.nodes) {
      if (node.harvested) continue;
      const d = distance(node.x, node.y, x, y);
      if (d < bestDist) {
        bestDist = d;
        best = node;
      }
    }
    return best;
  }

  /** True when (x, y) is inside a pond. */
  inPond(x, y) {
    return this.ponds.some((p) => {
      const dx = (x - p.x) / p.rx;
      const dy = (y - p.y) / p.ry;
      return dx * dx + dy * dy < 1;
    });
  }

  /** True when a circle of `radius` at (x, y) overlaps a solid object. */
  collides(x, y, radius) {
    if (x < radius || y < radius || x > WORLD.width - radius || y > WORLD.height - radius) return true;
    if (this.inPond(x, y)) return true;
    for (const node of this.nodes) {
      if (node.kind === NODE_BUSH) continue;
      if (distance(node.x, node.y, x, y) < node.radius * 0.7 + radius) return true;
    }
    for (const s of this.structures) {
      if (s.kind === 'wall') {
        const half = BUILD.wallSize / 2;
        if (Math.abs(x - s.x) < half + radius && Math.abs(y - s.y) < half + radius) return true;
      } else if (distance(s.x, s.y, x, y) < 20 + radius) return true;
    }
    return false;
  }

  /** Can a structure of `kind` be placed at (x, y)? Returns a reason or ''. */
  placementError(kind, x, y) {
    if (x < 60 || y < 60 || x > WORLD.width - 60 || y > WORLD.height - 60) return 'Too close to the edge of the grove';
    if (this.inPond(x, y)) return 'Too wet to build here';
    for (const node of this.nodes) {
      if (distance(node.x, node.y, x, y) < node.radius + 34) return 'Something is already growing here';
    }
    for (const s of this.structures) {
      if (distance(s.x, s.y, x, y) < 56) return 'Too close to another building';
    }
    return '';
  }

  addStructure(kind, x, y) {
    const s = { kind, x, y, flicker: 1 };
    this.structures.push(s);
    return s;
  }

  campfires() {
    return this.structures.filter((s) => s.kind === 'campfire');
  }

  walls() {
    return this.structures.filter((s) => s.kind === 'wall');
  }

  /** Harvest `node` with the player's tool. Returns the yield, or null. */
  harvest(node, hasAxe, now) {
    if (node.harvested) return null;
    node.amount = 0;
    node.regrowAt = now + GATHER.regrowSeconds;
    if (node.kind === NODE_TREE) return { ...GATHER.treeYield };
    if (node.kind === NODE_ROCK) return { ...GATHER.rockYield };
    return { ...GATHER.bushYield };
  }

  gatherSeconds(node, hasAxe) {
    if (node.kind === NODE_TREE) return hasAxe ? GATHER.treeSecondsWithAxe : GATHER.treeSeconds;
    if (node.kind === NODE_ROCK) return hasAxe ? GATHER.rockSecondsWithAxe : GATHER.rockSeconds;
    return GATHER.bushSeconds;
  }
}
