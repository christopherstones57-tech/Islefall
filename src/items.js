// Everything the survivor can hold, place or craft, and a 16x16 icon for each.

import { T } from './tiles.js';

// Tools come in four tiers. What the survivor owns of a tool is a tier number
// kept in the scene: 0 means they have none of it yet, 1 is the wooden one.
export const TIER_NAME = { 1: 'Wood', 2: 'Stone', 3: 'Metal', 4: 'Mythril' };

// power is how fast it works through a block, reach is how far it touches.
export const TOOL_STATS = {
  axe: [
    null,
    { power: 1.0, reach: 5.0 },
    { power: 1.4, reach: 5.0 },
    { power: 2.1, reach: 5.5 },
    { power: 3.2, reach: 6.0 }
  ],
  spade: [
    null,
    { power: 1.2, reach: 4.5 },
    { power: 1.7, reach: 4.5 },
    { power: 2.5, reach: 5.0 },
    { power: 3.6, reach: 5.5 }
  ],
  pickaxe: [
    null,
    { power: 1.0, reach: 4.5 },
    { power: 1.5, reach: 4.5 },
    { power: 2.3, reach: 5.0 },
    { power: 3.4, reach: 5.5 }
  ]
};

// The metal of each tier: the head of the tool, on the hotbar and in the hand.
export const TIER_COLOR = { 1: 0xb9834a, 2: 0xc6cbd4, 3: 0xe79a4a, 4: 0x56e0d0 };
const TIER_LIGHT = { 1: 0xd0a06a, 2: 0xeef2f8, 3: 0xffc07a, 4: 0xa8fff2 };

// Swords climb the same ladder as the tools: wood, stone, iron, mythril.
// dmg is what one hit takes off, cool is the seconds before the next swing and
// reach is how many tiles away the blade can still land.
export const SWORD_STATS = [
  null,
  { name: 'Wooden Sword', dmg: 10, cool: 0.42, reach: 2.2 },
  { name: 'Stone Sword', dmg: 18, cool: 0.4, reach: 2.4 },
  { name: 'Iron Sword', dmg: 30, cool: 0.34, reach: 2.6 },
  { name: 'Mythril Sword', dmg: 46, cool: 0.28, reach: 2.9 }
];

// The rest of the kit. The bow and the shuriken carry their own ammunition, the
// laser never runs dry, and the hook hauls the survivor instead of hurting. The
// three blades are what the deep places carry, and each has its own weight.
export const WEAPON_STATS = {
  bow: { name: 'Bow', dmg: 18, cool: 0.55, reach: 22 },
  laser: { name: 'Laser Gun', dmg: 4, cool: 0.13, reach: 26 },
  shuriken: { name: 'Shuriken', dmg: 9, cool: 0.26, reach: 12 },
  grapple: { name: 'Grappling Hook', dmg: 0, cool: 0.5, reach: 9 },
  brand: { name: 'Deep Brand', dmg: 58, cool: 0.32, reach: 3.2, blade: true, color: 0x3fa6e0 },
  lance: { name: 'Hollow Lance', dmg: 50, cool: 0.24, reach: 3.8, blade: true, color: 0xf2d877 },
  maul: { name: 'Bone Maul', dmg: 68, cool: 0.46, reach: 2.9, blade: true, color: 0xe6dcbb }
};

// Armour climbs eight sets: the five the survivor can make, then one for each
// of the three things kept at the bottom of the island. A piece is worn on the
// head, the chest or the legs, and three of one set carry a bonus.
export const ARMOUR_SET_NAMES = {
  1: 'Wooden',
  2: 'Stone',
  3: 'Metal',
  4: 'Iron',
  5: 'Mythril',
  6: 'Warden',
  7: 'Seraphic',
  8: 'Osseous'
};

export const ARMOUR_SLOTS = [
  { id: 'head', name: 'Head', piece: 'Helm' },
  { id: 'chest', name: 'Chest', piece: 'Cuirass' },
  { id: 'legs', name: 'Legs', piece: 'Greaves' }
];

// How much of a blow each piece turns aside, by set.
export const ARMOUR_STATS = {
  head: [0, 1, 2, 3, 5, 7, 9, 10, 11],
  chest: [0, 2, 4, 6, 8, 12, 15, 17, 19],
  legs: [0, 1, 2, 4, 6, 9, 11, 13, 15]
};

