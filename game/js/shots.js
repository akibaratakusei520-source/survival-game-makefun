// Emberwild — screenshot scenes behind ?shot=cover|gather|build|night.
// Each scene sets up a real game state (a fresh seeded world, a real player,
// real structures, real gloomlings) and then the render loop draws it. Nothing
// here draws a picture: the frame is what the game itself looks like at that
// moment, so the same seed always gives the same frame.
import { WORLD } from './config.js';
import { mulberry32, distance } from './random.js';
import { NODE_TREE } from './world.js';
import { Gloomling, spawnNight } from './enemies.js';

/** Nearest unharvested node of a kind to a point. */
function nearestKind(world, kind, x, y) {
  let best = null;
  let bestDist = Infinity;
  for (const node of world.nodes) {
    if (node.kind !== kind || node.harvested) continue;
    const d = distance(node.x, node.y, x, y);
    if (d < bestDist) {
      bestDist = d;
      best = node;
    }
  }
  return best;
}

/** Stand the player beside a tree near the middle of the grove. */
function standByTree(game, dx, dy) {
  const tree = nearestKind(game.world, NODE_TREE, WORLD.width / 2, WORLD.height / 2);
  const p = game.player;
  p.x = tree.x + dx;
  p.y = tree.y + dy;
  p.facing = -1;
  return tree;
}

function stock(game, wood, stone, berry) {
  const p = game.player;
  p.inventory.wood = wood;
  p.inventory.stone = stone;
  p.inventory.berry = berry;
}

function camp(game, x, y) {
  return game.world.addStructure('campfire', Math.round(x), Math.round(y));
}

function wall(game, x, y) {
  return game.world.addStructure('wall', Math.round(x), Math.round(y));
}

export function stageShot(game, name, seed, helpers) {
  const { addMessage, addFloater, burst } = helpers;
  const p = game.player;
  p.hasAxe = true;
  p.inventory.axe = 1;
  game.messages = [];

  if (name === 'gather') {
    game.day = 1;
    game.dayTime = 0.32;
    const tree = standByTree(game, 58, 26);
    p.gatherTarget = tree;
    p.gatherProgress = 0.55;
    stock(game, 6, 3, 2);
    // A stump nearby tells the story: gathering already happened here.
    const other = nearestKind(game.world, NODE_TREE, tree.x + 160, tree.y - 80);
    if (other) {
      other.amount = 0;
      other.regrowAt = game.time + 60;
    }
    addFloater(tree.x, tree.y - 60, '+3 Wood');
    burst(tree.x, tree.y - 10, '#8fd07a', 10, 50);
    addMessage('Chopping a pine — 3 wood per tree.');
    return;
  }

  if (name === 'build') {
    game.day = 1;
    game.dayTime = 0.42;
    const tree = standByTree(game, 0, 150);
    stock(game, 10, 6, 3);
    const cx = p.x;
    const cy = p.y;
    camp(game, cx + 130, cy - 40);
    wall(game, cx - 90, cy - 70);
    wall(game, cx - 90, cy + 40);
    wall(game, cx + 40, cy - 110);
    wall(game, cx + 190, cy + 70);
    // Show the build ghost: the player is about to place one more wall.
    game.buildMode = true;
    game.buildKind = 'wall';
    game.selectedSlot = 2;
    game.renderer.resize();
    game.renderer.follow(p);
    const ghostWorld = { x: cx + 190, y: cy - 60 };
    game.input.mouse.x = ghostWorld.x - game.renderer.camera.x;
    game.input.mouse.y = ghostWorld.y - game.renderer.camera.y;
    addMessage('Campfire lit — raising a wall before dark.');
    return;
  }

  if (name === 'night') {
    game.day = 2;
    game.dayTime = 0.78;
    const tree = standByTree(game, 0, 120);
    p.health = 78;
    p.hunger = 62;
    stock(game, 12, 8, 6);
    const cx = p.x;
    const cy = p.y;
    camp(game, cx + 90, cy - 30);
    wall(game, cx - 110, cy - 60);
    wall(game, cx - 110, cy + 60);
    // Four gloomlings close in from the dark, outside the firelight.
    const rng = mulberry32(seed + 7);
    const foes = spawnNight(game.world, p, 2, rng);
    // Pull them nearer the fire so the threat reads in one frame.
    foes.forEach((foe, i) => {
      const angle = -0.6 + i * 0.9;
      foe.x = cx + Math.cos(angle) * 300;
      foe.y = cy + Math.sin(angle) * 240;
    });
    game.enemies.push(...foes);
    addFloater(p.x, p.y - 34, 'Stay in the light!');
    addMessage('Night 2 — gloomlings stir in the dark!');
    return;
  }

  // Default: cover — a bright morning panorama of the whole game.
  game.day = 1;
  game.dayTime = 0.28;
  const tree = standByTree(game, 60, 40);
  stock(game, 8, 5, 4);
  camp(game, p.x + 150, p.y + 70);
  wall(game, p.x - 100, p.y + 90);
  wall(game, p.x + 230, p.y - 30);
  addMessage('Day 1 — gather wood and stone before dark.');
}
