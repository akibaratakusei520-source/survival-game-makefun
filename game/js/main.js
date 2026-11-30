// Emberwild — the game loop and wiring: screens, the day/night clock, input
// routing, messages and particles. The rules live in the other modules; this
// file only connects them.
import { DAY, PLAYER, BUILD, WORLD } from './config.js';
import { clamp, smoothstep, distance } from './random.js';
import { World } from './world.js';
import { Player } from './player.js';
import { Gloomling, spawnNight } from './enemies.js';
import { RECIPES, HOTBAR, canCraft, craft, costText } from './crafting.js';
import { Renderer } from './render.js';
import { Input } from './input.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const statusLine = document.getElementById('status');
const input = new Input(canvas);
const renderer = new Renderer(canvas);

const params = new URLSearchParams(window.location.search);
const seed = Number(params.get('seed')) || 20261201;
const shotName = params.get('shot') || '';

const game = {
  screen: 'title', // title | play | over | win
  world: null,
  player: null,
  enemies: [],
  particles: [],
  floaters: [],
  messages: [],
  input,
  day: 1,
  dayTime: DAY.startTime,
  daylight: 1,
  time: 0,
  timeLabel: '06:00',
  objective: '',
  selectedSlot: 0,
  buildMode: false,
  buildKind: 'campfire',
  craftOpen: false,
  hotbarRects: [],
  craftRows: [],
  daysSurvived: 0,
  gloomlingsBeaten: 0,
  nightSpawnedForDay: 0,
  shotMode: shotName !== '',
};

function reset(seedValue) {
  game.world = new World(seedValue);
  game.player = new Player();
  game.enemies = [];
  game.particles = [];
  game.floaters = [];
  game.messages = [];
  game.day = 1;
  game.dayTime = DAY.startTime;
  game.daylight = 1;
  game.time = 0;
  game.selectedSlot = 0;
  game.buildMode = false;
  game.buildKind = 'campfire';
  game.craftOpen = false;
  game.nightSpawnedForDay = 0;
  game.daysSurvived = 0;
  game.gloomlingsBeaten = 0;
  game.screen = 'play';
  updateDaylight();
  updateObjective();
}

