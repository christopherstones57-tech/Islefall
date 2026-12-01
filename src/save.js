// The island kept on the device it is played on, for the survivor who hosts it.
//
// The island is never written down: its seed makes the same one on every screen,
// so what is kept is only what has been done to it since — the tiles dug, felled
// and built, the things that stand among them, the survivor's place and kit, and
// the hour the island's day had got to.
//
// Only the host writes it. A friend in someone else's room has the host's island
// in front of them, and their copy of it is a picture of it, not the island.

// One island, kept under one name. A second island played takes the place of the
// first, the way a second seed is another island and not another room in one.
const KEY = 'islefall.island.v1';

// The shape of what is written. A save written by another shape is not read at
// all, rather than handed to the game to make what it can of a strange island.
export const SAVE_VERSION = 1;

// The device may keep nothing at all — a private window, a browser with its
// storage full — and that is no reason for the game to stop: a save that cannot
// be read is an island that was not kept, and the island is new.
export function readSave() {
  let text = null;
  try {
    text = window.localStorage.getItem(KEY);
  } catch (err) {
    return null;
  }
  if (!text) return null;
  let data = null;
  try {
    data = JSON.parse(text);
  } catch (err) {
    return null;
  }
  if (!data || typeof data !== 'object') return null;
  if (data.v !== SAVE_VERSION) return null;
  if (typeof data.seed !== 'string' || data.seed.length === 0) return null;
  return data;
}

// Writing the island back, which is the only thing this page ever puts in the
// device's storage. It says whether it was taken, so the game can leave it alone
// when it was not rather than try again on every frame.
export function writeSave(data) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(data));
    return true;
  } catch (err) {
    return false;
  }
}

// How long ago the island was written, in the words the start screen uses.
export function savedWhen(stamp) {
  const at = Number(stamp);
  if (!Number.isFinite(at) || at <= 0) return '';
  const minutes = Math.floor((Date.now() - at) / 60000);
  if (minutes < 1) return 'saved just now';
  if (minutes < 60) return 'saved ' + minutes + (minutes === 1 ? ' minute ago' : ' minutes ago');
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return 'saved ' + hours + (hours === 1 ? ' hour ago' : ' hours ago');
  const days = Math.floor(hours / 24);
  return 'saved ' + days + (days === 1 ? ' day ago' : ' days ago');
}
