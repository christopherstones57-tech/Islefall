// The island's voice: a small synthesiser for the effects and a slow, sparse
// band for the music. Nothing is loaded, because there is nothing to load:
// every tone is built from an oscillator, and every hit, dig and footstep from
// a handful of noise, at the moment it is played.
//
// A browser will not make a sound until something has been touched, so
// unlockAudio() is called from the first finger or key that lands on the page.

let ctx = null;
let master = null;
let sfxBus = null;
let musicBus = null;
let noiseBuffer = null;
let enabled = true;

function audioContext() {
  if (ctx) return ctx;
  const Ctor = window.AudioContext || window.webkitAudioContext;
  if (!Ctor) return null;
  try {
    ctx = new Ctor();
  } catch (err) {
    ctx = null;
    return null;
  }

  master = ctx.createGain();
  master.gain.value = enabled ? 0.9 : 0;
  master.connect(ctx.destination);

  sfxBus = ctx.createGain();
  sfxBus.gain.value = 0.85;
  sfxBus.connect(master);

  musicBus = ctx.createGain();
  musicBus.gain.value = 0;
  musicBus.connect(master);

  // One second of noise, reused by every hit, dig, step and splash there is.
  const frames = Math.floor(ctx.sampleRate);
  noiseBuffer = ctx.createBuffer(1, frames, ctx.sampleRate);
  const data = noiseBuffer.getChannelData(0);
  for (let i = 0; i < frames; i += 1) data[i] = Math.random() * 2 - 1;

  return ctx;
}

export function unlockAudio() {
  const c = audioContext();
  if (!c) return;
  if (c.state === 'suspended') {
    const running = c.resume();
    if (running && running.catch) running.catch(() => {});
  }
}

export function setSound(on) {
  enabled = !!on;
  if (!ctx || !master) {
    if (enabled) unlockAudio();
    return;
  }
  const t = ctx.currentTime;
  master.gain.cancelScheduledValues(t);
  master.gain.setTargetAtTime(enabled ? 0.9 : 0, t, 0.04);
  if (enabled) unlockAudio();
}

export function soundEnabled() {
  return enabled;
}

// The shape of one sound: on over the attack, then away again by its end.
function shape(gain, t, peak, attack, total) {
  const a = Math.min(Math.max(0.004, attack || 0.005), Math.max(0.01, total * 0.5));
  gain.setValueAtTime(0.0001, t);
  gain.exponentialRampToValueAtTime(Math.max(0.0008, peak), t + a);
  gain.exponentialRampToValueAtTime(0.0001, t + Math.max(a + 0.02, total));
}

// One oscillator: a note, a thump, a creak or a zap, depending on the shape it
// is given.
function tone(o) {
  const t = ctx.currentTime + (o.when || 0);
  const dur = Math.max(0.03, o.dur || 0.2);
  const osc = ctx.createOscillator();
  osc.type = o.type || 'sine';
  const freq = Math.max(20, o.freq || 220);
  osc.frequency.setValueAtTime(freq, t);
  if (o.to && o.to !== freq) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.to), t + dur);
  }
  let out = osc;
  if (o.low) {
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = o.low;
    out.connect(lp);
    out = lp;
  }
  const gain = ctx.createGain();
  shape(gain.gain, t, o.gain || 0.2, o.attack, dur);
  out.connect(gain);
  gain.connect(o.bus || sfxBus);
  osc.start(t);
  osc.stop(t + dur + 0.05);
}

// A band of noise, which is what almost everything solid sounds like when it is
// struck, dug or fallen onto.
function noise(o) {
  if (!noiseBuffer) return;
  const t = ctx.currentTime + (o.when || 0);
  const dur = Math.max(0.03, o.dur || 0.15);
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer;
  src.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = o.filter || 'bandpass';
  filter.frequency.setValueAtTime(Math.max(40, o.freq || 900), t);
  if (o.to) filter.frequency.exponentialRampToValueAtTime(Math.max(40, o.to), t + dur);
  filter.Q.value = o.q || 1;
  const gain = ctx.createGain();
  shape(gain.gain, t, o.gain || 0.2, o.attack, dur);
  src.connect(filter);
  filter.connect(gain);
  gain.connect(o.bus || sfxBus);
  src.start(t);
  src.stop(t + dur + 0.05);
}

// ------------------------------------------------------------------ effects --