// Wearing the three pieces of one set adds this on top.
export const ARMOUR_BONUS = [0, 1, 2, 3, 5, 8, 10, 12, 14];

// What the three of the deep drop: the set each of them wears, and the one
// weapon it carries. Nothing of it can be made at a bench.
export const BOSS_GEAR = {
  warden: { name: 'Warden of the Deep', set: 6, weapon: 'brand' },
  seraph: { name: 'Seraph of the Hollow', set: 7, weapon: 'lance' },
  tyrant: { name: 'Bone Tyrant', set: 8, weapon: 'maul' }
};

// Wings are the one thing worn on the back, and the halls keep two pairs of
// them. A pair is used by holding the jump in the air: it beats against the
// fall, lifts, and spends its flight doing it, and the flight fills again while
// the survivor's feet are on something. The Seraph's spread holds the air
// longer, the Warden's bat wings beat up faster.
export const WINGS = {
  angel: {
    id: 'angel',
    name: 'Angel Wings',
    note: 'holds the air',
    style: 'feather',
    // How hard it lifts, how fast it will climb, what share of the fall it
    // leaves while it glides, and how quickly it spends what it has.
    lift: 2100,
    rise: 235,
    glide: 0.32,
    drain: 0.19,
    // Beats a second, and the colours it is drawn and trailed in.
    beat: 2.4,
    tint: 0xf0e9cc,
    light: 0xfff8e0,
    trail: 0xfff0c0
  },
  devil: {
    id: 'devil',
    name: 'Devil Wings',
    note: 'beats up fast',
    style: 'membrane',
    lift: 2700,
    rise: 300,
    glide: 0.78,
    drain: 0.3,
    beat: 4.2,
    tint: 0x3a2438,
    light: 0xb04a6a,
    trail: 0xd25a8a
  }
};

// Which pair each of the halls still keeps, and lets go of when it falls.
export const BOSS_WINGS = { warden: 'devil', seraph: 'angel' };

// The bench takes any tool, blade or plate four steps above what it was made
// as, to a fifth level, and every step above the first is a fifth again of what
// the piece already does: a fifth more bite, a fifth more damage, one more
// point of defence.
export const LEVEL_MAX = 5;

export function levelScale(level) {
  return 1 + (Math.max(1, level) - 1) * 0.2;
}

// The colour of each set, on the survivor and in the icons.
export const ARMOUR_TINT = {
  1: 0xb9834a, 2: 0x9aa4b4, 3: 0xe0862f, 4: 0xcfd8e6, 5: 0x56e0d0,
  6: 0x3f8fd0, 7: 0xf0d060, 8: 0xdcd2b0
};
const ARMOUR_LIGHT = {
  1: 0xd0a06a, 2: 0xcfd8e6, 3: 0xffc07a, 4: 0xffffff, 5: 0xa8fff2,
  6: 0x9fd8ff, 7: 0xfff2b0, 8: 0xf6f0dc
};

export function armourName(slot, tier) {
  for (let i = 0; i < ARMOUR_SLOTS.length; i += 1) {
    if (ARMOUR_SLOTS[i].id === slot) return ARMOUR_SET_NAMES[tier] + ' ' + ARMOUR_SLOTS[i].piece;
  }
  return 'Armour';
}

const css = (n) => '#' + n.toString(16).padStart(6, '0');
const tierColor = (tier) => css(TIER_COLOR[tier] || TIER_COLOR[1]);
const tierLight = (tier) => css(TIER_LIGHT[tier] || TIER_LIGHT[1]);