function updateDaylight() {
  // Day runs 06:00–18:00 in dayTime 0..0.5; night follows to 06:00 again.
  const dawn = smoothstep(0.02, 0.12, game.dayTime);
  const dusk = 1 - smoothstep(0.48, 0.58, game.dayTime);
  game.daylight = clamp(dawn * dusk, 0, 1);
  const hours = (6 + game.dayTime * 24) % 24;
  const hh = Math.floor(hours);
  const mm = Math.floor((hours - hh) * 60);
  game.timeLabel = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

function updateObjective() {
  const p = game.player;
  const nightsLeft = DAY.nightsToWin - (game.day - 1);
  if (game.daylight < 0.35) {
    game.objective = `Night ${game.day} — stay in the firelight! (${nightsLeft} night${nightsLeft === 1 ? '' : 's'} left)`;
  } else if (!p.hasAxe) {
    game.objective = 'Gather wood & stone, then craft a Stone Axe (C)';
  } else if (game.world.campfires().length === 0) {
    game.objective = 'Craft a Campfire (C) and place it before dark';
  } else {
    game.objective = `Survive ${nightsLeft} more night${nightsLeft === 1 ? '' : 's'} — the grove is ready`;
  }
}

function addMessage(text) {
  game.messages.push({ text, life: 6 });
  if (game.messages.length > 5) game.messages.shift();
  if (statusLine) statusLine.textContent = text;
}

function addFloater(x, y, text) {
  game.floaters.push({ x, y, text, life: 1.4, maxLife: 1.4 });
}

function burst(x, y, color, count, speed = 60) {
  for (let i = 0; i < count; i += 1) {
    const a = Math.random() * Math.PI * 2;
    const v = speed * (0.4 + Math.random() * 0.8);
    game.particles.push({
      x, y,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v - 20,
      size: 2 + Math.random() * 3,
      color,
      life: 0.7 + Math.random() * 0.4,
      maxLife: 1.1,
    });
  }
}

function announce(text) {
  addMessage(text);
}

// ---- actions ----

function tryGather(dt) {
  const p = game.player;
  if (!p.gatherTarget) {
    const node = game.world.nearestNode(p.x, p.y, PLAYER.gatherReach + 70);
    if (!node) {
      addMessage('Nothing to gather nearby — walk up to a tree, rock or bush.');
      return;
    }
    p.gatherTarget = node;
  }
  const yield_ = p.gather(dt, game.world, game.time);
  if (yield_) {
    for (const [item, count] of Object.entries(yield_)) p.add(item, count);
    const node = p.gatherTarget;
    const label = Object.entries(yield_).map(([item, count]) => `+${count} ${item}`).join(', ');
    const nx = p.x;
    const ny = p.y - 30;
    addFloater(nx, ny, label);
    burst(p.x, p.y - 10, '#8fd07a', 8);
    addMessage(`${label} gathered.`);
  }
}

function tryAttack() {
  const hit = game.player.tryAttack(game.enemies);
  if (hit) {
    burst(hit.x, hit.y, '#b06fd8', 10, 90);
    if (!hit.alive) {
      game.gloomlingsBeaten += 1;
      burst(hit.x, hit.y, '#7a5fd0', 18, 110);
      addFloater(hit.x, hit.y - 24, 'Gloomling banished!');
      addMessage('A gloomling dissolves into the dark.');
    }
  }
}

function tryCraft(recipe) {
  const p = game.player;
  if (recipe.id === 'axe' && p.hasAxe) {
    addMessage('You already carry a Stone Axe.');
    return;
  }
  if (craft(p, recipe)) {
    burst(p.x, p.y - 10, '#ffd23e', 12, 70);
    addMessage(`Crafted a ${recipe.name}!`);
    if (recipe.id === 'campfire' || recipe.id === 'wall') {
      game.selectedSlot = recipe.id === 'campfire' ? 1 : 2;
      game.buildMode = true;
      game.buildKind = recipe.id;
      game.craftOpen = false;
      addMessage(`Click the ground to place the ${recipe.name}. Right-click to cancel.`);
    }
  } else {
    addMessage(`Not enough for a ${recipe.name} — needs ${costText(recipe.cost)}.`);
  }
}

function selectSlot(slot) {
  game.selectedSlot = slot;
  const item = HOTBAR[slot];
  if (item.item === 'campfire' || item.item === 'wall') {
    if ((game.player.inventory[item.item] ?? 0) > 0) {
      game.buildMode = true;
      game.buildKind = item.item;
      game.craftOpen = false;
    } else {
      addMessage(`No ${item.label} to place — craft one first (C).`);
    }
  } else if (item.item === 'meal') {
    if (game.player.eatMeal()) {
      addFloater(game.player.x, game.player.y - 30, 'Yum! +Hunger');
      addMessage('You eat a warm Berry Meal.');
    } else addMessage('No Berry Meal — craft one from 3 berries (C).');
  } else if (item.item === 'berry') {
    if (game.player.eatBerries()) {
      addFloater(game.player.x, game.player.y - 30, '+Hunger');
    } else addMessage('No berries — pick them from the bushes.');
  } else {
    game.buildMode = false;
  }
}

function tryPlace() {
  const p = game.player;
  const kind = game.buildKind;
  if ((p.inventory[kind] ?? 0) <= 0) {
    addMessage(`No ${kind} left to place.`);
    game.buildMode = false;
    return;
  }
  const worldPos = renderer.screenToWorld(input.mouse.x, input.mouse.y);
  if (distance(worldPos.x, worldPos.y, p.x, p.y) > BUILD.placeReach) {
    addMessage('Too far — build closer to yourself.');
    return;
  }
  const error = game.world.placementError(kind, worldPos.x, worldPos.y);
  if (error) {
    addMessage(error);
    return;
  }
  p.inventory[kind] -= 1;
  game.world.addStructure(kind, Math.round(worldPos.x), Math.round(worldPos.y));
  burst(worldPos.x, worldPos.y, '#ffd23e', 10, 60);
  addMessage(kind === 'campfire' ? 'The campfire catches — its light pushes back the dark.' : 'Wood wall raised.');
  if ((p.inventory[kind] ?? 0) <= 0) game.buildMode = false;
}

function handleClick() {
  const mx = input.mouse.x;
  const my = input.mouse.y;
  if (game.craftOpen) {
    for (const row of game.craftRows) {
      if (mx >= row.x && mx <= row.x + row.w && my >= row.y && my <= row.y + row.h) {
        tryCraft(row.recipe);
        return;
      }
    }
    // Clicking outside the panel closes it.
    game.craftOpen = false;
    return;
  }
  for (const rect of game.hotbarRects) {
    if (mx >= rect.x && mx <= rect.x + rect.w && my >= rect.y && my <= rect.y + rect.h) {
      selectSlot(rect.slot);
      return;
    }
  }
  if (game.buildMode) {
    tryPlace();
    return;
  }
  const worldPos = renderer.screenToWorld(mx, my);
  // Click a gloomling in reach: swing at it.
  const enemy = game.enemies.find((e) => e.alive && distance(e.x, e.y, worldPos.x, worldPos.y) < 40);
  if (enemy && distance(enemy.x, enemy.y, game.player.x, game.player.y) < PLAYER.attackReach + 40) {
    tryAttack();
    return;
  }
  // Click a resource: walk to it and gather.
  const node = game.world.nearestNode(worldPos.x, worldPos.y, 60);
  if (node) {
    game.player.gatherTarget = node;
    game.player.moveTarget = { x: node.x, y: node.y };
    return;
  }
  game.player.gatherTarget = null;
  game.player.moveTarget = worldPos;
}

function handleKeyDown() {
  if (input.pressed('KeyC')) {
    game.craftOpen = !game.craftOpen;
    if (game.craftOpen) game.buildMode = false;
  }
  if (input.pressed('KeyB')) {
    if (game.buildMode) {
      game.buildMode = false;
    } else {
      const kind = game.selectedSlot === 2 ? 'wall' : 'campfire';
      if ((game.player.inventory[kind] ?? 0) > 0) {
        game.buildMode = true;
        game.buildKind = kind;
      } else {
        addMessage(`No ${kind === 'campfire' ? 'Campfire' : 'Wood Wall'} to place — craft one first (C).`);
      }
    }
  }
  if (input.pressed('Escape')) {
    game.craftOpen = false;
    game.buildMode = false;
  }
  if (input.pressed('Space')) tryAttack();
  for (const item of HOTBAR) {
    if (input.pressed(item.key)) selectSlot(item.slot);
  }
  for (const recipe of RECIPES) {
    if (game.craftOpen && input.pressed(`Digit${recipe.key}`)) tryCraft(recipe);
  }
}

// ---- simulation ----

function update(dt) {
  game.time += dt;
  const prevDayTime = game.dayTime;
  game.dayTime += dt / DAY.lengthSeconds;
  if (game.dayTime >= 1) {
    game.dayTime -= 1;
    game.day += 1;
    game.daysSurvived = game.day - 1;
    if (game.day > DAY.nightsToWin) {
      game.screen = 'win';
      addMessage('Dawn breaks on your fourth morning — you survived Emberwild!');
      return;
    }
    addMessage(`Day ${game.day} dawns. ${DAY.nightsToWin - (game.day - 1)} night${DAY.nightsToWin - (game.day - 1) === 1 ? '' : 's'} left to survive.`);
  }
  updateDaylight();

  // Night falls: the gloomlings come out.
  if (game.daylight < 0.25 && game.nightSpawnedForDay !== game.day) {
    game.nightSpawnedForDay = game.day;
    const spawned = spawnNight(game.world, game.player, game.day, Math.random);
    game.enemies.push(...spawned);
    if (spawned.length > 0) addMessage(`Night falls — ${spawned.length} gloomlings stir in the dark!`);
  }

  const p = game.player;
  // Movement: keys win over click-to-move.
  const mv = input.moveVector();
  if (mv.x !== 0 || mv.y !== 0) {
    p.moveTarget = null;
    p.move(mv.x, mv.y, dt, game.world);
  } else {
    p.followMoveTarget(dt, game.world);
  }
  // Gathering.
  if (input.held('KeyE')) tryGather(dt);
  else if (p.gatherTarget) {
    const yield_ = p.gather(dt, game.world, game.time);
    if (yield_) {
      for (const [item, count] of Object.entries(yield_)) p.add(item, count);
      addFloater(p.x, p.y - 30, Object.entries(yield_).map(([item, c]) => `+${c} ${item}`).join(', '));
      burst(p.x, p.y - 10, '#8fd07a', 8);
    }
  } else {
    p.gatherProgress = 0;
  }

  p.updateNeeds(dt);
  game.world.update(dt, game.time);

  // Enemies: chase, bite, burn at dawn.
  for (const e of game.enemies) {
    if (!e.alive) continue;
    const event = e.update(dt, p, game.world, game.time);
    if (event === 'bite') {
      burst(p.x, p.y, '#b06fd8', 8, 80);
      addMessage('A gloomling bites you! Get to the firelight!');
    }
    if (game.daylight > 0.5) e.health -= 12 * dt; // Sunlight banishes them.
  }
  const before = game.enemies.length;
  game.enemies = game.enemies.filter((e) => e.alive);
  game.gloomlingsBeaten += before - game.enemies.length;

  // Particles and floaters.
  for (const pt of game.particles) {
    pt.life -= dt;
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.vy += 60 * dt;
  }
  game.particles = game.particles.filter((pt) => pt.life > 0);
  for (const f of game.floaters) {
    f.life -= dt;
    f.y -= 26 * dt;
  }
  game.floaters = game.floaters.filter((f) => f.life > 0);
  for (const m of game.messages) m.life -= dt * 0.25;
  game.messages = game.messages.filter((m) => m.life > 0);

  updateObjective();
  if (!p.alive) {
    game.screen = 'over';
    addMessage('You did not survive the grove.');
  }
}

// ---- frame loop ----

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;

  if (game.screen === 'title') {
    game.time += dt;
    if (input.pressed('Enter') || input.clicked()) {
      reset(seed);
      addMessage('Day 1 — gather wood and stone before dark.');
    }
  } else if (game.screen === 'play') {
    if (!game.shotMode) {
      handleKeyDown();
      if (input.clicked()) handleClick();
      if (input.rightClicked()) {
        game.buildMode = false;
        game.player.moveTarget = null;
      }
      update(dt);
    }
  } else if (game.screen === 'over' || game.screen === 'win') {
    if (input.pressed('KeyR') || input.clicked()) reset(seed);
  }

  renderer.render(game);
  input.endFrame();
  requestAnimationFrame(frame);
}

// ---- boot ----

game.renderer = renderer;
reset(seed);
if (shotName) {
  game.screen = 'play';
  stageShot(game, shotName, seed, { addMessage, addFloater, burst });
  updateDaylight();
  updateObjective();
} else {
  game.screen = 'title';
  reset(seed);
  game.screen = 'title';
}
requestAnimationFrame(frame);