const SOUNDS = {
  // An axe in a trunk: hollow, wooden, gone as soon as it lands.
  chop() {
    noise({ dur: 0.09, gain: 0.3, freq: 520, to: 240, q: 1.2 });
    tone({ type: 'triangle', freq: 190, to: 120, dur: 0.13, gain: 0.22 });
  },
  // A spade in sand or soil: soft and dull, no ring to it.
  dig() {
    noise({ dur: 0.13, gain: 0.26, freq: 700, to: 260, q: 0.7, filter: 'lowpass' });
  },
  // A pick on stone: bright grit with a thin ring under it.
  stone() {
    noise({ dur: 0.07, gain: 0.28, freq: 2200, to: 1400, q: 2 });
    tone({ type: 'square', freq: 900, to: 700, dur: 0.05, gain: 0.05, low: 3000 });
  },
  // The block gives way: a crack and a puff of grit.
  break() {
    noise({ dur: 0.2, gain: 0.32, freq: 1500, to: 320, q: 0.8 });
    tone({ type: 'triangle', freq: 240, to: 90, dur: 0.18, gain: 0.2 });
  },
  // A trunk on its way down, and then the whole tree landing.
  tree() {
    tone({ type: 'sawtooth', freq: 220, to: 90, dur: 0.5, gain: 0.1, low: 700 });
    noise({ dur: 0.7, gain: 0.26, freq: 700, to: 180, q: 0.6, filter: 'lowpass', when: 0.26 });
    noise({ dur: 0.3, gain: 0.16, freq: 1800, to: 600, q: 0.9, when: 0.26 });
  },
  // A block set down: a wooden knock.
  place() {
    tone({ type: 'triangle', freq: 320, to: 210, dur: 0.1, gain: 0.18 });
    noise({ dur: 0.06, gain: 0.16, freq: 900, q: 1.5 });
  },
  // Something made: three notes rising out of the workbench.
  craft() {
    tone({ type: 'triangle', freq: 392, dur: 0.16, gain: 0.12 });
    tone({ type: 'triangle', freq: 523, dur: 0.16, gain: 0.12, when: 0.1 });
    tone({ type: 'triangle', freq: 659, dur: 0.26, gain: 0.12, when: 0.2 });
  },
  // A blade through empty air.
  swing() {
    noise({ dur: 0.16, gain: 0.15, freq: 600, to: 2400, q: 0.6 });
  },
  // A blow landing on something that gives.
  hit() {
    noise({ dur: 0.16, gain: 0.36, freq: 900, to: 200, q: 0.6, filter: 'lowpass' });
    tone({ type: 'sine', freq: 150, to: 70, dur: 0.2, gain: 0.32 });
  },
  // The smallest hit there is: a hot little tick.
  tick() {
    noise({ dur: 0.04, gain: 0.16, freq: 2600, q: 2 });
    tone({ type: 'square', freq: 1200, to: 1600, dur: 0.04, gain: 0.05, low: 4000 });
  },
  // The hook biting into stone: metal on rock.
  bite() {
    noise({ dur: 0.1, gain: 0.24, freq: 3000, to: 1200, q: 3 });
    tone({ type: 'square', freq: 700, to: 500, dur: 0.09, gain: 0.06, low: 2600 });
  },
  // A bowstring let go.
  bow() {
    tone({ type: 'triangle', freq: 320, to: 140, dur: 0.16, gain: 0.16 });
    noise({ dur: 0.08, gain: 0.1, freq: 3000, q: 2 });
  },
  // A shuriken leaving the hand: thin air cut in a hurry.
  throw() {
    noise({ dur: 0.2, gain: 0.12, freq: 1400, to: 3600, q: 3 });
  },
  // The laser, which is all top and no bottom.
  laser() {
    tone({ type: 'sawtooth', freq: 1800, to: 300, dur: 0.12, gain: 0.1, low: 2600 });
    tone({ type: 'square', freq: 900, to: 240, dur: 0.1, gain: 0.04, when: 0.01 });
  },
  // The hook fired: rope running out through a hand.
  hook() {
    noise({ dur: 0.16, gain: 0.15, freq: 2600, to: 800, q: 2 });
    tone({ type: 'square', freq: 620, to: 420, dur: 0.12, gain: 0.06, low: 2200 });
  },
  // Both feet leaving the ground.
  jump() {
    tone({ type: 'sine', freq: 260, to: 420, dur: 0.1, gain: 0.08 });
  },
  // Both feet back on it.
  land() {
    noise({ dur: 0.14, gain: 0.24, freq: 500, to: 140, q: 0.6, filter: 'lowpass' });
    tone({ type: 'sine', freq: 130, to: 70, dur: 0.16, gain: 0.18 });
  },
  // The sea taking the survivor, or giving them back.
  splash() {
    noise({ dur: 0.32, gain: 0.28, freq: 2600, to: 500, q: 0.5 });
    noise({ dur: 0.5, gain: 0.13, freq: 900, to: 200, q: 0.4, filter: 'lowpass', when: 0.05 });
  },
  // A blow that got through the armour.
  hurt() {
    tone({ type: 'sawtooth', freq: 220, to: 110, dur: 0.22, gain: 0.16, low: 1400 });
    noise({ dur: 0.18, gain: 0.28, freq: 800, to: 200, q: 0.6, filter: 'lowpass' });
  },
  // The island winning.
  die() {
    tone({ type: 'triangle', freq: 330, to: 300, dur: 0.3, gain: 0.16 });
    tone({ type: 'triangle', freq: 262, dur: 0.32, gain: 0.15, when: 0.18 });
    tone({ type: 'triangle', freq: 196, dur: 0.9, gain: 0.17, when: 0.38, low: 1200 });
  },
  // A door on its hinges.
  door() {
    tone({ type: 'sawtooth', freq: 260, to: 180, dur: 0.3, gain: 0.06, low: 900 });
    noise({ dur: 0.3, gain: 0.1, freq: 500, to: 300, q: 1.4 });
  },
  // Something very old waking up in the dark: a low roar that keeps going.
  roar() {
    tone({ type: 'sawtooth', freq: 128, to: 62, dur: 0.9, gain: 0.22, low: 900, attack: 0.06 });
    tone({ type: 'triangle', freq: 74, to: 48, dur: 1.1, gain: 0.18, when: 0.05 });
    noise({ dur: 0.9, gain: 0.15, freq: 520, to: 160, q: 0.7, filter: 'lowpass', when: 0.02 });
  },
  // Something very old giving way: a long break that keeps falling.
  shatter() {
    noise({ dur: 0.7, gain: 0.3, freq: 2600, to: 300, q: 0.5 });
    noise({ dur: 0.9, gain: 0.18, freq: 1200, to: 200, q: 0.4, filter: 'lowpass', when: 0.12 });
    tone({ type: 'triangle', freq: 180, to: 60, dur: 1.1, gain: 0.2, when: 0.05, low: 900 });
  },
  // Sleep, and waking mended.
  rest() {
    tone({ type: 'sine', freq: 523, dur: 0.5, gain: 0.1 });
    tone({ type: 'sine', freq: 784, dur: 0.6, gain: 0.08, when: 0.16 });
    tone({ type: 'sine', freq: 1046, dur: 0.9, gain: 0.05, when: 0.34 });
  },
  // Something eaten: a wet bite, twice.
  eat() {
    noise({ dur: 0.09, gain: 0.12, freq: 720, to: 260, q: 1.2, filter: 'lowpass' });
    noise({ dur: 0.09, gain: 0.09, freq: 620, to: 240, q: 1.2, filter: 'lowpass', when: 0.14 });
  },
  // Food put over a fire: the hiss of it, and something beginning to bubble.
  cook() {
    noise({ dur: 0.42, gain: 0.11, freq: 3000, to: 900, q: 1.4, when: 0.02 });
    tone({ type: 'sine', freq: 210, to: 320, dur: 0.4, gain: 0.06, when: 0.1 });
  },
  // A chest lid: old wood turning on old hinges.
  chest() {
    noise({ dur: 0.22, gain: 0.1, freq: 900, to: 320, q: 1.6, filter: 'lowpass' });
    tone({ type: 'triangle', freq: 190, to: 130, dur: 0.2, gain: 0.08, when: 0.04 });
  },
  // A chicken, on being hit, or on being close to something that wants it.
  cluck() {
    tone({ type: 'square', freq: 700, to: 420, dur: 0.07, gain: 0.05, low: 3000 });
    tone({ type: 'square', freq: 560, to: 380, dur: 0.08, gain: 0.04, when: 0.09, low: 3000 });
  },
  // A finger on one of the island's own buttons.
  click() {
    tone({ type: 'square', freq: 900, dur: 0.03, gain: 0.045, low: 3200 });
    noise({ dur: 0.03, gain: 0.05, freq: 2400, q: 2 });
  },
  // One boot on the ground, a little different every time.
  step() {
    noise({
      dur: 0.05,
      gain: 0.05,
      freq: 400 + Math.random() * 320,
      to: 180,
      q: 0.8,
      filter: 'lowpass'
    });
  }
};