// kind 'tool' is held and used, 'block' is placed down, 'mat' is only carried.
export const ITEMS = {
  axe: { name: 'Axe', kind: 'tool', tool: 'axe' },
  spade: { name: 'Spade', kind: 'tool', tool: 'spade' },
  pickaxe: { name: 'Pickaxe', kind: 'tool', tool: 'pick' },

  wood: { name: 'Wood', kind: 'block', tile: T.PLANK, reach: 5 },
  stone: { name: 'Stone', kind: 'block', tile: T.STONE, reach: 5 },
  dirt: { name: 'Dirt', kind: 'block', tile: T.DIRT, reach: 5 },
  table: { name: 'Crafting Table', kind: 'block', tile: T.TABLE, reach: 5 },
  torch: { name: 'Torch', kind: 'block', tile: T.TORCH, reach: 5 },
  door: { name: 'Door', kind: 'block', tile: T.DOOR, reach: 5 },
  bedroll: { name: 'Bedroll', kind: 'block', tile: T.BEDROLL, reach: 5 },
  campfire: { name: 'Campfire', kind: 'block', tile: T.CAMPFIRE, reach: 5 },
  pot: { name: 'Cooking Pot', kind: 'block', tile: T.POT, reach: 5 },
  appleseed: { name: 'Apple Seed', kind: 'block', tile: T.SAPLING, reach: 5 },
  chest: { name: 'Chest', kind: 'block', tile: T.CHEST, reach: 5 },

  sword: { name: 'Sword', kind: 'weapon', weapon: 'sword' },
  bow: { name: 'Bow', kind: 'weapon', weapon: 'bow' },
  laser: { name: 'Laser Gun', kind: 'weapon', weapon: 'laser' },
  shuriken: { name: 'Shuriken', kind: 'weapon', weapon: 'shuriken' },
  grapple: { name: 'Grappling Hook', kind: 'weapon', weapon: 'grapple' },
  brand: { name: 'Deep Brand', kind: 'weapon', weapon: 'brand' },
  lance: { name: 'Hollow Lance', kind: 'weapon', weapon: 'lance' },
  maul: { name: 'Bone Maul', kind: 'weapon', weapon: 'maul' },

  arrow: { name: 'Arrow', kind: 'mat', reach: 0 },
  copper: { name: 'Copper', kind: 'mat', reach: 0 },
  iron: { name: 'Iron', kind: 'mat', reach: 0 },
  gold: { name: 'Gold', kind: 'mat', reach: 0 },
  mythril: { name: 'Mythril', kind: 'mat', reach: 0 },

  // What the island gives up to be eaten: berries off a bush, a chicken out of
  // the grass, and what a fire makes of either. Anything with a cook on it is
  // better cooked, and a cooking pot turns either into a stew.
  berry: { name: 'Berries', kind: 'food', hunger: 6, cook: 'jam', reach: 4 },
  apple: { name: 'Apple', kind: 'food', hunger: 8, cook: 'baked', reach: 4 },
  chicken: { name: 'Raw Chicken', kind: 'food', hunger: 4, cook: 'roast', reach: 4 },
  jam: { name: 'Berry Jam', kind: 'food', hunger: 16, reach: 4 },
  baked: { name: 'Baked Apple', kind: 'food', hunger: 20, reach: 4 },
  roast: { name: 'Roast Chicken', kind: 'food', hunger: 26, reach: 4 },
  stew: { name: 'Island Stew', kind: 'food', hunger: 40, reach: 4 }
};

// Everything worth eating, best first: the order the food slot turns through
// when it is tapped again.
export const FOODS = ['stew', 'roast', 'baked', 'jam', 'apple', 'chicken', 'berry'];

// The blocks that can be put down. One hotbar slot cycles through whichever of
// them the survivor is carrying, so a satchel full of weapons never hides a
// torch.
export const PLACEABLES = [
  'wood', 'stone', 'dirt', 'table', 'torch', 'campfire', 'pot', 'appleseed', 'chest', 'door', 'bedroll'
];

// Only the shelves that have something on them are shown, save the bench,
// which is always there to take an old tool further.
export const CATEGORIES = [
  { id: 'tool', name: 'Tools' },
  { id: 'weapon', name: 'Weapons' },
  { id: 'armour', name: 'Armour' },
  { id: 'block', name: 'Blocks' },
  { id: 'misc', name: 'Misc' },
  { id: 'bench', name: 'Bench' }
];

function toolRecipe(slot, tier, cost, needTable, note) {
  const word = slot === 'pickaxe' ? 'Pickaxe' : slot.charAt(0).toUpperCase() + slot.slice(1);
  return {
    id: slot + tier,
    cat: 'tool',
    name: TIER_NAME[tier] + ' ' + word,
    icon: slot,
    iconTier: tier,
    cost: cost,
    needTable: needTable,
    note: note,
    gives: { type: 'tool', slot: slot, tier: tier }
  };
}

