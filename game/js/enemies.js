// Emberwild — the night's threat: gloomlings, wisps of cold dark that crawl out
// of the treeline after dusk. They chase the survivor, shy away from campfire
// light, and cannot pass wood walls.
import { ENEMY, WORLD, BUILD } from './config.js';
import { clamp, distance } from './random.js';

export class Gloomling {
  constructor(x, y, night) {
    this.x = x;
    this.y = y;
    this.radius = 15;
    this.health = ENEMY.baseHealth + (night - 1) * 6;
    this.maxHealth = this.health;
    this.speed = ENEMY.baseSpeed + (night - 1) * ENEMY.speedPerNight;
    this.attackCooldown = 0;
    this.wobble = Math.random() * Math.PI * 2;
    this.flash = 0;
  }

  get alive() {
    return this.health > 0;
  }

  hurt(amount, fromX, fromY) {
    this.health -= amount;
    this.flash = 0.18;
    // Knockback away from the blow.
    const d = Math.max(1, distance(this.x, this.y, fromX, fromY));
    this.x += ((this.x - fromX) / d) * 26;
    this.y += ((this.y - fromY) / d) * 26;
  }

  /** Chase the player, steering around walls and away from campfire light. */
  update(dt, player, world, now) {
    if (!this.alive) return;
    this.attackCooldown = Math.max(0, this.attackCooldown - dt);
    this.flash = Math.max(0, this.flash - dt);
    this.wobble += dt * 3;

    const d = distance(this.x, this.y, player.x, player.y);
    let dx = (player.x - this.x) / Math.max(1, d);
    let dy = (player.y - this.y) / Math.max(1, d);

    // Campfire light burns: veer away and take damage inside the glow.
    let inFirelight = false;
    for (const fire of world.campfires()) {
      const fd = distance(this.x, this.y, fire.x, fire.y);
      if (fd < ENEMY.fireRepelRadius) {
        inFirelight = true;
        dx = (this.x - fire.x) / Math.max(1, fd);
        dy = (this.y - fire.y) / Math.max(1, fd);
      }
    }
    if (inFirelight) this.health -= ENEMY.fireDamagePerSecond * dt;

    // A drunken wobble so they never walk in a perfect line.
    const wob = Math.sin(this.wobble) * 0.45;
    const wx = dx - dy * wob;
    const wy = dy + dx * wob;

    const nx = this.x + wx * this.speed * dt;
    if (!world.collides(nx, this.y, this.radius)) this.x = nx;
    const ny = this.y + wy * this.speed * dt;
    if (!world.collides(this.x, ny, this.radius)) this.y = ny;
    this.x = clamp(this.x, this.radius, WORLD.width - this.radius);
    this.y = clamp(this.y, this.radius, WORLD.height - this.radius);

    // Touch the survivor: a cold bite.
    if (d < ENEMY.touchRadius + player.radius && this.attackCooldown <= 0 && player.alive) {
      this.attackCooldown = ENEMY.attackCooldown;
      player.hurt(ENEMY.damage);
      return 'bite';
    }
    return null;
  }
}

/** How many gloomlings tonight holds, growing each night. */
export function nightCount(night) {
  return ENEMY.baseCount + (night - 1);
}

/** Spawn tonight's gloomlings at the treeline, away from the player. */
export function spawnNight(world, player, night, rng) {
  const count = nightCount(night);
  const spawned = [];
  for (let i = 0; i < count; i += 1) {
    for (let tries = 0; tries < 40; tries += 1) {
      const edge = Math.floor(rng() * 4);
      let x;
      let y;
      if (edge === 0) { x = rng() * WORLD.width; y = 60; }
      else if (edge === 1) { x = rng() * WORLD.width; y = WORLD.height - 60; }
      else if (edge === 2) { x = 60; y = rng() * WORLD.height; }
      else { x = WORLD.width - 60; y = rng() * WORLD.height; }
      if (distance(x, y, player.x, player.y) > 420 && !world.collides(x, y, 20)) {
        spawned.push(new Gloomling(x, y, night));
        break;
      }
    }
  }
  return spawned;
}
