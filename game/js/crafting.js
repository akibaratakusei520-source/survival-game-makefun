// Emberwild — crafting: the recipes that turn gathered wood, stone and berries
// into tools, shelter and food. Every recipe is data, so the panel and the
// hotbar both read the same list.
export const RECIPES = [
  {
    id: 'axe',
    name: 'Stone Axe',
    cost: { wood: 3, stone: 2 },
    desc: 'Chop and mine twice as fast, hit twice as hard.',
    key: '1',
  },
  {
    id: 'campfire',
    name: 'Campfire',
    cost: { wood: 5, stone: 3 },
    desc: 'Warm light. Gloomlings fear its glow — place it with the mouse.',
    key: '2',
  },
  {
    id: 'wall',
    name: 'Wood Wall',
    cost: { wood: 4 },
    desc: 'A sturdy plank wall. Blocks gloomlings — place it with the mouse.',
    key: '3',
  },
  {
    id: 'meal',
    name: 'Berry Meal',
    cost: { berry: 3 },
    desc: 'A cooked handful of berries. Restores a lot of hunger and health.',
    key: '4',
  },
];

const COST_NAMES = { wood: 'Wood', stone: 'Stone', berry: 'Berries' };

/** Human-readable cost, e.g. "3 Wood + 2 Stone". */
export function costText(cost) {
  return Object.entries(cost)
    .map(([item, count]) => `${count} ${COST_NAMES[item]}`)
    .join(' + ');
}

/** Can the player afford this recipe right now? */
export function canCraft(player, recipe) {
  return Object.entries(recipe.cost).every(([item, count]) => player.has(item, count));
}

/** Craft it, spending the cost. Returns true on success. */
export function craft(player, recipe) {
  if (!canCraft(player, recipe)) return false;
  player.spend(recipe.cost);
  if (recipe.id === 'axe') {
    player.hasAxe = true;
    player.inventory.axe = 1;
  } else {
    player.add(recipe.id, 1);
  }
  return true;
}

/** The hotbar: five usable slots, each with a key, a label and what it does. */
export const HOTBAR = [
  { slot: 0, key: 'Digit1', label: 'Axe', item: 'axe', hint: 'equip / swing' },
  { slot: 1, key: 'Digit2', label: 'Campfire', item: 'campfire', hint: 'click to place' },
  { slot: 2, key: 'Digit3', label: 'Wall', item: 'wall', hint: 'click to place' },
  { slot: 3, key: 'Digit4', label: 'Meal', item: 'meal', hint: 'click to eat' },
  { slot: 4, key: 'Digit5', label: 'Berries', item: 'berry', hint: 'click to eat' },
];
