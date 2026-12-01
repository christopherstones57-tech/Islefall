// The island: born from the seed the player types, and nothing else.
// Same seed, same island, every time.

import { T } from './tiles.js';

export const BIOME = { OCEAN: 0, BEACH: 1, FOREST: 2, DESERT: 3, JUNGLE: 4, SNOW: 5 };
export const BIOME_NAME = ['Ocean', 'Beach', 'Forest', 'Desert', 'Jungle', 'Snow'];

const WORLD_W = 1000;
const WORLD_H = 400;
const SEA = 136;

function hashSeed(text) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

function mulberry32(a) {
  let s = a >>> 0;
  return function next() {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeNoise(rng, size) {
  const arr = new Float32Array(size);
  for (let i = 0; i < size; i += 1) arr[i] = rng();
  return function sample(x) {
    const i = Math.floor(x);
    const f = x - i;
    const a = arr[((i % size) + size) % size];
    const b = arr[(((i + 1) % size) + size) % size];
    const t = f * f * (3 - 2 * f);
    return a + (b - a) * t;
  };
}

function carve(tiles, cx, cy, r) {
  const r2 = r * r;
  const x0 = Math.floor(cx - r);
  const x1 = Math.floor(cx + r);
  const y0 = Math.floor(cy - r);
  const y1 = Math.floor(cy + r);
  for (let y = y0; y <= y1; y += 1) {
    if (y < 1 || y >= WORLD_H - 4) continue;
    for (let x = x0; x <= x1; x += 1) {
      if (x < 0 || x >= WORLD_W) continue;
      const dx = x + 0.5 - cx;
      const dy = y + 0.5 - cy;
      if (dx * dx + dy * dy > r2) continue;
      const idx = y * WORLD_W + x;
      const t = tiles[idx];
      if (t === T.BEDROCK || t === T.WATER) continue;
      tiles[idx] = T.AIR;
    }
  }
}

function plantOre(tiles, cx, cy, r, tile) {
  const r2 = r * r;
  for (let y = Math.floor(cy - r); y <= cy + r; y += 1) {
    if (y < 1 || y >= WORLD_H - 4) continue;
    for (let x = Math.floor(cx - r); x <= cx + r; x += 1) {
      if (x < 0 || x >= WORLD_W) continue;
      const dx = x + 0.5 - cx;
      const dy = y + 0.5 - cy;
      if (dx * dx + dy * dy > r2) continue;
      const idx = y * WORLD_W + x;
      if (tiles[idx] !== T.STONE) continue;
      tiles[idx] = tile;
    }
  }
}

function plantTree(tiles, x, ground, height, rng, leaf) {
  for (let j = 1; j <= height; j += 1) {
    const y = ground - j;
    if (y < 1) break;
    tiles[y * WORLD_W + x] = T.WOOD;
  }
  const crown = ground - height;
  const radius = 2 + Math.floor(rng() * 2);
  for (let dy = -2; dy <= 1; dy += 1) {
    for (let dx = -radius; dx <= radius; dx += 1) {
      const tx = x + dx;
      const ty = crown + dy;
      if (tx < 0 || tx >= WORLD_W || ty < 1) continue;
      if (Math.abs(dx) + Math.abs(dy) * 1.4 > radius + 0.7) continue;
      if (tiles[ty * WORLD_W + tx] === T.AIR) tiles[ty * WORLD_W + tx] = leaf;
    }
  }
}

const SHIP = [
  '....M.......',
  '....M.......',
  '..PPMPP..PP.',
  '.PPPPPPPPPP.',
  'PPPPPPPPPPPP',
  '..PPPPPPPP..'
];

function plantShip(tiles, surface, x0) {
  const base = surface[x0 + 6] - SHIP.length + 1;
  for (let row = 0; row < SHIP.length; row += 1) {
    const line = SHIP[row];
    const y = base + row;
    if (y < 1 || y >= WORLD_H) continue;
    for (let col = 0; col < line.length; col += 1) {
      const ch = line[col];
      if (ch === '.') continue;
      const x = x0 + col;
      if (x < 0 || x >= WORLD_W) continue;
      tiles[y * WORLD_W + x] = ch === 'M' ? T.WOOD : T.PLANK;
    }
  }
}

// A room cut straight out of the rock, which is how the halls at the bottom of
// the island are made: no drift, no cave, just a chamber with its own floor.
function carveBox(tiles, x0, y0, x1, y1) {
  const top = Math.max(1, y0);
  const bottom = Math.min(WORLD_H - 4, y1);
  const left = Math.max(0, x0);
  const right = Math.min(WORLD_W - 1, x1);
  for (let y = top; y <= bottom; y += 1) {
    for (let x = left; x <= right; x += 1) {
      const idx = y * WORLD_W + x;
      const t = tiles[idx];
      if (t === T.BEDROCK || t === T.WATER) continue;
      tiles[idx] = T.AIR;
    }
  }
}

// The way up out of a hall: a wandering shaft that climbs until it meets a cave
// the island already has, so the deep places can be reached by following the
// hollows down as well as by digging. It is stepped as it is cut, a shelf of
// stone every three rows on alternating sides, so the way down it is a climb and
// not a fall.
function carveShaft(tiles, x, y, surface, rng) {
  let cx = x;
  let cy = y;
  const path = [];
  for (let k = 0; k < 260; k += 1) {
    cx += (rng() - 0.5) * 1.7;
    cy -= 1.05;
    if (cy < 8 || cx < 5 || cx > WORLD_W - 6) break;
    if (cy <= surface[Math.floor(cx)] + 7) break;
    if (tiles[Math.floor(cy) * WORLD_W + Math.floor(cx)] === T.AIR) break;
    carve(tiles, cx, cy, 1.6);
    path.push({ x: cx, y: cy });
  }
  for (let i = 0; i < path.length; i += 3) {
    const side = Math.floor(i / 3) % 2 === 0 ? -1 : 1;
    const tx = Math.round(path[i].x) + side;
    const ty = Math.round(path[i].y) + 1;
    if (tx < 1 || tx >= WORLD_W - 1 || ty < 1 || ty >= WORLD_H - 4) continue;
    const idx = ty * WORLD_W + tx;
    if (tiles[idx] === T.AIR) tiles[idx] = T.STONE;
  }
}

// A shelf of the island that broke off and never came down: soil over old stone,
// with ore still threaded through it, kept high enough that no jump and no stair
// reaches it. Wings are the only way up.
function plantIsle(tiles, cx, cy, r, ore, rng) {
  const half = Math.max(3, Math.round(r));
  const deep = Math.max(2, Math.round(r * 0.55));
  for (let dy = -deep; dy <= deep; dy += 1) {
    for (let dx = -half; dx <= half; dx += 1) {
      const edge = Math.abs(dx) / half + Math.abs(dy) / (deep + 1);
      if (edge > 1.02) continue;
      const x = cx + dx;
      const y = cy + dy;
      if (x < 1 || x >= WORLD_W - 1 || y < 5 || y >= WORLD_H - 8) continue;
      const idx = y * WORLD_W + x;
      if (tiles[idx] !== T.AIR) continue;
      if (dy < -Math.round(deep * 0.35)) tiles[idx] = T.GRASS;
      else if (dy < 1) tiles[idx] = T.DIRT;
      else tiles[idx] = T.STONE;
    }
  }
  for (let i = 0; i < 7; i += 1) {
    const ox = cx + Math.round((rng() - 0.5) * half * 1.4);
    const oy = cy + Math.round((rng() - 0.3) * deep);
    plantAccent(tiles, ox, oy, ore);
  }
}

function plantAccent(tiles, x, y, tile) {
  if (x < 1 || x >= WORLD_W || y < 1 || y >= WORLD_H - 4) return;
  const idx = y * WORLD_W + x;
  if (tiles[idx] !== T.STONE) return;
  tiles[idx] = tile;
}

// The three halls the island keeps, how deep under its back each one lies, and
// what its walls are made of.
const LAIR_SPECS = [
  { id: 'warden', name: 'Warden of the Deep', depth: 96, at: 0.3, accent: T.COPPER },
  { id: 'seraph', name: 'Seraph of the Hollow', depth: 132, at: 0.55, accent: T.CRYSTAL },
  { id: 'tyrant', name: 'Bone Tyrant', depth: 166, at: 0.78, accent: T.FOSSIL }
];

export function generateWorld(seedText) {
  const seed = hashSeed(String(seedText || 'islefall'));
  const rng = mulberry32(seed);
  const tiles = new Uint8Array(WORLD_W * WORLD_H);
  const surface = new Int16Array(WORLD_W);
  const biome = new Uint8Array(WORLD_W);

  // ---- coasts and biomes -------------------------------------------------
  const leftOcean = 38 + Math.floor(rng() * 10);
  const leftBeach = leftOcean + 28 + Math.floor(rng() * 12);
  const rightOcean = WORLD_W - 38 - Math.floor(rng() * 10);
  const rightBeach = rightOcean - 28 - Math.floor(rng() * 12);

  for (let x = 0; x < WORLD_W; x += 1) {
    if (x < leftOcean || x > rightOcean) biome[x] = BIOME.OCEAN;
    else if (x < leftBeach || x > rightBeach) biome[x] = BIOME.BEACH;
    else biome[x] = BIOME.FOREST;
  }

  const innerSpan = rightBeach - leftBeach;
  const bands = [
    [BIOME.FOREST, Math.floor(innerSpan * 0.26)],
    [BIOME.DESERT, Math.floor(innerSpan * 0.17)],
    [BIOME.JUNGLE, Math.floor(innerSpan * 0.16)],
    [BIOME.SNOW, Math.floor(innerSpan * 0.17)]
  ];
  let cursor = leftBeach;
  for (let i = 0; i < bands.length; i += 1) {
    const kind = bands[i][0];
    const width = bands[i][1];
    for (let k = 0; k < width; k += 1) {
      if (cursor + k < WORLD_W) biome[cursor + k] = kind;
    }
    cursor += width;
  }
  for (let x = cursor; x <= rightBeach && x < WORLD_W; x += 1) biome[x] = BIOME.FOREST;

  // ---- the shape of the land ---------------------------------------------
  const hills = makeNoise(rng, 256);
  const bumps = makeNoise(rng, 96);
  const shape = {};
  shape[BIOME.OCEAN] = { base: SEA + 16, amp: 7, amp2: 2 };
  shape[BIOME.BEACH] = { base: SEA - 9, amp: 4, amp2: 1.5 };
  shape[BIOME.FOREST] = { base: SEA - 28, amp: 14, amp2: 4 };
  shape[BIOME.DESERT] = { base: SEA - 24, amp: 8, amp2: 3 };
  shape[BIOME.JUNGLE] = { base: SEA - 30, amp: 12, amp2: 5 };
  shape[BIOME.SNOW] = { base: SEA - 32, amp: 18, amp2: 6 };

  for (let x = 0; x < WORLD_W; x += 1) {
    const p = shape[biome[x]];
    const h = p.base + (hills(x / 74) - 0.5) * 2 * p.amp + (bumps(x / 19) - 0.5) * 2 * p.amp2;
    surface[x] = Math.round(h);
  }

  for (let pass = 0; pass < 2; pass += 1) {
    const copy = Int16Array.from(surface);
    for (let x = 2; x < WORLD_W - 2; x += 1) {
      surface[x] = Math.round((copy[x - 2] + copy[x - 1] + copy[x] * 2 + copy[x + 1] + copy[x + 2]) / 6);
    }
  }
  for (let x = 0; x < WORLD_W; x += 1) {
    surface[x] = Math.max(40, Math.min(WORLD_H - 60, surface[x]));
  }

  // ---- solid ground ------------------------------------------------------
  const soil = {};
  soil[BIOME.OCEAN] = 8;
  soil[BIOME.BEACH] = 9;
  soil[BIOME.FOREST] = 7;
  soil[BIOME.DESERT] = 12;
  soil[BIOME.JUNGLE] = 8;
  soil[BIOME.SNOW] = 6;

  const top = {};
  top[BIOME.OCEAN] = T.SAND;
  top[BIOME.BEACH] = T.SAND;
  top[BIOME.FOREST] = T.GRASS;
  top[BIOME.DESERT] = T.SAND;
  top[BIOME.JUNGLE] = T.JGRASS;
  top[BIOME.SNOW] = T.SNOW;

  const sub = {};
  sub[BIOME.OCEAN] = T.SAND;
  sub[BIOME.BEACH] = T.SAND;
  sub[BIOME.FOREST] = T.DIRT;
  sub[BIOME.DESERT] = T.SAND;
  sub[BIOME.JUNGLE] = T.MUD;
  sub[BIOME.SNOW] = T.DIRT;

  for (let x = 0; x < WORLD_W; x += 1) {
    const b = biome[x];
    const s = surface[x];
    const soilDepth = soil[b];
    for (let y = s; y < WORLD_H; y += 1) {
      const d = y - s;
      let t;
      if (y >= WORLD_H - 3) t = T.BEDROCK;
      else if (d === 0) t = top[b];
      else if (d < soilDepth) t = b === BIOME.DESERT && d > 6 ? T.SANDSTONE : sub[b];
      else t = T.STONE;
      tiles[y * WORLD_W + x] = t;
    }
    if (s > SEA) {
      for (let y = SEA; y < s; y += 1) tiles[y * WORLD_W + x] = T.WATER;
    }
  }

  // ---- caves -------------------------------------------------------------
  for (let i = 0; i < 92; i += 1) {
    let x = rng() * WORLD_W;
    const col = Math.max(0, Math.min(WORLD_W - 1, Math.floor(x)));
    let y = surface[col] + 10 + rng() * 190;
    let ang = rng() * Math.PI * 2;
    const steps = 40 + Math.floor(rng() * 170);
    const r = 1.3 + rng() * 2;
    for (let k = 0; k < steps; k += 1) {
      ang += (rng() - 0.5) * 0.8;
      x += Math.cos(ang) * 1.7;
      y += Math.sin(ang) * 1.5;
      carve(tiles, x, y, r);
      if (y > WORLD_H - 8) break;
    }
  }

  // ---- ore veins ---------------------------------------------------------
  const ores = [
    [T.COPPER, 520, 4, 130, 0.42],
    [T.IRON, 420, 20, 220, 0.38],
    [T.GOLD, 260, 60, 320, 0.34],
    [T.MYTHRIL, 150, 140, WORLD_H - 40, 0.3]
  ];
  for (let o = 0; o < ores.length; o += 1) {
    const tile = ores[o][0];
    const count = ores[o][1];
    const minD = ores[o][2];
    const maxD = ores[o][3];
    const size = ores[o][4];
    for (let i = 0; i < count; i += 1) {
      const x = Math.floor(rng() * WORLD_W);
      const depth = minD + rng() * (maxD - minD);
      const y = Math.round(surface[x] + depth);
      if (y < 6 || y >= WORLD_H - 6) continue;
      const rad = 0.9 + rng() * size;
      const chunks = 2 + Math.floor(rng() * 4);
      for (let k = 0; k < chunks; k += 1) {
        const ox = x + Math.round((rng() - 0.5) * rad * 3);
        const oy = y + Math.round((rng() - 0.5) * rad * 3);
        plantOre(tiles, ox, oy, rad * 0.6, tile);
      }
    }
  }

  // ---- the halls under the island -----------------------------------------
  // Three buried arenas, one for each thing the island keeps: a stone cave, a
  // cavern of crystal and a pit of old bone. Each is a chamber with a seal in
  // its floor and a lit doorway in its ceiling, and a shaft that wanders up from
  // that doorway until it meets one of the island's own caves.
  const lairs = [];
  const span = Math.max(60, rightBeach - leftBeach);
  for (let s = 0; s < LAIR_SPECS.length; s += 1) {
    const spec = LAIR_SPECS[s];
    const cx = Math.max(40, Math.min(WORLD_W - 40,
      Math.round(leftBeach + span * spec.at + (rng() - 0.5) * 16)));
    const floorY = Math.round(surface[cx] + spec.depth + rng() * 10);
    // Nine rows of air over the seal: enough for something tall to stand up in,
    // and a drop in through the doorway that can still be walked off.
    const topY = floorY - 9;
    // A hall with its corners taken off, so it reads as a chamber and not a box.
    carveBox(tiles, cx - 12, topY, cx + 12, floorY);
    carveBox(tiles, cx - 17, topY + 4, cx + 17, floorY);
    carve(tiles, cx - 17, floorY - 5, 5.5);
    carve(tiles, cx + 17, floorY - 5, 5.5);

    // The seal, three tiles across, set into the floor of the hall.
    for (let dx = -1; dx <= 1; dx += 1) {
      const sx = cx + dx;
      if (sx < 1 || sx >= WORLD_W - 1) continue;
      tiles[floorY * WORLD_W + sx] = T.SEAL;
    }
    // And the stuff of the hall in its walls and its ceiling.
    for (let i = 0; i < 30; i += 1) {
      const ax = cx + Math.round((rng() - 0.5) * 32);
      const ay = topY - 1 - Math.floor(rng() * 3);
      plantAccent(tiles, ax, ay, spec.accent);
      const bx = cx + Math.round((rng() - 0.5) * 32);
      plantAccent(tiles, bx, floorY + 1, spec.accent);
    }

    // The doorway: a lit frame in the ceiling, with the way in above it.
    const doorX = cx - 11;
    carveBox(tiles, doorX, topY - 6, doorX + 1, topY - 1);
    carveShaft(tiles, doorX + 0.5, topY - 7, surface, rng);
    const frame = [
      [-2, -1], [-1, -1], [2, -1], [3, -1],
      [-2, -2], [-2, -3], [3, -2], [3, -3]
    ];
    for (let i = 0; i < frame.length; i += 1) {
      const fx = doorX + frame[i][0];
      const fy = topY + frame[i][1];
      if (fx < 1 || fx >= WORLD_W - 1 || fy < 1) continue;
      tiles[fy * WORLD_W + fx] = T.LAIR;
    }

    lairs.push({
      id: spec.id,
      name: spec.name,
      cx: cx,
      topY: topY,
      floorY: floorY,
      x0: cx - 18,
      x1: cx + 18,
      doorX: doorX,
      doorY: topY - 1,
      woken: false,
      cleared: false
    });
  }

  // ---- the sky islands ----------------------------------------------------
  // Five shelves broken off the island and left hanging over it, each with its
  // own ore: the one place only a pair of wings will ever get to.
  const isles = [];
  const isleSpan = Math.max(60, rightBeach - leftBeach);
  for (let i = 0; i < 5; i += 1) {
    const cx = Math.round(leftBeach + isleSpan * (0.1 + i * 0.2) + (rng() - 0.5) * 22);
    const col = Math.max(1, Math.min(WORLD_W - 2, cx));
    const cy = surface[col] - (26 + Math.round(rng() * 16));
    if (cy < 14) continue;
    const ore = i % 2 === 0 ? T.GOLD : T.MYTHRIL;
    plantIsle(tiles, cx, cy, 4 + rng() * 3, ore, rng);
    isles.push({ x: cx, y: cy });
  }

  // ---- trees -------------------------------------------------------------
  let nextTree = 0;
  for (let x = 3; x < WORLD_W - 3; x += 1) {
    if (x < nextTree) continue;
    const b = biome[x];
    if (b !== BIOME.FOREST && b !== BIOME.JUNGLE) continue;
    const s = surface[x];
    if (s < 24) continue;
    let openSky = true;
    for (let k = 1; k <= 11; k += 1) {
      if (tiles[(s - k) * WORLD_W + x] !== T.AIR) {
        openSky = false;
        break;
      }
    }
    if (!openSky) continue;
    const foot = tiles[s * WORLD_W + x];
    if (foot !== T.GRASS && foot !== T.JGRASS) continue;
    const height = (b === BIOME.JUNGLE ? 7 : 5) + Math.floor(rng() * 5);
    // One tree in three of the forest carries apples in its leaves; the jungle
    // is all canopy, and the apples never grow under it.
    const apple = b === BIOME.FOREST && rng() < 0.34;
    plantTree(tiles, x, s, height, rng, apple ? T.APPLE : T.LEAVES);
    nextTree = x + 5 + Math.floor(rng() * 6);
  }

  // ---- berry bushes --------------------------------------------------------
  // Food that grows back: a bush stands a tile above the grass in the green
  // places, out in the open, and it is picked rather than cut.
  let nextBush = 0;
  for (let x = 3; x < WORLD_W - 3; x += 1) {
    if (x < nextBush) continue;
    const b = biome[x];
    if (b !== BIOME.FOREST && b !== BIOME.JUNGLE) continue;
    const s = surface[x];
    if (s < 24) continue;
    let clear = true;
    for (let k = 1; k <= 2; k += 1) {
      if (tiles[(s - k) * WORLD_W + x] !== T.AIR) {
        clear = false;
        break;
      }
    }
    if (!clear) continue;
    const foot = tiles[s * WORLD_W + x];
    if (foot !== T.GRASS && foot !== T.JGRASS) continue;
    tiles[(s - 1) * WORLD_W + x] = T.BUSH;
    nextBush = x + 4 + Math.floor(rng() * 7);
  }

  // ---- the wreck of the Merry Gull ---------------------------------------
  let spawnX = Math.floor((leftOcean + leftBeach) / 2) + 6;
  // The survivor must wake on dry sand, never in the surf.
  while (spawnX < leftBeach - 3 && surface[spawnX] > SEA - 3) spawnX += 1;
  plantShip(tiles, surface, Math.max(leftOcean + 2, spawnX - 15));

  return {
    width: WORLD_W,
    height: WORLD_H,
    sea: SEA,
    tiles: tiles,
    surface: surface,
    biome: biome,
    seed: seedText,
    spawn: { x: spawnX, y: surface[spawnX] },
    lairs: lairs,
    isles: isles
  };
}
