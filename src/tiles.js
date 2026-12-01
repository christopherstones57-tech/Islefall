// Every kind of block in the island, and the pixel art painted for each one.
//
// A tile id is a small number so a whole 1000 x 400 world fits in one
// Uint8Array. TILE_DEFS is indexed by that number: what the block looks like,
// whether it stops the player, what it takes to break and what it drops.

export const TILE = 16;

export const T = {
  AIR: 0,
  DIRT: 1,
  GRASS: 2,
  STONE: 3,
  SAND: 4,
  SANDSTONE: 5,
  SNOW: 6,
  ICE: 7,
  MUD: 8,
  JGRASS: 9,
  WOOD: 10,
  LEAVES: 11,
  WATER: 12,
  COPPER: 13,
  IRON: 14,
  GOLD: 15,
  MYTHRIL: 16,
  PLANK: 17,
  TABLE: 18,
  BEDROCK: 19,
  TORCH: 20,
  DOOR: 21,
  DOOR_OPEN: 22,
  BEDROLL: 23,
  CRYSTAL: 24,
  FOSSIL: 25,
  LAIR: 26,
  SEAL: 27,
  CAMPFIRE: 28,
  POT: 29,
  BUSH: 30,
  APPLE: 31,
  SAPLING: 32,
  CHEST: 33
};

// tool: which tool breaks it ('axe', 'spade', 'pick'), null means anything can.
// tier: how good that tool must be (1 wood, 2 stone, 3 metal, 4 mythril).
// hard: seconds of swinging at tool power 1.
export const TILE_DEFS = [
  /* 0  */ { name: 'Air', solid: false, tool: null, hard: 0, drop: null },
  /* 1  */ { name: 'Dirt', solid: true, tool: 'spade', hard: 0.3, drop: 'dirt' },
  /* 2  */ { name: 'Grass', solid: true, tool: 'spade', hard: 0.32, drop: 'dirt' },
  /* 3  */ { name: 'Stone', solid: true, tool: 'pick', hard: 0.62, drop: 'stone' },
  /* 4  */ { name: 'Sand', solid: true, tool: 'spade', hard: 0.26, drop: null },
  /* 5  */ { name: 'Sandstone', solid: true, tool: 'pick', hard: 0.52, drop: 'stone' },
  /* 6  */ { name: 'Snow', solid: true, tool: 'spade', hard: 0.26, drop: null },
  /* 7  */ { name: 'Ice', solid: true, tool: 'pick', hard: 0.52, drop: null },
  /* 8  */ { name: 'Mud', solid: true, tool: 'spade', hard: 0.34, drop: 'dirt' },
  /* 9  */ { name: 'Jungle Grass', solid: true, tool: 'spade', hard: 0.34, drop: 'dirt' },
  /* 10 */ { name: 'Wood', solid: true, tool: 'axe', hard: 0.42, drop: 'wood' },
  /* 11 */ { name: 'Leaves', solid: false, tool: 'axe', hard: 0.14, drop: null },
  /* 12 */ { name: 'Water', solid: false, tool: null, hard: 0, drop: null },
  /* 13 */ { name: 'Copper Ore', solid: true, tool: 'pick', hard: 0.95, drop: 'copper' },
  /* 14 */ { name: 'Iron Ore', solid: true, tool: 'pick', tier: 2, hard: 1.2, drop: 'iron' },
  /* 15 */ { name: 'Gold Ore', solid: true, tool: 'pick', tier: 2, hard: 1.55, drop: 'gold' },
  /* 16 */ { name: 'Mythril Ore', solid: true, tool: 'pick', tier: 3, hard: 2.1, drop: 'mythril' },
  /* 17 */ { name: 'Wood Block', solid: true, tool: 'axe', hard: 0.34, drop: 'wood' },
  /* 18 */ { name: 'Crafting Table', solid: true, tool: 'axe', hard: 0.4, drop: 'table' },
  /* 19 */ { name: 'Bedrock', solid: true, tool: null, hard: 0, drop: null },
  /* 20 */ { name: 'Torch', solid: false, tool: null, hard: 0.12, drop: 'torch' },
  /* 21 */ { name: 'Door', solid: true, tool: 'axe', hard: 0.4, drop: 'door' },
  /* 22 */ { name: 'Open Door', solid: false, tool: 'axe', hard: 0.4, drop: 'door' },
  /* 23 */ { name: 'Bedroll', solid: false, tool: null, hard: 0.2, drop: 'bedroll' },
  /* 24 */ { name: 'Crystal', solid: true, tool: 'pick', tier: 3, hard: 1.7, drop: 'mythril' },
  /* 25 */ { name: 'Fossil', solid: true, tool: 'pick', tier: 2, hard: 1.2, drop: 'stone' },
  /* 26 */ { name: 'Lair Doorway', solid: true, tool: 'pick', tier: 3, hard: 1.9, drop: null },
  /* 27 */ { name: 'Seal', solid: false, tool: null, hard: 0, drop: null },
  /* 28 */ { name: 'Campfire', solid: false, tool: null, hard: 0.4, drop: 'campfire' },
  /* 29 */ { name: 'Cooking Pot', solid: false, tool: null, hard: 0.45, drop: 'pot' },
  /* 30 */ { name: 'Berry Bush', solid: false, tool: null, hard: 0.16, drop: 'berry', dropCount: 2 },
  /* 31 */ { name: 'Apple Leaves', solid: false, tool: 'axe', hard: 0.14, drop: null },
  /* 32 */ { name: 'Apple Sapling', solid: false, tool: null, hard: 0.15, drop: 'appleseed' },
  /* 33 */ { name: 'Chest', solid: true, tool: 'axe', hard: 0.4, drop: 'chest' }
];

