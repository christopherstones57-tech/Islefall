// The two numbers on the start screen: how many survivors have come onto the
// island, and how many times it has been opened. One browser cannot know what
// another one did, so the island's own server keeps both, and the copy of the
// game served as plain pages asks that same server for them.

import { ROOM_SERVERS } from './net.js';

// The name this device is known by, kept on the device so that opening the game
// again is another visit but not another survivor. Nothing else of it is kept,
// and it is never sent anywhere but to the island's own server.
const WHO_KEY = 'islefall.who';

function whoAmI() {
  let who = '';
  try {
    who = window.localStorage.getItem(WHO_KEY) || '';
  } catch (err) {
    return '';
  }
  if (who) return who;
  who = Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
  try {
    window.localStorage.setItem(WHO_KEY, who);
  } catch (err) {
    // A device that keeps nothing is counted as a visit all the same.
  }
  return who;
}

// One page opened, counted once, and the island's answer: the survivors it has
// seen and the times it has been opened. The doors are knocked on in the same
// order the rooms are, and the first that answers is the one counted.
export function countVisit() {
  const bases = ROOM_SERVERS.slice(0);
  const who = whoAmI();

  const knock = (at) => {
    if (at >= bases.length) return Promise.resolve(null);
    return fetch(bases[at] + '/api/seen', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: who })
    }).then((res) => {
      if (!res.ok) return knock(at + 1);
      return res.json().then((data) => {
        if (!data || typeof data !== 'object') return knock(at + 1);
        return {
          users: Math.max(0, Math.round(Number(data.users) || 0)),
          views: Math.max(0, Math.round(Number(data.views) || 0))
        };
      }, () => knock(at + 1));
    }).catch(() => knock(at + 1));
  };

  return knock(0);
}

// A number with its thousands marked, so a count of a thousand is read at once.
export function commas(n) {
  const digits = String(Math.max(0, Math.round(Number(n) || 0)));
  let out = '';
  for (let i = 0; i < digits.length; i += 1) {
    if (i > 0 && (digits.length - i) % 3 === 0) out += ',';
    out += digits.charAt(i);
  }
  return out;
}
