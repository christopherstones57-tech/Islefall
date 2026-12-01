// The island itself: a seeded tile world, a survivor who can chop, dig, build
// and craft, and the HUD around it. One scene, because the world is one thing.

import { generateWorld } from '../world.js';
import { T, TILE, TILE_DEFS, paintTileTextures } from '../tiles.js';
import {
  ITEMS,
  RECIPES,
  CATEGORIES,
  TOOL_STATS,
  TIER_COLOR,
  SWORD_STATS,
  WEAPON_STATS,
  PLACEABLES,
  FOODS,
  ARMOUR_SLOTS,
  ARMOUR_STATS,
  ARMOUR_BONUS,
  ARMOUR_TINT,
  ARMOUR_SET_NAMES,
  BOSS_GEAR,
  BOSS_WINGS,
  WINGS,
  LEVEL_MAX,
  levelScale,
  armourName,
  itemIcon,
  recipeById
} from '../items.js';
import { haptic } from '../haptics.js';
import {
  sfx,
  unlockAudio,
  startMusic,
  stopMusic,
  pumpMusic,
  setMood,
  setSound,
  soundEnabled
} from '../audio.js';
import { Link } from '../net.js';
import { readSave, writeSave, savedWhen, SAVE_VERSION } from '../save.js';
import { countVisit, commas } from '../counts.js';

const PLAYER_W = 11;
const PLAYER_H = 22;

// The coats of the friends who are in the room, picked by the number the server
// gave them so that two survivors are told apart at a glance.
const PEER_COATS = [
  [0x7a5bb5, 0x5e428f],
  [0x2f8a6a, 0x21684e],
  [0xb5763a, 0x8a5a2a],
  [0x8a3a5a, 0x6a2a44],
  [0x3a6ea8, 0x2b5380],
  [0xa89a3a, 0x82762a],
  [0x9a4a8a, 0x76366a],
  [0x4a8a4a, 0x366a36]
];
const WALK = 108;
const GRAVITY = 1250;
const MAX_FALL = 620;
const JUMP = 372;
// A leap out of the water: as high as a jump from dry land, so a low bank is a
// way out and a cliff is still a cliff.
const WATER_LEAP = 372;

// How long a door stands open after the survivor has walked out of it. Long
// enough to be through it and off the sill, short enough that a house is a
// house again behind them.
const DOOR_SHUT = 0.45;

// How often the island being hosted is written down on the device it is played
// on. Long enough that the writing is never felt, short enough that a phone that
// takes the game away without a word has lost almost nothing.
const SAVE_EVERY = 8;

// 17 steps of shade, from almost black to full daylight. Underground tiles are
// tinted by how close they are to the survivor, which is the only light here.
const SHADE_TINTS = [];
for (let i = 0; i <= 16; i += 1) {
  const v = Math.round((0.16 + (i / 16) * 0.84) * 255);
  SHADE_TINTS.push((v << 16) | (v << 8) | v);
}

// A 3x5 font: enough for the numbers that pop off a hit, and nothing else.
const DIGITS = {
  '0': ['111', '101', '101', '101', '111'],
  '1': ['010', '110', '010', '010', '111'],
  '2': ['111', '001', '111', '100', '111'],
  '3': ['111', '001', '111', '001', '111'],
  '4': ['101', '101', '111', '001', '001'],
  '5': ['111', '100', '111', '001', '111'],
  '6': ['111', '100', '111', '101', '111'],
  '7': ['111', '001', '001', '010', '010'],
  '8': ['111', '101', '111', '101', '111'],
  '9': ['111', '101', '111', '001', '111']
};

// The eight ways the cursor can point, clockwise from the right, as the pad on
// a touch screen and the direction keys on a keyboard both count them.
const OCTANTS = [
  { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }, { x: -1, y: 1 },
  { x: -1, y: 0 }, { x: -1, y: -1 }, { x: 0, y: -1 }, { x: 1, y: -1 }
];

// Which of the eight a point lies from the middle of the pad, nearest wins.
function octantOf(dx, dy) {
  const a = Math.atan2(dy, dx);
  return OCTANTS[(Math.round(a / (Math.PI / 4)) + 8) % 8];
}

// A day on the island. The sun climbs for half of it and the moon for the other
// half, and the dark comes down with the moon.
const DAY_LEN = 260;

// What the dark keeps: their shape, how hard they bite and what they leave
// behind when they are put down.
const MOB_DEFS = {
  slime: {
    name: 'Slime',
    w: 14,
    h: 12,
    hp: 22,
    dmg: 6,
    speed: 23,
    hop: 250,
    drops: { dirt: 1, stone: 1 }
  },
  bat: {
    name: 'Bat',
    w: 12,
    h: 10,
    hp: 12,
    dmg: 5,
    speed: 38,
    drops: { copper: 1 }
  },
  worm: {
    name: 'Cave Worm',
    w: 16,
    h: 10,
    hp: 32,
    dmg: 9,
    speed: 17,
    drops: { stone: 2, iron: 1 }
  },
  skeleton: {
    name: 'Skeleton',
    w: 11,
    h: 22,
    hp: 38,
    dmg: 8,
    speed: 20,
    drops: { iron: 1, arrow: 2 }
  },

  // The island's own, and not one of the dark at all: the only thing here that
  // runs from the survivor instead of at them, and the reason to hunt at all
  // when the berries have run out.
  chicken: {
    name: 'Chicken',
    w: 10,
    h: 10,
    hp: 6,
    dmg: 0,
    speed: 44,
    flee: 92,
    drops: { chicken: 1 }
  },

  // What the three halls keep. Each is slow, heavy and patient, and it gets
  // faster and angrier once half of it is gone.
  warden: {
    name: 'Warden of the Deep',
    w: 22,
    h: 26,
    hp: 420,
    dmg: 15,
    speed: 15,
    cool: 2.6,
    phase2: 1.7,
    pattern: 'slam',
    boss: 'warden',
    drops: { mythril: 2, gold: 2 }
  },
  seraph: {
    name: 'Seraph of the Hollow',
    w: 20,
    h: 26,
    hp: 380,
    dmg: 13,
    speed: 17,
    cool: 2.2,
    phase2: 1.6,
    pattern: 'fan',
    boss: 'seraph',
    drops: { mythril: 2, iron: 3 }
  },
  tyrant: {
    name: 'Bone Tyrant',
    w: 24,
    h: 28,
    hp: 460,
    dmg: 17,
    speed: 15,
    cool: 2.9,
    phase2: 1.7,
    pattern: 'charge',
    boss: 'tyrant',
    drops: { gold: 3, mythril: 1 }
  }
};

// What each of them gives away about itself in the dark: the colour of the
// light it carries, and where its eyes sit in its own pixels, counted from the
// corner of the box it fills. A monster in the night is an eye and a glow, and
// that is what keeps it from biting without ever being seen.
const MOB_EYES = {
  slime: { color: 0xffe98a, glow: 0x6ac464, eyes: [[3, 4], [9, 4]] },
  bat: { color: 0xffc04a, glow: 0x8f6fd0, eyes: [[4, 4], [7, 4]] },
  worm: { color: 0xff9a6a, glow: 0xc3a48c, eyes: [[14, 4]] },
  skeleton: { color: 0xff8a5a, glow: 0xe9e4d6, eyes: [[3, 3], [6, 3]] },
  chicken: { color: 0xffe08a, glow: 0xf2e2c4, eyes: [[3, 2]] },
  warden: { color: 0x8ff0ff, glow: 0x3a7a94, eyes: [[6, 3], [13, 3]] },
  seraph: { color: 0x8fdcff, glow: 0xd8e4f2, eyes: [[8, 7], [10, 7]] },
  tyrant: { color: 0xff6a4a, glow: 0xcfc7ae, eyes: [[5, 4], [16, 4]] }
};

// How many of them can be out at once, and what comes out on the surface and
// deep under it, with the weight each kind carries in the choosing.
const MOB_MAX = 7;
const MOB_SPAWN = {
  surface: [['slime', 4], ['skeleton', 3], ['bat', 3], ['worm', 2]],
  deep: [['worm', 4], ['slime', 3], ['bat', 3], ['skeleton', 2]]
};

const byId = (id) => document.getElementById(id);

// A chest is ten stacks of one kind each, and no more: what is in it stays in
// it when the chest is picked up, so a chest is somewhere to keep things as
// much as something to carry them in.
const CHEST_SLOTS = 10;
const CHEST_STACK = 64;

// Everything the pack holds that a chest can take, in the order both of them
// are laid out. What is not here is held in a hand or worn, never stored.
const PACK_KEYS = [
  'wood', 'stone', 'dirt', 'copper', 'iron', 'gold', 'mythril', 'arrow', 'shuriken',
  'torch', 'campfire', 'pot', 'appleseed', 'chest', 'door', 'bedroll',
  'berry', 'apple', 'chicken', 'jam', 'baked', 'roast', 'stew'
];

export class GameScene extends Phaser.Scene {
  constructor() {
    super('Game');
  }

  create() {
    paintTileTextures(this);
    this.cameras.main.setBackgroundColor('#8fd3f4');

    this.started = false;
    this.dead = false;
    this.paused = false;
    this.pointerAimed = false;
    this.pointerDown = false;
    this.using = false;
    this.swing = 0;
    this.swingDur = 0.24;
    this.dt = 1 / 60;
    // Two small clocks that keep a sound from being made every frame: the bite
    // of a tool and the beat of a stride.
    this.mineSound = 0;
    this.stepSound = 0;
    this.mining = { tx: -1, ty: -1, p: 0 };
    this.aim = { wx: 0, wy: 0, tx: 0, ty: 0 };
    // The way the cursor is pointed by the direction keys, as one of the eight
    // steps round the compass, when the pointer is not saying otherwise.
    this.keyAim = null;
    this.touch = { left: false, right: false, jump: false, act: false };
    this.padHeld = false;
    // The pad's own let-go, kept here so that every control can be released
    // from one place when the page or the game stops taking input.
    this.releasePad = null;
    // Where the cursor lies from the survivor, kept as a bearing off them so a
    // tapped aim walks with them instead of staying on the tile it was tapped.
    this.aimOfs = { x: 20, y: 0 };
    this.useSig = '';
    this.jumpEdge = false;
    this.inp = { left: false, right: false, jumpHeld: false, jumpPressed: false };
    this.prev = {};
    this.mats = {
      wood: 0,
      stone: 0,
      dirt: 0,
      copper: 0,
      iron: 0,
      gold: 0,
      mythril: 0,
      torch: 0,
      door: 0,
      bedroll: 0,
      arrow: 0,
      shuriken: 0
    };
    // How good the tool the survivor owns is: 0 means they have none of it.
    this.tools = { axe: 1, spade: 0, pickaxe: 0 };
    // Swords are a tier, the rest are simply owned or not.
    this.weapons = {
      sword: 0,
      brand: 0,
      lance: 0,
      maul: 0,
      bow: 0,
      laser: 0,
      shuriken: 0,
      grapple: 0
    };
    // Armour: what has been made for each slot, and which of it is on.
    this.armour = {
      head: { own: [], worn: 0 },
      chest: { own: [], worn: 0 },
      legs: { own: [], worn: 0 }
    };
    this.hand = [];
    this.handSig = '';
    // How many steps the bench has taken each piece of kit: absent means it is
    // as it was made, at the first level.
    this.levels = {};
    this.buildId = null;
    this.slot = 0;
    this.attackCool = 0;
    this.ammoTimer = 0;
    this.drownTimer = 0;
    this.shots = [];
    this.beams = [];
    this.effects = [];
    this.grapple = null;
    this.cat = 'tool';
    // The island's own clock, the light it carries at this moment, and what the
    // dark has brought out.
    this.clock = DAY_LEN * 0.12;
    this.phase = 0;
    this.light = 1;
    this.mobs = [];
    this.spawnTimer = 2;
    // The halls under the island, and the light of their doorways and seals.
    this.lairs = [];
    this.glows = [];
    this.bossShown = false;
    this.bossPct = -1;
    this.bossLabel = '';
    this.skyMix = -1;
    this.skyGfx = null;
    this.nightGfx = null;
    this.lurkGfx = null;
    this.stars = [];
    for (let i = 0; i < 26; i += 1) {
      this.stars.push({ x: Math.random(), y: Math.random() * 0.6 });
    }
    this.pinned = null;
    this.pinSig = '';
    this.torches = [];
    this.spawnPoint = null;
    this.resting = false;
    this.doorCool = 0;
    // Every doorway the survivor has walked through, with the moment its leaf
    // comes down again.
    this.doorHeld = [];
    this.leapDone = false;
    // Hunger, the clock that empties it, the bushes the island grows back
    // after they have been picked, and the chicken that comes and goes by
    // itself, whether there is a world going or not.
    this.starveTimer = 0;
    this.bushRegrow = [];
    this.chickenTimer = 3;
    this.foodId = null;
    // The seeds in the ground, waiting to be trees, and every recipe the
    // survivor has held everything for at least once: the book that shows
    // itself is the one written out of that.
    this.saplings = [];
    this.known = {};
    // The chests standing in the world and what is inside each of them, the
    // contents of the chests picked up but not yet put down again, and which
    // chest, if any, is open on screen.
    this.chests = [];
    this.chestLoose = [];
    this.chestOpen = null;
    // What is worn on the back, out of the halls of the island, and the flight
    // it has left, which fills again whenever the feet are on something.
    this.accessory = { own: [], worn: null };
    this.flight = 1;
    this.trail = [];
    this.trailTimer = 0;
    this.flyShown = false;
    this.lastFly = -1;
    this.seed = 'driftwood';
    this.peaceful = false;
    // ---- the island kept on the device ----
    // Every tile changed since the seed made the island, the clock of the
    // writing itself, and the island the start screen is about to hand back.
    this.islandEdits = new Map();
    this.saveTimer = 0;
    this.savedSlot = -1;
    this.pendingSave = null;
    // True for a survivor who came onto the island from a friend's room.
    this.guest = false;
    this.slots = null;
    this.gfx = null;
    this.slotEls = null;
    this.world = null;
    // ---- the online game ----
    // The wire to the island's server, the room this survivor is in, and the
    // friends already in it. All of it is empty on an island played alone.
    this.link = null;
    this.roomCode = '';
    this.roomPass = '';
    this.peers = new Map();
    this.pendingTiles = null;
    this.netSpawn = null;
    this.netClock = 0;
    this.netTimer = 0;
    this.p = {
      x: 0,
      y: 0,
      w: PLAYER_W,
      h: PLAYER_H,
      vx: 0,
      vy: 0,
      onGround: false,
      face: 1,
      hp: 100,
      maxHp: 100,
      o2: 100,
      maxO2: 100,
      // What the survivor has eaten: a full belly mends them slowly and an
      // empty one takes them apart, at its own pace.
      hunger: 100,
      maxHunger: 100,
      inWater: false,
      fallFrom: 0,
      flying: false
    };

    this.bindDom();
    this.bindInput();
    this.scale.on('resize', this.onResize, this);

    this.el.start.classList.remove('hidden');
    this.showSave();
    this.showCounts();
  }

  // -------------------------------------------------------------- the link --

  // A link to the island is taken from the field it sits in, so either copy of
  // it can be handed on to someone else. A page served over https may write to
  // the clipboard; where it may not, the field itself is what gets copied.
  copyLink(field, button) {
    const taken = () => {
      button.textContent = 'Copied';
      this.time.delayedCall(1400, () => {
        button.textContent = 'Copy';
      });
    };

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(field.value).then(taken, () => this.selectLink(field));
      return;
    }