function itemRecipe(id, name, cat, cost, needTable, note, count) {
  return {
    id: 'make_' + id,
    cat: cat,
    name: name,
    icon: id,
    iconTier: 1,
    cost: cost,
    needTable: needTable,
    note: note,
    gives: { type: 'item', id: id, count: count || 1 }
  };
}

function swordRecipe(tier, cost, needTable, note) {
  return {
    id: 'sword' + tier,
    cat: 'weapon',
    name: SWORD_STATS[tier].name,
    icon: 'sword',
    iconTier: tier,
    cost: cost,
    needTable: needTable,
    note: note,
    gives: { type: 'weapon', id: 'sword', tier: tier }
  };
}

function gearRecipe(id, name, cost, needTable, note) {
  return {
    id: 'own_' + id,
    cat: 'weapon',
    name: name,
    icon: id,
    iconTier: 1,
    cost: cost,
    needTable: needTable,
    note: note,
    gives: { type: 'weapon', id: id, tier: 1 }
  };
}

function armourRecipe(slot, tier, cost, needTable, note) {
  const icon = slot === 'head' ? 'helm' : slot === 'chest' ? 'chest' : 'legs';
  return {
    id: 'armour_' + slot + tier,
    cat: 'armour',
    name: armourName(slot, tier),
    icon: icon,
    iconTier: tier,
    cost: cost,
    needTable: needTable,
    note: note,
    gives: { type: 'armour', slot: slot, tier: tier }
  };
}

// The whole book. Anything a table of stone or better is not, works in the open.
export const RECIPES = [
  // -- the weapons --
  swordRecipe(1, { wood: 8 }, false, 'Split wood, but it still bites'),
  swordRecipe(2, { wood: 4, stone: 10 }, false, 'A stone edge, heavier and surer'),
  swordRecipe(3, { stone: 8, iron: 10 }, true, 'Iron, for things with hides'),
  swordRecipe(4, { iron: 6, mythril: 10 }, true, 'Mythril is quick, and it bites deep'),
  gearRecipe('bow', 'Bow', { wood: 12 }, false, 'Fires the arrows you whittle'),
  itemRecipe('arrow', 'Arrows', 'weapon', { wood: 2, stone: 4 }, false, 'Eight arrows, and a sharp tip', 8),
  itemRecipe('shuriken', 'Shuriken', 'weapon', { iron: 4 }, true, 'Six stars, thrown from the hand', 6),
  gearRecipe('laser', 'Laser Gun', { copper: 10, gold: 8 }, true, 'Endless shots, barely a scratch'),
  gearRecipe('grapple', 'Grappling Hook', { iron: 6, wood: 6 }, true, 'Hooks a wall and hauls you to it'),

  // -- armour: three pieces to a set, and a bonus for wearing all of them --
  armourRecipe('head', 1, { wood: 8 }, false, 'A shell of split wood'),
  armourRecipe('chest', 1, { wood: 14 }, false, 'Slats bound across the chest'),
  armourRecipe('legs', 1, { wood: 10 }, false, 'Wood down the shins'),
  armourRecipe('head', 2, { wood: 4, stone: 8 }, false, 'Stone, and a heavier head'),
  armourRecipe('chest', 2, { wood: 6, stone: 14 }, false, 'Stone plates, lashed tight'),
  armourRecipe('legs', 2, { wood: 4, stone: 10 }, false, 'Stone greaves'),
  armourRecipe('head', 3, { stone: 6, copper: 6 }, true, 'Copper, hammered thin'),
  armourRecipe('chest', 3, { stone: 10, copper: 12 }, true, 'A copper cuirass'),
  armourRecipe('legs', 3, { stone: 8, copper: 8 }, true, 'Copper down the legs'),
  armourRecipe('head', 4, { stone: 8, iron: 6 }, true, 'Iron, and the blows turn'),
  armourRecipe('chest', 4, { stone: 12, iron: 12 }, true, 'Iron over the heart'),
  armourRecipe('legs', 4, { stone: 10, iron: 8 }, true, 'Iron greaves'),
  armourRecipe('head', 5, { iron: 4, mythril: 6 }, true, 'Mythril, and little gets through'),
  armourRecipe('chest', 5, { iron: 6, mythril: 12 }, true, 'A mythril cuirass'),
  armourRecipe('legs', 5, { iron: 4, mythril: 8 }, true, 'Mythril to the boots'),

  // -- the wooden first steps, from nothing but trees --
  toolRecipe('pickaxe', 1, { wood: 12 }, false, 'Cracks stone and copper ore'),
  toolRecipe('spade', 1, { wood: 6 }, false, 'Digs dirt and sand'),

  // -- stone, and what it opens up --
  toolRecipe('axe', 2, { wood: 6, stone: 8 }, false, 'Fells a tree in half the swings'),
  toolRecipe('spade', 2, { wood: 4, stone: 6 }, false, 'Scoops through soil twice as fast'),
  toolRecipe('pickaxe', 2, { wood: 6, stone: 10 }, false, 'Breaks iron and gold ore'),

  // -- metal: the fine work of a table --
  toolRecipe('axe', 3, { stone: 10, copper: 8 }, true, 'A copper edge, and a wider reach'),
  toolRecipe('spade', 3, { stone: 8, copper: 6 }, true, 'For ground that fights back'),
  toolRecipe('pickaxe', 3, { stone: 10, copper: 10 }, true, 'Opens mythril from the deep rock'),

  // -- mythril: what the island keeps deepest --
  toolRecipe('axe', 4, { copper: 6, mythril: 8 }, true, 'Trees come down at a touch'),
  toolRecipe('spade', 4, { copper: 4, mythril: 6 }, true, 'Cuts crust and cavern alike'),
  toolRecipe('pickaxe', 4, { copper: 6, mythril: 10 }, true, 'Nothing but bedrock resists it'),

  // -- things to build with --
  itemRecipe('table', 'Crafting Table', 'block', { wood: 10 }, false, 'Place it to reach finer work'),
  itemRecipe('torch', 'Torch', 'block', { wood: 1 }, false, 'Holds a pool of light in the dark', 2),
  itemRecipe('door', 'Door', 'block', { wood: 6 }, false, 'Walk through it; it shuts behind you, and the dark cannot'),
  itemRecipe('chest', 'Chest', 'block', { wood: 10 }, false, 'Ten stacks, kept safe and carried with you'),
  itemRecipe('bedroll', 'Bedroll', 'misc', { wood: 4, dirt: 2 }, false, 'Sleep on it to heal and wake there'),
  itemRecipe('campfire', 'Campfire', 'misc', { wood: 8, stone: 6 }, false, 'Hold back the dark, and cook on it'),
  itemRecipe('pot', 'Cooking Pot', 'misc', { stone: 6, iron: 4 }, true, 'Beside a fire, it stews anything')
];

