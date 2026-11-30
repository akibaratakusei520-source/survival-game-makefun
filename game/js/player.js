// Emberwild — the survivor: movement, gathering, hunger, health and fighting.
// The player owns the inventory; crafting and building spend from it.
import { PLAYER, FOOD, WORLD } from './config.js';
import { clamp, distance } from './random.js';
import { NODE_TREE, NODE_ROCK, NODE_BUSH } from './world.js';

export class Player {
  constructor() {
    this.x = WORLD.width / 2;
    this.y = WORLD.height / 2;
    this.radius = PLAYER.radius;
    this.facing = 1; // -1 left, 1 right — which way the sprite looks.
    this.health = PLAYER.maxHealth;
    this.hunger = PLAYER.maxHunger;
    this.inventory = { wood: 0, stone: 0, berry: 0, axe: 0, campfire: 0, wall: 0, meal: 0 };
    this.hasAxe = false;
    /** The node currently being gathered, and 0..1 progress on it. */
    this.gatherTarget = null;
    this.gatherProgress = 0;
    this.attackCooldown = 0;
    this.swingTimer = 0;
    this.hurtTimer = 0;
    /** Click-to-move destination, or null. */
    this.moveTarget = null;
    this.moving = false;
    this.walkPhase = 0;
  }

  get alive() {
    return this.health > 0;
  }

  add(item, count = 1) {
    this.inventory[item] = (this.inventory[item] ?? 0) + count;
  }

  has(item, count = 1) {
    return (this.inventory[item] ?? 0) >= count;
  }

  spend(cost) {
    for (const [item, count] of Object.entries(cost)) {
      if (!this.has(item, count)) return false;
    }
    for (const [item, count] of Object.entries(cost)) this.inventory[item] -= count;
    return true;
  }

  eatBerries() {
    if (!this.has('berry')) return false;
    this.inventory.berry -= 1;
    this.hunger = clamp(this.hunger + FOOD.berryHunger, 0, PLAYER.maxHunger);
    this.health = clamp(this.health + FOOD.berryHealth, 0, PLAYER.maxHealth);
    return true;
  }

  eatMeal() {
    if (!this.has('meal')) return false;
    this.inventory.meal -= 1;
    this.hunger = clamp(this.hunger + FOOD.mealHunger, 0, PLAYER.maxHunger);
    this.health = clamp(this.health + FOOD.mealHealth, 0, PLAYER.maxHealth);
    return true;
  }

  hurt(amount) {
    if (!this.alive) return;
    this.health = Math.max(0, this.health - amount);
    this.hurtTimer = 0.35;
  }

  /** Move with a normalised vector, sliding around solid objects. */
  move(dx, dy, dt, world) {
    if (dx === 0 && dy === 0) {
      this.moving = false;
      return;
    }
    this.moving = true;
    this.walkPhase += dt * 11;
    if (dx !== 0) this.facing = dx > 0 ? 1 : -1;
    const speed = PLAYER.speed;
    const nx = this.x + dx * speed * dt;
    if (!world.collides(nx, this.y, this.radius)) this.x = nx;
    const ny = this.y + dy * speed * dt;
    if (!world.collides(this.x, ny, this.radius)) this.y = ny;
    this.x = clamp(this.x, this.radius, WORLD.width - this.radius);
    this.y = clamp(this.y, this.radius, WORLD.height - this.radius);
  }

  /** Walk toward the click-to-move destination; true while still walking. */
  followMoveTarget(dt, world) {
    if (!this.moveTarget) return false;
    const d = distance(this.x, this.y, this.moveTarget.x, this.moveTarget.y);
    if (d < 8) {
      this.moveTarget = null;
      this.moving = false;
      return false;
    }
    const dx = (this.moveTarget.x - this.x) / d;
    const dy = (this.moveTarget.y - this.y) / d;
    this.move(dx, dy, dt, world);
    return true;
  }

  /**
   * Gather the node in front of the player. Call every frame while the gather
   * key is held (or a gather target is set): returns the yield when a node is
   * finished, or null while still working.
   */
  gather(dt, world, now) {
    if (!this.gatherTarget || this.gatherTarget.harvested) {
      this.gatherTarget = null;
      this.gatherProgress = 0;
      return null;
    }
    const node = this.gatherTarget;
    const d = distance(this.x, this.y, node.x, node.y);
    if (d > PLAYER.gatherReach) {
      // Walk up to the node first.
      this.move((node.x - this.x) / d, (node.y - this.y) / d, dt, world);
      return null;
    }
    this.moving = false;
    this.gatherProgress += dt / world.gatherSeconds(node, this.hasAxe);
    if (this.gatherProgress >= 1) {
      this.gatherProgress = 0;
      this.gatherTarget = null;
      return world.harvest(node, this.hasAxe, now);
    }
    return null;
  }

  /** Swing the axe (or fists) at the nearest gloomling in reach. */
  tryAttack(enemies) {
    if (this.attackCooldown > 0 || !this.alive) return null;
    let best = null;
    let bestDist = PLAYER.attackReach;
    for (const e of enemies) {
      const d = distance(this.x, this.y, e.x, e.y);
      if (d < bestDist) {
        bestDist = d;
        best = e;
      }
    }
    if (!best) return null;
    this.attackCooldown = PLAYER.attackCooldown;
    this.swingTimer = 0.22;
    this.facing = best.x >= this.x ? 1 : -1;
    const damage = this.hasAxe ? PLAYER.axeAttackDamage : PLAYER.attackDamage;
    best.hurt(damage, this.x, this.y);
    return best;
  }

  /** Hunger, health regen and starvation, once per frame. */
  updateNeeds(dt) {
    if (!this.alive) return;
    this.hunger = Math.max(0, this.hunger - PLAYER.hungerDrain * dt);
    if (this.hunger <= 0) {
      this.health = Math.max(0, this.health - PLAYER.starvePerSecond * dt);
    } else if (this.hunger > 60 && this.health < PLAYER.maxHealth) {
      this.health = Math.min(PLAYER.maxHealth, this.health + PLAYER.regenPerSecond * dt);
    }
    this.attackCooldown = Math.max(0, this.attackCooldown - dt);
    this.swingTimer = Math.max(0, this.swingTimer - dt);
    this.hurtTimer = Math.max(0, this.hurtTimer - dt);
  }

  /** What the gather progress bar should label the current node as. */
  gatherLabel() {
    if (!this.gatherTarget) return '';
    if (this.gatherTarget.kind === NODE_TREE) return this.hasAxe ? 'Chopping…' : 'Chopping (slow without an axe)…';
    if (this.gatherTarget.kind === NODE_ROCK) return this.hasAxe ? 'Mining…' : 'Mining (slow without an axe)…';
    if (this.gatherTarget.kind === NODE_BUSH) return 'Picking berries…';
    return 'Gathering…';
  }
}