    this.selectLink(field);
  }

  // The fallback: the field is focused with its text selected, so the old copy
  // command can take it, and a long press over it takes it by hand.
  selectLink(field) {
    field.focus();
    field.setSelectionRange(0, field.value.length);
    try {
      document.execCommand('copy');
    } catch (err) {
      // Nothing was taken: the selected text is left for a long press.
    }
  }

  // ------------------------------------------------------------------ dom --

  bindDom() {
    this.el = {
      start: byId('start'),
      counts: byId('counts'),
      intro: byId('intro'),
      death: byId('death'),
      hud: byId('hud'),
      hudtop: byId('hudtop'),
      craft: byId('craft'),
      seed: byId('seed'),
      savebox: byId('savebox'),
      saveLine: byId('save-line'),
      btnContinue: byId('btn-continue'),
      gameLink: byId('game-link'),
      btnCopy: byId('btn-copy'),
      ghLink: byId('gh-link'),
      btnGhCopy: byId('btn-gh-copy'),
      renderLink: byId('render-link'),
      btnRenderCopy: byId('btn-render-copy'),
      netPass: byId('net-pass'),
      netCode: byId('net-code'),
      netStatus: byId('net-status'),
      btnHost: byId('btn-host'),
      btnJoin: byId('btn-join'),
      roombox: byId('roombox'),
      roomCode: byId('room-code'),
      introRoom: byId('intro-room'),
      introSeed: byId('intro-seed'),
      introMode: byId('intro-mode'),
      btnAdventure: byId('btn-adventure'),
      btnPeaceful: byId('btn-peaceful'),
      btnAshore: byId('btn-ashore'),
      btnRespawn: byId('btn-respawn'),
      btnCraft: byId('btn-craft'),
      btnUse: byId('btn-use'),
      btnGear: byId('btn-gear'),
      btnSound: byId('btn-sound'),
      gear: byId('gear'),
      gearBody: byId('gear-body'),
      btnGearClose: byId('btn-gear-close'),
      chest: byId('chest'),
      chestBody: byId('chest-body'),
      btnChestClose: byId('btn-chest-close'),
      guard: byId('def-count'),
      btnCraftClose: byId('btn-craft-close'),
      craftTabs: byId('craft-tabs'),
      craftPack: byId('craft-pack'),
      craftList: byId('craft-list'),
      pin: byId('pin'),
      pinName: byId('pin-name'),
      pinNeed: byId('pin-need'),
      btnPinOff: byId('pin-off'),
      hotbar: byId('hotbar'),
      health: byId('health-fill'),
      hungerbar: byId('hungerbar'),
      hungerFill: byId('hunger-fill'),
      oxygen: byId('oxygenbar'),
      oxygenFill: byId('oxygen-fill'),
      flybar: byId('flybar'),
      flyFill: byId('fly-fill'),
      wood: byId('wood-count'),
      modeTag: byId('mode-tag'),
      deathInfo: byId('death-info'),
      toast: byId('toast'),
      bossbar: byId('bossbar'),
      bossName: byId('boss-name'),
      bossFill: byId('boss-fill')
    };

    this.el.btnContinue.addEventListener('click', () => this.continueIsland());
    this.el.btnAdventure.addEventListener('click', () => this.beginStory(false));
    this.el.btnPeaceful.addEventListener('click', () => this.beginStory(true));
    this.el.btnAshore.addEventListener('click', () => this.startWorld());
    this.el.btnRespawn.addEventListener('click', () => this.respawn());
    this.el.btnCraft.addEventListener('click', () => this.openCraft());
    this.el.btnGear.addEventListener('click', () => this.toggleGear());
    this.el.btnGearClose.addEventListener('click', () => this.closeGear());
    this.el.btnCraftClose.addEventListener('click', () => this.closeCraft());
    this.el.btnChestClose.addEventListener('click', () => this.closeChest());
    this.el.btnPinOff.addEventListener('click', () => this.setPinned(null));
    this.el.btnSound.addEventListener('click', () => this.toggleSound());
    this.el.btnCopy.addEventListener('click', () => {
      this.copyLink(this.el.gameLink, this.el.btnCopy);
    });
    this.el.btnGhCopy.addEventListener('click', () => {
      this.copyLink(this.el.ghLink, this.el.btnGhCopy);
    });
    this.el.btnRenderCopy.addEventListener('click', () => {
      this.copyLink(this.el.renderLink, this.el.btnRenderCopy);
    });
    this.el.btnHost.addEventListener('click', () => this.hostGame());
    this.el.btnJoin.addEventListener('click', () => this.joinGame());
    this.el.roombox.addEventListener('click', () => this.copyRoom());

    // A browser makes no sound until something has been touched, so the first
    // finger or key that lands on the page is what starts the island off.
    window.addEventListener('pointerdown', () => unlockAudio());
    window.addEventListener('keydown', () => unlockAudio());

    const hold = (el, down, up) => {
      el.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        down();
      });
      el.addEventListener('pointerup', (e) => {
        e.preventDefault();
        up();
      });
      el.addEventListener('pointercancel', () => up());
      el.addEventListener('pointerleave', () => up());
    };

    hold(byId('btn-jump'),
      () => { this.touch.jump = true; this.jumpEdge = true; },
      () => { this.touch.jump = false; }
    );
    hold(
      byId('btn-use'),
      () => { this.touch.act = true; },
      () => { this.touch.act = false; }
    );

    // The pad is a dpad a thumb rolls around in. Its left and right walk, and
    // whichever of the eight directions the finger finds points the cursor
    // there, so the cursor aims up, down and on the slant with no tap and no
    // second finger.
    const pad = byId('dpad');
    const spokes = {
      up: byId('dpad-up'),
      down: byId('dpad-down'),
      left: byId('dpad-left'),
      right: byId('dpad-right')
    };
    let padPointer = null;

    const padRoll = (event) => {
      const r = pad.getBoundingClientRect();
      const dir = octantOf(
        event.clientX - (r.left + r.width / 2),
        event.clientY - (r.top + r.height / 2)
      );
      this.touch.left = dir.x < 0;
      this.touch.right = dir.x > 0;
      spokes.up.classList.toggle('on', dir.y < 0);
      spokes.down.classList.toggle('on', dir.y > 0);
      spokes.left.classList.toggle('on', dir.x < 0);
      spokes.right.classList.toggle('on', dir.x > 0);
      if (!this.started || this.dead) return;
      if (!this.keyAim || this.keyAim.x !== dir.x || this.keyAim.y !== dir.y) {
        this.keyAim = { x: dir.x, y: dir.y };
        this.pointerAimed = false;
      }
    };

    const padUp = () => {
      padPointer = null;
      this.padHeld = false;
      this.touch.left = false;
      this.touch.right = false;
      for (const name in spokes) spokes[name].classList.remove('on');
    };
    this.releasePad = padUp;

    pad.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (padPointer !== null) return;
      padPointer = e.pointerId;
      this.padHeld = true;
      // The finger keeps talking to the pad even when it rolls off it, so the
      // canvas never mistakes that roll for the other thumb aiming. Where a
      // browser will not capture, the window listeners still catch the release.
      try {
        pad.setPointerCapture(e.pointerId);
      } catch (err) {
        padPointer = e.pointerId;
      }
      padRoll(e);
    });
    pad.addEventListener('pointermove', (e) => {
      if (e.pointerId !== padPointer) return;
      e.preventDefault();
      // A mouse whose release was eaten somewhere else is still a released
      // mouse: a move with no button held down means the pad was let go.
      if (e.pointerType === 'mouse' && e.buttons === 0) {
        padUp();
        return;
      }
      padRoll(e);
    });
    pad.addEventListener('pointerup', (e) => {
      if (e.pointerId === padPointer) padUp();
    });
    pad.addEventListener('pointercancel', (e) => {
      if (e.pointerId === padPointer) padUp();
    });
    // A browser that takes the finger's capture back without saying the finger
    // was lifted — a gesture it decided was its own — still has to let go.
    pad.addEventListener('lostpointercapture', (e) => {
      if (e.pointerId === padPointer) padUp();
    });
    // A finger that leaves the pad without capture still has to let go.
    window.addEventListener('pointerup', (e) => {
      if (e.pointerId === padPointer) padUp();
    });
    window.addEventListener('pointercancel', (e) => {
      if (e.pointerId === padPointer) padUp();
    });
  }

  bindInput() {
    // ---- the keys that are typed into a field ----
    // The island watches w, a, s, d, space, the digits, c, e and g, and Phaser
    // keeps the browser from writing any key it watches. A field on the start
    // screen is typed with exactly those, so without this a seed with a w in it
    // comes out missing letters and a room's code cannot be written at all.
    // While a field has the focus the key is stopped before the game hears it,
    // which lets the browser write it as it always would: nothing is cancelled,
    // only kept from here.
    window.addEventListener('keydown', (event) => {
      const el = event.target;
      if (!el || !el.tagName) return;
      if (el.tagName !== 'INPUT' && el.tagName !== 'TEXTAREA') return;
      event.stopPropagation();
    }, true);

    // A field taking the focus also lets go of every control, so a direction
    // held when the finger went to the seed does not walk on by itself.
    const fields = document.querySelectorAll('input, textarea');
    for (let i = 0; i < fields.length; i += 1) {
      const field = fields[i];
      field.addEventListener('focus', () => {
        this.typing(true);
        // On a phone the keyboard covers the lower half of the picture, so the
        // field is brought back into the middle of what is left of it.
        window.setTimeout(() => {
          try {
            field.scrollIntoView({ block: 'center' });
          } catch (err) {
            // An older browser that cannot do it leaves the field where it is.
          }
        }, 250);
      });
      field.addEventListener('blur', () => this.typing(false));
    }

    this.cursors = this.input.keyboard.createCursorKeys();
    this.keys = this.input.keyboard.addKeys(
      'W,A,S,D,SPACE,C,E,SHIFT,ONE,TWO,THREE,FOUR,FIVE,SIX,SEVEN,EIGHT,NINE,ZERO'
    );
    // The ten hotbar slots, in the order the number row picks them.
    this.numKeys = [
      this.keys.ONE, this.keys.TWO, this.keys.THREE, this.keys.FOUR, this.keys.FIVE,
      this.keys.SIX, this.keys.SEVEN, this.keys.EIGHT, this.keys.NINE, this.keys.ZERO
    ];

    this.input.keyboard.on('keydown-C', () => this.toggleCraft());
    this.input.keyboard.on('keydown-G', () => this.toggleGear());
    this.input.keyboard.on('keydown-ESC', () => {
      if (!this.el.chest.classList.contains('hidden')) this.closeChest();
      else if (!this.el.gear.classList.contains('hidden')) this.closeGear();
      else this.toggleCraft();
    });

    this.input.on('pointerdown', (pointer) => {
      if (!this.started || this.dead || this.paused) return;
      this.pointAt(pointer);
      this.pointerDown = true;
    });
    this.input.on('pointermove', (pointer) => {
      // A thumb rolling on the pad is not a thumb aiming on the canvas.
      if (!this.started || this.padHeld) return;
      this.pointAt(pointer);
    });
    this.input.on('pointerup', () => { this.pointerDown = false; });
    this.input.on('pointerupoutside', () => { this.pointerDown = false; });

    // A finger lifted over a button on the touch band never reaches the canvas,
    // so the release is caught on the window as well.
    window.addEventListener('pointerup', () => { this.pointerDown = false; });
    window.addEventListener('pointercancel', () => { this.pointerDown = false; });

    // Nothing held survives the page going away: the app to the background, a
    // call, another tab. The release that would have let go of a direction
    // never arrives, so without this the survivor walks on by themselves.
    window.addEventListener('blur', () => this.releaseControls());
    window.addEventListener('pagehide', () => {
      this.releaseControls();
      this.saveIsland();
      this.closeRoom();
    });
    // A phone that puts the game away while the page is still open never says
    // so: the island is written down the moment the page stops being seen.
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) return;
      this.releaseControls();
      this.saveIsland();
    });
  }

  // Lets go of everything a finger, a key or a button is holding. Called
  // whenever the game stops taking input for a while, so that a release the
  // page never heard — a thumb lifted while the app was in the background, a
  // key let go while the crafting book had the focus — cannot leave the
  // survivor walking off on their own.
  releaseControls() {
    this.pointerDown = false;
    this.using = false;
    this.jumpEdge = false;
    this.touch.left = false;
    this.touch.right = false;
    this.touch.jump = false;
    this.touch.act = false;
    this.inp.left = false;
    this.inp.right = false;
    this.inp.jumpHeld = false;
    this.inp.jumpPressed = false;
    if (this.releasePad) this.releasePad();
    // The keys Phaser is watching are put back up, so only a fresh press counts.
    const letGo = (key) => {
      if (!key) return;
      if (typeof key.reset === 'function') key.reset();
      else key.isDown = false;
    };
    if (this.keys) for (const name in this.keys) letGo(this.keys[name]);
    if (this.cursors) {
      letGo(this.cursors.left);
      letGo(this.cursors.right);
      letGo(this.cursors.up);
      letGo(this.cursors.down);
    }
  }

  // A field that is being typed in is the field's, not the island's: the keys
  // the game watches are taken off the browser's back for as long as it has the
  // focus, and put back when it has not.
  typing(on) {
    const keyboard = this.input ? this.input.keyboard : null;
    if (on) {
      this.releaseControls();
      if (keyboard && typeof keyboard.disableGlobalCapture === 'function') {
        keyboard.disableGlobalCapture();
      }
      return;
    }
    if (keyboard && typeof keyboard.enableGlobalCapture === 'function') {
      keyboard.enableGlobalCapture();
    }
  }

  pointAt(pointer) {
    const w = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
    const p = this.p;
    // What a tap picks is the way the survivor works, not one tile on the
    // island for good: the way that point lies from them is kept, so the
    // cursor walks along with them instead of being left behind where it was
    // tapped, pointing back the way it came.
    this.aimOfs.x = w.x - (p.x + p.w / 2);
    this.aimOfs.y = w.y - (p.y + p.h / 2);
    this.aim.wx = w.x;
    this.aim.wy = w.y;
    this.pointerAimed = true;
  }

  // ---------------------------------------------------------- start flow --

  beginStory(peaceful, resume) {
    sfx('click');
    const typed = (this.el.seed.value || '').trim();
    this.seed = typed.length > 0 ? typed : 'islefall';
    this.peaceful = peaceful;
    // The same seed played in the same mode is the same island, so the one kept
    // on the device is the one that comes back. A room joined is never brought
    // back: the island in a room is the host's.
    this.pendingSave = resume === false ? null : this.matchingSave(this.seed, peaceful);
    this.el.btnAshore.textContent = this.pendingSave
      ? 'Wake up where you left off'
      : 'Wake up on the beach';
    this.el.introSeed.textContent = this.seed;
    this.el.introMode.textContent = peaceful ? 'Peaceful' : 'Adventure';
    this.el.start.classList.add('hidden');
    this.el.intro.classList.remove('hidden');
  }

  // The two numbers about the island, under the line that says what it is: how
  // many survivors have come onto it and how many times it has been opened.
  // They are the island's server's to tell, because one browser cannot know
  // what the others did, and a copy served as plain pages asks it too.
  showCounts() {
    countVisit().then((numbers) => {
      if (!numbers || !this.el || !this.el.counts) return;
      if (numbers.users <= 0 && numbers.views <= 0) return;
      this.el.counts.textContent =
        commas(numbers.users) + (numbers.users === 1 ? ' survivor' : ' survivors') +
        ' \u00b7 ' + commas(numbers.views) + (numbers.views === 1 ? ' view' : ' views');
      this.el.counts.classList.remove('hidden');
    });
  }

  // ------------------------------------------- the island kept on the device --

  // The island kept on this device answers only to the seed and the mode it was
  // written under: the same seed is the same island, so the seed typed into the
  // field is enough to ask for it back.
  matchingSave(seed, peaceful) {
    const save = readSave();
    if (!save) return null;
    if (save.seed !== seed) return null;
    const mode = save.mode === 'peaceful' ? 'peaceful' : 'adventure';
    if (mode !== (peaceful ? 'peaceful' : 'adventure')) return null;
    return save;
  }

  // What the start screen says about the island kept: which one it is, how far
  // its day had got, and when it was last written.
  showSave() {
    if (!this.el || !this.el.savebox) return;
    const save = readSave();
    if (!save) {
      this.el.savebox.classList.add('hidden');
      this.el.saveLine.value = '';
      return;
    }
    const day = Math.floor((Number(save.clock) || 0) / DAY_LEN) + 1;
    const mode = save.mode === 'peaceful' ? 'Peaceful' : 'Adventure';
    const when = savedWhen(save.savedAt);
    this.el.saveLine.value = save.seed + ' \u00b7 Day ' + day + ' \u00b7 ' + mode +
      (when ? ' \u00b7 ' + when : '');
    this.el.savebox.classList.remove('hidden');
  }

  // One tap goes back to the island as it was left, with no story in front of
  // it: the survivor is already ashore on it.
  continueIsland() {
    const save = readSave();
    if (!save) {
      this.showSave();
      return;
    }
    sfx('click');
    // A room that is open is left behind: the island kept here is played alone.
    this.closeRoom();
    this.guest = false;
    this.seed = save.seed;
    this.peaceful = save.mode === 'peaceful';
    this.pendingSave = save;
    this.el.seed.value = save.seed;
    this.el.start.classList.add('hidden');
    this.startWorld();
  }

  // The island belongs to whoever hosts it. A friend in someone else's room has
  // that island in front of them, and their copy of it is not the one to keep.
  hostsIsland() {
    if (!this.started) return false;
    // A survivor who came onto the island from a friend's room played that
    // island, and it is not theirs to keep even after the room has closed.
    if (this.guest) return false;
    if (this.link && !this.link.hosted) return false;
    return true;
  }

  saveIsland() {
    // A survivor who is dead has no place on the island to come back to, and the
    // island as it stood before the dark took them is the one to keep.
    if (!this.hostsIsland() || this.dead || !this.world) return;
    const data = this.islandState();
    data.savedAt = Date.now();
    if (!writeSave(data)) return;
    // The start screen is only ever seen between islands, so it is told what has
    // been written only while it is in front of the player.
    if (!this.el.start.classList.contains('hidden')) this.showSave();
  }

  // A room opened on an island kept on the device is told what has been done to
  // it, because its seed alone would give a friend the island as it was found
  // and not as it is. The room takes a few hundred changes at a time, so they go
  // over in small batches.
  sendIslandEdits() {
    const link = this.link;
    const w = this.world;
    if (!link || !link.hosted || !w) return;
    let sent = 0;
    this.islandEdits.forEach((id, idx) => {
      link.queueTile(idx % w.width, Math.floor(idx / w.width), id);
      sent += 1;
      if (sent % 400 === 0) link.flush();
    });
    link.flush();
  }

  // Everything about the island that its seed does not make on its own: what
  // has been done to it, what stands in it, and where the survivor is.
  islandState() {
    const p = this.p;
    const edits = [];
    this.islandEdits.forEach((id, idx) => edits.push(idx, id));

    const saplings = [];
    for (let i = 0; i < this.saplings.length; i += 1) {
      const s = this.saplings[i];
      saplings.push([s.x, s.y, Math.round(s.at)]);
    }
    const bushes = [];
    for (let i = 0; i < this.bushRegrow.length; i += 1) {
      const b = this.bushRegrow[i];
      bushes.push([b.x, b.y, Math.round(b.at)]);
    }
    const chests = [];
    for (let i = 0; i < this.chests.length; i += 1) {
      const c = this.chests[i];
      const items = [];
      for (let k = 0; k < c.items.length; k += 1) items.push([c.items[k].id, c.items[k].n]);
      chests.push([c.tx, c.ty, items]);
    }
    const loose = [];
    for (let i = 0; i < this.chestLoose.length; i += 1) {
      const from = this.chestLoose[i].items;
      const items = [];
      for (let k = 0; k < from.length; k += 1) items.push([from[k].id, from[k].n]);
      loose.push(items);
    }
    const lairs = [];
    for (let i = 0; i < this.lairs.length; i += 1) {
      const l = this.lairs[i];
      if (!l.woken && !l.cleared) continue;
      lairs.push([l.id, l.woken ? 1 : 0, l.cleared ? 1 : 0]);
    }

    return {
      v: SAVE_VERSION,
      seed: this.seed,
      mode: this.peaceful ? 'peaceful' : 'adventure',
      clock: Math.round(this.clock * 10) / 10,
      edits: edits,
      saplings: saplings,
      bushes: bushes,
      chests: chests,
      loose: loose,
      lairs: lairs,
      spawn: this.spawnPoint ? [this.spawnPoint.x, this.spawnPoint.y] : null,
      player: [
        Math.round(p.x * 10) / 10,
        Math.round(p.y * 10) / 10,
        Math.round(p.hp),
        Math.round(p.hunger),
        Math.round(p.o2),
        p.face
      ],
      mats: this.mats,
      tools: this.tools,
      weapons: this.weapons,
      armour: this.armour,
      accessory: this.accessory,
      levels: this.levels,
      known: this.known,
      build: this.buildId,
      food: this.foodId,
      slot: this.slot
    };
  }

  // The island kept on the device, put back onto the one its seed has just
  // made: the tiles first, then what stands among them, and the survivor last.
  applyIsland(save) {
    const w = this.world;
    if (!w || !save) return;

    const edits = Array.isArray(save.edits) ? save.edits : [];
    for (let i = 0; i + 1 < edits.length; i += 2) {
      const idx = Math.round(Number(edits[i]));
      const id = Math.round(Number(edits[i + 1]));
      if (!Number.isFinite(idx) || !Number.isFinite(id)) continue;
      if (idx < 0 || idx >= w.tiles.length) continue;
      w.tiles[idx] = id;
      this.islandEdits.set(idx, id);
    }

    // A torch or a fire is only a tile of the island, so the light they give
    // out is found again by walking the tiles for them.
    this.torches = [];
    for (let i = 0; i < w.tiles.length; i += 1) {
      const id = w.tiles[i];
      if (id !== T.TORCH && id !== T.CAMPFIRE) continue;
      this.torches.push({ tx: i % w.width, ty: Math.floor(i / w.width) });
    }

    // The seeds in the ground and the bushes growing back, each due on the hour
    // of the island's day it was left with.
    this.saplings = this.readTimers(save.saplings);
    this.bushRegrow = this.readTimers(save.bushes);

    this.chests = [];
    const chests = Array.isArray(save.chests) ? save.chests : [];
    for (let i = 0; i < chests.length; i += 1) {
      const c = chests[i];
      if (!Array.isArray(c)) continue;
      const tx = Math.round(Number(c[0]));
      const ty = Math.round(Number(c[1]));
      if (!Number.isFinite(tx) || !Number.isFinite(ty)) continue;
      // A chest that is not standing in the world any more is not put back.
      if (this.tileAt(tx, ty) !== T.CHEST) continue;
      this.chests.push({ tx: tx, ty: ty, items: this.readStacks(c[2]) });
    }
    this.chestLoose = [];
    const loose = Array.isArray(save.loose) ? save.loose : [];
    for (let i = 0; i < loose.length; i += 1) {
      const items = this.readStacks(loose[i]);
      if (items.length > 0) this.chestLoose.push({ items: items });
    }

    // The halls that have been woken and cleared stay that way, and the seals
    // still asleep keep their glow.
    const lairs = Array.isArray(save.lairs) ? save.lairs : [];
    for (let i = 0; i < lairs.length; i += 1) {
      const entry = lairs[i];
      if (!Array.isArray(entry)) continue;
      for (let k = 0; k < this.lairs.length; k += 1) {
        if (this.lairs[k].id !== entry[0]) continue;
        this.lairs[k].woken = !!entry[1];
        this.lairs[k].cleared = !!entry[2];
        break;
      }
    }
    this.glows = this.lairGlows();

    if (Array.isArray(save.spawn)) {
      const sx = Math.round(Number(save.spawn[0]));
      const sy = Math.round(Number(save.spawn[1]));
      if (Number.isFinite(sx) && Number.isFinite(sy)) this.spawnPoint = { x: sx, y: sy };
    }

    // The pack and the kit, which the seed knows nothing of.
    this.readPack(save.mats);
    this.readCounts(this.tools, save.tools);
    this.readCounts(this.weapons, save.weapons);
    this.readArmour(save.armour);
    this.readWings(save.accessory);
    this.readLevels(save.levels);
    this.readKnown(save.known);
    if (typeof save.build === 'string' && ITEMS[save.build]) this.buildId = save.build;
    if (typeof save.food === 'string' && ITEMS[save.food]) this.foodId = save.food;
    this.savedSlot = Math.round(Number(save.slot));

    // The hour of the island's day, and where the survivor was standing in it.
    const clock = Number(save.clock);
    if (Number.isFinite(clock) && clock >= 0) this.clock = clock;
    const at = Array.isArray(save.player) ? save.player : null;
    const p = this.p;
    if (at) {
      const x = Number(at[0]);
      const y = Number(at[1]);
      if (Number.isFinite(x) && Number.isFinite(y)) {
        p.x = x;
        p.y = y;
      }
      const hp = Math.round(Number(at[2]));
      if (Number.isFinite(hp)) p.hp = Math.max(1, Math.min(p.maxHp, hp));
      const hunger = Math.round(Number(at[3]));
      if (Number.isFinite(hunger)) p.hunger = Math.max(1, Math.min(p.maxHunger, hunger));
      const o2 = Math.round(Number(at[4]));
      if (Number.isFinite(o2)) p.o2 = Math.max(0, Math.min(p.maxO2, o2));
      p.face = Number(at[5]) === -1 ? -1 : 1;
      p.vx = 0;
      p.vy = 0;
      p.onGround = false;
      p.fallFrom = p.y;
      // A survivor kept inside what has since been built over them is lifted out
      // of it rather than left standing in stone.
      for (let i = 0; i < 40; i += 1) {
        if (!this.solidAtPx(p.x + p.w / 2, p.y + p.h - 2)) break;
        p.y -= TILE;
      }
    }
    this.starveTimer = 0;
  }

  // The slot the survivor had in hand, picked again once the toolbar has been
  // built out of the pack that came back with them.
  restoreSlot() {
    const at = this.savedSlot;
    this.savedSlot = -1;
    if (!Number.isFinite(at) || at < 0 || at >= this.hand.length) return;
    this.slot = at;
    this.refreshHotbar();
  }

  // A shelf of one number for each name, of which only the names the island
  // still has are taken: an older save cannot put something in the pack that is
  // no longer made.
  readCounts(into, saved) {
    if (!into || !saved || typeof saved !== 'object') return;
    for (const key in into) {
      const value = Math.round(Number(saved[key]));
      if (Number.isFinite(value) && value > 0) into[key] = value;
    }
  }

  // The pack: every kind of thing the survivor carries, taken back by name and
  // only for the kinds that are written into the pack.
  readPack(saved) {
    if (!saved || typeof saved !== 'object') return;
    for (let i = 0; i < PACK_KEYS.length; i += 1) {
      const id = PACK_KEYS[i];
      const n = Math.round(Number(saved[id]));
      if (Number.isFinite(n) && n > 0) this.mats[id] = n;
    }
  }

  // What is kept in a chest: a stack is a kind and a number of it, and only the
  // kinds the island knows are taken back.
  readStacks(list) {
    const out = [];
    if (!Array.isArray(list)) return out;
    for (let i = 0; i < list.length; i += 1) {
      const entry = list[i];
      if (!Array.isArray(entry)) continue;
      const id = String(entry[0]);
      const n = Math.round(Number(entry[1]));
      if (!ITEMS[id] || !Number.isFinite(n) || n <= 0) continue;
      out.push({ id: id, n: Math.min(CHEST_STACK, n) });
      if (out.length >= CHEST_SLOTS) break;
    }
    return out;
  }

  // The seeds in the ground and the bushes growing back, read back as the hour
  // of the island's day each is due on.
  readTimers(list) {
    const out = [];
    if (!Array.isArray(list)) return out;
    for (let i = 0; i < list.length; i += 1) {
      const entry = list[i];
      if (!Array.isArray(entry)) continue;
      const x = Math.round(Number(entry[0]));
      const y = Math.round(Number(entry[1]));
      const at = Number(entry[2]);
      if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(at)) continue;
      out.push({ x: x, y: y, at: at });
    }
    return out;
  }

  readArmour(saved) {
    if (!saved || typeof saved !== 'object') return;
    for (const slot in this.armour) {
      const from = saved[slot];
      if (!from || typeof from !== 'object') continue;
      const own = [];
      if (Array.isArray(from.own)) {
        for (let i = 0; i < from.own.length; i += 1) {
          const tier = Math.round(Number(from.own[i]));
          if (Number.isFinite(tier) && tier > 0 && own.indexOf(tier) < 0) own.push(tier);
        }
      }
      own.sort((a, b) => a - b);
      const worn = Math.round(Number(from.worn));
      this.armour[slot] = {
        own: own,
        worn: Number.isFinite(worn) && own.indexOf(worn) >= 0 ? worn : 0
      };
    }
  }

  readWings(saved) {
    if (!saved || typeof saved !== 'object') return;
    const own = [];
    if (Array.isArray(saved.own)) {
      for (let i = 0; i < saved.own.length; i += 1) {
        const id = String(saved.own[i]);
        if (WINGS[id] && own.indexOf(id) < 0) own.push(id);
      }
    }
    own.sort();
    const worn = typeof saved.worn === 'string' && own.indexOf(saved.worn) >= 0 ? saved.worn : null;
    this.accessory = { own: own, worn: worn };
  }

  readLevels(saved) {
    if (!saved || typeof saved !== 'object') return;
    for (const key in saved) {
      const level = Math.round(Number(saved[key]));
      if (!Number.isFinite(level) || level <= 1) continue;
      this.levels[key] = Math.min(LEVEL_MAX, level);
    }
  }

  readKnown(saved) {
    if (!saved || typeof saved !== 'object') return;
    for (const id in saved) {
      if (saved[id]) this.known[id] = true;
    }
  }

  // ---------------------------------------------------------------- online --

  // A room is opened on the island's own server with a password of the host's
  // choosing, and the code it answers with is what a friend is told. The room
  // owns the seed and the mode, so every screen in it makes the same island.
  hostGame() {
    if (this.link) return;
    const pass = (this.el.netPass.value || '').trim();
    if (pass.length < 3) {
      this.netSay('Give the room a password of three letters or more');
      this.el.netPass.focus();
      return;
    }
    const typed = (this.el.seed.value || '').trim();
    const seed = typed.length > 0 ? typed : 'islefall';
    sfx('click');
    this.netSay('Opening the room...');
    const link = new Link(this.netHandlers());
    this.link = link;
    link.host(pass, seed, 'adventure').then((room) => {
      // The island the room stands on is this survivor's own.
      this.guest = false;
      this.roomCode = room.code;
      this.roomPass = pass;
      this.seed = room.seed;
      this.peaceful = room.mode === 'peaceful';
      this.peers = new Map();
      this.pendingTiles = room.tiles;
      this.el.seed.value = room.seed;
      this.netSay('Room ' + room.code + ' is open. Friends join with the code and the password.');
      this.showRoom();
      this.beginStory(this.peaceful);
    }).catch((err) => {
      link.close();
      if (this.link === link) this.link = null;
      this.netSay(err && err.message ? err.message : 'The room would not open');
    });
  }

  // A friend's room is joined with its code and its password, and the island
  // that is loaded is the host's: its seed, its mode, and every tile the room
  // has already changed.
  joinGame() {
    if (this.link) return;
    const code = (this.el.netCode.value || '').trim().toUpperCase();
    const pass = (this.el.netPass.value || '').trim();
    if (code.length < 3) {
      this.netSay('Type the room code your friend gave you');
      this.el.netCode.focus();
      return;
    }
    if (pass.length < 3) {
      this.netSay('Type the password of the room');
      this.el.netPass.focus();
      return;
    }
    sfx('click');
    this.netSay('Knocking on room ' + code + '...');
    const link = new Link(this.netHandlers());
    this.link = link;
    link.join(code, pass).then((room) => {
      // The island this room stands on is the host's, and this copy of it is not
      // the one kept on this device.
      this.guest = true;
      this.roomCode = room.code;
      this.roomPass = pass;
      this.seed = room.seed;
      this.peaceful = room.mode === 'peaceful';
      this.peers = new Map();
      this.pendingTiles = room.tiles;
      // A friend already on the island is where this survivor wakes up, rather
      // than on a beach on the other side of it.
      for (let i = 0; i < room.peers.length; i += 1) {
        const q = room.peers[i];
        this.remoteState({ id: q.id, x: q.x, y: q.y, face: q.face, host: q.host, clock: q.clock });
        if (q.x > 0 && q.y > 0 && !this.netSpawn) this.netSpawn = { x: q.x, y: q.y };
      }
      this.el.seed.value = room.seed;
      this.netSay('You are in room ' + room.code + '.');
      this.showRoom();
      // The island in a room is the host's, so nothing kept on this device is
      // brought back into it.
      this.beginStory(this.peaceful, false);
    }).catch((err) => {
      link.close();
      if (this.link === link) this.link = null;
      this.netSay(err && err.message ? err.message : 'The room would not let you in');
    });
  }

  // What the server says while the game is played.
  netHandlers() {
    return {
      onState: (msg) => this.remoteState(msg),
      onTiles: (ops) => this.remoteTiles(ops),
      onLeave: (id) => { this.peers.delete(id); },
      onHost: () => {},
      onError: (text) => {
        this.netSay(text);
        this.toast(text);
      },
      onClose: () => {
        this.link = null;
        this.peers.clear();
        this.roomCode = '';
        this.el.roombox.classList.add('hidden');
        this.el.introRoom.textContent = '';
        this.netSay('The room closed.');
        if (this.started) this.toast('The room closed: the island is yours alone now');
      }
    };
  }

  netSay(text) {
    if (this.el.netStatus) this.el.netStatus.textContent = text || '';
  }

  // The room's code is kept in front of whoever is in it: on the start screen
  // while the island loads, and in the HUD once it has.
  showRoom() {
    if (!this.roomCode) {
      this.el.roombox.classList.add('hidden');
      return;
    }
    this.el.roomCode.textContent = this.roomCode;
    this.el.roombox.classList.remove('hidden');
    this.el.introRoom.textContent = ' \u00b7 Room: ' + this.roomCode;
  }

  copyRoom() {
    if (!this.roomCode) return;
    const code = this.roomCode;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(code).catch(() => {});
    }
    this.toast('Room ' + code + ' copied');
  }

  // The page going away ends this survivor's place in the room, so the others
  // are told rather than left looking at somebody who is no longer there.
  closeRoom() {
    if (!this.link) return;
    this.link.close();
    this.link = null;
    this.peers.clear();
  }

  // A friend's place on the island: where they stand and which way they face,
  // and nothing else of them.
  remoteState(msg) {
    if (!msg || !this.link || this.link.closed) return;
    if (msg.id === this.link.id) return;
    const x = Number(msg.x);
    const y = Number(msg.y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    let peer = this.peers.get(msg.id);
    if (!peer) {
      peer = { id: msg.id, x: x, y: y, tx: x, ty: y, face: 1, tface: 1, host: false };
      this.peers.set(msg.id, peer);
    }
    peer.tx = x;
    peer.ty = y;
    peer.tface = msg.face === -1 ? -1 : 1;
    peer.host = !!msg.host;
    // The island's clock is the host's, so the night falls on everyone at once.
    const clock = Number(msg.clock);
    if (peer.host && Number.isFinite(clock)) this.netClock = clock;
  }

  // The tiles a friend has changed, put into this island without being told on
  // again: the seed gives everyone the same island, so only what has been
  // changed since has to be carried.
  remoteTiles(ops) {
    if (!Array.isArray(ops)) return;
    if (!this.world) {
      if (!this.pendingTiles) this.pendingTiles = [];
      for (let i = 0; i < ops.length; i += 1) this.pendingTiles.push(ops[i]);
      return;
    }
    const w = this.world;
    for (let i = 0; i < ops.length; i += 1) {
      const op = ops[i];
      if (!op) continue;
      const tx = Math.round(Number(op[0]));
      const ty = Math.round(Number(op[1]));
      const id = Math.round(Number(op[2]));
      if (!Number.isFinite(tx) || !Number.isFinite(ty) || !Number.isFinite(id)) continue;
      if (tx < 0 || ty < 0 || tx >= w.width || ty >= w.height) continue;
      const idx = ty * w.width + tx;
      w.tiles[idx] = id;
      // A friend's change is a change to this island too, and the host keeps
      // every one of them.
      if (this.islandEdits) this.islandEdits.set(idx, id);
    }
  }

  // Everything the room had already changed on the island, put in before this
  // survivor is put on it.
  applyPendingTiles() {
    const ops = this.pendingTiles;
    this.pendingTiles = null;
    if (ops && ops.length) this.remoteTiles(ops);
  }

  // One frame of the online game: where this survivor is is told a dozen times
  // a second and the tiles that have changed go with it, while the friends
  // already on the island are moved along to where they say they are.
  tickNet() {
    this.netTimer += this.dt;
    if (!this.link) return;
    if (this.netTimer >= 0.08) {
      this.netTimer = 0;
      const p = this.p;
      this.link.send({
        t: 'state',
        x: Math.round(p.x * 10) / 10,
        y: Math.round(p.y * 10) / 10,
        face: p.face,
        clock: Math.round(this.clock * 10) / 10
      });
      this.link.flush();
    }
    const k = Math.min(1, this.dt * 14);
    this.peers.forEach((peer) => {
      peer.x += (peer.tx - peer.x) * k;
      peer.y += (peer.ty - peer.y) * k;
      peer.face = peer.tface;
    });
  }

  startWorld() {
    this.el.intro.classList.add('hidden');
    // A new island is a new set of changes to it: what the last one had done to
    // it is not dug into this one.
    this.islandEdits = new Map();
    this.savedSlot = -1;
    this.saveTimer = 0;
    this.world = generateWorld(this.seed);
    // What the room has already changed on this island comes in before the
    // survivor is put on it, and the friends in it are found again by the
    // places they send a moment from now.
    this.applyPendingTiles();
    this.peers.clear();
    this.netTimer = 0;
    this.torches = [];
    this.doorHeld = [];
    this.spawnPoint = null;
    this.pinned = null;
    this.pinSig = '';

    const cam = this.cameras.main;
    cam.setBounds(0, 0, this.world.width * TILE, this.world.height * TILE);
    cam.setZoom(this.computeZoom());
    this.buildPool();

    this.weapons = {
      sword: 0,
      brand: 0,
      lance: 0,
      maul: 0,
      bow: 0,
      laser: 0,
      shuriken: 0,
      grapple: 0
    };
    this.buildId = null;
    this.foodId = null;
    this.bushRegrow = [];
    this.saplings = [];
    this.chests = [];
    this.chestLoose = [];
    this.chestOpen = null;
    this.chickenTimer = 3;
    this.levels = {};
    this.handSig = '';
    this.shots = [];
    this.beams = [];
    this.effects = [];
    this.grapple = null;
    this.attackCool = 0;
    this.drownTimer = 0;
    this.mobs = [];
    this.lairs = this.world.lairs || [];
    this.glows = this.lairGlows();
    this.bossShown = false;
    this.bossPct = -1;
    this.bossLabel = '';
    this.clock = DAY_LEN * 0.12;
    this.spawnTimer = 3;
    this.light = 1;
    this.flight = 1;
    this.trail = [];
    this.trailTimer = 0;
    this.flyShown = false;
    this.lastFly = -1;

    this.spawnPlayer();
    // The island kept on the device comes back as it was left, onto the island
    // the seed has just made from nothing.
    const kept = this.pendingSave;
    this.pendingSave = null;
    if (kept) this.applyIsland(kept);
    // A room opened on an island kept on the device is told what has been done
    // to it before the friends in it are, so nobody is handed the island as it
    // was found.
    if (this.link && this.link.hosted) this.sendIslandEdits();
    this.gfx = this.add.graphics().setDepth(10);
    // The dark of the night laid over the world, and the sky's own lights drawn
    // above it so the moon is never swallowed by the dark it brings.
    if (this.nightGfx) this.nightGfx.destroy();
    if (this.skyGfx) this.skyGfx.destroy();
    if (this.lurkGfx) this.lurkGfx.destroy();
    this.nightGfx = this.add.graphics().setDepth(11);
    // What the dark brings, given away above the dark itself: the light of its
    // eyes and a breath of the body around them, so nothing bites unseen.
    this.lurkGfx = this.add.graphics().setDepth(12);
    this.skyGfx = this.add.graphics().setDepth(13);
    this.updateKnown();
    this.rebuildHands();
    // The toolbar is built out of the pack, so the slot the survivor had in hand
    // is picked again from what it holds now.
    this.restoreSlot();

    this.el.hud.classList.remove('hidden');
    this.el.chest.classList.add('hidden');
    this.el.modeTag.textContent = this.peaceful ? 'Peaceful' : 'Adventure';
    this.el.modeTag.classList.toggle('peace', this.peaceful);

    this.started = true;
    this.dead = false;
    // A direction held when the last game ended is not held in this one.
    this.releaseControls();
    this.pointerAimed = false;
    this.keyAim = null;
    this.updateCamera();
    this.updateTiles();
    this.drawScene();
    this.refreshHud();

    startMusic('island');
    sfx('splash');

    this.toast(kept
      ? 'The island is as you left it'
      : this.peaceful ? 'Peaceful: nothing will come for you' : 'Adventure: something is watching');
  }

  spawnPlayer() {
    const p = this.p;
    const s = this.spawnPoint || this.world.spawn;
    // A friend already on the island is where this survivor wakes up, rather
    // than on a beach on the other side of it.
    const beside = this.netSpawn;
    this.netSpawn = null;
    p.x = s.x * TILE + (TILE - p.w) / 2;
    p.y = s.y * TILE - p.h;
    if (beside) {
      p.x = beside.x;
      p.y = beside.y;
    }
    p.vx = 0;
    p.vy = 0;
    p.face = 1;
    p.onGround = false;
    p.hp = p.maxHp;
    p.o2 = p.maxO2;
    // The island hands the hunger back along with everything else.
    p.hunger = p.maxHunger;
    this.starveTimer = 0;
    p.fallFrom = p.y;
    p.flying = false;
    this.flight = 1;
    this.trail = [];
    for (let i = 0; i < 40; i += 1) {
      if (!this.solidAtPx(p.x + p.w / 2, p.y + p.h - 2)) break;
      p.y -= TILE;
    }
    this.mining.tx = -1;
    this.mining.ty = -1;
    this.mining.p = 0;
  }

  respawn() {
    this.el.death.classList.add('hidden');
    this.dead = false;
    startMusic('island');
    // Whatever was held when the island won is let go with it.
    this.releaseControls();
    this.spawnPlayer();
    this.updateCamera();
    this.refreshHud();
    sfx('rest');
    this.toast('You wake up on the beach again');
  }

  die(reason) {
    if (this.dead) return;
    this.dead = true;
    sfx('die');
    // The band goes quiet with the survivor, and comes back with them.
    stopMusic();
    this.releaseControls();
    this.el.deathInfo.textContent = reason || 'The island has had enough of you.';
    this.el.death.classList.remove('hidden');
  }

  // A blow is reduced by the kit's defence, but never below one point: armour
  // makes a hit survivable, it never makes it nothing.
  hurt(amount, reason, raw) {
    if (this.dead || amount <= 0) return;
    let dmg = amount;
    if (!raw) {
      const def = this.defence();
      if (def > 0) dmg = Math.max(1, Math.round(amount - def));
    }
    this.p.hp -= dmg;
    sfx('hurt');
    this.cameras.main.shake(120, 0.006);
    if (this.p.hp <= 0) {
      this.p.hp = 0;
      this.die(reason ? 'You were lost to ' + reason + '.' : 'You were lost.');
    }
    this.refreshHud();
  }

  // --------------------------------------------------------------- input --

  pollInput() {
    const k = this.keys;
    const c = this.cursors;

    // Shift turns the direction keys into the cursor: any two of them at once is
    // one of the eight ways to point. Jumping is off while they are held, so
    // pointing up never throws the survivor off their feet.
    const aiming = !!(k.SHIFT.isDown || (c.shift && c.shift.isDown));
    if (aiming) {
      const ax = (k.D.isDown || c.right.isDown ? 1 : 0) - (k.A.isDown || c.left.isDown ? 1 : 0);
      const ay = (k.S.isDown || c.down.isDown ? 1 : 0) - (k.W.isDown || c.up.isDown ? 1 : 0);
      if (ax !== 0 || ay !== 0) {
        this.keyAim = { x: ax, y: ay };
        this.pointerAimed = false;
      }
    }

    const left = !!(k.A.isDown || c.left.isDown || this.touch.left);
    const right = !!(k.D.isDown || c.right.isDown || this.touch.right);
    const jumpHeld = !aiming && !!(k.SPACE.isDown || k.W.isDown || c.up.isDown || this.touch.jump);

    let jumpPressed = false;
    if (this.edge('space', k.SPACE.isDown)) jumpPressed = true;
    if (this.edge('w', k.W.isDown)) jumpPressed = true;
    if (this.edge('up', c.up.isDown)) jumpPressed = true;
    if (aiming) jumpPressed = false;
    if (this.jumpEdge) {
      jumpPressed = true;
      this.jumpEdge = false;
    }

    this.inp.left = left;
    this.inp.right = right;
    this.inp.jumpHeld = jumpHeld;
    this.inp.jumpPressed = jumpPressed;
    this.using = this.pointerDown || k.E.isDown || this.touch.act;
  }

  // True on the frame a control goes down, without relying on Phaser's own
  // just-pressed bookkeeping.
  edge(name, down) {
    const was = this.prev[name] === true;
    this.prev[name] = down === true;
    return down === true && !was;
  }

  updateAimPoint() {
    const p = this.p;
    const cx = p.x + p.w / 2;
    const cy = p.y + p.h / 2;
    if (!this.pointerAimed) {
      const dir = this.keyAim;
      if (dir) {
        // One tile out in each way held, so the cursor lands on the tile
        // touching the survivor: up is the block over their head, not one
        // somewhere at the end of their reach. A tap still reaches further.
        this.aim.wx = cx + dir.x * TILE;
        this.aim.wy = cy + dir.y * TILE;
      } else {
        this.aim.wx = cx + p.face * 20;
        this.aim.wy = cy;
      }
    } else {
      // The point a finger or the mouse picked, held at the same distance and
      // the same bearing from wherever the survivor now stands.
      this.aim.wx = cx + this.aimOfs.x;
      this.aim.wy = cy + this.aimOfs.y;
    }
    this.aim.tx = Math.floor(this.aim.wx / TILE);
    this.aim.ty = Math.floor(this.aim.wy / TILE);
  }

  // The item in hand, with the stats of the best of that kind the survivor has
  // made. Every action reads this, and nothing else.
  held() {
    const id = this.hand[this.slot];
    if (id === 'build') return this.heldBlock();
    if (id === 'food') return this.heldFood();
    const item = ITEMS[id];
    if (!item) return { name: 'Hands', kind: 'none', reach: 4 };
    if (item.kind === 'tool') {
      const tier = Math.max(1, this.tools[id] || 0);
      const stats = TOOL_STATS[id][tier] || TOOL_STATS[id][1];
      // Every level the bench has added is a fifth of the tool's bite again.
      const level = this.levelOf(this.kitKey('tool', id));
      return {
        name: item.name,
        kind: 'tool',
        tool: item.tool,
        tier: tier,
        level: level,
        power: stats.power * levelScale(level),
        reach: stats.reach,
        id: id
      };
    }
    if (item.kind === 'weapon') {
      const tier = item.weapon === 'sword' ? Math.max(1, this.weapons.sword || 0) : 1;
      const stats = item.weapon === 'sword' ? SWORD_STATS[tier] : WEAPON_STATS[item.weapon];
      const level = this.levelOf(this.kitKey('weapon', item.weapon));
      return {
        name: stats.name,
        kind: 'weapon',
        weapon: item.weapon,
        // A blade is swung like a sword, and carries its own colour.
        blade: item.weapon === 'sword' || stats.blade === true,
        color: stats.color || TIER_COLOR[tier] || 0xffffff,
        tier: tier,
        level: level,
        dmg: Math.round(stats.dmg * levelScale(level)),
        cool: stats.cool,
        reach: stats.reach,
        id: id
      };
    }
    return item;
  }

  // The build slot holds whichever block is being put down, so one slot can
  // carry a whole shelf of them.
  heldBlock() {
    const item = ITEMS[this.buildId];
    if (!item) return { name: 'Hands', kind: 'none', reach: 4 };
    return { name: item.name, kind: 'block', tile: item.tile, reach: 5, id: this.buildId };
  }

  // The food slot is the same trick: one slot, and whichever thing in the pack
  // is worth eating, from a berry up to the stew a pot makes of it.
  heldFood() {
    const item = ITEMS[this.foodId];
    if (!item) return { name: 'Hands', kind: 'none', reach: 4 };
    return {
      name: item.name,
      kind: 'food',
      reach: 4,
      id: this.foodId,
      hunger: item.hunger || 0,
      cook: item.cook || null
    };
  }

  // ---------------------------------------------------------------- wings --

  // The pair on the survivor's back, if there is one. It is the only thing the
  // deep places drop that is worn rather than carried, so it has no hotbar slot
  // and no bench: what it does, it does from the kit screen.
  wingsOn() {
    if (!this.accessory || !this.accessory.worn) return null;
    return WINGS[this.accessory.worn] || null;
  }

  // Putting a pair on, or taking it off again when it is already worn.
  wearWings(id) {
    if (id && this.accessory.own.indexOf(id) < 0) return;
    const worn = this.accessory.worn === id ? null : id;
    this.accessory.worn = worn || null;
    this.flyShown = false;
    sfx('click');
    haptic('tick');
    if (worn) this.toast('You put on the ' + WINGS[worn].name.toLowerCase());
    else this.toast('The wings come off your back');
    this.renderGear();
    this.refreshHud();
  }

  aimTile() {
    const p = this.p;
    const cx = p.x + p.w / 2;
    const cy = p.y + p.h / 2;
    let dx = this.aim.wx - cx;
    let dy = this.aim.wy - cy;
    const item = this.held();
    const maxPx = (item.reach || 4) * TILE;
    const d = Math.sqrt(dx * dx + dy * dy);
    if (d > maxPx && d > 0.001) {
      dx = (dx / d) * maxPx;
      dy = (dy / d) * maxPx;
    }
    return { x: Math.floor((cx + dx) / TILE), y: Math.floor((cy + dy) / TILE) };
  }

  // -------------------------------------------------------------- physics --

  solidTile(tx, ty) {
    const w = this.world;
    if (!w) return false;
    if (ty < 0) return false;
    if (tx < 0 || tx >= w.width || ty >= w.height) return true;
    return TILE_DEFS[w.tiles[ty * w.width + tx]].solid;
  }

  solidAtPx(wx, wy) {
    return this.solidTile(Math.floor(wx / TILE), Math.floor(wy / TILE));
  }

  tileAt(tx, ty) {
    const w = this.world;
    if (!w || tx < 0 || ty < 0 || tx >= w.width || ty >= w.height) return T.AIR;
    return w.tiles[ty * w.width + tx];
  }

  // Everything that changes the island comes through here, so an online game has
  // one place to tell the room from: a door swung open, a block dug, a tree
  // felled, a seed come up. A change heard from a friend is put straight into
  // the tiles instead, or every survivor would echo every other one for good.
  setTile(tx, ty, id) {
    const w = this.world;
    if (!w || tx < 0 || ty < 0 || tx >= w.width || ty >= w.height) return;
    const idx = ty * w.width + tx;
    w.tiles[idx] = id;
    // What is done to the island is written down here, once, so the island kept
    // on the device is the one that was played and not one worked out again.
    if (this.islandEdits) this.islandEdits.set(idx, id);
    if (this.link) this.link.queueTile(tx, ty, id);
  }

  groundCheck() {
    const p = this.p;
    const y = p.y + p.h + 1;
    return (
      this.solidAtPx(p.x + 1, y) ||
      this.solidAtPx(p.x + p.w - 1, y) ||
      this.solidAtPx(p.x + p.w / 2, y)
    );
  }

  // True when the survivor is in water with open air above it: the one moment a
  // jump can carry them out.
  atWaterSurface() {
    const p = this.p;
    const tx = Math.floor((p.x + p.w / 2) / TILE);
    const ty = Math.floor((p.y + p.h * 0.6) / TILE);
    return this.tileAt(tx, ty) === T.WATER && this.tileAt(tx, ty - 1) !== T.WATER;
  }

  resolveX() {
    const p = this.p;
    const x1 = Math.floor(p.x / TILE);
    const x2 = Math.floor((p.x + p.w - 0.001) / TILE);
    const y1 = Math.floor(p.y / TILE);
    const y2 = Math.floor((p.y + p.h - 0.001) / TILE);
    for (let ty = y1; ty <= y2; ty += 1) {
      for (let tx = x1; tx <= x2; tx += 1) {
        if (!this.solidTile(tx, ty)) continue;
        // A door is the one wall that gives way to the survivor: the leaf
        // swings round as they walk into it, and they carry on through.
        if (this.tileAt(tx, ty) === T.DOOR) {
          this.setDoor(tx, ty, T.DOOR_OPEN);
          this.holdDoor(tx, ty);
          continue;
        }
        if (p.vx > 0) p.x = tx * TILE - p.w - 0.01;
        else if (p.vx < 0) p.x = (tx + 1) * TILE + 0.01;
        p.vx = 0;
        return;
      }
    }
  }

  resolveY() {
    const p = this.p;
    const x1 = Math.floor(p.x / TILE);
    const x2 = Math.floor((p.x + p.w - 0.001) / TILE);
    if (p.vy > 0) {
      const ty = Math.floor((p.y + p.h - 0.001) / TILE);
      for (let tx = x1; tx <= x2; tx += 1) {
        if (!this.solidTile(tx, ty)) continue;
        p.y = ty * TILE - p.h;
        p.vy = 0;
        return;
      }
    } else if (p.vy < 0) {
      const ty = Math.floor(p.y / TILE);
      for (let tx = x1; tx <= x2; tx += 1) {
        if (!this.solidTile(tx, ty)) continue;
        p.y = (ty + 1) * TILE;
        p.vy = 0;
        return;
      }
    }
  }

  movePlayer(dt) {
    const p = this.p;
    const inp = this.inp;
    const wasWater = p.inWater;
    const inWater =
      this.tileAt(Math.floor((p.x + p.w / 2) / TILE), Math.floor((p.y + p.h * 0.6) / TILE)) === T.WATER;
    p.inWater = inWater;
    // The sea announces itself, whether it is entered or leapt out of.
    if (inWater && !wasWater) sfx('splash');

    // A hook that has bitten drags the survivor towards its anchor, through
    // gravity and through their own walking, until it is spent.
    if (this.grapple && this.grapple.phase === 'pull') {
      const gx = this.grapple.ax - (p.x + p.w / 2);
      const gy = this.grapple.ay - (p.y + p.h / 2);
      const gd = Math.sqrt(gx * gx + gy * gy);
      // Let go when the hook is reached, or when the rope has been straining
      // against something for too long.
      if (gd < 16 || this.grapple.pullTime > 2.2) {
        this.grapple = null;
        p.vx = 0;
        p.vy = 0;
      } else {
        const pull = 560;
        p.vx = (gx / gd) * pull;
        p.vy = (gy / gd) * pull;
        p.face = gx >= 0 ? 1 : -1;
        p.x += p.vx * dt;
        this.resolveX();
        p.y += p.vy * dt;
        this.resolveY();
        p.onGround = this.groundCheck();
        if (p.onGround) p.fallFrom = p.y;
        return;
      }
    }

    // What is on the survivor's back is used by holding the jump in the air:
    // it carries them there for as long as its flight lasts.
    const wings = this.wingsOn();
    const canFly = !!wings && inp.jumpHeld && !p.onGround && !inWater;
    p.flying = canFly && this.flight > 0;

    const dir = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
    // Wings carry them faster than their feet ever do.
    const topSpeed = inWater ? WALK * 0.62 : p.flying ? WALK * 1.5 : WALK;
    if (dir !== 0) {
      p.vx += dir * 900 * dt;
      p.vx = Phaser.Math.Clamp(p.vx, -topSpeed, topSpeed);
      p.face = dir;
      // A cursor pointed straight ahead stays ahead of them, so walking the
      // other way carries it round; one pointed up or on the slant stays put.
      if (this.keyAim && this.keyAim.y === 0) this.keyAim.x = dir;
    } else {
      const drag = (p.onGround ? 1500 : 700) * dt;
      if (p.vx > 0) p.vx = Math.max(0, p.vx - drag);
      else p.vx = Math.min(0, p.vx + drag);
    }

    if (inWater) {
      p.vy += 240 * dt;
      if (p.vy > 130) p.vy = 130;
      const atSurface = this.atWaterSurface();
      if (!atSurface) this.leapDone = false;
      if (inp.jumpHeld) {
        // At the surface a held jump turns into a leap, so a low bank is a way
        // out of the sea and a cliff is still a cliff.
        if (atSurface && !this.leapDone) {
          this.leapDone = true;
          p.vy = -WATER_LEAP;
          sfx('splash');
          haptic('tick');
        } else if (p.vy > -120) {
          p.vy = -120;
        }
      }
    } else {
      this.leapDone = false;
      if (p.flying) {
        // The pair beats against the fall and lifts, and spends its flight.
        p.vy -= wings.lift * dt;
        if (p.vy < -wings.rise) p.vy = -wings.rise;
        this.flight = Math.max(0, this.flight - wings.drain * dt);
        if (this.flight <= 0) this.toast('The wings are spent. Land to fill them');
        // Nothing under wings is a fall to be broken by.
        p.fallFrom = p.y;
        // What the wings leave behind them, which is how flight reads at speed.
        this.trailTimer -= dt;
        if (this.trailTimer <= 0) {
          this.trailTimer = 0.045;
          this.trail.push({
            x: p.x + p.w / 2 - p.face * 3,
            y: p.y + p.h / 2,
            life: 0.45,
            max: 0.45,
            color: wings.trail
          });
        }
      } else {
        // A spent pair still holds the air: the Seraph's spread glides out of
        // a fall and the Warden's drop with it.
        const gliding = canFly && wings.glide < 1;
        p.vy += GRAVITY * (gliding ? wings.glide : 1) * dt;
        if (p.vy > MAX_FALL) p.vy = MAX_FALL;
      }
      if (inp.jumpPressed && p.onGround) {
        p.vy = -JUMP;
        p.onGround = false;
        sfx('jump');
      }
      if (!inp.jumpHeld && p.vy < -140) p.vy = -140;
    }

    p.x += p.vx * dt;
    this.resolveX();

    const wasGround = p.onGround;
    p.y += p.vy * dt;
    this.resolveY();

    const grounded = this.groundCheck();
    if (grounded && p.vy >= 0) p.vy = 0;
    p.onGround = grounded;
    // The feet on something is what fills a pair of wings again.
    if (grounded) {
      p.flying = false;
      this.flight = Math.min(1, this.flight + dt * 0.9);
    }

    if (grounded && !wasGround && !inWater) {
      sfx('land');
      const drop = p.y - p.fallFrom;
      if (drop > 3 * TILE) {
        const damage = Math.floor((drop / TILE - 3) * 6);
        // Wings catch whatever is left of a fall, so a landing under them is a
        // landing and not a drop.
        if (damage > 0 && !this.wingsOn()) this.hurt(damage, 'the fall');
      }
    }
    if (grounded) p.fallFrom = p.y;

    p.x = Phaser.Math.Clamp(p.x, 1, this.world.width * TILE - p.w - 1);
    // Nothing flies out of the top of the world: the sky over the island is the
    // roof of it.
    if (p.y < 0) {
      p.y = 0;
      if (p.vy < 0) p.vy = 0;
    }
    if (p.y > this.world.height * TILE) {
      p.y = 0;
      this.hurt(20, 'the dark');
    }

    // Air. The sea is patient and the lungs are not.
    if (p.inWater) {
      p.o2 = Math.max(0, p.o2 - dt * 8);
      if (p.o2 <= 0) {
        this.drownTimer += dt;
        if (this.drownTimer >= 0.9) {
          this.drownTimer = 0;
          this.hurt(26, 'the deep water', true);
        }
      }
    } else {
      p.o2 = Math.min(p.maxO2, p.o2 + dt * 45);
      this.drownTimer = 0.9;
    }
  }

  // ------------------------------------------------------------ playing ---

  use() {
    const item = this.held();
    const t = this.aimTile();
    const here = this.tileAt(t.x, t.y);
    // A door and a bedroll answer the hand whatever it is holding.
    if (here === T.DOOR || here === T.DOOR_OPEN) {
      this.toggleDoor(t.x, t.y, here);
      return;
    }
    if (here === T.BEDROLL && this.onBedroll(t.x, t.y)) {
      this.rest(t.x, t.y);
      return;
    }
    // A chest answers the hand whatever it is holding.
    if (here === T.CHEST) {
      this.openChest(t.x, t.y);
      return;
    }
    // What the hand is pointed at decides whether food is eaten or cooked: a
    // fire takes it and gives it back changed, and anywhere else it is a meal.
    if (item.kind === 'food') {
      if (here === T.CAMPFIRE || here === T.POT) this.cook(t.x, t.y, here, item);
      else this.eat(item);
      return;
    }
    if (item.kind === 'block') this.place(t.x, t.y, item.id);
    else if (item.kind === 'tool') this.mine(t.x, t.y, item);
    else if (item.kind === 'weapon') this.attack(item);
  }

  // Eating: whatever the food gives, taken out of the number carried.
  eat(item) {
    const p = this.p;
    const have = this.mats[item.id] || 0;
    if (have <= 0) return;
    // A button held down is one meal, not the whole pack.
    if (this.attackCool > 0) return;
    if (p.hunger >= p.maxHunger - 0.5) {
      if (this.ammoTimer <= 0) {
        this.toast('You are not hungry');
        this.ammoTimer = 1.2;
      }
      return;
    }
    this.mats[item.id] = have - 1;
    p.hunger = Math.min(p.maxHunger, p.hunger + (item.hunger || 0));
    this.attackCool = 0.45;
    this.swing = this.swingDur * 0.6;
    sfx('eat');
    haptic('tick');
    this.toast('Ate ' + item.name.toLowerCase() + ', +' + (item.hunger || 0) + ' hunger');
    this.matsChanged();
    this.refreshHud();
  }

  // A fire cooks, and a pot set beside a fire makes a stew of whatever it is
  // given. What goes on comes out of the pack, one for one.
  cook(tx, ty, station, item) {
    if ((this.mats[item.id] || 0) <= 0) return;
    // One piece of food goes on the fire for each press of the button.
    if (this.attackCool > 0) return;
    if (!item.cook) {
      // There is nothing more done to a meal: it is eaten where it stands.
      this.eat(item);
      return;
    }
    if (station === T.POT && !this.fireNear(tx, ty)) {
      if (this.ammoTimer <= 0) {
        this.toast('The pot needs a fire beside it');
        this.ammoTimer = 1.2;
      }
      return;
    }
    const out = station === T.POT ? 'stew' : item.cook;
    this.mats[item.id] -= 1;
    this.mats[out] = (this.mats[out] || 0) + 1;
    this.attackCool = 0.5;
    this.effects.push({
      type: 'flash',
      x: tx * TILE + TILE / 2,
      y: ty * TILE + TILE / 2,
      life: 0.28,
      max: 0.28,
      color: 0xffb05a
    });
    this.swing = this.swingDur;
    sfx('cook');
    haptic('craft');
    this.toast('Cooked ' + item.name.toLowerCase() + ' into ' + ITEMS[out].name.toLowerCase() +
      (station === T.POT ? ' in the pot' : ' on the fire'));
    this.matsChanged();
    this.refreshHud();
  }

  // A fire within a step of a point, which is the one thing a pot is worth
  // anything standing beside.
  fireNear(tx, ty) {
    for (let y = ty - 2; y <= ty + 1; y += 1) {
      for (let x = tx - 2; x <= tx + 2; x += 1) {
        if (this.tileAt(x, y) === T.CAMPFIRE) return true;
      }
    }
    return false;
  }

  // --------------------------------------------------------------- chests --

  // A chest put down in the world, taking back whatever the last chest that
  // was picked up had inside it.
  addChest(tx, ty) {
    const loose = this.chestLoose.pop();
    this.chests.push({ tx: tx, ty: ty, items: loose && loose.items ? loose.items : [] });
  }

  chestAt(tx, ty) {
    for (let i = 0; i < this.chests.length; i += 1) {
      if (this.chests[i].tx === tx && this.chests[i].ty === ty) return this.chests[i];
    }
    return null;
  }

  // A chest broken comes up whole, its stacks still in it, and they stay there
  // until it is put down again.
  pickUpChest(tx, ty) {
    for (let i = 0; i < this.chests.length; i += 1) {
      const c = this.chests[i];
      if (c.tx !== tx || c.ty !== ty) continue;
      this.chests.splice(i, 1);
      if (this.chestOpen && this.chestOpen.tx === tx && this.chestOpen.ty === ty) {
        this.closeChest();
      }
      if (c.items.length === 0) return;
      this.chestLoose.push({ items: c.items });
      const n = c.items.length;
      this.toast('Chest picked up with ' + n + (n > 1 ? ' stacks' : ' stack') + ' inside');
      return;
    }
  }

  openChest(tx, ty) {
    if (!this.started || this.dead || this.resting) return;
    const record = this.chestAt(tx, ty);
    if (!record) return;
    this.paused = true;
    this.releaseControls();
    this.chestOpen = { tx: tx, ty: ty };
    this.renderChest();
    this.el.chest.classList.remove('hidden');
    sfx('chest');
    haptic('tick');
  }

  closeChest() {
    this.el.chest.classList.add('hidden');
    this.chestOpen = null;
    this.paused = false;
    sfx('click');
    this.refreshHud();
  }

  // What is in the chest, and what is in the pack, as two shelves of taps: one
  // puts a stack of something in, and one takes it back out.
  renderChest() {
    const body = this.el.chestBody;
    const record = this.chestOpen ? this.chestAt(this.chestOpen.tx, this.chestOpen.ty) : null;
    if (!record) {
      this.closeChest();
      return;
    }
    let inside = '';
    for (let i = 0; i < CHEST_SLOTS; i += 1) {
      const slot = record.items[i];
      inside += '<button class="chestslot' + (slot ? '' : ' empty') + '" data-take="' + i + '">' +
        '<i></i><span>' + (slot ? slot.n : '') + '</span></button>';
    }
    let pack = '';
    for (let i = 0; i < PACK_KEYS.length; i += 1) {
      const id = PACK_KEYS[i];
      const have = this.mats[id] || 0;
      if (have <= 0) continue;
      pack += '<button class="chestslot" data-put="' + id + '"><i></i><span>' + have + '</span></button>';
    }
    if (pack === '') pack = '<p class="hint">The pack is empty.</p>';
    body.innerHTML =
      '<div class="chesthead">In the chest <em>' + record.items.length + ' / ' + CHEST_SLOTS + '</em></div>' +
      '<div class="chestgrid">' + inside + '</div>' +
      '<div class="chesthead">In the pack</div>' +
      '<div class="chestgrid">' + pack + '</div>';

    const takes = body.querySelectorAll('button[data-take]');
    for (let i = 0; i < takes.length; i += 1) {
      const b = takes[i];
      const index = Number(b.getAttribute('data-take'));
      const slot = record.items[index];
      if (!slot) continue;
      const box = b.querySelector('i');
      if (box) box.appendChild(itemIcon(slot.id, 1));
      b.addEventListener('click', () => this.chestTake(record, index));
    }
    const puts = body.querySelectorAll('button[data-put]');
    for (let i = 0; i < puts.length; i += 1) {
      const b = puts[i];
      const id = b.getAttribute('data-put');
      const box = b.querySelector('i');
      if (box) box.appendChild(itemIcon(id, 1));
      b.addEventListener('click', () => this.chestPut(record, id));
    }
  }

  // One stack out of the pack goes into the chest: onto the stack of that kind
  // already in it, and into a free slot when there is one.
  chestPut(record, id) {
    const have = this.mats[id] || 0;
    if (have <= 0) return;
    const want = Math.min(have, CHEST_STACK);
    let left = want;
    for (let i = 0; i < record.items.length; i += 1) {
      const slot = record.items[i];
      if (slot.id !== id) continue;
      const room = CHEST_STACK - slot.n;
      if (room <= 0) continue;
      const take = Math.min(room, left);
      slot.n += take;
      left -= take;
      if (left <= 0) break;
    }
    if (left > 0 && record.items.length < CHEST_SLOTS) {
      record.items.push({ id: id, n: left });
      left = 0;
    }
    const moved = want - left;
    if (moved <= 0) {
      this.toast('The chest is full');
      haptic('impact');
      return;
    }
    this.mats[id] = have - moved;
    sfx('click');
    haptic('tick');
    this.matsChanged();
    this.refreshHud();
    this.renderChest();
  }

  // A stack comes back out of the chest, whole, into the pack.
  chestTake(record, index) {
    const slot = record.items[index];
    if (!slot) return;
    this.mats[slot.id] = (this.mats[slot.id] || 0) + slot.n;
    record.items.splice(index, 1);
    sfx('click');
    haptic('tick');
    this.matsChanged();
    this.refreshHud();
    this.renderChest();
  }

  // -------------------------------------------------------------- weapons --

  attack(item) {
    if (this.attackCool > 0 || this.resting || this.dead) return;
    const p = this.p;
    const cx = p.x + p.w / 2;
    const cy = p.y + p.h / 2;
    // The cursor is the one aim there is: a tap, a click or the direction keys
    // have already put it somewhere on the eight-way compass.
    let dx = this.aim.wx - cx;
    let dy = this.aim.wy - cy;
    const d = Math.sqrt(dx * dx + dy * dy) || 1;
    dx /= d;
    dy /= d;
    // A blow straight up or straight down turns no one around.
    if (Math.abs(dx) > 0.02) p.face = dx > 0 ? 1 : -1;

    if (item.blade) this.swingSword(item, cx, cy, dx, dy);
    else if (item.weapon === 'bow') this.shootBow(item, cx, cy, dx, dy);
    else if (item.weapon === 'shuriken') this.throwStar(item, cx, cy, dx, dy);
    else if (item.weapon === 'laser') this.fireLaser(item, cx, cy, dx, dy);
    else if (item.weapon === 'grapple') this.fireHook(item, cx, cy, dx, dy);
  }

  swingSword(item, cx, cy, dx, dy) {
    const reach = item.reach * TILE;
    const tipX = cx + dx * reach;
    const tipY = cy + dy * reach;
    this.swing = this.swingDur;
    this.effects.push({
      type: 'slash',
      x: cx,
      y: cy,
      a: Math.atan2(dy, dx),
      r: reach,
      life: 0.18,
      max: 0.18,
      color: item.color || TIER_COLOR[item.tier] || 0xffffff
    });
    if (this.solidTile(Math.floor(tipX / TILE), Math.floor(tipY / TILE))) {
      this.strikeAt(tipX, tipY, item.dmg, 0xfff2c4, false);
    }
    // A blade lands on what it points at, living or not.
    const struck = this.mobAt(tipX, tipY, TILE * 0.6);
    if (struck) this.hitMob(struck, item.dmg, cx);
    this.attackCool = item.cool;
    sfx('swing');
    haptic('blade');
  }

  shootBow(item, cx, cy, dx, dy) {
    if ((this.mats.arrow || 0) <= 0) {
      if (this.ammoTimer <= 0) {
        this.toast('No arrows left');
        this.ammoTimer = 1.2;
      }
      this.attackCool = 0.4;
      return;
    }
    this.mats.arrow -= 1;
    this.matsChanged();
    const speed = 540;
    this.shots.push({
      kind: 'arrow',
      x: cx + dx * 9,
      y: cy + dy * 9,
      vx: dx * speed,
      vy: dy * speed,
      dmg: item.dmg,
      rot: Math.atan2(dy, dx),
      life: 3
    });
    this.swing = this.swingDur * 0.7;
    this.attackCool = item.cool;
    sfx('bow');
    haptic('bowshot');
  }

  throwStar(item, cx, cy, dx, dy) {
    if ((this.mats.shuriken || 0) <= 0) {
      if (this.ammoTimer <= 0) {
        this.toast('No shuriken left');
        this.ammoTimer = 1.2;
      }
      this.attackCool = 0.35;
      return;
    }
    this.mats.shuriken -= 1;
    this.matsChanged();
    const speed = 660;
    this.shots.push({
      kind: 'star',
      x: cx + dx * 8,
      y: cy + dy * 8,
      vx: dx * speed,
      vy: dy * speed,
      dmg: item.dmg,
      rot: 0,
      life: 1.6
    });
    this.swing = this.swingDur * 0.6;
    this.attackCool = item.cool;
    sfx('throw');
    haptic('blade');
  }

  fireLaser(item, cx, cy, dx, dy) {
    const end = this.rayHitTarget(cx, cy, dx, dy, item.reach * TILE);
    this.beams.push({
      x0: cx + dx * 6,
      y0: cy + dy * 6,
      x1: end.x,
      y1: end.y,
      life: 0.11,
      max: 0.11
    });
    if (end.mob) this.hitMob(end.mob, item.dmg, cx);
    else if (end.hit) this.strikeAt(end.x, end.y, item.dmg, 0xff9ad4, true);
    this.swing = this.swingDur * 0.4;
    this.attackCool = item.cool;
    sfx('laser');
    haptic('zap');
  }

  fireHook(item, cx, cy, dx, dy) {
    if (this.grapple) {
      this.grapple = null;
      this.attackCool = 0.25;
      this.toast('Let go of the hook');
      return;
    }
    const end = this.rayToWall(cx, cy, dx, dy, item.reach * TILE);
    if (!end.hit) {
      this.toast('Nothing to hook');
      this.attackCool = 0.3;
      return;
    }
    this.grapple = { x: cx, y: cy, ax: end.x, ay: end.y, phase: 'fly', pullTime: 0 };
    this.attackCool = item.cool;
    sfx('hook');
    haptic('hook');
  }

  // Walks a line out from the hand and stops at the first solid tile.
  rayToWall(x, y, dx, dy, maxPx) {
    const step = 3;
    const steps = Math.ceil(maxPx / step);
    for (let i = 1; i <= steps; i += 1) {
      const px2 = x + dx * step * i;
      const py2 = y + dy * step * i;
      if (this.solidAtPx(px2, py2)) return { x: px2, y: py2, hit: true };
    }
    return { x: x + dx * maxPx, y: y + dy * maxPx, hit: false };
  }

  // The same walk, but the first living thing on the way stops it as surely as
  // a wall does.
  rayHitTarget(x, y, dx, dy, maxPx) {
    const step = 4;
    const steps = Math.ceil(maxPx / step);
    for (let i = 1; i <= steps; i += 1) {
      const px = x + dx * step * i;
      const py = y + dy * step * i;
      const m = this.mobAt(px, py, TILE * 0.45);
      if (m) return { x: px, y: py, hit: true, mob: m };
      if (this.solidAtPx(px, py)) return { x: px, y: py, hit: true, mob: null };
    }
    return { x: x + dx * maxPx, y: y + dy * maxPx, hit: false, mob: null };
  }

  strikeAt(wx, wy, dmg, color, light) {
    if (dmg > 0) {
      this.effects.push({
        type: 'num',
        text: String(Math.round(dmg)),
        x: wx,
        y: wy - 8,
        life: 0.8,
        max: 0.8,
        color: 0xfff3c4
      });
    }
    this.effects.push({ type: 'flash', x: wx, y: wy, life: 0.22, max: 0.22, color: color || 0xffffff });
    sfx(light ? 'tick' : 'hit');
    haptic(light ? 'tick' : 'hit');
  }

  updateShots(dt) {
    for (let i = this.shots.length - 1; i >= 0; i -= 1) {
      const s = this.shots[i];
      s.life -= dt;
      if (s.kind === 'arrow' || s.kind === 'shard') {
        s.vy += 460 * dt;
        s.rot = Math.atan2(s.vy, s.vx);
      } else {
        s.rot += 24 * dt;
      }
      const travel = (Math.abs(s.vx) + Math.abs(s.vy)) * dt;
      const steps = Math.max(1, Math.ceil(travel / 6));
      let hit = false;
      for (let k = 0; k < steps; k += 1) {
        s.x += (s.vx * dt) / steps;
        s.y += (s.vy * dt) / steps;
        if (this.solidAtPx(s.x, s.y)) {
          hit = true;
          break;
        }
      }
      if (hit) {
        if (!s.hostile) {
          this.strikeAt(s.x, s.y, s.dmg, s.kind === 'arrow' ? 0xfff0b8 : 0xcfe6ff, false);
        }
        this.shots.splice(i, 1);
        continue;
      }
      if (s.hostile) {
        // An arrow out of the dark goes for the survivor and nothing else.
        if (this.boxesTouch({ x: s.x - 2, y: s.y - 2, w: 4, h: 4 }, this.p)) {
          this.effects.push({ type: 'flash', x: s.x, y: s.y, life: 0.22, max: 0.22, color: 0xff9a7a });
          this.hurt(s.dmg, 'an arrow');
          this.shots.splice(i, 1);
          continue;
        }
      } else {
        const m = this.mobAt(s.x, s.y, 5);
        if (m) {
          this.hitMob(m, s.dmg, s.x);
          this.shots.splice(i, 1);
          continue;
        }
      }
      if (s.life <= 0) this.shots.splice(i, 1);
    }
  }

  updateGrapple(dt) {
    const gr = this.grapple;
    if (!gr) return;
    if (gr.phase === 'pull') {
      gr.pullTime += dt;
      return;
    }
    const dx = gr.ax - gr.x;
    const dy = gr.ay - gr.y;
    const d = Math.sqrt(dx * dx + dy * dy);
    const step = 900 * dt;
    if (d <= step || d < 4) {
      gr.x = gr.ax;
      gr.y = gr.ay;
      gr.phase = 'pull';
      sfx('bite');
      haptic('tick');
    } else {
      gr.x += (dx / d) * step;
      gr.y += (dy / d) * step;
    }
  }

  updateEffects(dt) {
    for (let i = this.trail.length - 1; i >= 0; i -= 1) {
      this.trail[i].life -= dt;
      if (this.trail[i].life <= 0) this.trail.splice(i, 1);
    }
    for (let i = this.effects.length - 1; i >= 0; i -= 1) {
      const e = this.effects[i];
      e.life -= dt;
      if (e.type === 'num') e.y -= 22 * dt;
      if (e.life <= 0) this.effects.splice(i, 1);
    }
    for (let i = this.beams.length - 1; i >= 0; i -= 1) {
      this.beams[i].life -= dt;
      if (this.beams[i].life <= 0) this.beams.splice(i, 1);
    }
  }

  // A door answers the hand as well as the walk: a tap holds it open from
  // wherever it is reached, and walking into it is the other way through.
  toggleDoor(tx, ty, id) {
    if (this.doorCool > 0) return;
    // Never shut on the body in it: a doorway a survivor is standing in is the
    // one place a door cannot close.
    if (id === T.DOOR_OPEN && this.inDoorway(tx, ty)) return;
    this.doorCool = 0.3;
    this.setDoor(tx, ty, id === T.DOOR ? T.DOOR_OPEN : T.DOOR);
    haptic('tick');
  }

  // The doors the survivor has walked through, each standing open until they
  // are out of the doorway and its moment has passed. A door they tapped open
  // and never walked through is left as they left it.
  updateDoors(dt) {
    const held = this.doorHeld;
    for (let i = held.length - 1; i >= 0; i -= 1) {
      const d = held[i];
      // A door broken away is no doorway at all.
      if (this.tileAt(d.x, d.y) !== T.DOOR_OPEN) {
        held.splice(i, 1);
        continue;
      }
      // A leaf never comes down on the one walking through it, however long
      // they stand in the doorway.
      if (this.inDoorway(d.x, d.y)) {
        d.t = DOOR_SHUT;
        continue;
      }
      d.t -= dt;
      if (d.t > 0) continue;
      held.splice(i, 1);
      this.setDoor(d.x, d.y, T.DOOR);
    }
  }

  // True while the survivor's body is in the doorway of a tile.
  inDoorway(tx, ty) {
    const p = this.p;
    const bx = tx * TILE;
    const by = ty * TILE;
    return p.x < bx + TILE && p.x + p.w > bx && p.y < by + TILE && p.y + p.h > by;
  }

  // A door the survivor has started to walk through, put on the clock that
  // shuts it again behind them.
  holdDoor(tx, ty) {
    const held = this.doorHeld;
    for (let i = 0; i < held.length; i += 1) {
      if (held[i].x === tx && held[i].y === ty) {
        held[i].t = DOOR_SHUT;
        return;
      }
    }
    held.push({ x: tx, y: ty, t: DOOR_SHUT });
  }

  // The leaf itself in the world, and the sound of it on its hinges.
  setDoor(tx, ty, id) {
    this.setTile(tx, ty, id);
    sfx('door');
  }

  onBedroll(tx, ty) {
    const p = this.p;
    const fx = Math.floor((p.x + p.w / 2) / TILE);
    const fy = Math.floor((p.y + p.h - 2) / TILE);
    return fx === tx && fy === ty;
  }

  rest(tx, ty) {
    if (this.resting || this.dead) return;
    this.resting = true;
    // A finger still on the walk while the world fades is let go, so waking
    // does not set the survivor walking by themselves.
    this.releaseControls();
    this.spawnPoint = { x: tx, y: ty };
    const cam = this.cameras.main;
    cam.fadeOut(280, 0, 0, 0);
    this.time.delayedCall(300, () => {
      this.p.hp = this.p.maxHp;
      this.refreshHud();
    });
    this.time.delayedCall(380, () => { cam.fadeIn(360, 0, 0, 0); });
    this.time.delayedCall(780, () => {
      this.resting = false;
      this.toast('You wake on the bedroll, mended');
    });
    sfx('rest');
    haptic('rest');
  }

  mine(tx, ty, item) {
    const id = this.tileAt(tx, ty);
    if (id === T.AIR) {
      this.mining.p = 0;
      return;
    }
    const def = TILE_DEFS[id];
    if (def.hard <= 0) {
      this.mining.p = 0;
      return;
    }
    if (def.tool && def.tool !== item.tool) {
      this.mining.p = 0;
      const need = def.tool === 'pick' ? 'pickaxe' : def.tool === 'spade' ? 'spade' : 'axe';
      this.toast('You need a ' + need + ' for ' + def.name.toLowerCase());
      return;
    }
    if ((def.tier || 1) > (item.tier || 1)) {
      this.mining.p = 0;
      const need = def.tool === 'pick' ? 'pickaxe' : 'axe';
      this.toast('A stronger ' + need + ' would break this');
      return;
    }
    if (this.mining.tx !== tx || this.mining.ty !== ty) {
      this.mining.tx = tx;
      this.mining.ty = ty;
      this.mining.p = 0;
    }
    this.mining.p += (this.dt * item.power) / def.hard;

    // A tool is heard as well as seen, but once for each bite of it and not
    // for each frame of the hold.
    this.mineSound -= this.dt;
    if (this.mineSound <= 0) {
      this.mineSound = 0.2;
      sfx(def.tool === 'axe' ? 'chop' : def.tool === 'spade' ? 'dig' : 'stone');
    }
    if (this.mining.p >= 1) {
      this.mining.p = 0;
      this.mining.tx = -1;
      this.breakTile(tx, ty, def);
    }
  }

  breakTile(tx, ty, def) {
    const width = this.world.width;
    const idx = ty * width + tx;
    const id = this.world.tiles[idx];
    if (id === T.BEDROCK || id === T.AIR) return;
    this.setTile(tx, ty, T.AIR);
    if (id === T.TORCH || id === T.CAMPFIRE) this.dropTorch(tx, ty);
    // A picked bush grows back after a while, so the green places keep
    // feeding whoever stays long enough to come back for them.
    if (id === T.BUSH) this.bushRegrow.push({ x: tx, y: ty, at: this.clock + 80 });
    // A seed dug back up is no longer growing where it was.
    if (id === T.SAPLING) this.dropSapling(tx, ty);
    // A chest comes up whole, with everything that was inside it.
    if (id === T.CHEST) this.pickUpChest(tx, ty);
    if (def.drop) {
      const n = def.dropCount || 1;
      this.mats[def.drop] = (this.mats[def.drop] || 0) + n;
      if (def.drop === 'berry') this.toast('Picked ' + n + ' berries');
    }
    // Cutting a trunk brings the whole tree down, canopy and all.
    if (id === T.WOOD) this.fellTree(tx, ty);
    sfx('break');
    this.swing = this.swingDur;
    this.matsChanged();
  }

  addTorch(tx, ty) {
    this.torches.push({ tx: tx, ty: ty });
  }

  dropTorch(tx, ty) {
    for (let i = 0; i < this.torches.length; i += 1) {
      if (this.torches[i].tx === tx && this.torches[i].ty === ty) {
        this.torches.splice(i, 1);
        return;
      }
    }
  }

  fellTree(tx, ty) {
    const width = this.world.width;
    const tiles = this.world.tiles;
    let y = ty - 1;
    let top = ty;
    while (y > 0 && tiles[y * width + tx] === T.WOOD) {
      this.setTile(tx, y, T.AIR);
      this.mats.wood = (this.mats.wood || 0) + 1;
      top = y;
      y -= 1;
    }
    // An apple tree is told by its canopy: the apples come down with it, and
    // one of them keeps a seed to grow another one somewhere else.
    let apples = 0;
    for (let yy = top - 3; yy <= top + 1; yy += 1) {
      if (yy < 1) continue;
      for (let xx = tx - 3; xx <= tx + 3; xx += 1) {
        if (xx < 0 || xx >= width) continue;
        const id = tiles[yy * width + xx];
        if (id === T.LEAVES) this.setTile(xx, yy, T.AIR);
        else if (id === T.APPLE) {
          this.setTile(xx, yy, T.AIR);
          apples += 1;
        }
      }
    }
    if (apples > 0) {
      const n = Math.max(1, Math.round(apples / 7));
      this.mats.apple = (this.mats.apple || 0) + n;
      this.mats.appleseed = (this.mats.appleseed || 0) + 1;
      this.toast('An apple tree comes down: ' + n + (n > 1 ? ' apples' : ' apple') +
        ' and a seed to plant');
    }
    sfx('tree');
  }

  place(tx, ty, id) {
    const item = ITEMS[id];
    if (this.tileAt(tx, ty) !== T.AIR) return;
    const have = this.mats[id] || 0;
    if (have <= 0) {
      this.toast('No ' + item.name.toLowerCase() + ' left');
      return;
    }
    const bx = tx * TILE;
    const by = ty * TILE;
    const p = this.p;
    if (p.x < bx + TILE && p.x + p.w > bx && p.y < by + TILE && p.y + p.h > by) {
      this.toast('You are standing there');
      return;
    }
    this.setTile(tx, ty, item.tile);
    if (item.tile === T.TORCH || item.tile === T.CAMPFIRE) this.addTorch(tx, ty);
    // A seed put down is a young tree with its own clock on it.
    if (item.tile === T.SAPLING) this.saplings.push({ x: tx, y: ty, at: this.clock + 90 });
    // A chest keeps its ten stacks wherever it is put down, so a chest that
    // has been picked up is the same chest when it lands again.
    if (item.tile === T.CHEST) this.addChest(tx, ty);
    this.mats[id] = have - 1;
    sfx('place');
    this.swing = this.swingDur;
    this.matsChanged();
  }

  // --------------------------------------------------------------- crafting --

  toggleCraft() {
    if (!this.started || this.dead) return;
    if (!this.el.chest.classList.contains('hidden')) {
      this.closeChest();
      return;
    }
    if (!this.el.gear.classList.contains('hidden')) {
      this.closeGear();
      return;
    }
    if (this.el.craft.classList.contains('hidden')) this.openCraft();
    else this.closeCraft();
  }

  openCraft() {
    if (!this.started || this.dead || this.resting) return;
    this.paused = true;
    this.releaseControls();
    this.renderCraft();
    this.el.craft.classList.remove('hidden');
    sfx('click');
  }

  closeCraft() {
    sfx('click');
    this.el.craft.classList.add('hidden');
    this.paused = false;
  }

  nearTable() {
    const p = this.p;
    const cx = Math.floor((p.x + p.w / 2) / TILE);
    const cy = Math.floor((p.y + p.h / 2) / TILE);
    for (let y = cy - 3; y <= cy + 3; y += 1) {
      for (let x = cx - 4; x <= cx + 4; x += 1) {
        if (this.tileAt(x, y) === T.TABLE) return true;
      }
    }
    return false;
  }

  recipesIn(cat) {
    const out = [];
    for (let i = 0; i < RECIPES.length; i += 1) {
      if (RECIPES[i].cat === cat) out.push(RECIPES[i]);
    }
    return out;
  }

  // The book learns what the island can make: a thing is written into it for
  // good the first time the survivor has held everything it takes, and after
  // that it is there to read, even with the pack empty again.
  updateKnown() {
    for (let i = 0; i < RECIPES.length; i += 1) {
      const r = RECIPES[i];
      if (this.known[r.id]) continue;
      const keys = Object.keys(r.cost);
      let all = true;
      for (let k = 0; k < keys.length; k += 1) {
        if ((this.mats[keys[k]] || 0) < r.cost[keys[k]]) {
          all = false;
          break;
        }
      }
      if (all) this.known[r.id] = true;
    }
  }

  // How much of a shelf the book has learned, which is what decides whether
  // the shelf is worth a tab of its own.
  knownCount(cat) {
    const list = this.recipesIn(cat);
    let n = 0;
    for (let i = 0; i < list.length; i += 1) {
      if (this.known[list[i].id]) n += 1;
    }
    return n;
  }

  // A thing is worth making once. Past that it is the next tier that counts.
  alreadyMade(recipe) {
    const gives = recipe.gives;
    if (!gives) return false;
    if (gives.type === 'tool') return (this.tools[gives.slot] || 0) >= gives.tier;
    if (gives.type === 'weapon') return (this.weapons[gives.id] || 0) >= (gives.tier || 1);
    if (gives.type === 'armour') return this.armour[gives.slot].own.indexOf(gives.tier) >= 0;
    return false;
  }

  needLine(recipe) {
    const keys = Object.keys(recipe.cost);
    let html = '';
    for (let i = 0; i < keys.length; i += 1) {
      const key = keys[i];
      const have = this.mats[key] || 0;
      const need = recipe.cost[key];
      const name = ITEMS[key] ? ITEMS[key].name.toLowerCase() : key;
      html += '<span class="need ' + (have >= need ? 'has' : 'lacks') + '">' +
        have + '/' + need + ' ' + name + '</span>';
    }
    return html;
  }

  renderPack() {
    const keys = PACK_KEYS;
    this.el.craftPack.innerHTML = '';
    for (let i = 0; i < keys.length; i += 1) {
      const key = keys[i];
      const have = this.mats[key] || 0;
      const box = document.createElement('div');
      box.className = 'pk' + (have > 0 ? '' : ' none');
      box.appendChild(itemIcon(key, 1));
      const n = document.createElement('span');
      n.textContent = String(have);
      box.appendChild(n);
      this.el.craftPack.appendChild(box);
    }
  }

  renderCraft() {
    // The book opens on a shelf that has something written on it. Nothing
    // learned is ever forgotten, so this only matters the first time it opens,
    // when the shelves are still empty and there is nothing to show but how to
    // fill them.
    if (this.cat !== 'bench' && this.knownCount(this.cat) === 0) {
      for (let i = 0; i < CATEGORIES.length; i += 1) {
        if (this.knownCount(CATEGORIES[i].id) > 0) {
          this.cat = CATEGORIES[i].id;
          break;
        }
      }
    }
    let tabs = '';
    for (let i = 0; i < CATEGORIES.length; i += 1) {
      const c = CATEGORIES[i];
      // The bench has nothing to make, so it never runs out and always shows.
      // Every other shelf is in the book once there is something on it.
      if (c.id !== 'bench' && this.knownCount(c.id) === 0) continue;
      tabs += '<button class="tab' + (this.cat === c.id ? ' on' : '') + '" data-cat="' + c.id + '">' +
        c.name + '</button>';
    }
    this.el.craftTabs.innerHTML = tabs;
    const tabBtns = this.el.craftTabs.querySelectorAll('button[data-cat]');
    for (let i = 0; i < tabBtns.length; i += 1) {
      tabBtns[i].addEventListener('click', () => {
        this.cat = tabBtns[i].getAttribute('data-cat');
        this.renderCraft();
      });
    }

    this.renderPack();

    if (this.cat === 'bench') {
      this.renderBench();
      return;
    }

    const near = this.nearTable();
    // Only what the book has learned is on the shelf: a recipe it has never
    // been shown the makings of is not one the survivor knows to want.
    const shelf = this.recipesIn(this.cat);
    const list = [];
    for (let i = 0; i < shelf.length; i += 1) {
      if (this.known[shelf[i].id]) list.push(shelf[i]);
    }
    if (list.length === 0) {
      this.el.craftList.innerHTML = '<p class="hint">Nothing on this shelf yet. Gather what ' +
        'the island has, and the book lists what that makes.</p>';
      return;
    }
    let html = '';
    for (let i = 0; i < list.length; i += 1) {
      const r = list[i];
      const keys = Object.keys(r.cost);
      let afford = true;
      for (let k = 0; k < keys.length; k += 1) {
        if ((this.mats[keys[k]] || 0) < r.cost[keys[k]]) afford = false;
      }
      const made = this.alreadyMade(r);
      const unlocked = !r.needTable || near;
      const ok = afford && unlocked && !made;
      let note = r.note;
      if (made) note = 'Made already. The next tier up is the one to want.';
      else if (!unlocked) note = 'Needs a crafting table standing nearby';
      html +=
        '<div class="recipe' + (ok ? ' ok' : '') + (this.pinned === r.id ? ' pinned' : '') + '">' +
        '<div class="ricon"></div>' +
        '<div class="rbody">' +
        '<div class="rname">' + r.name + '</div>' +
        '<div class="rcost">' + this.needLine(r) + '</div>' +
        '<div class="rnote">' + note + '</div>' +
        '</div>' +
        '<div class="racts">' +
        '<button class="rbtn" data-recipe="' + r.id + '"' + (ok ? '' : ' disabled') + '>' +
        (made ? 'Made' : 'Craft') + '</button>' +
        '<button class="rpin' + (this.pinned === r.id ? ' on' : '') + '" data-pin="' + r.id + '">' +
        (this.pinned === r.id ? 'Pinned' : 'Pin') + '</button>' +
        '</div>' +
        '</div>';
    }
    this.el.craftList.innerHTML = html;

    const rows = this.el.craftList.querySelectorAll('.recipe');
    for (let i = 0; i < rows.length; i += 1) {
      const row = rows[i];
      const btn = row.querySelector('button[data-recipe]');
      const pin = row.querySelector('button[data-pin]');
      if (!btn) continue;
      const id = btn.getAttribute('data-recipe');
      const recipe = recipeById(id);
      const box = row.querySelector('.ricon');
      if (recipe && box) box.appendChild(itemIcon(recipe.icon, recipe.iconTier || 1));
      if (!btn.disabled) btn.addEventListener('click', () => this.craft(id));
      if (pin) pin.addEventListener('click', () => this.setPinned(this.pinned === id ? null : id));
    }
  }

  setPinned(id) {
    this.pinned = id || null;
    this.pinSig = '';
    this.refreshPin();
    if (!this.el.craft.classList.contains('hidden')) this.renderCraft();
    if (this.pinned) this.toast('Pinned. Its materials stay on screen');
  }

  // The pinned recipe's checklist, kept at the corner of the screen while the
  // survivor goes looking for what it still needs.
  refreshPin() {
    const el = this.el.pin;
    if (!el) return;
    const recipe = this.pinned ? recipeById(this.pinned) : null;
    if (!recipe) {
      el.classList.add('hidden');
      this.pinSig = '';
      return;
    }
    const keys = Object.keys(recipe.cost);
    let sig = recipe.id;
    for (let i = 0; i < keys.length; i += 1) {
      sig += '|' + (this.mats[keys[i]] || 0) + '/' + recipe.cost[keys[i]];
    }
    if (sig === this.pinSig) return;
    this.pinSig = sig;
    el.classList.remove('hidden');
    this.el.pinName.textContent = recipe.name;
    this.el.pinNeed.innerHTML = this.needLine(recipe);
  }

  matsChanged() {
    this.updateKnown();
    this.rebuildHands();
    this.refreshPin();
  }

  craft(id) {
    const recipe = recipeById(id);
    if (!recipe) return;
    if (recipe.needTable && !this.nearTable()) {
      this.toast('Stand near a crafting table');
      return;
    }
    if (this.alreadyMade(recipe)) {
      this.toast('You already made that');
      return;
    }
    const keys = Object.keys(recipe.cost);
    for (let i = 0; i < keys.length; i += 1) {
      const key = keys[i];
      if ((this.mats[key] || 0) < recipe.cost[key]) {
        this.toast('Not enough ' + ITEMS[key].name.toLowerCase());
        return;
      }
    }
    for (let i = 0; i < keys.length; i += 1) {
      const key = keys[i];
      this.mats[key] -= recipe.cost[key];
    }
    const gives = recipe.gives;
    if (gives.type === 'tool') {
      this.tools[gives.slot] = Math.max(this.tools[gives.slot] || 0, gives.tier);
      this.rebuildHands();
      const at = this.hand.indexOf(gives.slot);
      if (at >= 0) this.slot = at;
      if (this.pinned === recipe.id) this.pinned = null;
      this.toast('Made a ' + recipe.name.toLowerCase());
    } else if (gives.type === 'weapon') {
      this.weapons[gives.id] = Math.max(this.weapons[gives.id] || 0, gives.tier || 1);
      this.rebuildHands();
      const at = this.hand.indexOf(gives.id);
      if (at >= 0) this.slot = at;
      if (this.pinned === recipe.id) this.pinned = null;
      this.toast('Made a ' + recipe.name.toLowerCase());
    } else if (gives.type === 'armour') {
      const slot = this.armour[gives.slot];
      if (slot.own.indexOf(gives.tier) < 0) slot.own.push(gives.tier);
      slot.own.sort((a, b) => a - b);
      // A new piece goes straight on, so the work shows at once.
      slot.worn = gives.tier;
      if (this.pinned === recipe.id) this.pinned = null;
      this.toast('Made a ' + recipe.name.toLowerCase());
      haptic('tick');
    } else {
      const n = gives.count || 1;
      this.mats[gives.id] = (this.mats[gives.id] || 0) + n;
      const made = ITEMS[gives.id];
      // What is made goes into the slot that carries it, and the hand is put
      // on that slot, so a door just crafted is a door in the toolbar, ready
      // to be put down, and not a shelf to be turned over until it comes
      // round. A tool and a blade are put in hand further up.
      let slotId = null;
      if (made && made.kind === 'block') {
        this.buildId = gives.id;
        slotId = 'build';
      } else if (made && made.kind === 'food') {
        this.foodId = gives.id;
        slotId = 'food';
      }
      if (slotId) {
        this.handSig = '';
        this.rebuildHands();
        const at = this.hand.indexOf(slotId);
        if (at >= 0) this.slot = at;
        this.toast('Made ' + recipe.name.toLowerCase() + ', ready to ' +
          (slotId === 'food' ? 'eat' : 'place'));
      } else {
        this.toast('Made ' + recipe.name.toLowerCase() + (n > 1 ? ' x' + n : ''));
      }
    }
    sfx('craft');
    haptic('craft');
    this.matsChanged();
    this.renderCraft();
    this.refreshHud();
  }

  // -------------------------------------------------------------- the bench --

  // Where a piece's level is kept. A tool or a blade is one thing the survivor
  // owns, so its level travels with it whatever it ends up made of; an armour
  // piece belongs to one set's head, chest or legs, and each is its own work.
  kitKey(kind, id, tier) {
    if (kind === 'armour') return 'armour|' + id + '|' + tier;
    return kind + '|' + id;
  }

  levelOf(key) {
    return this.levels[key] || 1;
  }

  // What one piece of armour turns aside, once the bench has had it.
  armourDefence(slotId, tier) {
    if (!tier) return 0;
    const base = ARMOUR_STATS[slotId][tier] || 0;
    return base + (this.levelOf(this.kitKey('armour', slotId, tier)) - 1);
  }

  // The level of whatever a hotbar slot holds, or 1 for something the bench has
  // no business with, like a stack of planks.
  slotLevel(id) {
    const item = ITEMS[id];
    if (!item) return 1;
    if (item.kind === 'tool') return this.levelOf(this.kitKey('tool', id));
    if (item.kind === 'weapon') return this.levelOf(this.kitKey('weapon', item.weapon));
    return 1;
  }

  // Everything the bench can be talked into working on, in the order it lays
  // them out: the tools, the blades and bows, then the armour.
  benchItems() {
    const out = [];
    const tools = ['axe', 'spade', 'pickaxe'];
    for (let i = 0; i < tools.length; i += 1) {
      const tier = this.tools[tools[i]] || 0;
      if (!tier) continue;
      out.push({ kind: 'tool', id: tools[i], tier: tier, key: this.kitKey('tool', tools[i]) });
    }
    if (this.weapons.sword) {
      out.push({
        kind: 'weapon',
        id: 'sword',
        weapon: 'sword',
        tier: this.weapons.sword,
        key: this.kitKey('weapon', 'sword')
      });
    }
    // The grappling hook is left off the bench: it has no edge to sharpen.
    const gear = ['bow', 'laser', 'shuriken'];
    for (let i = 0; i < gear.length; i += 1) {
      if (!this.weapons[gear[i]]) continue;
      out.push({
        kind: 'weapon',
        id: gear[i],
        weapon: gear[i],
        tier: 1,
        key: this.kitKey('weapon', gear[i])
      });
    }
    const slots = ['head', 'chest', 'legs'];
    for (let i = 0; i < slots.length; i += 1) {
      const own = this.armour[slots[i]].own;
      for (let k = 0; k < own.length; k += 1) {
        out.push({
          kind: 'armour',
          id: slots[i],
          tier: own[k],
          key: this.kitKey('armour', slots[i], own[k])
        });
      }
    }
    return out;
  }

  // The recipe that made a piece, so the bench can ask for the same stuff in a
  // heavier measure for every level the piece has already climbed. The kit out of
  // the deep places was never in the book, so the bench works from the piece.
  upgradeRecipeFor(item) {
    if (item.kind === 'tool') return recipeById(item.id + item.tier);
    if (item.kind === 'weapon') {
      const made = recipeById(item.weapon === 'sword' ? 'sword' + item.tier : 'own_' + item.weapon);
      if (made) return made;
      return {
        name: WEAPON_STATS[item.weapon].name,
        icon: item.weapon,
        iconTier: 1,
        cost: { mythril: 6, iron: 4 }
      };
    }
    const made = recipeById('armour_' + item.id + item.tier);
    if (made) return made;
    return {
      name: armourName(item.id, item.tier),
      icon: item.id === 'head' ? 'helm' : item.id,
      iconTier: item.tier,
      cost: { mythril: 4 + item.tier, gold: 4 }
    };
  }

  upgradeCost(item, level) {
    const recipe = this.upgradeRecipeFor(item);
    const cost = {};
    if (!recipe) return cost;
    const keys = Object.keys(recipe.cost);
    for (let i = 0; i < keys.length; i += 1) {
      const key = keys[i];
      cost[key] = Math.max(1, Math.ceil(recipe.cost[key] * (0.4 + level * 0.15)));
    }
    return cost;
  }

  // What the piece does now, and what one more level would make of it: the gain
  // is on the bench before anything is paid for.
  statText(item, level) {
    if (item.kind === 'tool') {
      const stats = TOOL_STATS[item.id][item.tier] || TOOL_STATS[item.id][1];
      const now = stats.power * levelScale(level);
      const next = stats.power * levelScale(level + 1);
      return 'Power ' + now.toFixed(1) + ' &rarr; ' + next.toFixed(1) + ' through a block';
    }
    if (item.kind === 'weapon') {
      const stats = item.weapon === 'sword' ? SWORD_STATS[item.tier] : WEAPON_STATS[item.weapon];
      const now = Math.round(stats.dmg * levelScale(level));
      const next = Math.round(stats.dmg * levelScale(level + 1));
      return 'Damage ' + now + ' &rarr; ' + next + ' per hit';
    }
    const base = ARMOUR_STATS[item.id][item.tier] || 0;
    return 'Defence ' + (base + level - 1) + ' &rarr; ' + (base + level);
  }

  renderBench() {
    const items = this.benchItems();
    let html = '';
    if (items.length === 0) {
      html = '<p class="hint">Nothing on the bench yet. Make a tool, a blade or a piece ' +
        'of armour and it is brought here to be taken further.</p>';
    }
    for (let i = 0; i < items.length; i += 1) {
      const it = items[i];
      const recipe = this.upgradeRecipeFor(it);
      const name = recipe ? recipe.name : it.id;
      const level = this.levelOf(it.key);
      const maxed = level >= LEVEL_MAX;
      const cost = maxed ? {} : this.upgradeCost(it, level);
      const keys = Object.keys(cost);
      let afford = !maxed && keys.length > 0;
      for (let k = 0; k < keys.length; k += 1) {
        if ((this.mats[keys[k]] || 0) < cost[keys[k]]) afford = false;
      }
      let note = this.statText(it, level);
      if (maxed) note = 'Level ' + LEVEL_MAX + '. The bench can do no more with it.';
      html +=
        '<div class="recipe' + (afford ? ' ok' : '') + '">' +
        '<div class="ricon"></div>' +
        '<div class="rbody">' +
        '<div class="rname">' + name + ' <span class="rlevel">lvl ' + level + '</span></div>' +
        '<div class="rcost">' + this.needLine({ cost: cost }) + '</div>' +
        '<div class="rnote">' + note + '</div>' +
        '</div>' +
        '<div class="racts">' +
        '<button class="rbtn" data-upgrade="' + it.key + '"' + (afford ? '' : ' disabled') + '>' +
        (maxed ? 'Max' : 'Upgrade') + '</button>' +
        '</div>' +
        '</div>';
    }
    this.el.craftList.innerHTML = html;

    const rows = this.el.craftList.querySelectorAll('.recipe');
    for (let i = 0; i < rows.length; i += 1) {
      const it = items[i];
      if (!it) continue;
      const recipe = this.upgradeRecipeFor(it);
      const box = rows[i].querySelector('.ricon');
      if (box && recipe) box.appendChild(itemIcon(recipe.icon, recipe.iconTier || 1));
      const btn = rows[i].querySelector('button[data-upgrade]');
      if (btn && !btn.disabled) {
        const key = it.key;
        btn.addEventListener('click', () => this.upgrade(key));
      }
    }
  }

  // Paying for a step up, and taking it.
  upgrade(key) {
    const items = this.benchItems();
    let it = null;
    for (let i = 0; i < items.length; i += 1) {
      if (items[i].key === key) it = items[i];
    }
    if (!it) return;
    const level = this.levelOf(key);
    if (level >= LEVEL_MAX) {
      this.toast('The bench can do no more with it');
      return;
    }
    const cost = this.upgradeCost(it, level);
    const keys = Object.keys(cost);
    for (let i = 0; i < keys.length; i += 1) {
      const k = keys[i];
      if ((this.mats[k] || 0) < cost[k]) {
        this.toast('Not enough ' + (ITEMS[k] ? ITEMS[k].name.toLowerCase() : k));
        return;
      }
    }
    for (let i = 0; i < keys.length; i += 1) {
      this.mats[keys[i]] -= cost[keys[i]];
    }
    this.levels[key] = level + 1;
    const recipe = this.upgradeRecipeFor(it);
    this.toast((recipe ? recipe.name : 'It') + ' is now level ' + (level + 1));
    sfx('craft');
    haptic('craft');
    this.rebuildHands();
    this.refreshHotbar();
    this.matsChanged();
    this.renderCraft();
    this.refreshHud();
  }

  // -------------------------------------------------------------- the kit --

  toggleGear() {
    if (!this.started || this.dead || this.resting) return;
    if (!this.el.chest.classList.contains('hidden')) {
      this.closeChest();
      return;
    }
    if (!this.el.craft.classList.contains('hidden')) {
      this.closeCraft();
      return;
    }
    if (this.el.gear.classList.contains('hidden')) this.openGear();
    else this.closeGear();
  }

  openGear() {
    if (!this.started || this.dead || this.resting) return;
    this.paused = true;
    this.releaseControls();
    this.renderGear();
    this.el.gear.classList.remove('hidden');
    sfx('click');
  }

  closeGear() {
    sfx('click');
    this.el.gear.classList.add('hidden');
    this.paused = false;
    this.refreshHud();
  }

  // The set the survivor is wearing all of, or 0 when the pieces are mixed.
  armourSet() {
    const head = this.armour.head.worn;
    const chest = this.armour.chest.worn;
    const legs = this.armour.legs.worn;
    if (head && head === chest && chest === legs) return head;
    return 0;
  }

  defence() {
    let def = 0;
    def += this.armourDefence('head', this.armour.head.worn);
    def += this.armourDefence('chest', this.armour.chest.worn);
    def += this.armourDefence('legs', this.armour.legs.worn);
    const set = this.armourSet();
    if (set) def += ARMOUR_BONUS[set] || 0;
    return def;
  }

  renderGear() {
    let html = '';
    for (let i = 0; i < ARMOUR_SLOTS.length; i += 1) {
      const info = ARMOUR_SLOTS[i];
      const slot = this.armour[info.id];
      const worn = slot.worn;
      const wornText = worn ? '+' + this.armourDefence(info.id, worn) + ' def' : 'nothing worn';
      html += '<div class="gslot">';
      html += '<div class="ghead"><span class="gname">' + info.name + '</span>' +
        '<span class="gdef">' + wornText + '</span></div>';
      html += '<div class="glist">';
      if (slot.own.length === 0) {
        html += '<span class="gempty">Nothing made for this slot yet</span>';
      } else {
        for (let k = 0; k < slot.own.length; k += 1) {
          const tier = slot.own[k];
          const level = this.levelOf(this.kitKey('armour', info.id, tier));
          html += '<button class="gpiece' + (worn === tier ? ' on' : '') + '" data-slot="' + info.id +
            '" data-tier="' + tier + '">' + armourName(info.id, tier) +
            ' <small>+' + this.armourDefence(info.id, tier) +
            (level > 1 ? ' &middot; lvl ' + level : '') + '</small></button>';
        }
      }
      html += '</div></div>';
    }
    // The accessory slot is where a pair of wings goes, which is the one thing
    // worn here that is used rather than swung.
    const pairWorn = this.accessory.worn;
    html += '<div class="gslot">';
    html += '<div class="ghead"><span class="gname">Accessory</span>' +
      '<span class="gdef">' + (pairWorn ? WINGS[pairWorn].name : 'nothing on the back') +
      '</span></div>';
    html += '<div class="glist">';
    if (this.accessory.own.length === 0) {
      html += '<span class="gempty">The Seraph and the Warden each keep a pair</span>';
    } else {
      for (let k = 0; k < this.accessory.own.length; k += 1) {
        const id = this.accessory.own[k];
        const w = WINGS[id];
        if (!w) continue;
        html += '<button class="gpiece' + (pairWorn === id ? ' on' : '') +
          '" data-wing="' + id + '"><span class="gwing"></span>' + w.name +
          ' <small>' + w.note + '</small></button>';
      }
    }
    html += '</div></div>';
    const set = this.armourSet();
    let foot = 'Total ' + this.defence() + ' defence';
    if (set) foot += ' &middot; ' + ARMOUR_SET_NAMES[set] + ' set +' + ARMOUR_BONUS[set];
    html += '<div class="gfoot">' + foot + '</div>';
    this.el.gearBody.innerHTML = html;

    const buttons = this.el.gearBody.querySelectorAll('button[data-slot]');
    for (let i = 0; i < buttons.length; i += 1) {
      const b = buttons[i];
      const slotId = b.getAttribute('data-slot');
      const tier = Number(b.getAttribute('data-tier'));
      b.addEventListener('click', () => {
        if (this.armour[slotId].worn === tier) this.wearArmour(slotId, 0);
        else this.wearArmour(slotId, tier);
      });
    }

    const wingButtons = this.el.gearBody.querySelectorAll('button[data-wing]');
    for (let i = 0; i < wingButtons.length; i += 1) {
      const b = wingButtons[i];
      const id = b.getAttribute('data-wing');
      const box = b.querySelector('.gwing');
      if (box) box.appendChild(itemIcon('wing-' + id, 1));
      b.addEventListener('click', () => this.wearWings(id));
    }
  }

  // Wearing a piece, or taking it off when tier is 0.
  wearArmour(slotId, tier) {
    const slot = this.armour[slotId];
    if (!slot) return;
    if (tier && slot.own.indexOf(tier) < 0) return;
    slot.worn = tier;
    sfx('click');
    haptic('tick');
    this.renderGear();
    this.refreshHud();
  }

  // ------------------------------------------------------------------ sound --

  // The island is heard as much as seen. Both of these are cheap enough to run
  // every frame: nothing is synthesised until a sound is actually due.
  updateSound() {
    const p = this.p;
    const walking = p.onGround && !p.inWater && Math.abs(p.vx) > 24;
    if (walking) {
      this.stepSound -= this.dt;
      if (this.stepSound <= 0) {
        this.stepSound = 0.3;
        sfx('step');
      }
    } else {
      this.stepSound = 0;
    }

    // Daylight is far above; the band plays lower and slower down here.
    const tx = Math.floor((p.x + p.w / 2) / TILE);
    const ty = Math.floor((p.y + p.h / 2) / TILE);
    const surface = this.world && this.world.surface ? this.world.surface[tx] : 0;
    setMood(ty - surface > 3 ? 'deep' : 'island');
  }

  toggleSound() {
    setSound(!soundEnabled());
    this.el.btnSound.textContent = soundEnabled() ? 'Sound' : 'Muted';
    this.el.btnSound.classList.toggle('muted', !soundEnabled());
    if (soundEnabled()) sfx('click');
  }

  // ------------------------------------------------------------------- hud --

  buildHotbar() {
    const bar = this.el.hotbar;
    bar.innerHTML = '';
    this.slotEls = [];
    for (let i = 0; i < 10; i += 1) {
      const id = this.hand[i] || null;
      const b = document.createElement('button');
      b.className = 'slot' + (id ? '' : ' empty');
      const n = document.createElement('span');
      n.className = 'n';
      const lv = document.createElement('span');
      lv.className = 'lv';
      if (id) {
        b.appendChild(lv);
        b.appendChild(n);
        const index = i;
        b.addEventListener('click', () => this.selectSlot(index));
      }
      bar.appendChild(b);
      this.slotEls.push({ el: b, count: n, level: lv, id: id, iconKey: '' });
    }
    this.refreshHotbar();
  }

  // What the survivor is carrying, in the order the ten slots take it: the
  // tools, then whatever weapons they have made, then one slot for food and one
  // for building.
  hands() {
    const list = ['axe', 'spade', 'pickaxe'];
    // Every blade the survivor has, the made ones first and then the three the
    // deep places give up.
    const blades = ['sword', 'brand', 'lance', 'maul'];
    for (let i = 0; i < blades.length; i += 1) {
      if (this.weapons[blades[i]]) list.push(blades[i]);
    }
    if (this.weapons.bow) list.push('bow');
    if (this.weapons.laser) list.push('laser');
    if ((this.mats.shuriken || 0) > 0) list.push('shuriken');
    if (this.weapons.grapple) list.push('grapple');
    // Food comes before the blocks, so that a slot at the end of a full hotbar
    // — the ones the ten buttons cannot show — is never the one thing hunger
    // will not wait for.
    let anyFood = false;
    for (let i = 0; i < FOODS.length; i += 1) {
      if ((this.mats[FOODS[i]] || 0) > 0) anyFood = true;
    }
    if (anyFood) list.push('food');
    let anyBlock = false;
    for (let i = 0; i < PLACEABLES.length; i += 1) {
      if ((this.mats[PLACEABLES[i]] || 0) > 0) anyBlock = true;
    }
    if (anyBlock) list.push('build');
    return list;
  }

  rebuildHands() {
    // The food slot shows whatever is left in the pack, best first.
    if (this.foodId && (this.mats[this.foodId] || 0) <= 0) this.foodId = null;
    if (!this.foodId) {
      for (let i = 0; i < FOODS.length; i += 1) {
        if ((this.mats[FOODS[i]] || 0) > 0) {
          this.foodId = FOODS[i];
          break;
        }
      }
    }
    if (this.buildId && (this.mats[this.buildId] || 0) <= 0) this.buildId = null;
    if (!this.buildId) {
      for (let i = 0; i < PLACEABLES.length; i += 1) {
        if ((this.mats[PLACEABLES[i]] || 0) > 0) {
          this.buildId = PLACEABLES[i];
          break;
        }
      }
    }
    const list = this.hands();
    const sig = list.join(',') + '#' + (this.buildId || '') + '#' + (this.foodId || '');
    if (sig === this.handSig) {
      this.refreshHotbar();
      return;
    }
    const prev = this.hand[this.slot];
    this.hand = list;
    this.handSig = sig;
    const at = prev ? list.indexOf(prev) : -1;
    this.slot = at < 0 ? 0 : at;
    this.buildHotbar();
  }

  iconTier(id) {
    if (id === 'sword') return Math.max(1, this.weapons.sword || 0);
    if (id === 'axe' || id === 'spade' || id === 'pickaxe') return Math.max(1, this.tools[id] || 0);
    return 1;
  }

  slotCount(id) {
    if (id === 'bow') return this.mats.arrow || 0;
    if (id === 'shuriken') return this.mats.shuriken || 0;
    if (id === 'build') return this.buildId ? this.mats[this.buildId] || 0 : 0;
    if (id === 'food') return this.foodId ? this.mats[this.foodId] || 0 : 0;
    if (ITEMS[id] && ITEMS[id].kind === 'block') return this.mats[id] || 0;
    return 0;
  }

  // Tapping the build slot again turns it over to the next block in the pack.
  cycleBuild() {
    const have = [];
    for (let i = 0; i < PLACEABLES.length; i += 1) {
      if ((this.mats[PLACEABLES[i]] || 0) > 0) have.push(PLACEABLES[i]);
    }
    if (have.length === 0) return;
    const at = have.indexOf(this.buildId);
    this.buildId = have[(at + 1) % have.length];
    this.handSig = '';
    this.refreshHotbar();
    this.toast('Now holding ' + ITEMS[this.buildId].name.toLowerCase());
    sfx('click');
    haptic('tick');
  }

  // Tapping the food slot again turns it over to the next thing in the pack,
  // which is the meal worth the most hunger first and the plain berry last.
  cycleFood() {
    const have = [];
    for (let i = FOODS.length - 1; i >= 0; i -= 1) {
      if ((this.mats[FOODS[i]] || 0) > 0) have.push(FOODS[i]);
    }
    if (have.length === 0) return;
    const at = have.indexOf(this.foodId);
    this.foodId = have[(at + 1) % have.length];
    this.handSig = '';
    this.refreshHotbar();
    this.toast('Now holding ' + ITEMS[this.foodId].name.toLowerCase());
    sfx('click');
    haptic('tick');
  }

  refreshHotbar() {
    this.refreshUseButton();
    if (!this.slotEls) return;
    for (let i = 0; i < this.slotEls.length; i += 1) {
      const s = this.slotEls[i];
      if (!s.id) continue;
      const item = ITEMS[s.id];
      const locked = item && item.kind === 'tool' && !this.tools[s.id];
      s.el.classList.toggle('locked', !!locked);
      s.el.classList.toggle('active', i === this.slot);
      const iconId = s.id === 'build' ? this.buildId : s.id === 'food' ? this.foodId : s.id;
      if (iconId) {
        const tier = this.iconTier(iconId);
        const key = iconId + ':' + tier;
        if (s.iconKey !== key) {
          s.iconKey = key;
          const old = s.el.querySelector('canvas');
          if (old) old.remove();
          s.el.insertBefore(itemIcon(iconId, tier), s.el.firstChild);
        }
      }
      const count = this.slotCount(s.id);
      s.count.textContent = count > 0 ? String(count) : '';
      const level = this.slotLevel(s.id);
      s.level.textContent = level > 1 ? 'lvl ' + level : '';
    }
  }

  // The action button in the touch band shows the item in hand, so pressing it
  // swings or places exactly what the hotbar has lit up.
  refreshUseButton() {
    const el = this.el.btnUse;
    if (!el) return;
    const id = this.hand[this.slot];
    const iconId = id === 'build' ? this.buildId : id === 'food' ? this.foodId : id;
    if (!iconId) {
      if (this.useSig === 'none') return;
      this.useSig = 'none';
      el.innerHTML = '';
      return;
    }
    const tier = this.iconTier(iconId);
    const sig = iconId + ':' + tier;
    if (sig === this.useSig) return;
    this.useSig = sig;
    el.innerHTML = '';
    el.appendChild(itemIcon(iconId, tier));
  }

  selectSlot(i) {
    const id = this.hand[i];
    if (!id) return;
    if (id === 'build' && this.slot === i) {
      this.cycleBuild();
      return;
    }
    if (id === 'food' && this.slot === i) {
      this.cycleFood();
      return;
    }
    const item = ITEMS[id];
    if (item && item.kind === 'tool' && !this.tools[id]) {
      this.toast('Craft a ' + item.name.toLowerCase() + ' first');
      return;
    }
    this.slot = i;
    sfx('click');
    this.refreshHotbar();
  }

  refreshHud() {
    const p = this.p;
    const pct = Math.max(0, Math.round((p.hp / p.maxHp) * 100));
    if (pct !== this.lastPct) {
      this.el.health.style.width = pct + '%';
      this.lastPct = pct;
    }
    const wood = this.mats.wood || 0;
    if (wood !== this.lastWood) {
      this.el.wood.textContent = String(wood);
      this.lastWood = wood;
      this.refreshHotbar();
    }

    const air = Math.max(0, Math.round((p.o2 / p.maxO2) * 100));
    if (air !== this.lastAir) {
      this.lastAir = air;
      this.el.oxygenFill.style.width = air + '%';
      this.el.oxygen.classList.toggle('hidden', air >= 100);
    }

    // The belly, which is on screen from the first frame to the last: it is the
    // one bar nothing but eating fills again.
    const hunger = Math.max(0, Math.round((p.hunger / p.maxHunger) * 100));
    if (hunger !== this.lastHunger) {
      this.lastHunger = hunger;
      this.el.hungerFill.style.width = hunger + '%';
      this.el.hungerbar.classList.toggle('low', hunger <= 20);
    }

    // The flight of the pair on the back, which is only on screen while one is
    // worn, and only ever falls while it is being used.
    if (this.wingsOn()) {
      if (!this.flyShown) {
        this.flyShown = true;
        this.el.flybar.classList.remove('hidden');
      }
      const fly = Math.max(0, Math.round(this.flight * 100));
      if (fly !== this.lastFly) {
        this.lastFly = fly;
        this.el.flyFill.style.width = fly + '%';
      }
    } else if (this.flyShown) {
      this.flyShown = false;
      this.el.flybar.classList.add('hidden');
    }

    const def = this.defence();
    if (def !== this.lastDef) {
      this.lastDef = def;
      this.el.guard.textContent = String(def);
    }

    // What is kept in the deep places, while it stands and the survivor is
    // near enough to read it.
    const boss = this.bossMob();
    if (!boss) {
      if (this.bossShown) {
        this.bossShown = false;
        this.el.bossbar.classList.add('hidden');
      }
    } else {
      const info = MOB_DEFS[boss.kind];
      if (!this.bossShown) {
        this.bossShown = true;
        this.el.bossbar.classList.remove('hidden');
      }
      const pct = Math.max(0, Math.round((boss.hp / info.hp) * 100));
      if (pct !== this.bossPct) {
        this.bossPct = pct;
        this.el.bossFill.style.width = pct + '%';
      }
      const label = (BOSS_GEAR[boss.kind] ? BOSS_GEAR[boss.kind].name : info.name) +
        (boss.phase === 2 ? ' \u00b7 enraged' : '');
      if (label !== this.bossLabel) {
        this.bossLabel = label;
        this.el.bossName.textContent = label;
      }
    }
  }

  toast(message) {
    this.el.toast.textContent = message;
    // The word goes under the boxes the HUD keeps at the top of the picture, so
    // it covers neither the bars nor a button however many rows they have taken
    // on this screen. It is read, not tapped, so it stays out of the way.
    if (!this.el.hud.classList.contains('hidden')) {
      const top = this.el.hudtop.getBoundingClientRect().bottom + 8;
      this.el.toast.style.top = Math.round(top) + 'px';
    }
    this.el.toast.classList.remove('hidden');
    if (this.toastTimer) window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      this.el.toast.classList.add('hidden');
    }, 1500);
  }

  // ------------------------------------------------------------ day and night --

  // The slice of the world the camera is showing, taken from its own scroll so
  // it is right even where the camera is held at the edge of the island.
  viewRect() {
    const cam = this.cameras.main;
    const size = this.scale.gameSize;
    const z = cam.zoom || 1;
    const halfW = size.width * 0.5;
    const halfH = size.height * 0.5;
    return {
      x: cam.scrollX + halfW - halfW / z,
      y: cam.scrollY + halfH - halfH / z,
      w: size.width / z,
      h: size.height / z
    };
  }

  // How far under the island's back the survivor is, in tiles. The daylight
  // reaches only so far down; below that the cave keeps its own dark.
  depthBelow() {
    const p = this.p;
    const tx = Math.floor((p.x + p.w / 2) / TILE);
    const ty = Math.floor((p.y + p.h / 2) / TILE);
    const surface = this.world && this.world.surface ? this.world.surface[tx] || 0 : 0;
    return ty - surface;
  }

  // The belly empties with every step and every hour, mends the survivor while
  // it is still full enough to give something back, and once there is nothing
  // left in it the island starves them a little at a time.
  updateHunger(dt) {
    const p = this.p;
    const walking = p.onGround && !p.inWater && Math.abs(p.vx) > 24;
    p.hunger = Math.max(0, p.hunger - (walking ? 0.19 : 0.12) * dt);
    if (p.hunger > 70 && p.hp < p.maxHp) {
      p.hp = Math.min(p.maxHp, p.hp + dt * 0.6);
    }
    if (p.hunger > 0) {
      this.starveTimer = 0;
      return;
    }
    this.starveTimer += dt;
    if (this.starveTimer >= 1.8) {
      this.starveTimer = 0;
      this.hurt(6, 'hunger', true);
    }
  }

  // A picked bush grows back where it stood, once the island has had the time
  // to grow another one there.
  updateBushes() {
    if (this.bushRegrow.length === 0) return;
    for (let i = this.bushRegrow.length - 1; i >= 0; i -= 1) {
      const b = this.bushRegrow[i];
      if (this.clock < b.at) continue;
      this.bushRegrow.splice(i, 1);
      if (this.tileAt(b.x, b.y) === T.AIR) {
        this.setTile(b.x, b.y, T.BUSH);
      }
    }
  }

  // A seed put in the ground grows into an apple tree of its own, in its own
  // time, and waits for the room when something has been built over it.
  updateSaplings() {
    if (this.saplings.length === 0) return;
    for (let i = this.saplings.length - 1; i >= 0; i -= 1) {
      const s = this.saplings[i];
      if (this.clock < s.at) continue;
      if (this.growTree(s.x, s.y)) this.saplings.splice(i, 1);
      else s.at = this.clock + 6;
    }
  }

  // The tree a seed becomes: a trunk of five to seven blocks with a canopy of
  // apples over it. Nothing grows into a hill or a roof, so a seed with no room
  // over it stays a seed and waits.
  growTree(tx, ty) {
    const width = this.world.width;
    if (this.tileAt(tx, ty) !== T.SAPLING) return true;
    const height = 5 + Math.floor(Math.random() * 3);
    for (let k = 1; k <= height; k += 1) {
      if (ty - k < 1) return false;
      if (this.tileAt(tx, ty - k) !== T.AIR) return false;
    }
    // Nothing grows up through the survivor: a seed with them standing over it
    // waits until they have stepped away.
    const p = this.p;
    if (p.x < (tx + 1) * TILE && p.x + p.w > tx * TILE &&
      p.y < (ty + 1) * TILE && p.y + p.h > (ty - height) * TILE) return false;
    this.setTile(tx, ty, T.AIR);
    for (let k = 1; k <= height; k += 1) {
      this.setTile(tx, ty - k, T.WOOD);
    }
    const crown = ty - height;
    const radius = 2 + Math.floor(Math.random() * 2);
    for (let dy = -2; dy <= 1; dy += 1) {
      for (let dx = -radius; dx <= radius; dx += 1) {
        const xx = tx + dx;
        const yy = crown + dy;
        if (xx < 0 || xx >= width || yy < 1) continue;
        if (Math.abs(dx) + Math.abs(dy) * 1.4 > radius + 0.7) continue;
        if (this.tileAt(xx, yy) === T.AIR) this.setTile(xx, yy, T.APPLE);
      }
    }
    this.toast('An apple tree grows where the seed went in');
    sfx('tree');
    return true;
  }

  // A seed dug back up is no longer growing where it was.
  dropSapling(tx, ty) {
    for (let i = 0; i < this.saplings.length; i += 1) {
      if (this.saplings[i].x === tx && this.saplings[i].y === ty) {
        this.saplings.splice(i, 1);
        return;
      }
    }
  }

  // The sun climbs, the moon follows it, and the light comes and goes with them.
  updateSky() {
    const size = this.scale.gameSize;
    this.clock += this.dt;
    // The island's clock is kept by the host, so a night falling on one screen
    // falls on every screen with it.
    if (this.link && !this.link.hosted && this.netClock > 0) {
      const gap = this.netClock - this.clock;
      if (Math.abs(gap) > 0.5) this.clock += gap * Math.min(1, this.dt * 2);
    }
    const phase = (this.clock / DAY_LEN) % 1;
    this.phase = phase;
    const day = Math.max(0, Math.sin(phase * Math.PI * 2));
    // A peaceful island keeps a soft evening where the night would be.
    this.light = this.peaceful
      ? 0.56 + day * 0.44
      : Phaser.Math.Clamp(0.16 + day * 0.94, 0.16, 1);

    const t = Phaser.Math.Clamp((this.light - 0.16) / 0.84, 0, 1);
    const sky =
      (Math.round(9 + 134 * t) << 16) | (Math.round(18 + 193 * t) << 8) | Math.round(30 + 214 * t);
    if (sky !== this.skyMix) {
      this.skyMix = sky;
      this.cameras.main.setBackgroundColor(sky);
    }

    const view = this.viewRect();
    const reach = Phaser.Math.Clamp(1 - Math.max(0, this.depthBelow() - 3) / 8, 0, 1);

    // The dark of the night, laid over the world but never over the sky above.
    if (this.nightGfx) {
      this.nightGfx.clear();
      const alpha = (1 - this.light) * 0.62 * reach;
      if (alpha > 0.01) {
        this.nightGfx.fillStyle(0x040a14, alpha);
        this.nightGfx.fillRect(view.x - 4, view.y - 4, view.w + 8, view.h + 8);
      }
    }

    if (!this.skyGfx) return;
    const g = this.skyGfx;
    g.clear();
    const z = this.cameras.main.zoom || 1;
    const vw = view.w;
    const vh = view.h;

    // Stars first: faint, and only while the sky is dark enough to show them.
    if (this.light < 0.62) {
      const a = Math.min(1, (0.62 - this.light) / 0.42) * 0.9;
      for (let i = 0; i < this.stars.length; i += 1) {
        const s = this.stars[i];
        const wx = view.x + s.x * vw;
        const wy = view.y + s.y * vh;
        if (this.solidAtPx(wx, wy)) continue;
        g.fillStyle(0xdfe9ff, a);
        g.fillRect(wx, wy, 2 / z, 2 / z);
      }
    }

    // The sun by day, the moon by night, both crossing the top of the view and
    // both hidden whenever the land is in front of them.
    const night = phase >= 0.5;
    const s = night ? (phase - 0.5) * 2 : phase * 2;
    const sx = view.x + vw * (0.06 + s * 0.88);
    const sy = view.y + vh * (0.62 - Math.sin(s * Math.PI) * 0.5);
    if (!this.solidAtPx(sx, sy)) {
      const rad = Math.max(6, Math.min(size.width, size.height) * 0.032) / z;
      if (night) {
        g.fillStyle(0xdfe8f6, 0.2);
        g.fillCircle(sx, sy, rad * 2);
        g.fillStyle(0xf2f7ff, 0.95);
        g.fillCircle(sx, sy, rad);
        g.fillStyle(0xa8b6cc, 0.55);
        g.fillCircle(sx - rad * 0.34, sy + rad * 0.3, rad * 0.72);
      } else {
        g.fillStyle(0xffe9a8, 0.24);
        g.fillCircle(sx, sy, rad * 2.2);
        g.fillStyle(0xfff6d2, 1);
        g.fillCircle(sx, sy, rad);
      }
    }
  }

  // ---------------------------------------------------------------- the dark --

  // Nothing comes out of the dark in a peaceful world, and what is already out
  // is followed only by the four that live there.
  updateMobs(dt) {
    if (!this.peaceful) {
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) {
        this.spawnTimer = 1.6;
        this.trySpawn();
      }
    }

    const p = this.p;
    const pcx = p.x + p.w / 2;
    const pcy = p.y + p.h / 2;

    for (let i = this.mobs.length - 1; i >= 0; i -= 1) {
      const m = this.mobs[i];
      if (m.dead) {
        this.mobs.splice(i, 1);
        continue;
      }
      const def = MOB_DEFS[m.kind];
      m.timer += dt;
      if (m.flash > 0) m.flash = Math.max(0, m.flash - dt);
      if (m.touch > 0) m.touch = Math.max(0, m.touch - dt);

      const dx = pcx - (m.x + m.w / 2);
      const dy = pcy - (m.y + m.h / 2);
      const dist = Math.sqrt(dx * dx + dy * dy) / TILE;
      if (dist > 60) {
        // A boss goes back to its own hall rather than out of the world.
        if (!m.boss) {
          this.mobs.splice(i, 1);
          continue;
        }
        this.returnBoss(m);
        continue;
      }

      if (!m.boss && Math.abs(dx) > 2) m.face = dx > 0 ? 1 : -1;
      this.stepMob(m, def, dx, dy, dist, dt);

      // A touch hurts, but not on every frame of the same touch.
      if (m.touch <= 0 && this.boxesTouch(m, p)) {
        m.touch = 0.9;
        this.hurt(def.dmg, 'a ' + def.name.toLowerCase());
      }
    }
  }

  // Each of them moves the way it looks like it moves: a slime hops, a bat
  // flutters, a worm crawls and a skeleton keeps its distance and looses arrows.
  stepMob(m, def, dx, dy, dist, dt) {
    if (def.boss) {
      this.stepBoss(m, def, dx, dy, dist, dt);
      return;
    }
    const chase = dist < 22;
    if (m.kind === 'bat') {
      const flat = Math.sqrt(dx * dx + dy * dy) || 1;
      const drift = chase ? def.speed : def.speed * 0.3;
      m.vx = chase ? (dx / flat) * drift + Math.sin(m.timer * 5 + m.seed) * 11 : 0;
      m.vy = chase
        ? (dy / flat) * drift + Math.cos(m.timer * 4.4 + m.seed) * 13
        : Math.sin(m.timer * 1.6 + m.seed) * 10;
      this.stepAir(m, dt);
      return;
    }

    if (m.kind === 'chicken') {
      // A chicken goes about its own day, and runs the moment the survivor
      // comes near; a step it cannot walk up it hops instead of stopping.
      m.wander = (m.wander || 0) - dt;
      if (m.wander <= 0) {
        m.wander = 1.1 + Math.random() * 2.2;
        const turn = Math.random();
        m.dir = turn < 0.35 ? 0 : turn < 0.68 ? -1 : 1;
      }
      if (dist < 7) {
        m.dir = dx > 0 ? -1 : 1;
        m.vx = m.dir * def.flee;
      } else {
        m.vx = (m.dir || 0) * def.speed * 0.55;
      }
      if (m.vx !== 0) m.face = m.vx > 0 ? 1 : -1;
      if (m.onGround && m.dir !== 0 &&
        this.solidBox(m.x + m.dir * 3, m.y, m.w, m.h) &&
        !this.solidBox(m.x + m.dir * 3, m.y - TILE, m.w, m.h)) {
        m.vy = -190;
        m.onGround = false;
      }
      this.stepBody(m, dt);
      return;
    }

    if (m.kind === 'skeleton') {
      if (chase) {
        m.shoot -= dt;
        if (dist < 15 && m.shoot <= 0) {
          m.shoot = 1.9;
          this.mobArrow(m, dx, dy);
        }
        if (dist > 6.5) m.vx = m.face * def.speed;
        else if (dist < 4) m.vx = -m.face * def.speed * 0.8;
        else m.vx = 0;
      } else {
        m.vx = 0;
      }
    } else if (m.kind === 'worm') {
      m.vx = chase ? m.face * def.speed * (dist < 5 ? 1.9 : 1) : 0;
    } else if (m.kind === 'slime' && m.onGround) {
      // A slime only moves in the air, one hop at a time.
      m.vx = 0;
      m.hop -= dt;
      if (chase && m.hop <= 0) {
        m.hop = 0.95;
        m.vy = -def.hop;
        m.vx = m.face * def.speed;
        m.onGround = false;
      }
    }
    this.stepBody(m, dt);
  }

  // ------------------------------------------------------------ the halls --

  // A hall is asleep until the survivor comes into it, or, in a peaceful world,
  // until they stand on its seal and ask for what is under it.
  updateLairs() {
    if (!this.lairs || this.lairs.length === 0) return;
    const p = this.p;
    const tx = Math.floor((p.x + p.w / 2) / TILE);
    const ty = Math.floor((p.y + p.h / 2) / TILE);
    for (let i = 0; i < this.lairs.length; i += 1) {
      const lair = this.lairs[i];
      if (lair.woken || lair.cleared) continue;
      if (tx < lair.x0 || tx > lair.x1) continue;
      if (ty < lair.topY - 1 || ty > lair.floorY + 1) continue;
      if (this.peaceful && !this.onSeal(lair)) continue;
      this.wakeBoss(lair, i);
    }
  }

  // Standing on the seal: the three tiles across the middle of the floor.
  onSeal(lair) {
    const p = this.p;
    const fx = Math.floor((p.x + p.w / 2) / TILE);
    const fy = Math.floor((p.y + p.h - 2) / TILE);
    return fy === lair.floorY && fx >= lair.cx - 1 && fx <= lair.cx + 1;
  }

  // The light of the doorways, and of the seals still asleep, so the halls are
  // found by a glow in the dark and not by luck alone.
  lairGlows() {
    const out = [];
    if (!this.lairs) return out;
    for (let i = 0; i < this.lairs.length; i += 1) {
      const l = this.lairs[i];
      out.push(l.doorX * TILE + 16, l.doorY * TILE + 8);
      if (!l.woken && !l.cleared) out.push(l.cx * TILE + 8, l.floorY * TILE + 8);
    }
    return out;
  }

  // What is kept in a hall steps out of the dark of it, at full size at once.
  wakeBoss(lair, index) {
    const def = MOB_DEFS[lair.id];
    if (!def) return;
    const gear = BOSS_GEAR[lair.id];
    this.mobs.push({
      kind: lair.id,
      boss: true,
      lair: index,
      w: def.w,
      h: def.h,
      x: lair.cx * TILE + (TILE - def.w) / 2,
      y: (lair.floorY + 1) * TILE - def.h,
      vx: 0,
      vy: 0,
      hp: def.hp,
      face: 1,
      onGround: false,
      dead: false,
      flash: 0,
      touch: 0,
      timer: 0,
      seed: Math.random() * 6.283,
      shoot: 1,
      hop: 0,
      cool: def.cool,
      phase: 1,
      charging: 0
    });
    lair.woken = true;
    this.glows = this.lairGlows();
    this.cameras.main.shake(420, 0.012);
    this.toast((gear ? gear.name : def.name) + ' wakes');
    sfx('roar');
    haptic('impact');
  }

  // A boss does not follow the survivor out of its hall: it goes back to its
  // seal and waits there.
  returnBoss(m) {
    const lair = this.lairs && this.lairs[m.lair] ? this.lairs[m.lair] : null;
    if (!lair) return;
    m.x = lair.cx * TILE + (TILE - m.w) / 2;
    m.y = (lair.floorY + 1) * TILE - m.h;
    m.vx = 0;
    m.vy = 0;
    m.charging = 0;
    m.touch = 1;
  }

  // A boss holds its hall. It walks the survivor down slowly and in patterns it
  // repeats, it stops at the edge of its own floor, and once half of it is gone
  // it comes on faster and harder.
  stepBoss(m, def, dx, dy, dist, dt) {
    if (m.phase === 1 && m.hp <= def.hp * 0.5) {
      m.phase = 2;
      m.flash = 0.4;
      m.cool = 0.6;
      this.toast(def.name + ' is enraged');
      sfx('roar');
      haptic('charge');
    }
    const rage = m.phase === 2 ? def.phase2 : 1;

    if (m.charging > 0) {
      m.charging = Math.max(0, m.charging - dt);
      m.vx = m.face * def.speed * 4 * rage;
      this.stepBody(m, dt);
      return;
    }

    // It keeps to the floor of its hall: past the edge of it, it walks home.
    const lair = this.lairs ? this.lairs[m.lair] : null;
    const homeX = lair ? lair.cx * TILE + TILE / 2 : m.x + m.w / 2;
    const fromHome = m.x + m.w / 2 - homeX;
    let dir = 0;
    if (Math.abs(fromHome) > 16 * TILE) dir = fromHome > 0 ? -1 : 1;
    else if (dist > 3.2) dir = dx > 0 ? 1 : -1;
    m.vx = dir * def.speed * rage;
    this.stepBody(m, dt);

    if (dist > 22) return;
    m.cool -= dt * rage;
    if (m.cool > 0) return;
    m.cool = def.cool;
    if (def.pattern === 'slam') this.bossSlam(m);
    else if (def.pattern === 'fan') this.bossFan(m, dx, dy);
    else this.bossCharge(m, dx);
  }

  // A fist into its own floor, and shards of the floor run out either way.
  bossSlam(m) {
    const cx = m.x + m.w / 2;
    const cy = m.y + m.h - 8;
    for (let i = 0; i < 6; i += 1) {
      const side = i < 3 ? -1 : 1;
      const k = i % 3;
      this.bossShot(cx, cy, side * (170 + k * 60), -190 - k * 40, 12);
    }
    this.effects.push({
      type: 'flash',
      x: cx,
      y: m.y + m.h,
      life: 0.3,
      max: 0.3,
      color: 0x9fe8ff
    });
    this.cameras.main.shake(200, 0.01);
    sfx('break');
    haptic('impact');
  }

  // A bloom of shards out of the hollow of it, one way for each of them.
  bossFan(m, dx, dy) {
    const cx = m.x + m.w / 2;
    const cy = m.y + 10;
    const base = Math.atan2(dy, dx);
    const count = m.phase === 2 ? 7 : 5;
    for (let i = 0; i < count; i += 1) {
      const a = base + (i - (count - 1) / 2) * 0.24;
      this.bossShot(cx, cy, Math.cos(a) * 250, Math.sin(a) * 250, 10);
    }
    sfx('throw');
    haptic('blade');
  }

  // It puts its head down and comes through whatever is in the way.
  bossCharge(m, dx) {
    m.face = dx >= 0 ? 1 : -1;
    m.charging = m.phase === 2 ? 0.62 : 0.45;
    this.effects.push({
      type: 'flash',
      x: m.x + m.w / 2,
      y: m.y + m.h / 2,
      life: 0.24,
      max: 0.24,
      color: 0xffb0a0
    });
    sfx('roar');
    haptic('charge');
  }

  // A shard thrown out of the deep places: it flies, it falls and it bites.
  bossShot(x, y, vx, vy, dmg) {
    this.shots.push({
      kind: 'shard',
      hostile: true,
      x: x,
      y: y,
      vx: vx,
      vy: vy,
      dmg: dmg,
      rot: Math.atan2(vy, vx),
      life: 3
    });
  }

  // The thing under the island, while it stands and the survivor is near it.
  bossMob() {
    const p = this.p;
    for (let i = 0; i < this.mobs.length; i += 1) {
      const m = this.mobs[i];
      if (!m.boss || m.dead) continue;
      if (Math.abs(m.x - p.x) > 40 * TILE) continue;
      return m;
    }
    return null;
  }

  // A body walking the tiles: it stops at walls and lands on the ground.
  stepBody(m, dt) {
    const nx = m.x + m.vx * dt;
    if (this.solidBox(nx, m.y, m.w, m.h)) m.vx = 0;
    else m.x = nx;

    m.vy = Math.min(MAX_FALL, m.vy + GRAVITY * dt);
    const ny = m.y + m.vy * dt;
    if (this.solidBox(m.x, ny, m.w, m.h)) {
      if (m.vy > 0) {
        m.y = Math.floor((ny + m.h - 0.001) / TILE) * TILE - m.h;
        m.onGround = true;
      } else {
        m.y = (Math.floor(ny / TILE) + 1) * TILE;
        m.onGround = false;
      }
      m.vy = 0;
    } else {
      m.y = ny;
      m.onGround = false;
    }
  }

  // A bat thinks nothing of the ground, and only stops at a wall it cannot pass.
  stepAir(m, dt) {
    const nx = m.x + m.vx * dt;
    if (!this.solidBox(nx, m.y, m.w, m.h)) m.x = nx;
    const ny = m.y + m.vy * dt;
    if (!this.solidBox(m.x, ny, m.w, m.h)) m.y = ny;
  }

  // A body walking the tiles. The door that lets the survivor through is shut
  // to what comes out of the dark: nothing here has hands for a latch, and a
  // house is kept by its door whatever the leaf is doing.
  solidBox(x, y, w, h) {
    const x1 = Math.floor(x / TILE);
    const x2 = Math.floor((x + w - 0.001) / TILE);
    const y1 = Math.floor(y / TILE);
    const y2 = Math.floor((y + h - 0.001) / TILE);
    for (let ty = y1; ty <= y2; ty += 1) {
      for (let tx = x1; tx <= x2; tx += 1) {
        if (this.solidTile(tx, ty)) return true;
        if (this.tileAt(tx, ty) === T.DOOR_OPEN) return true;
      }
    }
    return false;
  }

  boxesTouch(a, b) {
    return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  }

  pickMob(list) {
    let total = 0;
    for (let i = 0; i < list.length; i += 1) total += list[i][1];
    let r = Math.random() * total;
    for (let i = 0; i < list.length; i += 1) {
      r -= list[i][1];
      if (r <= 0) return list[i][0];
    }
    return list[0][0];
  }

  // Where one of them could stand: the dark stays where the survivor is, and
  // the surface only gives them up once the light has gone.
  spawnKind(tx, ty, underground) {
    const w = this.world.width;
    const h = this.world.height;
    if (tx < 6 || tx >= w - 6 || ty < 6 || ty >= h - 6) return null;
    const surface = this.world.surface ? this.world.surface[tx] || 0 : 0;
    const deep = ty - surface > 3;
    if (deep !== underground) return null;
    if (!deep && this.light > 0.42) return null;
    if (this.tileAt(tx, ty) !== T.AIR || this.tileAt(tx, ty - 1) !== T.AIR) return null;
    if (this.tileAt(tx, ty + 1) === T.WATER) return null;
    let kind = this.pickMob(deep ? MOB_SPAWN.deep : MOB_SPAWN.surface);
    // The ones that walk need something under them. A bat does not.
    if (kind !== 'bat' && !this.solidTile(tx, ty + 1)) kind = 'bat';
    return kind;
  }

  trySpawn() {
    if (this.peaceful) return;
    // The three in their halls are not counted in the crowd of the dark.
    let awake = 0;
    for (let i = 0; i < this.mobs.length; i += 1) {
      if (!this.mobs[i].boss && this.mobs[i].kind !== 'chicken') awake += 1;
    }
    if (awake >= MOB_MAX) return;
    const p = this.p;
    const pcx = (p.x + p.w / 2) / TILE;
    const pcy = (p.y + p.h / 2) / TILE;
    const underground = this.depthBelow() > 3;
    const view = this.viewRect();
    // Never in sight of the survivor, but never so far that the dark is empty.
    for (let attempt = 0; attempt < 10; attempt += 1) {
      const angle = Math.random() * Math.PI * 2;
      const away = 11 + Math.random() * 12;
      const tx = Math.round(pcx + Math.cos(angle) * away);
      const ty = Math.round(pcy + Math.sin(angle) * away);
      const sx = tx * TILE + TILE / 2;
      const sy = ty * TILE + TILE / 2;
      if (sx > view.x - TILE && sx < view.x + view.w + TILE &&
        sy > view.y - TILE && sy < view.y + view.h + TILE) continue;
      const kind = this.spawnKind(tx, ty, underground);
      if (!kind) continue;
      const def = MOB_DEFS[kind];
      const m = {
        kind: kind,
        w: def.w,
        h: def.h,
        x: tx * TILE + (TILE - def.w) / 2,
        y: ty * TILE + TILE - def.h,
        vx: 0,
        vy: 0,
        hp: def.hp,
        face: 1,
        onGround: false,
        dead: false,
        flash: 0,
        touch: 0,
        timer: Math.random() * 4,
        seed: Math.random() * 6.283,
        shoot: 1 + Math.random(),
        hop: Math.random() * 0.4
      };
      if (kind === 'bat') m.y = ty * TILE;
      this.mobs.push(m);
      return;
    }
  }

  // Chickens are the island's own and not the dark's: they come out in daylight
  // and at night, in a peaceful world as much as in any other, and there are
  // never many of them near one place.
  updateCritters(dt) {
    this.chickenTimer -= dt;
    if (this.chickenTimer > 0) return;
    this.chickenTimer = 3.5;
    let near = 0;
    for (let i = 0; i < this.mobs.length; i += 1) {
      if (this.mobs[i].kind === 'chicken') near += 1;
    }
    if (near >= 6) return;
    const p = this.p;
    const pcx = (p.x + p.w / 2) / TILE;
    const pcy = (p.y + p.h / 2) / TILE;
    for (let attempt = 0; attempt < 8; attempt += 1) {
      const angle = Math.random() * Math.PI * 2;
      const away = 9 + Math.random() * 16;
      const tx = Math.round(pcx + Math.cos(angle) * away);
      const ty = Math.round(pcy + Math.sin(angle) * away);
      if (!this.chickenSpot(tx, ty)) continue;
      const def = MOB_DEFS.chicken;
      this.mobs.push({
        kind: 'chicken',
        w: def.w,
        h: def.h,
        x: tx * TILE + (TILE - def.w) / 2,
        y: ty * TILE + TILE - def.h,
        vx: 0,
        vy: 0,
        hp: def.hp,
        face: Math.random() < 0.5 ? -1 : 1,
        onGround: false,
        dead: false,
        flash: 0,
        touch: 0,
        timer: 0,
        seed: Math.random() * 6.283,
        shoot: 1,
        hop: 0,
        wander: 0,
        dir: 0
      });
      return;
    }
  }

  // Where a chicken can stand: on the island's own back, on something solid,
  // with air over it and no water under its feet.
  chickenSpot(tx, ty) {
    const w = this.world.width;
    const h = this.world.height;
    if (tx < 4 || tx >= w - 4 || ty < 6 || ty >= h - 4) return false;
    const surface = this.world.surface ? this.world.surface[tx] || 0 : 0;
    if (ty - surface > 2) return false;
    if (this.tileAt(tx, ty) !== T.AIR || this.tileAt(tx, ty - 1) !== T.AIR) return false;
    if (!this.solidTile(tx, ty + 1)) return false;
    if (this.tileAt(tx, ty + 1) === T.WATER) return false;
    return true;
  }

  // The first of the dark within reach of a point, for a blade or a shot.
  mobAt(wx, wy, r) {
    for (let i = 0; i < this.mobs.length; i += 1) {
      const m = this.mobs[i];
      if (m.dead) continue;
      if (
        Math.abs(m.x + m.w / 2 - wx) <= r + m.w / 2 &&
        Math.abs(m.y + m.h / 2 - wy) <= r + m.h / 2
      ) {
        return m;
      }
    }
    return null;
  }

  // A blow landing on something alive: it flashes, it is knocked back a little
  // and, if that was the last of it, it falls.
  hitMob(m, dmg, fromX) {
    if (!m || m.dead) return;
    m.hp -= dmg;
    m.flash = 0.16;
    // A chicken has something to say about being hit.
    if (m.kind === 'chicken') sfx('cluck');
    if (fromX !== undefined) {
      const away = m.x + m.w / 2 < fromX ? -1 : 1;
      m.x += away * 3;
      m.vy = Math.min(m.vy, -60);
    }
    this.strikeAt(m.x + m.w / 2, m.y + m.h / 2, dmg, 0xffd7c4, dmg < 9);
    if (m.hp <= 0) this.fellMob(m);
  }

  // What it leaves behind, which is the reason to fight it at all.
  fellMob(m) {
    m.dead = true;
    const def = MOB_DEFS[m.kind];
    const keys = Object.keys(def.drops);
    let note = def.name + ' falls:';
    for (let i = 0; i < keys.length; i += 1) {
      const key = keys[i];
      const n = def.drops[key];
      this.mats[key] = (this.mats[key] || 0) + n;
      note += ' ' + n + ' ' + (ITEMS[key] ? ITEMS[key].name.toLowerCase() : key);
    }
    // A boss leaves the set it wore and the blade it carried, which is the one
    // way either of them is ever come by.
    if (def.boss) {
      const gear = BOSS_GEAR[def.boss];
      if (gear) {
        for (let i = 0; i < ARMOUR_SLOTS.length; i += 1) {
          const slot = this.armour[ARMOUR_SLOTS[i].id];
          if (slot.own.indexOf(gear.set) < 0) {
            slot.own.push(gear.set);
            slot.own.sort((a, b) => a - b);
          }
        }
        this.weapons[gear.weapon] = 1;
        this.rebuildHands();
        const lair = this.lairs ? this.lairs[m.lair] : null;
        if (lair) lair.cleared = true;
        this.glows = this.lairGlows();
        const blade = ITEMS[gear.weapon] ? ITEMS[gear.weapon].name.toLowerCase() : 'blade';
        // A hall lets go of the pair it keeps as well as the rest of its kit,
        // and a pair is only ever come by this way.
        let wing = '';
        const pair = BOSS_WINGS[def.boss];
        if (pair && this.accessory.own.indexOf(pair) < 0) {
          this.accessory.own.push(pair);
          this.accessory.own.sort();
          wing = ', and a pair of ' + WINGS[pair].name.toLowerCase();
        }
        note = def.name + ' falls. Its ' + ARMOUR_SET_NAMES[gear.set].toLowerCase() +
          ' set and its ' + blade + ' are yours' + wing;
        this.cameras.main.shake(520, 0.016);
        sfx('shatter');
        haptic('impact');
      }
    }
    this.effects.push({
      type: 'flash',
      x: m.x + m.w / 2,
      y: m.y + m.h / 2,
      life: 0.3,
      max: 0.3,
      color: 0xffb0b0
    });
    this.toast(note);
    sfx('break');
    this.matsChanged();
  }

  // The arrow a skeleton looses: it flies flat and falls like any other.
  mobArrow(m, dx, dy) {
    const d = Math.sqrt(dx * dx + dy * dy) || 1;
    const speed = 300;
    this.shots.push({
      kind: 'arrow',
      hostile: true,
      x: m.x + m.w / 2 + (dx / d) * 8,
      y: m.y + 7,
      vx: (dx / d) * speed,
      vy: (dy / d) * speed - 30,
      dmg: 7,
      rot: 0,
      life: 3
    });
    sfx('bow');
  }

  // ------------------------------------------------------------ rendering --

  computeZoom() {
    const size = this.scale.gameSize;
    // Close enough that the survivor fills a readable part of the screen: about
    // thirteen tiles across and twenty-one down.
    const zx = size.width / (13 * TILE);
    const zy = size.height / (21 * TILE);
    return Phaser.Math.Clamp(Math.min(zx, zy), 1.5, 6);
  }

  buildPool() {
    const size = this.scale.gameSize;
    const zoom = this.cameras.main.zoom || 1;
    const cols = Math.ceil(size.width / (zoom * TILE)) + 4;
    const rows = Math.ceil(size.height / (zoom * TILE)) + 4;
    if (this.slots) {
      for (let i = 0; i < this.slots.length; i += 1) this.slots[i].img.destroy();
    }
    this.slots = [];
    this.poolCols = cols;
    this.poolRows = rows;
    const total = cols * rows;
    for (let i = 0; i < total; i += 1) {
      const img = this.add.image(0, 0, 'tile1').setOrigin(0, 0).setDepth(0).setVisible(false);
      this.slots.push({ img: img, tx: -99999, ty: -99999, id: -1, tint: -1, vis: false });
    }
  }

  updateTiles() {
    if (!this.slots || !this.world) return;
    const cam = this.cameras.main;
    const view = cam.worldView;
    const w = this.world.width;
    const h = this.world.height;
    const tiles = this.world.tiles;
    const surface = this.world.surface;
    const cols = this.poolCols;
    const rows = this.poolRows;
    const x0 = Math.floor(view.x / TILE) - 1;
    const y0 = Math.floor(view.y / TILE) - 1;
    const pcx = this.p.x + this.p.w / 2;
    const pcy = this.p.y + this.p.h / 2;

    // The torches close enough to reach the screen, as flat pixel pairs. Only
    // these few are asked about for each tile, not every torch on the island.
    const lit = [];
    for (let i = 0; i < this.torches.length; i += 1) {
      const t = this.torches[i];
      if (t.tx < x0 - 6 || t.tx > x0 + cols + 6 || t.ty < y0 - 6 || t.ty > y0 + rows + 6) continue;
      lit.push(t.tx * TILE + 8, t.ty * TILE + 8);
    }
    // A doorway of the deep places, and a seal still asleep, both carry a glow
    // of their own down there.
    if (this.glows) {
      for (let i = 0; i < this.glows.length; i += 2) {
        const gtx = this.glows[i] / TILE;
        const gty = this.glows[i + 1] / TILE;
        if (gtx < x0 - 6 || gtx > x0 + cols + 6) continue;
        if (gty < y0 - 6 || gty > y0 + rows + 6) continue;
        lit.push(this.glows[i], this.glows[i + 1]);
      }
    }

    for (let ry = 0; ry < rows; ry += 1) {
      const ty = y0 + ry;
      const my = ((ty % rows) + rows) % rows;
      for (let rx = 0; rx < cols; rx += 1) {
        const tx = x0 + rx;
        const mx = ((tx % cols) + cols) % cols;
        const slot = this.slots[my * cols + mx];

        if (tx < 0 || ty < 0 || tx >= w || ty >= h) {
          if (slot.vis) {
            slot.img.setVisible(false);
            slot.vis = false;
            slot.tx = -99999;
          }
          continue;
        }

        const id = tiles[ty * w + tx];
        if (id === T.AIR) {
          if (slot.vis) {
            slot.img.setVisible(false);
            slot.vis = false;
            slot.tx = -99999;
          }
          continue;
        }

        if (slot.tx !== tx || slot.ty !== ty || slot.id !== id) {
          slot.img.setTexture('tile' + id);
          slot.img.setPosition(tx * TILE, ty * TILE);
          slot.img.setVisible(true);
          slot.img.setAlpha(id === T.WATER ? 0.6 : 1);
          slot.tx = tx;
          slot.ty = ty;
          slot.id = id;
          slot.vis = true;
          slot.tint = -1;
        }

        let shadeIndex = 16;
        if (ty - surface[tx] > 2) {
          const cx = tx * TILE + 8;
          const cy = ty * TILE + 8;
          const dx = cx - pcx;
          const dy = cy - pcy;
          const d = Math.sqrt(dx * dx + dy * dy) / TILE;
          let shade = 1.02 - (d - 2) * 0.095;
          // A torch holds its own pool of light, whichever way the survivor faces.
          for (let i = 0; i < lit.length; i += 2) {
            const lx = cx - lit[i];
            const ly = cy - lit[i + 1];
            const l = 1.02 - (Math.sqrt(lx * lx + ly * ly) / TILE - 2) * 0.17;
            if (l > shade) shade = l;
          }
          if (shade > 1) shade = 1;
          if (shade < 0.14) shade = 0.14;
          shadeIndex = Math.round(shade * 16);
        }
        if (slot.tint !== shadeIndex) {
          slot.img.setTint(SHADE_TINTS[shadeIndex]);
          slot.tint = shadeIndex;
        }
      }
    }
  }

  updateCamera() {
    const p = this.p;
    this.cameras.main.centerOn(p.x + p.w / 2, p.y + p.h / 2 + 8);
  }

  drawScene() {
    const g = this.gfx;
    if (!g) return;
    g.clear();
    if (!this.started || this.dead) {
      if (this.lurkGfx) this.lurkGfx.clear();
      return;
    }
    this.drawAimMark(g);
    this.drawMobs(g);
    this.drawLairs(g);
    this.drawShots(g);
    this.drawPeers(g);
    this.drawPlayer(g);
    this.drawEffects(g);
    this.drawLurkers();
  }

  // The friends in the room, drawn as survivors of their own so a game with
  // someone in it is told at a glance from one without.
  drawPeers(g) {
    if (!this.peers || this.peers.size === 0) return;
    this.peers.forEach((peer) => {
      const x = Math.round(peer.x);
      const y = Math.round(peer.y);
      if (!Number.isFinite(x) || !Number.isFinite(y)) return;
      const step = Math.sin(this.time.now / 70 + peer.id);
      const coat = PEER_COATS[Math.abs(peer.id) % PEER_COATS.length];
      this.drawSurvivor(g, x, y, peer.face, step, coat);
    });
  }

  // Another survivor's body: the same shape as the one on this screen, in the
  // colour the server's number gave them, and with nothing in their hands.
  // What a friend is holding is theirs, and not this screen's to draw.
  drawSurvivor(g, x, y, face, step, coat) {
    const bob = step > 0 ? 1 : 0;
    const lift = Math.round(step * 2);
    g.fillStyle(0x39415c, 1);
    g.fillRect(x + 2, y + 16 + Math.max(0, lift), 3, 5);
    g.fillRect(x + 6, y + 16 + Math.max(0, -lift), 3, 5);
    g.fillStyle(0x2a2f3a, 1);
    g.fillRect(x + 2, y + 20 + Math.max(0, lift), 3, 2);
    g.fillRect(x + 6, y + 20 + Math.max(0, -lift), 3, 2);
    g.fillStyle(coat[0], 1);
    g.fillRect(x + 1, y + 9 - bob, 9, 7);
    g.fillStyle(coat[1], 1);
    g.fillRect(x + 1, y + 14 - bob, 9, 2);
    g.fillStyle(0xf0c090, 1);
    g.fillRect(face > 0 ? x + 9 : x - 1, y + 10 - bob, 2, 5);
    g.fillRect(x + 2, y + 3 - bob, 7, 6);
    g.fillStyle(0x4b2e17, 1);
    g.fillRect(x + 1, y - bob, 9, 4);
    g.fillRect(face > 0 ? x + 1 : x + 8, y + 2 - bob, 2, 3);
    g.fillStyle(0x1b1410, 1);
    g.fillRect(face > 0 ? x + 7 : x + 3, y + 5 - bob, 2, 2);
  }

  drawShots(g) {
    for (let i = 0; i < this.shots.length; i += 1) {
      const s = this.shots[i];
      if (s.kind === 'arrow') {
        const a = s.rot;
        g.lineStyle(1, s.hostile ? 0x9a5a5a : 0xc8b182, 1);
        g.lineBetween(s.x - Math.cos(a) * 7, s.y - Math.sin(a) * 7, s.x, s.y);
        g.fillStyle(s.hostile ? 0xffb0a0 : 0xdfe6ef, 1);
        g.fillRect(Math.round(s.x) - 1, Math.round(s.y) - 1, 2, 2);
      } else if (s.kind === 'shard') {
        const a = s.rot;
        g.lineStyle(1, 0x4fb8e0, 0.7);
        g.lineBetween(
          s.x - Math.cos(a) * 7,
          s.y - Math.sin(a) * 7,
          s.x,
          s.y
        );
        g.fillStyle(0x8fe8ff, 1);
        g.fillRect(Math.round(s.x) - 2, Math.round(s.y) - 2, 4, 4);
        g.fillStyle(0xf0ffff, 1);
        g.fillRect(Math.round(s.x) - 1, Math.round(s.y) - 1, 2, 2);
      } else {
        const r = Math.cos(s.rot) * 5;
        const q = Math.sin(s.rot) * 5;
        g.lineStyle(2, 0xb7bfcc, 1);
        g.lineBetween(s.x - r, s.y - q, s.x + r, s.y + q);
        g.lineBetween(s.x - q * 0.7, s.y + r * 0.7, s.x + q * 0.7, s.y - r * 0.7);
        g.fillStyle(0xffffff, 1);
        g.fillRect(Math.round(s.x) - 1, Math.round(s.y) - 1, 2, 2);
      }
    }

    for (let i = 0; i < this.beams.length; i += 1) {
      const b = this.beams[i];
      const t = Math.max(0, b.life / b.max);
      g.lineStyle(3, 0xff4a86, 0.45 * t);
      g.lineBetween(b.x0, b.y0, b.x1, b.y1);
      g.lineStyle(1, 0xffe3ef, 0.95 * t);
      g.lineBetween(b.x0, b.y0, b.x1, b.y1);
    }

    const gr = this.grapple;
    if (gr) {
      const p = this.p;
      const hx = p.x + (p.face > 0 ? 9 : 2);
      const hy = p.y + 12;
      g.lineStyle(1, 0x9aa4b4, 1);
      g.lineBetween(hx, hy, gr.x, gr.y);
      g.fillStyle(0xb7bfcc, 1);
      g.fillRect(Math.round(gr.x) - 2, Math.round(gr.y) - 2, 4, 4);
      g.fillStyle(0x5c6878, 1);
      g.fillRect(Math.round(gr.x) - 3, Math.round(gr.y) + 2, 2, 2);
      g.fillRect(Math.round(gr.x) + 1, Math.round(gr.y) + 2, 2, 2);
    }
  }

  drawEffects(g) {
    // Where the wings have been, thinning as the trail goes.
    for (let i = 0; i < this.trail.length; i += 1) {
      const t = this.trail[i];
      const k = Math.max(0, t.life / t.max);
      const r = 1 + Math.round((1 - k) * 3);
      g.fillStyle(t.color, 0.45 * k);
      g.fillRect(Math.round(t.x) - r, Math.round(t.y) - r, r * 2, r * 2);
    }
    for (let i = 0; i < this.effects.length; i += 1) {
      const e = this.effects[i];
      const t = Math.max(0, e.life / e.max);
      if (e.type === 'num') {
        this.drawNumber(g, e.text, e.x, e.y, e.color, Math.min(1, t * 2));
      } else if (e.type === 'flash') {
        const r = 3 + (1 - t) * 8;
        g.fillStyle(e.color, 0.4 * t);
        g.fillRect(Math.round(e.x - r), Math.round(e.y - r), r * 2, r * 2);
        g.lineStyle(1, 0xffffff, 0.7 * t);
        g.strokeRect(Math.round(e.x - r) + 0.5, Math.round(e.y - r) + 0.5, r * 2, r * 2);
      } else if (e.type === 'slash') {
        const from = e.a - 1.1;
        const to = e.a + 1.1;
        g.lineStyle(2, e.color, 0.9 * t);
        let lx = e.x + Math.cos(from) * e.r * 0.6;
        let ly = e.y + Math.sin(from) * e.r * 0.6;
        for (let k = 1; k <= 7; k += 1) {
          const a = from + ((to - from) * k) / 7;
          const rad = e.r * (0.6 + 0.4 * Math.sin((Math.PI * k) / 7));
          const nx = e.x + Math.cos(a) * rad;
          const ny = e.y + Math.sin(a) * rad;
          g.lineBetween(lx, ly, nx, ny);
          lx = nx;
          ly = ny;
        }
      }
    }
  }

  // A number small enough to read at this zoom, painted with the pixel font so
  // it belongs to the island rather than to the browser.
  drawNumber(g, text, cx, cy, color, alpha) {
    const w = text.length * 4 - 1;
    let x = Math.round(cx - w / 2);
    const y = Math.round(cy - 2);
    g.fillStyle(color, alpha);
    for (let i = 0; i < text.length; i += 1) {
      const glyph = DIGITS[text.charAt(i)];
      if (glyph) {
        for (let r = 0; r < 5; r += 1) {
          for (let c = 0; c < 3; c += 1) {
            if (glyph[r].charAt(c) === '1') g.fillRect(x + c, y + r, 1, 1);
          }
        }
      }
      x += 4;
    }
  }

  // A seal that is still asleep breathes under the floor of its hall, so a
  // survivor who digs into the dark can see that something is being kept.
  drawLairs(g) {
    if (!this.lairs) return;
    for (let i = 0; i < this.lairs.length; i += 1) {
      const l = this.lairs[i];
      if (l.woken || l.cleared) continue;
      const pulse = 0.5 + 0.5 * Math.sin(this.time.now / 620 + i);
      g.fillStyle(0x9fe8ff, 0.08 + pulse * 0.1);
      g.fillCircle(l.cx * TILE + 8, l.floorY * TILE + 8, 20 + pulse * 5);
    }
  }

  drawAimMark(g) {
    const t = this.aimTile();
    if (t.x < 0 || t.y < 0 || t.x >= this.world.width || t.y >= this.world.height) return;
    const item = this.held();
    const id = this.tileAt(t.x, t.y);
    let color = 0xffffff;
    if (item.kind === 'tool' && id !== T.AIR) {
      const def = TILE_DEFS[id];
      if (def.tool && def.tool !== item.tool) color = 0xff6b5a;
      else if ((def.tier || 1) > (item.tier || 1)) color = 0xff6b5a;
    }
    g.lineStyle(1, color, 0.85);
    g.strokeRect(t.x * TILE + 0.5, t.y * TILE + 0.5, TILE - 1, TILE - 1);

    if (this.mining.p > 0.02) {
      const mx = this.mining.tx * TILE;
      const my = this.mining.ty * TILE;
      g.fillStyle(0xffffff, 0.14 + this.mining.p * 0.3);
      g.fillRect(mx + 2, my + 2, TILE - 4, TILE - 4);
      g.lineStyle(1, 0x1b1208, 0.7);
      g.lineBetween(mx + 4, my + 3, mx + 4 + 8 * this.mining.p, my + 12);
      g.lineBetween(mx + 12, my + 4, mx + 12 - 6 * this.mining.p, my + 13);
    }
  }

  // Where the arm hangs when nothing is being swung: along the cursor, so an aim
  // above, below or on the slant reads off the survivor as well as off the mark.
  restAngle(face) {
    const p = this.p;
    const dx = this.aim.wx - (p.x + p.w / 2);
    const dy = this.aim.wy - (p.y + p.h / 2);
    if (!this.pointerAimed && !this.keyAim) return face > 0 ? -0.55 : Math.PI + 0.55;
    if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return face > 0 ? -0.55 : Math.PI + 0.55;
    return Math.atan2(dy, dx);
  }

  // What the dark brings, drawn in the same pixels as everything else.
  drawMobs(g) {
    for (let i = 0; i < this.mobs.length; i += 1) {
      const m = this.mobs[i];
      if (m.dead) continue;
      const x = Math.round(m.x);
      const y = Math.round(m.y);
      if (m.boss) {
        this.drawBoss(g, m);
      } else if (m.kind === 'slime') {
        // The blob is round in the air and squashed when it lands.
        const squash = m.onGround || m.vy > 40 ? 1 : 0.82;
        const h = Math.max(6, Math.round(m.h * squash));
        const top = y + m.h - h;
        g.fillStyle(0x1f5330, 1);
        g.fillRect(x, top + 1, m.w, h - 1);
        g.fillStyle(0x479c4a, 1);
        g.fillRect(x + 1, top + 2, m.w - 2, Math.max(2, h - 4));
        g.fillStyle(0x6ac464, 1);
        g.fillRect(x + 2, top + 2, 3, 2);
        g.fillStyle(0x0c1a12, 1);
        g.fillRect(x + 3, top + 4, 2, 2);
        g.fillRect(x + m.w - 5, top + 4, 2, 2);
      } else if (m.kind === 'bat') {
        const flap = Math.sin(m.timer * 16) > 0 ? 0 : 3;
        // A violet body between two wings, light enough that the bat is a bat
        // and not a piece of the night with teeth in it.
        g.fillStyle(0x4a3d63, 1);
        g.fillRect(x + 1, y + flap, 3, 3);
        g.fillRect(x + 8, y + flap, 3, 3);
        g.fillStyle(0x5b4b78, 1);
        g.fillRect(x + 4, y + 3, 4, 6);
        g.fillStyle(0x2f2640, 1);
        g.fillRect(x + 4, y + 8, 4, 1);
        g.fillStyle(0xffc04a, 1);
        g.fillRect(x + 4, y + 4, 1, 2);
        g.fillRect(x + 7, y + 4, 1, 2);
      } else if (m.kind === 'chicken') {
        // A plump white bird with a red comb, two thin legs and a beak that
        // goes down now and then to peck.
        const peck = Math.sin(m.timer * 7) > 0.75 ? 2 : 0;
        const head = m.face > 0 ? 6 : 2;
        g.fillStyle(0xd8a03a, 1);
        g.fillRect(x + 3, y + 9, 1, 2);
        g.fillRect(x + 6, y + 9, 1, 2);
        g.fillStyle(0xe8e2d4, 1);
        g.fillRect(x + 1, y + 3, 8, 6);
        g.fillStyle(0xf6f2e8, 1);
        g.fillRect(x + 2, y + 4, 6, 3);
        g.fillStyle(0xc9c2b0, 1);
        g.fillRect(x + 1, y + 8, 8, 1);
        g.fillStyle(0xf2f0e8, 1);
        g.fillRect(x + head, y + 1 + peck, 3, 4);
        g.fillStyle(0xd23a2a, 1);
        g.fillRect(x + head, y + peck, 2, 2);
        g.fillStyle(0xf2b23a, 1);
        g.fillRect(x + (m.face > 0 ? head + 3 : head - 2), y + 2 + peck, 2, 1);
        g.fillStyle(0x1b1410, 1);
        g.fillRect(x + head + (m.face > 0 ? 1 : 0), y + 2 + peck, 1, 1);
      } else if (m.kind === 'worm') {
        g.fillStyle(0xc3a48c, 1);
        for (let k = 0; k < 3; k += 1) {
          g.fillRect(x + 1 + k * 4, y + 3 + (k % 2), 4, 6);
        }
        g.fillStyle(0x8a6a52, 1);
        g.fillRect(x + m.w - 3, y + 3, 3, 5);
        g.fillStyle(0x2a1c14, 1);
        g.fillRect(x + m.w - 2, y + 4, 2, 2);
      } else {
        // A skeleton: skull, ribs, and a bow it bends when it looses one.
        g.fillStyle(0xe9e4d6, 1);
        g.fillRect(x + 2, y + 1, 7, 5);
        g.fillRect(x + 3, y + 6, 2, 3);
        g.fillRect(x + 3, y + 10, 5, 4);
        g.fillRect(x + 2, y + 14, 2, 7);
        g.fillRect(x + 7, y + 14, 2, 7);
        g.fillStyle(0x1b1410, 1);
        g.fillRect(x + 3, y + 3, 2, 2);
        g.fillRect(x + 6, y + 3, 2, 2);
        g.fillStyle(0xb8b2a4, 1);
        g.fillRect(x + 3, y + 11, 5, 1);
        g.fillRect(x + 2, y + 9, 2, 5);
        g.fillRect(x + 8, y + 9, 2, 5);
        g.lineStyle(1, 0x8a5a2b, 1);
        const bx = m.face > 0 ? x + 10 : x + 1;
        g.lineBetween(bx, y + 2, bx, y + 12);
        g.lineStyle(1, 0xdfe6ef, 1);
        g.lineBetween(bx, y + 2, bx + m.face * 3, y + 7);
        g.lineBetween(bx, y + 12, bx + m.face * 3, y + 7);
      }
      if (m.flash > 0) {
        g.fillStyle(0xffffff, Math.min(0.7, m.flash * 4));
        g.fillRect(x, y, m.w, m.h);
      }
    }
  }

  // The night is laid over the world, and a monster under it is a shadow until
  // it is already on top of a survivor. So what the dark brings is drawn once
  // more above the dark: the light of its eyes, and a breath of the body around
  // them, as strong as the night is deep.
  drawLurkers() {
    const g = this.lurkGfx;
    if (!g) return;
    g.clear();
    if (!this.mobs) return;
    // The same dark the night layer is drawn with, and none of it deep under
    // the island, where the halls keep their own glows.
    const reach = Phaser.Math.Clamp(1 - Math.max(0, this.depthBelow() - 3) / 8, 0, 1);
    const dark = (1 - this.light) * reach;
    if (dark < 0.04) return;
    const a = Math.min(1, dark * 1.8);
    for (let i = 0; i < this.mobs.length; i += 1) {
      const m = this.mobs[i];
      if (m.dead) continue;
      const look = MOB_EYES[m.kind];
      if (!look) continue;
      const x = Math.round(m.x);
      const y = Math.round(m.y);
      // A blob in the air is squashed, and its eyes go down with it.
      let oy = 0;
      if (m.kind === 'slime') {
        const squash = m.onGround || m.vy > 40 ? 1 : 0.82;
        oy = m.h - Math.max(6, Math.round(m.h * squash));
      }
      // The widest and faintest ring of its own colour goes on first, so the
      // shape of the thing shows before the light of its eyes does.
      for (let k = 3; k >= 1; k -= 1) {
        g.fillStyle(look.glow, 0.055 * a);
        g.fillRect(x - k * 2, y + oy - k * 2, m.w + k * 4, m.h - oy + k * 4);
      }
      // Then the eyes: a soft shine, the light itself, and its brightest point.
      for (let e = 0; e < look.eyes.length; e += 1) {
        const ex = x + look.eyes[e][0];
        const ey = y + oy + look.eyes[e][1];
        g.fillStyle(look.color, 0.22 * a);
        g.fillRect(ex - 1, ey - 1, 4, 4);
        g.fillStyle(look.color, 0.55 * a);
        g.fillRect(ex, ey, 2, 2);
        g.fillStyle(0xffffff, 0.8 * a);
        g.fillRect(ex, ey, 1, 1);
      }
      // A blow landed in the dark still has to show where it landed.
      if (m.flash > 0) {
        g.fillStyle(0xffffff, Math.min(0.55, m.flash * 3));
        g.fillRect(x, y, m.w, m.h);
      }
    }
  }

  // What each of the halls keeps, drawn as the shape it comes at a survivor as.
  drawBoss(g, m) {
    const x = Math.round(m.x);
    const y = Math.round(m.y);
    const w = m.w;
    const h = m.h;
    const rage = m.phase === 2;
    if (m.kind === 'warden') {
      // A hulk of wet stone, with weed over its shoulders and two lamps set
      // into its head.
      g.fillStyle(0x1d3b4c, 1);
      g.fillRect(x + 1, y + 6, w - 2, h - 6);
      g.fillStyle(0x2d5c74, 1);
      g.fillRect(x + 3, y + 9, w - 6, h - 12);
      g.fillStyle(0x3a7a94, 1);
      g.fillRect(x + 4, y + 16, w - 8, 3);
      g.fillStyle(0x22485c, 1);
      g.fillRect(x + 4, y, w - 8, 9);
      g.fillStyle(rage ? 0xff7048 : 0x8ff0ff, 1);
      g.fillRect(x + 6, y + 3, 3, 3);
      g.fillRect(x + w - 9, y + 3, 3, 3);
      g.fillStyle(0x2fa86a, 1);
      g.fillRect(x + 2, y - 2, 3, 5);
      g.fillRect(x + w - 5, y - 2, 3, 5);
      g.fillRect(x + 9, y - 3, 2, 4);
    } else if (m.kind === 'seraph') {
      // A tall pale figure, a ring behind its head and shards off its back.
      g.fillStyle(0xd8e4f2, 1);
      g.fillRect(x + 5, y + 2, w - 10, h - 4);
      g.fillStyle(0xf6fbff, 1);
      g.fillRect(x + 7, y + 5, w - 14, h - 12);
      g.fillStyle(0xf2d877, 1);
      g.fillRect(x + 3, y - 3, w - 6, 2);
      g.fillRect(x + 4, y - 1, 2, 2);
      g.fillRect(x + w - 6, y - 1, 2, 2);
      g.fillStyle(rage ? 0xff8a4a : 0x8fdcff, 1);
      g.fillRect(x + 8, y + 7, 2, 3);
      g.fillRect(x + w - 10, y + 7, 2, 3);
      g.fillStyle(0x8fe8ff, 1);
      g.fillRect(x + 2, y + 9, 3, 6);
      g.fillRect(x + w - 5, y + 9, 3, 6);
    } else {
      // A giant of old bone: a horned skull over a ribcage.
      g.fillStyle(0xcfc7ae, 1);
      g.fillRect(x + 3, y + 2, w - 6, 8);
      g.fillRect(x + 5, y + 10, w - 10, h - 14);
      g.fillStyle(0x9c9280, 1);
      for (let k = 0; k < 4; k += 1) {
        g.fillRect(x + 5, y + 13 + k * 4, w - 10, 1);
      }
      g.fillStyle(0xe8e0c8, 1);
      g.fillRect(x, y, 3, 4);
      g.fillRect(x + w - 3, y, 3, 4);
      g.fillStyle(rage ? 0xff6a4a : 0x3a2a1a, 1);
      g.fillRect(x + 5, y + 4, 3, 3);
      g.fillRect(x + w - 8, y + 4, 3, 3);
    }
  }

  drawPlayer(g) {
    const p = this.p;
    const x = Math.round(p.x);
    const y = Math.round(p.y);
    const f = p.face;
    const walking = Math.abs(p.vx) > 16 && p.onGround;
    const step = walking ? Math.sin(this.time.now / 70) : 0;
    const bob = walking ? (Math.cos(this.time.now / 70) > 0 ? 1 : 0) : 0;

    // Behind everything else, what one of the halls has put on their back.
    const wings = this.wingsOn();
    if (wings) this.drawWings(g, wings, x, y, f, bob);

    // legs and boots
    g.fillStyle(0x39415c, 1);
    g.fillRect(x + 2, y + 16 + Math.max(0, step), 3, 5);
    g.fillRect(x + 6, y + 16 + Math.max(0, -step), 3, 5);
    g.fillStyle(0x2a2f3a, 1);
    g.fillRect(x + 2, y + 20 + Math.max(0, step), 3, 2);
    g.fillRect(x + 6, y + 20 + Math.max(0, -step), 3, 2);

    // body
    g.fillStyle(0x2e7bb5, 1);
    g.fillRect(x + 1, y + 9 - bob, 9, 7);
    g.fillStyle(0x245f8c, 1);
    g.fillRect(x + 1, y + 14 - bob, 9, 2);

    // arm
    g.fillStyle(0xf0c090, 1);
    g.fillRect(f > 0 ? x + 9 : x - 1, y + 10 - bob, 2, 5);

    // head
    g.fillStyle(0xf0c090, 1);
    g.fillRect(x + 2, y + 3 - bob, 7, 6);
    g.fillStyle(0x4b2e17, 1);
    g.fillRect(x + 1, y - bob, 9, 4);
    g.fillRect(f > 0 ? x + 1 : x + 8, y + 2 - bob, 2, 3);
    g.fillStyle(0x1b1410, 1);
    g.fillRect(f > 0 ? x + 7 : x + 3, y + 5 - bob, 2, 2);

    // what the armour looks like from outside: the set's colour over the body
    const legsWorn = this.armour.legs.worn;
    if (legsWorn) {
      g.fillStyle(ARMOUR_TINT[legsWorn] || 0x9aa4b4, 1);
      g.fillRect(x + 2, y + 16 + Math.max(0, step), 3, 4);
      g.fillRect(x + 6, y + 16 + Math.max(0, -step), 3, 4);
    }
    const chestWorn = this.armour.chest.worn;
    if (chestWorn) {
      g.fillStyle(ARMOUR_TINT[chestWorn] || 0x9aa4b4, 1);
      g.fillRect(x + 1, y + 9 - bob, 9, 5);
      g.fillStyle(0x1b1410, 0.22);
      g.fillRect(x + 1, y + 13 - bob, 9, 1);
    }
    const headWorn = this.armour.head.worn;
    if (headWorn) {
      g.fillStyle(ARMOUR_TINT[headWorn] || 0x9aa4b4, 1);
      g.fillRect(x + 1, y + 1 - bob, 9, 4);
      g.fillRect(x + 1, y + 5 - bob, 2, 3);
      g.fillRect(x + 8, y + 5 - bob, 2, 3);
      g.fillStyle(0x1b1410, 0.25);
      g.fillRect(x + 4, y + 5 - bob, 3, 2);
    }

    // what they are holding
    const item = this.held();
    const hx = x + (f > 0 ? 9 : 2);
    const hy = y + 12 - bob;
    const phase = this.swing > 0 ? 1 - this.swing / this.swingDur : -1;
    const rest = this.restAngle(f);
    let angle;
    if (phase >= 0) {
      // The sweep turns the way the arm is already pointing, so a blow on the
      // slant cuts across that slant instead of across the survivor's chest.
      const turn = Math.cos(rest) >= 0 ? 1 : -1;
      angle = rest + turn * (-0.8 + phase * 2.4);
    } else {
      angle = rest;
    }

    if (item.kind === 'tool') {
      const len = 13;
      const ex = hx + Math.cos(angle) * len;
      const ey = hy + Math.sin(angle) * len;
      g.lineStyle(2, 0x8a5a2b, 1);
      g.lineBetween(hx, hy, ex, ey);
      const head = TIER_COLOR[item.tier] || TIER_COLOR[1];
      g.fillStyle(head, 1);
      g.fillRect(ex - 2, ey - 2, 4, 4);
      g.fillStyle(0xeef2f8, 1);
      g.fillRect(ex - 1, ey - 2, 2, 2);
    } else if (item.kind === 'block') {
      let face = 0xb9834a;
      let edge = 0x8a5d30;
      if (item.tile === T.STONE) { face = 0x7f8a99; edge = 0x5c6878; }
      else if (item.tile === T.DIRT) { face = 0x8a5a34; edge = 0x6d4527; }
      else if (item.tile === T.TABLE) { face = 0xc99559; edge = 0x8a5d30; }
      else if (item.tile === T.TORCH) { face = 0xf0a13a; edge = 0x8a5a2b; }
      else if (item.tile === T.DOOR) { face = 0x9c6b38; edge = 0x5e3a1a; }
      else if (item.tile === T.BEDROLL) { face = 0xd9c39a; edge = 0xc05a44; }
      else if (item.tile === T.CAMPFIRE) { face = 0xf0a13a; edge = 0x8a5a2b; }
      else if (item.tile === T.POT) { face = 0x4a5058; edge = 0x272c31; }
      else if (item.tile === T.CHEST) { face = 0xb9834a; edge = 0x6b7480; }
      else if (item.tile === T.SAPLING) { face = 0x5fbf3f; edge = 0x6f5226; }
      g.fillStyle(face, 1);
      g.fillRect(hx - 1, hy - 1, 5, 5);
      g.fillStyle(edge, 1);
      g.fillRect(hx - 1, hy + 2, 5, 2);
    } else if (item.kind === 'food') {
      // A morsel in the hand, in the colour of what it is.
      let face = 0xc22a3a;
      if (item.id === 'chicken') face = 0xe8b8a8;
      else if (item.id === 'roast') face = 0xb06a2c;
      else if (item.id === 'jam') face = 0xb03a4a;
      else if (item.id === 'stew') face = 0xc4762a;
      g.fillStyle(face, 1);
      g.fillRect(hx - 1, hy - 1, 4, 4);
      g.fillStyle(0xf6efdc, 1);
      g.fillRect(hx, hy - 2, 1, 1);
    } else if (item.kind === 'weapon') {
      const steel = item.color ||
        (item.weapon === 'sword' ? TIER_COLOR[item.tier] || 0xffffff : 0x9aa4b4);
      if (item.blade) {
        const ex = hx + Math.cos(angle) * 17;
        const ey = hy + Math.sin(angle) * 17;
        g.lineStyle(2, steel, 1);
        g.lineBetween(hx, hy, ex, ey);
        const gx = hx + Math.cos(angle) * 5;
        const gy = hy + Math.sin(angle) * 5;
        g.lineStyle(2, 0xc9a24f, 1);
        g.lineBetween(
          gx - Math.sin(angle) * 3,
          gy + Math.cos(angle) * 3,
          gx + Math.sin(angle) * 3,
          gy - Math.cos(angle) * 3
        );
        g.lineStyle(2, 0x6f451f, 1);
        g.lineBetween(hx, hy, gx, gy);
      } else if (item.weapon === 'bow') {
        const bx = x + (f > 0 ? 10 : 0);
        const by = y + 6 - bob;
        const pull = this.swing > 0 ? (this.swing / this.swingDur) * 4 : 0;
        g.lineStyle(2, 0x8a5a2b, 1);
        g.lineBetween(bx, by, bx + f * 3, by + 6);
        g.lineBetween(bx, by + 12, bx + f * 3, by + 6);
        g.lineStyle(1, 0xdfe6ef, 1);
        g.lineBetween(bx, by, bx - f * pull, by + 6);
        g.lineBetween(bx, by + 12, bx - f * pull, by + 6);
      } else if (item.weapon === 'laser') {
        g.fillStyle(0x4a5568, 1);
        g.fillRect(x + (f > 0 ? 8 : -3), y + 9 - bob, 6, 4);
        g.fillStyle(0xff5a4a, 1);
        g.fillRect(x + (f > 0 ? 14 : -5), y + 10 - bob, 2, 2);
        if (this.swing > 0) {
          g.fillStyle(0xffd0e4, 0.8);
          g.fillRect(x + (f > 0 ? 15 : -7), y + 9 - bob, 3, 3);
        }
      } else if (item.weapon === 'shuriken') {
        g.fillStyle(0xb7bfcc, 1);
        g.fillRect(hx - 2, hy, 5, 1);
        g.fillRect(hx, hy - 2, 1, 5);
      } else if (item.weapon === 'grapple') {
        g.fillStyle(0xb7bfcc, 1);
        g.fillRect(hx - 1, hy - 1, 3, 3);
        g.fillStyle(0x8b95a6, 1);
        g.fillRect(hx, hy + 2, 1, 2);
      }
    }
  }

  // A pair of wings drawn on the survivor's back, before them so it sits behind:
  // feathers for the Seraph's and a bat's membrane for the Warden's, both beating
  // whether they carry anyone or not.
  drawWings(g, wings, x, y, f, bob) {
    const back = f > 0 ? -1 : 1;
    const sx = x + (f > 0 ? 3 : 8);
    const sy = y + 11 - bob;
    const beat = Math.sin((this.time.now / 1000) * wings.beat * Math.PI * 2);
    // Held out while it carries them, and only beating while they walk.
    const spread = (this.p.flying ? 10 : 6) + Math.round(beat * 2);
    const lift = (this.p.flying ? 5 : 2) + Math.round(beat * 2);

    if (wings.style === 'feather') {
      // Three rows of feathers, the longest at the bottom and the tips rising.
      g.fillStyle(wings.tint, 1);
      for (let i = 0; i < 3; i += 1) {
        const len = Math.max(2, spread - i * 2);
        const rowY = sy - 4 + i * 3 - Math.round((lift * (3 - i)) / 3);
        g.fillRect(Math.min(sx, sx + back * len), rowY, len, 3);
      }
      g.fillStyle(wings.light, 1);
      g.fillRect(Math.min(sx, sx + back * spread), sy - 7 - lift, 2, 3);
      g.fillRect(Math.min(sx, sx + back * (spread - 2)), sy + 3, 2, 2);
    } else {
      // A membrane stretched between the fingers of it.
      g.fillStyle(wings.tint, 1);
      g.fillRect(Math.min(sx, sx + back * spread), sy - 6 - lift, spread, 5);
      g.fillRect(
        Math.min(sx, sx + back * (spread - 2)),
        sy - 1 - lift,
        Math.max(2, spread - 3),
        4
      );
      g.lineStyle(1, wings.light, 1);
      g.lineBetween(sx, sy - 1, sx + back * spread, sy - 7 - lift);
      g.lineBetween(sx, sy + 1, sx + back * spread, sy + 4 - lift);
    }
  }

  // -------------------------------------------------------------- update ---

  update(time, delta) {
    this.dt = Math.min(delta, 50) / 1000;
    // The band keeps playing while the crafting book is open, so it is fed
    // before anything else has a say in the frame.
    pumpMusic();
    if (!this.started || this.dead || this.paused) {
      if (this.started && this.paused) this.drawScene();
      return;
    }

    if (this.doorCool > 0) this.doorCool = Math.max(0, this.doorCool - this.dt);
    if (this.attackCool > 0) this.attackCool = Math.max(0, this.attackCool - this.dt);
    if (this.ammoTimer > 0) this.ammoTimer = Math.max(0, this.ammoTimer - this.dt);
    for (let i = 0; i < this.numKeys.length; i += 1) {
      if (this.edge('num' + i, this.numKeys[i].isDown)) this.selectSlot(i);
    }

    this.pollInput();
    this.updateAimPoint();

    if (this.using && !this.resting) this.use();
    else if (this.mining.p > 0) this.mining.p = Math.max(0, this.mining.p - this.dt * 2);

    this.movePlayer(this.dt);
    this.updateDoors(this.dt);
    this.updateSound();
    this.updateSky();
    this.updateMobs(this.dt);
    this.updateCritters(this.dt);
    this.updateLairs();
    this.updateBushes();
    this.updateSaplings();
    this.updateHunger(this.dt);
    this.updateShots(this.dt);
    this.updateGrapple(this.dt);
    this.updateEffects(this.dt);
    this.tickNet();
    this.updateCamera();
    this.updateTiles();
    this.drawScene();
    this.swing = Math.max(0, this.swing - this.dt);
    this.refreshHud();

    // The island is written down as it is played, so a phone that takes the game
    // away without a word still has the island when it comes back.
    this.saveTimer += this.dt;
    if (this.saveTimer >= SAVE_EVERY) {
      this.saveTimer = 0;
      this.saveIsland();
    }
  }

  onResize() {
    const size = this.scale.gameSize;
    this.cameras.resize(size.width, size.height);
    if (this.started) {
      this.cameras.main.setZoom(this.computeZoom());
      this.buildPool();
    }
  }
}