export function recipeById(id) {
  for (let i = 0; i < RECIPES.length; i += 1) {
    if (RECIPES[i].id === id) return RECIPES[i];
  }
  return null;
}

// A tiny pixel icon, used on the hotbar, in the pack and in the crafting list.
export function itemIcon(id, tier) {
  const c = document.createElement('canvas');
  c.width = 16;
  c.height = 16;
  const g = c.getContext('2d');
  const px = (x, y, w, h, col) => {
    g.fillStyle = col;
    g.fillRect(x, y, w, h);
  };
  // Armour is painted in its own set colours, which run to five tiers.
  const isArmour = id === 'helm' || id === 'chest' || id === 'legs';
  const metal = isArmour ? css(ARMOUR_TINT[tier] || ARMOUR_TINT[1]) : tierColor(tier);
  const shine = isArmour ? css(ARMOUR_LIGHT[tier] || ARMOUR_LIGHT[1]) : tierLight(tier);

  const handle = () => {
    px(3, 12, 2, 2, '#7a4a22');
    px(5, 10, 2, 2, '#7a4a22');
    px(7, 8, 2, 2, '#7a4a22');
    px(9, 6, 2, 2, '#7a4a22');
  };

  switch (id) {
    case 'axe':
      handle();
      px(9, 2, 5, 5, metal);
      px(11, 2, 3, 2, shine);
      px(8, 3, 2, 3, metal);
      break;

    case 'spade':
      handle();
      px(9, 2, 5, 6, metal);
      px(10, 3, 3, 4, shine);
      break;

    case 'pickaxe':
      handle();
      px(7, 2, 8, 2, metal);
      px(8, 2, 4, 1, shine);
      px(6, 3, 2, 2, metal);
      px(14, 3, 1, 2, metal);
      break;

    case 'sword':
      px(9, 2, 2, 7, metal);
      px(10, 2, 1, 5, shine);
      px(6, 9, 8, 2, '#c9a24f');
      px(9, 11, 2, 3, '#7a4a22');
      px(8, 14, 4, 1, '#c9a24f');
      break;

    case 'bow':
      px(10, 1, 2, 14, '#8a5a2b');
      px(9, 1, 1, 2, '#a2703c');
      px(9, 13, 1, 2, '#a2703c');
      px(8, 2, 1, 12, '#dfe6ef');
      px(2, 7, 7, 1, '#cfd6df');
      px(1, 6, 2, 3, '#9aa4b4');
      break;

    case 'laser':
      px(3, 8, 9, 4, '#4a5568');
      px(3, 8, 9, 1, '#6b7a8f');
      px(11, 7, 3, 6, '#2f3946');
      px(14, 8, 2, 1, '#ff5a4a');
      px(4, 12, 3, 4, '#2f3946');
      px(6, 9, 2, 2, '#8fd0ff');
      break;

    case 'shuriken':
      px(7, 2, 2, 12, '#b7bfcc');
      px(2, 7, 12, 2, '#b7bfcc');
      px(6, 3, 4, 1, '#dfe6ef');
      px(6, 12, 4, 1, '#dfe6ef');
      px(6, 6, 4, 4, '#8b95a6');
      break;

    case 'grapple':
      px(4, 2, 1, 9, '#8b95a6');
      px(3, 4, 3, 3, '#b7bfcc');
      px(2, 8, 2, 3, '#b7bfcc');
      px(5, 8, 2, 3, '#b7bfcc');
      px(6, 1, 4, 1, '#8b95a6');
      break;

    case 'brand':
      // A blade out of deep water, with its edge running bright.
      px(9, 1, 3, 9, '#3fa6e0');
      px(10, 1, 2, 6, '#9fd8ff');
      px(6, 9, 8, 2, '#2f6f9e');
      px(9, 11, 2, 3, '#1d3f5a');
      px(8, 14, 4, 1, '#2f6f9e');
      break;

    case 'lance':
      // A long pale blade, with a crystal set into its hilt.
      px(10, 0, 2, 11, '#f2d877');
      px(11, 0, 1, 7, '#fff6c8');
      px(7, 10, 3, 3, '#8fe8ff');
      px(10, 11, 2, 3, '#7a5a2a');
      px(9, 14, 4, 1, '#c9a24f');
      break;

    case 'maul':
      // A club of old bone, heavy at the head.
      px(10, 4, 2, 11, '#8a6a4a');
      px(6, 1, 8, 4, '#e6dcbb');
      px(6, 1, 8, 1, '#f6f0dc');
      px(7, 4, 2, 1, '#b8ab8a');
      px(11, 4, 2, 1, '#b8ab8a');
      break;

    case 'wing-angel':
      // A spread of pale feathers, tipped with the light the Seraph carried.
      px(2, 11, 5, 2, '#d6ceb2');
      px(4, 8, 5, 2, '#e8e0c4');
      px(6, 5, 5, 2, '#f2ebd2');
      px(9, 2, 4, 3, '#fbf6e2');
      px(12, 2, 3, 3, '#fff6d8');
      px(3, 13, 4, 1, '#c2baa0');
      break;

    case 'wing-devil':
      // A bat's membrane with the fingers of it running through.
      px(2, 5, 12, 6, '#3c2a3c');
      px(3, 4, 10, 1, '#54355a');
      px(4, 11, 8, 1, '#2a1c2c');
      px(6, 4, 1, 8, '#8a3a56');
      px(9, 4, 1, 7, '#b04a6a');
      px(12, 4, 1, 6, '#8a3a56');
      break;

    case 'arrow':
      px(2, 7, 9, 1, '#c8b182');
      px(11, 6, 2, 3, '#9aa4b4');
      px(1, 6, 2, 1, '#cfd6df');
      px(1, 8, 2, 1, '#cfd6df');
      break;

    case 'helm':
      px(3, 4, 10, 5, metal);
      px(3, 4, 10, 1, shine);
      px(5, 9, 6, 2, '#1b1410');
      px(7, 8, 2, 4, metal);
      px(2, 6, 1, 5, metal);
      px(13, 6, 1, 5, metal);
      break;

    case 'chest':
      px(3, 3, 10, 3, metal);
      px(2, 5, 3, 3, metal);
      px(11, 5, 3, 3, metal);
      px(4, 6, 8, 7, metal);
      px(6, 9, 4, 2, shine);
      px(4, 12, 8, 1, '#2a2f3a');
      break;

    case 'legs':
      px(3, 4, 10, 2, metal);
      px(3, 6, 4, 8, metal);
      px(9, 6, 4, 8, metal);
      px(3, 12, 4, 2, shine);
      px(9, 12, 4, 2, shine);
      px(7, 6, 2, 6, '#2a2f3a');
      break;

    case 'wood':
      px(2, 3, 12, 10, '#b9834a');
      px(2, 3, 12, 1, '#d0a06a');
      px(2, 12, 12, 1, '#8a5d30');
      px(6, 3, 1, 10, '#8a5d30');
      px(11, 3, 1, 10, '#8a5d30');
      break;

    case 'stone':
      px(2, 3, 12, 10, '#7f8a99');
      px(2, 3, 12, 1, '#99a3b0');
      px(2, 12, 12, 1, '#646e7c');
      px(4, 5, 2, 2, '#99a3b0');
      px(9, 7, 2, 2, '#99a3b0');
      px(6, 10, 2, 1, '#646e7c');
      break;

    case 'dirt':
      px(2, 3, 12, 10, '#8a5a34');
      px(2, 3, 12, 1, '#a06b3d');
      px(2, 12, 12, 1, '#6d4527');
      px(4, 6, 2, 2, '#6d4527');
      px(9, 8, 2, 2, '#a06b3d');
      break;

    case 'table':
      px(1, 4, 14, 4, '#c99559');
      px(1, 4, 14, 1, '#e2b57a');
      px(3, 8, 2, 6, '#8a5d30');
      px(11, 8, 2, 6, '#8a5d30');
      px(7, 5, 3, 2, '#a87a44');
      break;

    case 'torch':
      px(7, 6, 2, 9, '#7a4a22');
      px(6, 7, 1, 6, '#6f451f');
      px(6, 3, 4, 3, '#f0a13a');
      px(7, 2, 2, 2, '#ffe680');
      px(6, 5, 4, 1, '#c4661a');
      break;

    case 'door':
      px(3, 2, 10, 12, '#8a5d30');
      px(3, 2, 10, 1, '#a2703c');
      px(4, 4, 8, 3, '#9c6b38');
      px(4, 9, 8, 3, '#9c6b38');
      px(11, 7, 2, 2, '#e2c070');
      break;

    case 'bedroll':
      px(2, 6, 12, 7, '#d9c39a');
      px(2, 6, 12, 2, '#efe0bd');
      px(2, 9, 12, 1, '#c05a44');
      px(2, 11, 12, 2, '#8a5d30');
      px(4, 6, 2, 7, '#b9a179');
      break;

    case 'campfire':
      // Two logs crossed, with a fire standing out of them.
      px(2, 11, 12, 3, '#8a5a2b');
      px(2, 11, 12, 1, '#a4713a');
      px(7, 3, 2, 2, '#fff3b8');
      px(6, 5, 4, 4, '#ffd15c');
      px(5, 8, 6, 4, '#f29a2c');
      px(4, 13, 8, 1, '#4e3216');
      break;

    case 'pot':
      // A black pot on its stones, with a handle over the top.
      px(4, 3, 8, 1, '#4a5058');
      px(3, 4, 1, 2, '#4a5058');
      px(12, 4, 1, 2, '#4a5058');
      px(3, 5, 10, 2, '#4a5058');
      px(4, 7, 8, 6, '#32383f');
      px(4, 7, 8, 1, '#565d66');
      px(5, 13, 6, 1, '#8a929c');
      break;

    case 'berry':
      // Two red berries with a leaf over them.
      px(8, 3, 4, 2, '#3f8a3a');
      px(4, 5, 4, 4, '#c22a3a');
      px(5, 6, 2, 2, '#f07078');
      px(8, 8, 4, 4, '#e0484e');
      px(9, 9, 2, 2, '#f07078');
      break;

    case 'chicken':
      // A plucked bird, pale and cold.
      px(11, 3, 3, 3, '#e8b8a8');
      px(3, 5, 9, 7, '#e8b8a8');
      px(4, 6, 7, 4, '#f0cabb');
      px(6, 12, 2, 2, '#d8a03a');
      px(9, 12, 2, 2, '#d8a03a');
      break;

    case 'jam':
      // A pot of berries with a lid over it.
      px(6, 2, 4, 2, '#c9a24f');
      px(3, 4, 10, 10, '#b03a4a');
      px(3, 4, 10, 2, '#d85a6a');
      px(4, 8, 8, 3, '#8a2434');
      break;

    case 'roast':
      // A bird browned on both sides, with its legs up.
      px(11, 4, 3, 3, '#b06a2c');
      px(3, 6, 10, 5, '#b06a2c');
      px(4, 7, 8, 3, '#d08a44');
      px(4, 11, 2, 3, '#8a5d30');
      px(11, 11, 2, 3, '#8a5d30');
      break;

    case 'stew':
      // A bowl of stew with something good standing out of it.
      px(2, 7, 12, 6, '#6e767f');
      px(2, 7, 12, 1, '#8a929c');
      px(3, 8, 10, 4, '#c4762a');
      px(4, 9, 8, 2, '#e0a04a');
      px(6, 4, 1, 3, '#8a5a2b');
      px(9, 4, 1, 3, '#8a5a2b');
      break;

    case 'appleseed':
      // Two seeds lying in a handful of the island's own soil.
      px(3, 12, 10, 1, '#4a3722');
      px(4, 8, 3, 2, '#8a5a2b');
      px(9, 9, 3, 2, '#a4713a');
      px(5, 7, 1, 1, '#c9a24f');
      px(10, 8, 1, 1, '#c9a24f');
      break;

    case 'apple':
      // A red apple with a stem and a leaf on top of it.
      px(7, 2, 1, 2, '#6f451f');
      px(8, 2, 3, 2, '#3f8a3a');
      px(4, 4, 8, 8, '#c22a3a');
      px(5, 5, 3, 3, '#e0484e');
      px(9, 9, 2, 2, '#8a1c2a');
      break;

    case 'baked':
      // The same apple turned brown over a fire, split down the middle.
      px(7, 2, 1, 2, '#5e3a1a');
      px(4, 4, 8, 8, '#a86a2c');
      px(5, 5, 3, 3, '#c9884a');
      px(7, 6, 1, 5, '#6f451f');
      px(10, 9, 1, 2, '#6f451f');
      break;

    case 'chest':
      // A small banded chest, with its latch facing out.
      px(2, 5, 12, 3, '#c99559');
      px(2, 5, 12, 1, '#e2b57a');
      px(2, 8, 12, 2, '#6b7480');
      px(2, 10, 12, 4, '#b9834a');
      px(2, 10, 12, 1, '#c99559');
      px(7, 8, 2, 3, '#e2c070');
      px(2, 14, 12, 1, '#7a4d24');
      px(3, 5, 1, 10, '#6b7480');
      px(12, 5, 1, 10, '#6b7480');
      break;

    case 'copper':
      px(3, 5, 10, 8, '#d9803a');
      px(4, 4, 8, 2, '#d9803a');
      px(5, 6, 3, 3, '#f2a463');
      px(9, 9, 3, 3, '#f2a463');
      break;

    case 'iron':
      px(3, 5, 10, 8, '#b7bfcc');
      px(4, 4, 8, 2, '#b7bfcc');
      px(5, 6, 3, 3, '#e6ebf2');
      px(9, 9, 3, 3, '#e6ebf2');
      break;

    case 'gold':
      px(3, 5, 10, 8, '#f2c53d');
      px(4, 4, 8, 2, '#f2c53d');
      px(5, 6, 3, 3, '#ffe680');
      px(9, 9, 3, 3, '#ffe680');
      break;

    case 'mythril':
      px(3, 5, 10, 8, '#56e0d0');
      px(4, 4, 8, 2, '#56e0d0');
      px(5, 6, 3, 3, '#a8fff2');
      px(9, 9, 3, 3, '#a8fff2');
      break;

    default:
      px(4, 4, 8, 8, '#8899aa');
      break;
  }
  return c;
}