export function sfx(name) {
  if (!enabled) return;
  const c = audioContext();
  if (!c) return;
  if (c.state === 'suspended') {
    const running = c.resume();
    if (running && running.catch) running.catch(() => {});
  }
  const play = SOUNDS[name];
  if (!play) return;
  try {
    play();
  } catch (err) {
    // A sound that cannot be made is a sound the game does without.
  }
}

// ------------------------------------------------------------------- music --

// One breath of the island, eight slow steps to the bar. Both songs are the
// same four bars walked at different depths: D minor, B flat, F, A minor.
const SONGS = {
  island: {
    step: 0.56,
    chords: [
      [146.83, 174.61, 220.0],
      [116.54, 146.83, 174.61],
      [174.61, 220.0, 261.63],
      [110.0, 130.81, 164.81]
    ],
    keys: [73.42, 58.27, 87.31, 55.0],
    notes: [293.66, 349.23, 392.0, 440.0, 523.25, 587.33],
    tune: [0, -1, 2, -1, 4, -1, 3, -1],
    pad: 0.05,
    key: 0.07,
    note: 0.1
  },
  deep: {
    step: 0.74,
    chords: [
      [73.42, 87.31, 110.0],
      [58.27, 73.42, 87.31],
      [98.0, 116.54, 146.83],
      [55.0, 82.41, 110.0]
    ],
    keys: [55.0, 46.25, 49.0, 43.65],
    notes: [146.83, 174.61, 196.0, 220.0, 261.63, 293.66],
    tune: [-1, -1, 3, -1, -1, 2, -1, -1],
    pad: 0.045,
    key: 0.05,
    note: 0.075
  }
};