function hash2(x, y, s) {
  let h = Math.imul(x + 1, 374761393) ^ Math.imul(y + 1, 668265263) ^ Math.imul(s + 1, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function stonePixel(x, y, seed) {
  if (y === 15 || x === 15) return 0x646e7c;
  const n = hash2(x, y, seed);
  if (n < 0.1) return 0x606a78;
  if (n > 0.9) return 0x99a3b0;
  return 0x7f8a99;
}

function orePixel(x, y, seed, radius, c1, c2, c3) {
  const dx = x - 7.5;
  const dy = y - 7.5;
  const d = Math.sqrt(dx * dx + dy * dy) + hash2(x, y, seed) * 2.1;
  if (d < radius) {
    const n = hash2(x, y, seed + 1);
    if (n < 0.3) return c1;
    if (n > 0.78) return c3;
    return c2;
  }
  return stonePixel(x, y, seed + 2);
}

function dirtPixel(x, y, seed) {
  const n = hash2(x, y, seed);
  if (n < 0.13) return 0x6d4527;
  if (n > 0.86) return 0xa06b3d;
  return 0x8a5a34;
}

// The colour of one pixel of a tile, or null to leave it transparent.
function pixel(id, x, y) {
  switch (id) {
    case T.DIRT:
      return dirtPixel(x, y, 11);

    case T.GRASS: {
      const top = 3 + Math.floor(hash2(x, 0, 12) * 3);
      if (y < top) {
        const n = hash2(x, y, 13);
        if (n < 0.22) return 0x4aa831;
        if (n > 0.8) return 0x7ad257;
        return 0x5fbf3f;
      }
      return dirtPixel(x, y, 14);
    }

    case T.STONE:
      return stonePixel(x, y, 21);

    case T.SAND: {
      const n = hash2(x, y, 31);
      if (n < 0.1) return 0xdcc06a;
      if (n > 0.9) return 0xfae9b8;
      return 0xf0d788;
    }

    case T.SANDSTONE: {
      if (y % 4 === 0) return 0xbf9450;
      const n = hash2(x, y, 41);
      if (n < 0.15) return 0xc9a55f;
      return 0xd9b06a;
    }

    case T.SNOW: {
      const n = hash2(x, y, 51);
      if (n < 0.12) return 0xd9e8f7;
      if (n > 0.92) return 0xffffff;
      return 0xf2f8ff;
    }

    case T.ICE: {
      if ((x + y) % 7 === 0) return 0xc3ecfa;
      const n = hash2(x, y, 61);
      if (n < 0.2) return 0x8bc7e2;
      return 0xa5dbef;
    }

    case T.MUD: {
      const n = hash2(x, y, 71);
      if (n < 0.15) return 0x4a3722;
      if (n > 0.88) return 0x6f5436;
      return 0x5b4429;
    }

    case T.JGRASS: {
      const top = 3 + Math.floor(hash2(x, 0, 81) * 3);
      if (y < top) return hash2(x, y, 82) < 0.3 ? 0x2d8a39 : 0x3fa64a;
      if (hash2(x, y, 71) < 0.15) return 0x4a3722;
      return 0x5b4429;
    }

    case T.WOOD: {
      if (x === 0 || x === 15) return 0x6f451f;
      const n = hash2(x, 0, 91);
      if (n < 0.25) return 0x76481f;
      if (n > 0.82) return 0xa4713a;
      if ((y === 5 || y === 11) && (x === 7 || x === 8)) return 0x5e3a1a;
      return 0x8a5a2b;
    }

    case T.LEAVES: {
      if (hash2(x, y, 101) < 0.16) return null;
      const n = hash2(x, y, 102);
      if (n < 0.26) return 0x2f8a2f;
      if (n > 0.8) return 0x55c04f;
      return 0x3fa63c;
    }

    case T.WATER: {
      if (y < 3) return 0x74c0ee;
      const n = hash2(x, y, 111);
      if (n < 0.18) return 0x2f7fc8;
      return 0x3f8fd8;
    }

    case T.COPPER:
      return orePixel(x, y, 121, 4.6, 0xb5652f, 0xd97b3a, 0xf2a463);

    case T.IRON:
      return orePixel(x, y, 131, 4.4, 0x9aa4b4, 0xc6cbd4, 0xe8edf4);

    case T.GOLD:
      return orePixel(x, y, 141, 4.2, 0xd0a02a, 0xf2c53d, 0xffe680);

    case T.MYTHRIL:
      return orePixel(x, y, 151, 4.4, 0x2fb8a8, 0x56e0d0, 0xa8fff2);

    case T.PLANK: {
      if (y % 5 === 0) return 0x8a5d30;
      if (x % 5 === 2 && y % 5 === 2) return 0x6f4a26;
      const n = hash2(x, y, 161);
      if (n < 0.16) return 0xa26e3d;
      if (n > 0.85) return 0xc99559;
      return 0xb9834a;
    }

    case T.TABLE: {
      if (y < 3) return 0xc99559;
      if (y === 3) return 0x8a5d30;
      if (y % 5 === 0) return 0x8a5d30;
      if (x < 2 || x > 13) return 0x7a4d24;
      if (x === 7) return 0x9c6b38;
      return hash2(x, y, 171) < 0.2 ? 0x9c6b38 : 0xb9834a;
    }

    case T.BEDROCK: {
      const n = hash2(x, y, 181);
      if (n < 0.3) return 0x2c3038;
      if (n > 0.85) return 0x4a4f58;
      return 0x373c45;
    }

    case T.TORCH: {
      // A stick standing in the middle of its tile, with a flame on top.
      if ((x === 7 || x === 8) && y >= 8) return x === 7 ? 0x8a5a2b : 0x6f451f;
      if (x === 6 && y >= 9 && y <= 13) return 0x6f451f;
      const d = Math.abs(x - 7.5) * 1.4 + Math.abs(y - 5);
      if (d < 1.4) return 0xfff3b8;
      if (d < 2.3) return 0xffd15c;
      if (d < 3.4) return 0xf29a2c;
      if (d < 4.4 && y < 8) return 0xc4661a;
      return null;
    }

    case T.DOOR: {
      if (x === 0 || x === 15 || y === 0 || y === 15) return 0x5e3a1a;
      if (x === 1 || x === 14) return 0x8a5d30;
      if (x === 7 || x === 8) return 0x6f451f;
      if (y === 3 || y === 7 || y === 9 || y === 12) {
        if (x > 2 && x < 13) return 0x6f451f;
      }
      if (x === 3 || x === 12) {
        if ((y > 3 && y < 7) || (y > 9 && y < 12)) return 0x6f451f;
      }
      if (y === 8 && x === 11) return 0xe2c070;
      return hash2(x, y, 191) < 0.2 ? 0x9c6b38 : 0xa26b38;
    }

    case T.DOOR_OPEN: {
      // The leaf has swung in against the jamb: the doorway itself is clear.
      if (x === 1 || x === 3) {
        if (y === 0 || y === 15) return 0x5e3a1a;
        return 0x6f451f;
      }
      if ((x === 2 || x === 4) && (y > 1 && y < 14)) return 0x9c6b38;
      if (x === 0 && (y === 2 || y === 13)) return 0x5e3a1a;
      return null;
    }

    case T.BEDROLL: {
      // A roll of canvas lying on the ground, red blanket at the foot.
      if (y < 8) return null;
      if (y === 8) return 0xefe0bd;
      if (y >= 13) return 0x8a5d30;
      if (x === 2 || x === 13) return 0xb9a179;
      if (y === 10) return 0xc05a44;
      return hash2(x, y, 201) < 0.2 ? 0xcdb894 : 0xd9c39a;
    }

    case T.CRYSTAL: {
      // Points of crystal grown out of the rock, lit from somewhere inside.
      const d = Math.abs(x - 7.5) * 0.8 + Math.abs(y - 8) * 0.9;
      if (d < 1.8) return 0xf0ffff;
      if (d < 3.4) return 0x9ff0ff;
      if (d < 5) return hash2(x, y, 212) < 0.5 ? 0x54c8e8 : 0x74dcf4;
      return stonePixel(x, y, 213);
    }

    case T.FOSSIL: {
      // Old bone set in the rock: pale ribs and the dark seams around them.
      if (x > 0 && x < 15 && y > 0 && y < 15) {
        const rib = Math.abs(((y + Math.floor(x / 6)) % 6) - 2.5);
        if (rib < 1.1) return hash2(x, y, 221) < 0.3 ? 0xe4dcc2 : 0xf2ecd8;
        if (rib < 2) return 0x9c9280;
      }
      return stonePixel(x, y, 222);
    }

    case T.LAIR: {
      // A doorway cut in the rock, with a seam of light running round it.
      if (x === 0 || x === 15 || y === 0 || y === 15) return 0x27313c;
      const d = Math.abs(x - 7.5) + Math.abs(y - 7.5);
      if (d < 2.6) return 0xf4fcff;
      if (d < 4.2) return 0x9fe6ff;
      if (d < 5.8) return 0x46a8dc;
      return 0x36485a;
    }

    case T.SEAL: {
      // A ring painted on the floor, quiet until something is asked of it.
      const dx = x - 7.5;
      const dy = y - 7.5;
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d > 7.4) return null;
      if (d > 6.2) return 0x2f4a5e;
      if (d > 5.2) return 0x6fd8f0;
      if (d > 3.6) return null;
      if (d > 2.8) return 0x6fd8f0;
      if (d > 1.8) return 0x2f4a5e;
      return 0xa8f0ff;
    }

    case T.CAMPFIRE: {
      // Two logs crossed on the sand with a fire standing out of them.
      if (y >= 12) {
        if (Math.abs(x - y) < 2 || Math.abs(x + y - 23) < 2) {
          return hash2(x, y, 231) < 0.4 ? 0x6f451f : 0x8a5a2b;
        }
        if (y === 13 && hash2(x, y, 232) < 0.6) return 0xd2502a;
        return 0x4e3216;
      }
      const d = Math.abs(x - 7.5) * 1.5 + Math.abs(y - 8);
      if (d < 1.3) return 0xfff3b8;
      if (d < 2.2) return 0xffd15c;
      if (d < 3.4) return 0xf29a2c;
      if (d < 4.6 && y < 9) return 0xc4661a;
      return null;
    }

    case T.POT: {
      // A black pot sitting on three stones, with a handle over the top of it.
      if (y >= 12) return hash2(x, y, 241) < 0.35 ? 0x6e767f : 0x8a929c;
      if (y >= 5) {
        const dx = Math.abs(x - 7.5);
        if (dx > 5.5) return null;
        if (y === 5) return 0x4a5058;
        if (y === 6) return hash2(x, y, 242) < 0.4 ? 0x2f353c : 0x3d434b;
        if (y === 11 && dx > 4.5) return 0xc4661a;
        return hash2(x, y, 243) < 0.25 ? 0x252a30 : 0x32383f;
      }
      if (y === 4 && (x === 3 || x === 4 || x === 11 || x === 12)) return 0x4a5058;
      if (y === 3 && (x === 4 || x === 11)) return 0x4a5058;
      if (y === 2 && x > 4 && x < 11) return 0x4a5058;
      return null;
    }

    case T.BUSH: {
      // A low bush of dark leaves, hung with red berries.
      if (y > 14) return null;
      const dx = x - 7.5;
      const dy = y - 9;
      const d = Math.sqrt(dx * dx + dy * dy * 1.6) + hash2(x, y, 251) * 1.6;
      if (d > 7.2) return null;
      if (y > 12 && hash2(x, y, 253) < 0.5) return 0x2a4622;
      if (d < 6.4 && hash2(x, y, 254) < 0.07) return 0xc22a3a;
      if (d < 6.4 && hash2(x, y, 255) < 0.07) return 0xe0484e;
      if (hash2(x, y, 252) < 0.06) return 0x2d6a2c;
      return hash2(x, y, 256) < 0.4 ? 0x357a35 : 0x46923f;
    }

    case T.APPLE: {
      // The same leaves as any other tree, with apples hanging in them.
      if (hash2(x, y, 111) < 0.16) return null;
      if (hash2(x, y, 261) < 0.06) return 0xc22a3a;
      if (hash2(x, y, 262) < 0.04) return 0xe0484e;
      const n = hash2(x, y, 102);
      if (n < 0.26) return 0x2f8a2f;
      if (n > 0.8) return 0x55c04f;
      return 0x3fa63c;
    }

    case T.SAPLING: {
      // A young tree: a stem standing out of the soil, with leaves on it.
      if (y >= 13) return hash2(x, y, 271) < 0.4 ? 0x3a5a2a : 0x2a4622;
      if (y === 6 && (x === 5 || x === 6 || x === 9 || x === 10)) return 0x4aa831;
      if (y === 7 && (x === 4 || x === 11)) return 0x3f9a38;
      if (y === 7 && (x === 7 || x === 8)) return 0x5fbf3f;
      if (y === 8 && (x === 5 || x === 10)) return 0x4aa831;
      if ((x === 7 || x === 8) && y >= 4) return x === 7 ? 0x8a6a34 : 0x6f5226;
      return null;
    }

    case T.CHEST: {
      // A banded wooden box: a lid, a latch, and iron down the corners.
      if (y < 3 || y > 15) return null;
      if (x < 1 || x > 14) return 0x5e3a1a;
      if (y === 3) return 0xd0a06a;
      if (y === 4) return 0xc99559;
      if (y === 5) return 0x7a4d24;
      if (x === 3 || x === 12) return y === 15 ? 0x9aa4b4 : 0x6b7480;
      if (y === 15) return 0x9aa4b4;
      if (y === 8 && (x === 7 || x === 8)) return 0xe2c070;
      if (y === 9 && (x === 7 || x === 8)) return 0x9c6b38;
      if (x === 7 || x === 8) return 0xa26b38;
      return hash2(x, y, 281) < 0.2 ? 0xa26b38 : 0xb9834a;
    }

    default:
      return null;
  }
}

let painted = false;

// Paints every tile into its own 16x16 texture named 'tile<id>'.
export function paintTileTextures(scene) {
  if (painted) return;
  painted = true;
  for (let id = 1; id < TILE_DEFS.length; id++) {
    const key = 'tile' + id;
    const g = scene.add.graphics();
    for (let y = 0; y < TILE; y += 1) {
      for (let x = 0; x < TILE; x += 1) {
        const c = pixel(id, x, y);
        if (c === null) continue;
        g.fillStyle(c, 1);
        g.fillRect(x, y, 1, 1);
      }
    }
    g.generateTexture(key, TILE, TILE);
    g.destroy();
  }
}
