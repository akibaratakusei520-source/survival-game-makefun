// Emberwild — everything the eye sees: the grove, its creatures and the HUD.
// All art is procedural Canvas 2D: no images, no fonts, no network.
import { WORLD, VIEW, BUILD, PLAYER } from './config.js';
import { clamp, smoothstep, distance } from './random.js';
import { NODE_TREE, NODE_ROCK, NODE_BUSH } from './world.js';
import { RECIPES, HOTBAR, costText, canCraft } from './crafting.js';

/** Deterministic per-tile hash, 0..1, for grass variation. */
function tileHash(tx, ty) {
  let h = (tx * 374761393 + ty * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function bar(ctx, x, y, w, h, fraction, fill, label) {
  ctx.fillStyle = 'rgba(12, 18, 12, 0.72)';
  roundRect(ctx, x, y, w, h, 7);
  ctx.fill();
  ctx.fillStyle = fill;
  if (fraction > 0.01) {
    roundRect(ctx, x + 2, y + 2, Math.max(6, (w - 4) * clamp(fraction, 0, 1)), h - 4, 5);
    ctx.fill();
  }
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + 8, y + h / 2 + 0.5);
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.view = { w: VIEW.width, h: VIEW.height };
    this.camera = { x: 0, y: 0 };
  }

  resize() {
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    this.view.w = w;
    this.view.h = h;
  }

  /** Keep the camera centred on the player, clamped to the world. */
  follow(player) {
    this.camera.x = clamp(player.x - this.view.w / 2, 0, Math.max(0, WORLD.width - this.view.w));
    this.camera.y = clamp(player.y - this.view.h / 2, 0, Math.max(0, WORLD.height - this.view.h));
  }

  screenToWorld(sx, sy) {
    return { x: sx + this.camera.x, y: sy + this.camera.y };
  }

  render(game) {
    const ctx = this.ctx;
    this.resize();
    ctx.clearRect(0, 0, this.view.w, this.view.h);
    if (game.screen === 'title') {
      this._drawTitle(game);
      return;
    }
    this.follow(game.player);
    ctx.save();
    ctx.translate(-this.camera.x, -this.camera.y);
    this._drawTerrain(game);
    this._drawStructures(game);
    this._drawNodes(game);
    this._drawEnemies(game);
    this._drawPlayer(game);
    this._drawParticles(game);
    ctx.restore();
    this._drawNight(game);
    this._drawHud(game);
    if (game.screen === 'over') this._drawEndScreen(game, false);
    if (game.screen === 'win') this._drawEndScreen(game, true);
  }

  // ---- world ----

  _drawTerrain(game) {
    const ctx = this.ctx;
    const { x: cx, y: cy } = this.camera;
    const tile = WORLD.tile;
    const x0 = Math.max(0, Math.floor(cx / tile));
    const y0 = Math.max(0, Math.floor(cy / tile));
    const x1 = Math.min(Math.ceil((cx + this.view.w) / tile), Math.ceil(WORLD.width / tile));
    const y1 = Math.min(Math.ceil((cy + this.view.h) / tile), Math.ceil(WORLD.height / tile));
    for (let ty = y0; ty < y1; ty += 1) {
      for (let tx = x0; tx < x1; tx += 1) {
        const h = tileHash(tx, ty);
        ctx.fillStyle = h < 0.5 ? '#79ad58' : '#6fa653';
        ctx.fillRect(tx * tile, ty * tile, tile, tile);
        // Grass tufts, fixed per tile so they never shimmer.
        ctx.strokeStyle = 'rgba(46, 94, 38, 0.55)';
        ctx.lineWidth = 1.4;
        for (let i = 0; i < 3; i += 1) {
          const gx = tx * tile + 8 + tileHash(tx * 7 + i, ty * 3) * (tile - 16);
          const gy = ty * tile + 8 + tileHash(tx * 5, ty * 11 + i) * (tile - 16);
          ctx.beginPath();
          ctx.moveTo(gx, gy);
          ctx.lineTo(gx - 3, gy - 6);
          ctx.moveTo(gx + 2, gy);
          ctx.lineTo(gx + 3, gy - 7);
          ctx.stroke();
        }
      }
    }
    // World edge: a dark treeline border.
    ctx.fillStyle = '#3d6b34';
    ctx.fillRect(0, 0, WORLD.width, 26);
    ctx.fillRect(0, WORLD.height - 26, WORLD.width, 26);
    ctx.fillRect(0, 0, 26, WORLD.height);
    ctx.fillRect(WORLD.width - 26, 0, 26, WORLD.height);

    for (const pond of game.world.ponds) {
      ctx.fillStyle = '#4d8fb8';
      ctx.beginPath();
      ctx.ellipse(pond.x, pond.y, pond.rx, pond.ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#6fb2d8';
      ctx.beginPath();
      ctx.ellipse(pond.x - pond.rx * 0.12, pond.y - pond.ry * 0.15, pond.rx * 0.72, pond.ry * 0.62, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(pond.x, pond.y, pond.rx * 0.45, pond.ry * 0.4, 0.3, 0, Math.PI * 2);
      ctx.stroke();
    }
    for (const f of game.world.flowers) {
      if (f.x < cx - 20 || f.x > cx + this.view.w + 20 || f.y < cy - 20 || f.y > cy + this.view.h + 20) continue;
      ctx.fillStyle = f.color;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.size, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  _drawNodes(game) {
    const ctx = this.ctx;
    const now = game.time;
    for (const node of game.world.nodes) {
      if (node.x < this.camera.x - 80 || node.x > this.camera.x + this.view.w + 80
        || node.y < this.camera.y - 100 || node.y > this.camera.y + this.view.h + 80) continue;
      if (node.kind === NODE_TREE) this._drawTree(node, now);
      else if (node.kind === NODE_ROCK) this._drawRock(node);
      else this._drawBush(node);
      // A soft ring marks the node the player is gathering.
      if (game.player.gatherTarget === node) {
        ctx.strokeStyle = 'rgba(255, 240, 170, 0.9)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(node.x, node.y, node.radius + 10, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }

  _drawTree(node, now) {
    const ctx = this.ctx;
    const sway = Math.sin(now * 0.9 + node.swayPhase) * 2.5;
    if (node.harvested) {
      ctx.fillStyle = '#8a6b46';
      ctx.beginPath();
      ctx.ellipse(node.x, node.y, 14, 9, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#c9a06b';
      ctx.beginPath();
      ctx.ellipse(node.x, node.y, 10, 6, 0, 0, Math.PI * 2);
      ctx.fill();
      return;
    }
    ctx.fillStyle = '#6d4c2f';
    ctx.fillRect(node.x - 5, node.y - 6, 10, 26);
    const shades = ['#2f7a33', '#3c8f3a', '#4da244'];
    const variant = Math.floor(node.variant * 3);
    for (let i = 0; i < 3; i += 1) {
      ctx.fillStyle = shades[(variant + i) % 3];
      ctx.beginPath();
      ctx.arc(node.x + sway * (i + 1) * 0.3, node.y - 22 - i * 16, 24 - i * 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  _drawRock(node) {
    const ctx = this.ctx;
    if (node.harvested) {
      ctx.fillStyle = '#8d8d94';
      ctx.beginPath();
      ctx.ellipse(node.x, node.y, 13, 7, 0, 0, Math.PI * 2);
      ctx.fill();
      return;
    }
    const v = node.variant;
    ctx.fillStyle = '#9a9aa2';
    ctx.beginPath();
    ctx.moveTo(node.x - 24, node.y + 8);
    ctx.lineTo(node.x - 14 - v * 8, node.y - 18);
    ctx.lineTo(node.x + 8 + v * 8, node.y - 22);
    ctx.lineTo(node.x + 24, node.y + 4);
    ctx.lineTo(node.x + 12, node.y + 12);
    ctx.lineTo(node.x - 12, node.y + 12);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#c4c4cb';
    ctx.beginPath();
    ctx.moveTo(node.x - 14 - v * 8, node.y - 18);
    ctx.lineTo(node.x + 8 + v * 8, node.y - 22);
    ctx.lineTo(node.x + 2, node.y - 4);
    ctx.lineTo(node.x - 8, node.y - 2);
    ctx.closePath();
    ctx.fill();
  }

  _drawBush(node) {
    const ctx = this.ctx;
    ctx.fillStyle = node.harvested ? '#5d7a44' : '#3f7d36';
    ctx.beginPath();
    ctx.arc(node.x - 10, node.y, 13, 0, Math.PI * 2);
    ctx.arc(node.x + 10, node.y - 2, 14, 0, Math.PI * 2);
    ctx.arc(node.x, node.y - 12, 14, 0, Math.PI * 2);
    ctx.fill();
    if (!node.harvested) {
      ctx.fillStyle = '#e5484d';
      const dots = [[-12, -4], [4, -14], [12, -2], [-2, 2], [10, -10]];
      for (const [dx, dy] of dots) {
        ctx.beginPath();
        ctx.arc(node.x + dx, node.y + dy, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  _drawStructures(game) {
    const ctx = this.ctx;
    for (const s of game.world.structures) {
      if (s.kind === 'campfire') this._drawCampfire(s, game.time);
      else this._drawWall(s);
    }
  }

  _drawCampfire(s, now) {
    const ctx = this.ctx;
    ctx.fillStyle = '#8d8d94';
    for (let i = 0; i < 7; i += 1) {
      const a = (i / 7) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(s.x + Math.cos(a) * 20, s.y + Math.sin(a) * 14, 6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = '#6d4c2f';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(s.x - 12, s.y + 4);
    ctx.lineTo(s.x + 12, s.y - 2);
    ctx.moveTo(s.x - 12, s.y - 2);
    ctx.lineTo(s.x + 12, s.y + 4);
    ctx.stroke();
    const fl = s.flicker ?? 1;
    const f = Math.sin(now * 9 + s.x) * 0.5 + 0.5;
    const h = (26 + f * 8) * fl;
    ctx.fillStyle = '#f2822a';
    ctx.beginPath();
    ctx.moveTo(s.x - 9, s.y + 2);
    ctx.quadraticCurveTo(s.x - 8, s.y - h, s.x, s.y - h - 8);
    ctx.quadraticCurveTo(s.x + 8, s.y - h, s.x + 9, s.y + 2);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffd23e';
    ctx.beginPath();
    ctx.moveTo(s.x - 5, s.y + 2);
    ctx.quadraticCurveTo(s.x - 4, s.y - h * 0.55, s.x, s.y - h * 0.7);
    ctx.quadraticCurveTo(s.x + 4, s.y - h * 0.55, s.x + 5, s.y + 2);
    ctx.closePath();
    ctx.fill();
  }

  _drawWall(s) {
    const ctx = this.ctx;
    const half = BUILD.wallSize / 2;
    ctx.fillStyle = '#8a6b46';
    ctx.fillRect(s.x - half, s.y - half, BUILD.wallSize, BUILD.wallSize);
    ctx.fillStyle = '#a5825a';
    for (let i = 0; i < 3; i += 1) {
      ctx.fillRect(s.x - half + 3, s.y - half + 4 + i * 14, BUILD.wallSize - 6, 9);
    }
    ctx.fillStyle = '#6d4c2f';
    ctx.fillRect(s.x - half - 2, s.y - half - 3, 6, BUILD.wallSize + 6);
    ctx.fillRect(s.x + half - 4, s.y - half - 3, 6, BUILD.wallSize + 6);
  }

  _drawEnemies(game) {
    const ctx = this.ctx;
    for (const e of game.enemies) {
      if (!e.alive) continue;
      const bob = Math.sin(game.time * 3 + e.wobble) * 3;
      ctx.save();
      ctx.translate(e.x, e.y + bob);
      ctx.globalAlpha = 0.88;
      ctx.fillStyle = e.flash > 0 ? '#7a5fd0' : '#3a2d63';
      ctx.beginPath();
      ctx.ellipse(0, 0, 15, 18, 0, 0, Math.PI * 2);
      ctx.fill();
      // Wisp tail.
      ctx.beginPath();
      ctx.moveTo(-12, 8);
      ctx.quadraticCurveTo(-6, 26 + bob, 0, 14);
      ctx.quadraticCurveTo(6, 26 - bob, 12, 8);
      ctx.closePath();
      ctx.fill();
      // Glowing eyes.
      ctx.fillStyle = '#9ff5ff';
      ctx.beginPath();
      ctx.arc(-5, -4, 3.4, 0, Math.PI * 2);
      ctx.arc(5, -4, 3.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      if (e.health < e.maxHealth) {
        ctx.fillStyle = 'rgba(0,0,0,0.55)';
        ctx.fillRect(e.x - 16, e.y - 30, 32, 5);
        ctx.fillStyle = '#b06fd8';
        ctx.fillRect(e.x - 15, e.y - 29, 30 * (e.health / e.maxHealth), 3);
      }
    }
  }

  _drawPlayer(game) {
    const ctx = this.ctx;
    const p = game.player;
    if (!p.alive) return;
    const bob = p.moving ? Math.sin(p.walkPhase) * 2 : 0;
    ctx.save();
    ctx.translate(p.x, p.y + bob * 0.4);
    if (p.hurtTimer > 0) ctx.globalAlpha = 0.55 + 0.45 * Math.sin(game.time * 40);
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.ellipse(0, 14, 14, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    // Cloak.
    ctx.fillStyle = '#c96f2e';
    ctx.beginPath();
    ctx.moveTo(0, -20);
    ctx.quadraticCurveTo(15, -6, 13, 14);
    ctx.lineTo(-13, 14);
    ctx.quadraticCurveTo(-15, -6, 0, -20);
    ctx.closePath();
    ctx.fill();
    // Hood and face.
    ctx.fillStyle = '#a8541f';
    ctx.beginPath();
    ctx.arc(0, -14, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f2c89b';
    ctx.beginPath();
    ctx.arc(p.facing * 2, -13, 6.5, 0, Math.PI * 2);
    ctx.fill();
    // Backpack.
    ctx.fillStyle = '#5d4a2f';
    ctx.fillRect(p.facing === 1 ? -14 : 8, -8, 6, 10);
    // Axe in hand, swinging when attacking.
    if (p.hasAxe || p.swingTimer > 0) {
      const swing = p.swingTimer > 0 ? (0.22 - p.swingTimer) / 0.22 : 0;
      const angle = -0.9 + swing * 1.9;
      ctx.save();
      ctx.translate(p.facing * 12, 2);
      ctx.rotate(p.facing * angle);
      ctx.strokeStyle = '#6d4c2f';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -18);
      ctx.stroke();
      ctx.fillStyle = '#b9bec8';
      ctx.beginPath();
      ctx.moveTo(0, -18);
      ctx.lineTo(p.facing * 12, -14);
      ctx.lineTo(p.facing * 12, -6);
      ctx.lineTo(0, -8);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  _drawParticles(game) {
    const ctx = this.ctx;
    for (const pt of game.particles) {
      ctx.globalAlpha = clamp(pt.life / pt.maxLife, 0, 1);
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    for (const f of game.floaters) {
      ctx.globalAlpha = clamp(f.life / f.maxLife, 0, 1);
      ctx.fillStyle = '#fff';
      ctx.strokeStyle = 'rgba(0,0,0,0.7)';
      ctx.lineWidth = 3;
      ctx.strokeText(f.text, f.x, f.y);
      ctx.fillText(f.text, f.x, f.y);
    }
    ctx.globalAlpha = 1;
  }

  // ---- night and light ----

  _drawNight(game) {
    const ctx = this.ctx;
    const darkness = (1 - game.daylight) * 0.62;
    if (darkness <= 0.01) return;
    ctx.fillStyle = `rgba(10, 14, 46, ${darkness.toFixed(3)})`;
    ctx.fillRect(0, 0, this.view.w, this.view.h);
    // Warm pools of light: campfires and a small glow around the survivor.
    ctx.globalCompositeOperation = 'lighter';
    const lights = [];
    for (const fire of game.world.campfires()) {
      lights.push({ x: fire.x - this.camera.x, y: fire.y - this.camera.y, r: BUILD.campfireLightRadius * (fire.flicker ?? 1) });
    }
    lights.push({ x: game.player.x - this.camera.x, y: game.player.y - this.camera.y, r: 90 });
    for (const light of lights) {
      const g = ctx.createRadialGradient(light.x, light.y, 8, light.x, light.y, light.r);
      g.addColorStop(0, 'rgba(255, 176, 66, 0.30)');
      g.addColorStop(0.6, 'rgba(255, 140, 40, 0.12)');
      g.addColorStop(1, 'rgba(255, 140, 40, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(light.x, light.y, light.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  // ---- HUD ----

  _drawHud(game) {
    const ctx = this.ctx;
    const p = game.player;
    const pad = 14;

    // Top-left status panel.
    ctx.fillStyle = 'rgba(12, 18, 12, 0.6)';
    roundRect(ctx, pad, pad, 268, 108, 10);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 17px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(`Day ${game.day}  •  ${game.timeLabel}`, pad + 12, pad + 24);
    // Sun / moon dial.
    const dialX = pad + 240;
    const dialY = pad + 18;
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(dialX, dialY, 10, Math.PI, 0);
    ctx.stroke();
    const sunAngle = Math.PI + game.dayTime * Math.PI;
    const sx = dialX + Math.cos(sunAngle) * 10;
    const sy = dialY - Math.sin(sunAngle) * 10;
    ctx.fillStyle = game.daylight > 0.4 ? '#ffd23e' : '#dfe6ff';
    ctx.beginPath();
    ctx.arc(sx, sy, 5, 0, Math.PI * 2);
    ctx.fill();
    bar(ctx, pad + 12, pad + 36, 244, 20, p.health / PLAYER.maxHealth, '#d84a4a', `♥ ${Math.ceil(p.health)}`);
    bar(ctx, pad + 12, pad + 62, 244, 20, p.hunger / PLAYER.maxHunger, '#e8963c', `🍗 ${Math.ceil(p.hunger)}`);
    ctx.fillStyle = '#ffe9a8';
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillText(game.objective, pad + 12, pad + 98);

    // Top-right: resource chips.
    const chips = [
      ['🪵 Wood', p.inventory.wood],
      ['🪨 Stone', p.inventory.stone],
      ['🫐 Berries', p.inventory.berry],
    ];
    let chipX = this.view.w - pad;
    ctx.font = 'bold 14px system-ui, sans-serif';
    for (const [label, count] of chips) {
      const w = ctx.measureText(`${label} ${count}`).width + 22;
      chipX -= w + 8;
      ctx.fillStyle = 'rgba(12, 18, 12, 0.6)';
      roundRect(ctx, chipX, pad, w, 30, 8);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.fillText(`${label} ${count}`, chipX + 11, pad + 20);
    }

    // Messages, bottom-left.
    ctx.font = '14px system-ui, sans-serif';
    ctx.textAlign = 'left';
    let my = this.view.h - 96;
    for (const m of game.messages.slice(-4)) {
      ctx.globalAlpha = clamp(m.life, 0, 1);
      ctx.fillStyle = 'rgba(12, 18, 12, 0.55)';
      const w = ctx.measureText(m.text).width + 16;
      roundRect(ctx, pad, my - 16, w, 22, 6);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.fillText(m.text, pad + 8, my);
      my -= 26;
    }
    ctx.globalAlpha = 1;

    this._drawHotbar(game);
    this._drawGatherBar(game);
    if (game.buildMode) this._drawBuildGhost(game);
    if (game.craftOpen) this._drawCraftPanel(game);

    // Controls hint, bottom-right.
    ctx.fillStyle = 'rgba(12, 18, 12, 0.55)';
    ctx.font = '12px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('WASD move • E gather • Space attack • C craft • B build • R restart', this.view.w - pad, this.view.h - pad);
  }

  _drawHotbar(game) {
    const ctx = this.ctx;
    const p = game.player;
    const slot = 62;
    const gap = 8;
    const total = HOTBAR.length * slot + (HOTBAR.length - 1) * gap;
    const x0 = (this.view.w - total) / 2;
    const y0 = this.view.h - slot - 14;
    game.hotbarRects = [];
    HOTBAR.forEach((item, i) => {
      const x = x0 + i * (slot + gap);
      const count = p.inventory[item.item] ?? 0;
      const selected = game.selectedSlot === i;
      const usable = item.item === 'berry' ? count > 0 : true;
      ctx.fillStyle = selected ? 'rgba(255, 210, 62, 0.9)' : 'rgba(12, 18, 12, 0.65)';
      roundRect(ctx, x, y0, slot, slot, 9);
      ctx.fill();
      ctx.strokeStyle = selected ? '#ffd23e' : 'rgba(255,255,255,0.35)';
      ctx.lineWidth = selected ? 3 : 1.5;
      roundRect(ctx, x, y0, slot, slot, 9);
      ctx.stroke();
      ctx.globalAlpha = usable ? 1 : 0.45;
      ctx.font = '22px system-ui, sans-serif';
      ctx.textAlign = 'center';
      const icon = { axe: '🪓', campfire: '🔥', wall: '🧱', meal: '🍲', berry: '🫐' }[item.item];
      ctx.fillText(icon, x + slot / 2, y0 + 30);
      ctx.font = 'bold 12px system-ui, sans-serif';
      ctx.fillStyle = '#fff';
      ctx.fillText(item.label, x + slot / 2, y0 + 48);
      ctx.font = '11px system-ui, sans-serif';
      ctx.fillStyle = '#ffe9a8';
      ctx.fillText(item.item === 'axe' ? (p.hasAxe ? 'owned' : 'craft') : `×${count}`, x + slot / 2, y0 + 60);
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 11px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(`${i + 1}`, x + 6, y0 + 13);
      game.hotbarRects.push({ x, y: y0, w: slot, h: slot, slot: i });
    });
  }

  _drawGatherBar(game) {
    const p = game.player;
    if (!p.gatherTarget || p.gatherProgress <= 0) return;
    const ctx = this.ctx;
    const w = 190;
    const x = (this.view.w - w) / 2;
    const y = this.view.h - 108;
    ctx.fillStyle = 'rgba(12, 18, 12, 0.7)';
    roundRect(ctx, x, y, w, 26, 8);
    ctx.fill();
    ctx.fillStyle = '#8fd07a';
    roundRect(ctx, x + 3, y + 3, (w - 6) * p.gatherProgress, 20, 6);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(p.gatherLabel(), x + w / 2, y + 17);
  }

  _drawBuildGhost(game) {
    const ctx = this.ctx;
    const world = this.screenToWorld(game.input.mouse.x, game.input.mouse.y);
    const kind = game.buildKind;
    const error = game.world.placementError(kind, world.x, world.y);
    const near = distance(world.x, world.y, game.player.x, game.player.y) <= BUILD.placeReach;
    const ok = !error && near;
    ctx.save();
    ctx.globalAlpha = 0.75;
    if (kind === 'campfire') {
      ctx.fillStyle = ok ? '#f2822a' : '#d84a4a';
      ctx.beginPath();
      ctx.arc(world.x, world.y, 18, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = ok ? '#a5825a' : '#d84a4a';
      ctx.fillRect(world.x - BUILD.wallSize / 2, world.y - BUILD.wallSize / 2, BUILD.wallSize, BUILD.wallSize);
    }
    ctx.restore();
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff';
    ctx.strokeStyle = 'rgba(0,0,0,0.7)';
    ctx.lineWidth = 3;
    const label = !near ? 'Too far — build closer to yourself' : error || `Click to place the ${kind} • right-click to cancel`;
    ctx.strokeText(label, this.view.w / 2, this.view.h - 118);
    ctx.fillText(label, this.view.w / 2, this.view.h - 118);
  }

  _drawCraftPanel(game) {
    const ctx = this.ctx;
    const p = game.player;
    const w = 460;
    const h = 64 + RECIPES.length * 62;
    const x = (this.view.w - w) / 2;
    const y = (this.view.h - h) / 2;
    ctx.fillStyle = 'rgba(10, 14, 10, 0.88)';
    roundRect(ctx, x, y, w, h, 12);
    ctx.fill();
    ctx.strokeStyle = '#ffd23e';
    ctx.lineWidth = 2;
    roundRect(ctx, x, y, w, h, 12);
    ctx.stroke();
    ctx.fillStyle = '#ffd23e';
    ctx.font = 'bold 18px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('Crafting  (C to close)', x + 18, y + 30);
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillStyle = '#cfd8c8';
    ctx.fillText('Click a recipe — or press its number key — to craft it.', x + 18, y + 52);
    game.craftRows = [];
    RECIPES.forEach((recipe, i) => {
      const ry = y + 64 + i * 62;
      const afford = canCraft(p, recipe);
      const ownedNote = recipe.id === 'axe' && p.hasAxe ? ' — already owned' : '';
      ctx.fillStyle = afford ? 'rgba(143, 208, 122, 0.16)' : 'rgba(255,255,255,0.05)';
      roundRect(ctx, x + 12, ry, w - 24, 54, 8);
      ctx.fill();
      ctx.fillStyle = afford ? '#fff' : '#9aa39a';
      ctx.font = 'bold 15px system-ui, sans-serif';
      ctx.fillText(`[${recipe.key}] ${recipe.name}${ownedNote}`, x + 24, ry + 20);
      ctx.font = '13px system-ui, sans-serif';
      ctx.fillStyle = afford ? '#d8e6d2' : '#8b938b';
      ctx.fillText(`${costText(recipe.cost)}   •   ${recipe.desc}`, x + 24, ry + 40);
      game.craftRows.push({ x: x + 12, y: ry, w: w - 24, h: 54, recipe });
    });
  }

  // ---- screens ----

  _drawTitle(game) {
    const ctx = this.ctx;
    const w = this.view.w;
    const h = this.view.h;
    // A painted grove behind the title: reuse the real world, mid-morning.
    this.follow(game.player);
    ctx.save();
    ctx.translate(-this.camera.x, -this.camera.y);
    this._drawTerrain(game);
    this._drawStructures(game);
    this._drawNodes(game);
    this._drawPlayer(game);
    ctx.restore();
    ctx.fillStyle = 'rgba(8, 16, 10, 0.45)';
    ctx.fillRect(0, 0, w, h);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd23e';
    ctx.font = 'bold 64px system-ui, sans-serif';
    ctx.fillText('EMBERWILD', w / 2, h * 0.3);
    ctx.fillStyle = '#fff';
    ctx.font = '22px system-ui, sans-serif';
    ctx.fillText('Gather by day. Build before dark. Survive the night.', w / 2, h * 0.3 + 42);
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillStyle = '#e8f0e0';
    const lines = [
      'WASD / arrows — move      Mouse — click to walk, gather and build',
      'E — gather wood, stone and berries      Space — swing your axe',
      'C — crafting      B or 2 / 3 — place campfires and walls',
      'Eat berries to fight hunger. Keep the fire burning — gloomlings fear its light.',
      'Survive 3 nights to win.',
    ];
    lines.forEach((line, i) => ctx.fillText(line, w / 2, h * 0.52 + i * 28));
    ctx.fillStyle = '#ffd23e';
    ctx.font = 'bold 20px system-ui, sans-serif';
    const pulse = 0.65 + 0.35 * Math.sin(game.time * 3);
    ctx.globalAlpha = pulse;
    ctx.fillText('Click or press Enter to begin', w / 2, h * 0.78);
    ctx.globalAlpha = 1;
  }

  _drawEndScreen(game, won) {
    const ctx = this.ctx;
    const w = this.view.w;
    const h = this.view.h;
    ctx.fillStyle = 'rgba(8, 10, 8, 0.66)';
    ctx.fillRect(0, 0, w, h);
    ctx.textAlign = 'center';
    ctx.fillStyle = won ? '#ffd23e' : '#ff9d9d';
    ctx.font = 'bold 46px system-ui, sans-serif';
    ctx.fillText(won ? 'You survived Emberwild!' : 'The grove claims another…', w / 2, h * 0.4);
    ctx.fillStyle = '#fff';
    ctx.font = '20px system-ui, sans-serif';
    ctx.fillText(
      won
        ? `Three nights behind you — ${game.daysSurvived} days, ${game.gloomlingsBeaten} gloomlings beaten.`
        : `You lasted ${game.daysSurvived} day${game.daysSurvived === 1 ? '' : 's'} and beat ${game.gloomlingsBeaten} gloomling${game.gloomlingsBeaten === 1 ? '' : 's'}.`,
      w / 2, h * 0.4 + 44,
    );
    ctx.fillStyle = '#ffd23e';
    ctx.font = 'bold 18px system-ui, sans-serif';
    ctx.fillText('Press R or click to play again', w / 2, h * 0.4 + 92);
  }
}