const STEPS = 8;

let song = null;

export function startMusic(mood) {
  const c = audioContext();
  if (!c) return;
  if (!song) {
    song = { step: 0, next: c.currentTime + 0.15, mood: mood || 'island' };
  }
  song.mood = mood || 'island';
  musicBus.gain.cancelScheduledValues(c.currentTime);
  musicBus.gain.setTargetAtTime(0.6, c.currentTime, 1.4);
}

export function stopMusic() {
  if (!ctx || !musicBus) return;
  musicBus.gain.cancelScheduledValues(ctx.currentTime);
  musicBus.gain.setTargetAtTime(0, ctx.currentTime, 0.4);
  song = null;
}

export function setMood(mood) {
  if (!song || song.mood === mood) return;
  song.mood = mood;
}

// One step of the song at a moment on the audio clock.
function scheduleStep(step, at) {
  const part = SONGS[song.mood] || SONGS.island;
  const bar = Math.floor(step / STEPS);
  const beat = step % STEPS;
  const chord = part.chords[bar % part.chords.length];
  const key = part.keys[bar % part.keys.length];
  const when = Math.max(0, at - ctx.currentTime);

  if (beat === 0) {
    // The pad swells under the bar and is gone before the next one starts, and
    // a low key sits beneath it holding the whole thing up.
    for (let i = 0; i < chord.length; i += 1) {
      tone({
        type: 'sine',
        freq: chord[i],
        dur: part.step * 8.4,
        attack: part.step * 2.4,
        gain: part.pad,
        when: when,
        bus: musicBus
      });
    }
    tone({
      type: 'triangle',
      freq: key,
      dur: part.step * 8,
      attack: part.step,
      gain: part.key,
      when: when,
      bus: musicBus,
      low: 400
    });
    // A breath of wind off the sea, once every four bars.
    if (bar % 4 === 0) {
      noise({
        dur: part.step * 5.5,
        attack: part.step * 2,
        gain: 0.02,
        freq: 520,
        to: 300,
        q: 0.4,
        filter: 'lowpass',
        when: when,
        bus: musicBus
      });
    }
  }

  // One plucked note for each step the tune gives one to.
  const n = part.tune[beat];
  if (n >= 0) {
    tone({
      type: 'triangle',
      freq: part.notes[n % part.notes.length],
      dur: part.step * 1.7,
      attack: 0.012,
      gain: part.note,
      when: when,
      bus: musicBus,
      low: 2400
    });
  }
}

// Called once a frame: it keeps a little under a second of the song queued up
// ahead of the clock, so nothing stutters when the game is busy.
export function pumpMusic() {
  if (!song || !ctx) return;
  if (ctx.state !== 'running') return;
  try {
    if (song.next < ctx.currentTime - 0.3) {
      song.next = ctx.currentTime + 0.05;
    }
    const ahead = ctx.currentTime + 0.7;
    let guard = 0;
    while (song && song.next < ahead && guard < 24) {
      guard += 1;
      scheduleStep(song.step, song.next);
      song.next += (SONGS[song.mood] || SONGS.island).step;
      song.step += 1;
    }
  } catch (err) {
    song = null;
  }
}
