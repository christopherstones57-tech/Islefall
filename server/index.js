// The island's server. It hands the game's own files to a browser, and over the
// same address it keeps the rooms friends meet in: one is opened with a password
// and joined with the code and the password it was given. While the game runs
// only two small things are carried — where each survivor stands, and the tiles
// anyone has changed. The island itself is never sent, because every screen
// makes the same island from the same seed.
//
// Two ways in are kept. A WebSocket is the live one; where a host will not pass
// one through, the same room answers small HTTP requests instead, and the game
// plays the same over either.

'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { WebSocketServer } = require('ws');

const ROOT = path.resolve(__dirname, '..');
const PORT = Number(process.env.PORT || 8080);

const MAX_PEERS = 8;
// How long an empty room is kept, so a friend whose phone dropped can come
// back to the island they were on.
const ROOM_LINGER = 60 * 1000;
// A room kept over HTTP says nothing while nobody is asking it anything, so a
// peer that has stopped asking is taken out of it.
const POLL_GRACE = 45 * 1000;
const POLL_WAIT = 20 * 1000;
const MAX_TILE_OPS = 512;

// The letters and digits a room code is made of, without the ones that are read
// as each other: no I, no O, no 0, no 1.
const CODE_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

// The rooms are knocked at from every copy of the game, and one of those copies
// is served from another address — GitHub Pages — so the doors say that any page
// may ask them for a room.
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Access-Control-Max-Age': '86400'
};

// ------------------------------------------------------------------ static --

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.md': 'text/plain; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json'
};

function sendFile(filePath, res, head) {
  fs.stat(filePath, (err, stat) => {
    if (err || !stat.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not found');
      return;
    }
    const type = TYPES[path.extname(filePath).toLowerCase()] || 'application/octet-stream';
    res.writeHead(200, {
      'Content-Type': type,
      'Content-Length': stat.size,
      'Cache-Control': 'no-cache'
    });
    if (head) {
      res.end();
      return;
    }
    const stream = fs.createReadStream(filePath);
    stream.on('error', () => res.end());
    stream.pipe(res);
  });
}

// ------------------------------------------------------------------- rooms --

const ROOMS = new Map();
let nextPeerId = 1;

function digestPassword(pass) {
  return crypto.createHash('sha256').update('islefall/' + pass).digest('hex');
}

function freshCode() {
  for (let tries = 0; tries < 400; tries += 1) {
    let code = '';
    for (let i = 0; i < 4; i += 1) {
      code += CODE_LETTERS.charAt(Math.floor(Math.random() * CODE_LETTERS.length));
    }
    if (!ROOMS.has(code)) return code;
  }
  return null;
}

function cleanSeed(value) {
  const text = String(value === undefined || value === null ? '' : value).trim();
  const kept = text.replace(/[^\w \-]/g, '').slice(0, 20);
  return kept.length > 0 ? kept : 'islefall';
}

function clampNumber(value, low, high, fallback) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(high, Math.max(low, n));
}

// The peer objects are the same whichever way a survivor came in: one takes
// messages over a socket, the other holds them until it is asked for them.
function basePeer(deliver) {
  return {
    id: 0,
    token: '',
    room: null,
    polling: false,
    seen: Date.now(),
    x: 0,
    y: 0,
    face: 1,
    clock: 0,
    queue: [],
    waiter: null,
    deliver: deliver
  };
}

function socketPeer(ws) {
  return basePeer((msg) => {
    if (ws.readyState !== 1) return;
    try {
      ws.send(JSON.stringify(msg));
    } catch (err) {
      // The socket is already gone; the close it raises takes the peer out.
    }
  });
}

function pollingPeer() {
  let peer = null;
  peer = basePeer((msg) => {
    peer.queue.push(msg);
    if (peer.queue.length > 400) peer.queue.splice(0, peer.queue.length - 400);
    if (peer.waiter) {
      const wake = peer.waiter;
      peer.waiter = null;
      wake({ msgs: peer.queue.splice(0, peer.queue.length) });
    }
  });
  peer.polling = true;
  return peer;
}

function tell(peer, msg) {
  peer.deliver(msg);
}

function tellRoom(room, msg, skipId) {
  room.peers.forEach((peer, id) => {
    if (id !== skipId) tell(peer, msg);
  });
}

function joinedMessage(room, peer) {
  const others = [];
  room.peers.forEach((other, id) => {
    if (id === peer.id) return;
    others.push({
      id: id,
      host: room.hostId === id,
      x: other.x,
      y: other.y,
      face: other.face,
      clock: other.clock
    });
  });
  return {
    t: 'joined',
    id: peer.id,
    token: peer.token,
    host: room.hostId === peer.id,
    code: room.code,
    seed: room.seed,
    mode: room.mode,
    peers: others,
    tiles: Array.from(room.tiles.values())
  };
}

function refuse(peer, text) {
  tell(peer, { t: 'error', msg: text });
}

function placePeer(peer, room) {
  peer.id = nextPeerId;
  nextPeerId += 1;
  peer.token = crypto.randomBytes(12).toString('hex');
  peer.room = room.code;
  room.peers.set(peer.id, peer);
  if (room.empty) {
    clearTimeout(room.empty);
    room.empty = null;
  }
  if (!room.hostId) room.hostId = peer.id;
}

function createRoom(peer, msg) {
  const pass = String(msg.pass === undefined || msg.pass === null ? '' : msg.pass).slice(0, 40);
  if (pass.length < 3) {
    refuse(peer, 'the room needs a password of three letters or more');
    return;
  }
  const code = freshCode();
  if (!code) {
    refuse(peer, 'there is no room left to open on the island');
    return;
  }
  const room = {
    code: code,
    pass: digestPassword(pass),
    seed: cleanSeed(msg.seed),
    mode: msg.mode === 'peaceful' ? 'peaceful' : 'adventure',
    hostId: 0,
    peers: new Map(),
    tiles: new Map(),
    empty: null
  };
  ROOMS.set(code, room);
  placePeer(peer, room);
  tell(peer, joinedMessage(room, peer));
}

function joinRoom(peer, msg) {
  const code = String(msg.code === undefined || msg.code === null ? '' : msg.code)
    .trim().toUpperCase().slice(0, 8);
  const pass = String(msg.pass === undefined || msg.pass === null ? '' : msg.pass).slice(0, 40);
  const room = ROOMS.get(code);
  if (!room) {
    refuse(peer, 'no room ' + code + ' is open');
    return;
  }
  if (room.pass !== digestPassword(pass)) {
    refuse(peer, 'that is not the password of the room');
    return;
  }
  if (room.peers.size >= MAX_PEERS) {
    refuse(peer, 'room ' + code + ' is full');
    return;
  }
  placePeer(peer, room);
  tellRoom(room, { t: 'peer-in', id: peer.id, host: room.hostId === peer.id }, peer.id);
  tell(peer, joinedMessage(room, peer));
}

function leaveRoom(peer) {
  const code = peer.room;
  peer.room = null;
  if (!code) return;
  const room = ROOMS.get(code);
  if (!room || !room.peers.has(peer.id)) return;
  room.peers.delete(peer.id);
  tellRoom(room, { t: 'peer-out', id: peer.id }, peer.id);
  if (room.hostId === peer.id) {
    room.hostId = 0;
    room.peers.forEach((other, id) => {
      if (!room.hostId) room.hostId = id;
    });
    if (room.hostId) tellRoom(room, { t: 'host', id: room.hostId }, 0);
  }
  if (room.peers.size === 0) {
    if (room.empty) clearTimeout(room.empty);
    room.empty = setTimeout(() => {
      ROOMS.delete(room.code);
    }, ROOM_LINGER);
    if (room.empty.unref) room.empty.unref();
  }
}

// Everything a peer says while the game is running: where it is, and what tiles
// it has changed. Both are told on to the rest of the room as they are, in the
// one order they were asked for, so every screen keeps the same island.
function onPeerMessage(peer, msg) {
  if (!msg || typeof msg !== 'object' || typeof msg.t !== 'string') return;
  peer.seen = Date.now();
  const room = peer.room ? ROOMS.get(peer.room) : null;
  const inRoom = room && room.peers.get(peer.id) === peer;

  if (msg.t === 'state') {
    peer.x = clampNumber(msg.x, -16000, 16000, peer.x);
    peer.y = clampNumber(msg.y, -16000, 16000, peer.y);
    peer.face = msg.face === -1 ? -1 : 1;
    peer.clock = clampNumber(msg.clock, 0, 100000000, peer.clock);
    if (!inRoom) return;
    tellRoom(room, {
      t: 'state',
      id: peer.id,
      host: room.hostId === peer.id,
      x: peer.x,
      y: peer.y,
      face: peer.face,
      clock: peer.clock
    }, peer.id);
    return;
  }

  if (msg.t === 'tiles') {
    const ops = tidyOps(msg.ops);
    if (ops.length === 0 || !inRoom) return;
    for (let i = 0; i < ops.length; i += 1) {
      room.tiles.set(ops[i][0] + ',' + ops[i][1], ops[i]);
    }
    tellRoom(room, { t: 'tiles', ops: ops }, peer.id);
  }
}

function tidyOps(raw) {
  const out = [];
  if (!Array.isArray(raw)) return out;
  const count = Math.min(raw.length, MAX_TILE_OPS);
  for (let i = 0; i < count; i += 1) {
    const op = raw[i];
    if (!Array.isArray(op) || op.length < 3) continue;
    const tx = Math.round(Number(op[0]));
    const ty = Math.round(Number(op[1]));
    const id = Math.round(Number(op[2]));
    if (!Number.isFinite(tx) || !Number.isFinite(ty) || !Number.isFinite(id)) continue;
    if (tx < 0 || ty < 0 || id < 0 || id > 255) continue;
    out.push([tx, ty, id]);
  }
  return out;
}

// ------------------------------------------------------------- the counted --
// Two numbers about the island, kept for its start screen: how many survivors
// have come onto it, and how many times it has been opened. A browser cannot
// know what the others did, so the server holds both. They are held in the
// server's own memory, so they begin again from nothing when it does, and
// nothing about a survivor is kept but the name their device gives itself.
const SEEN = { users: new Set(), views: 0 };
// However long the island is played, the server does not grow a list of every
// name it has ever been given: past this many, only the visits are counted on.
const MAX_NAMED = 50000;

// ------------------------------------------------------------------ http ----

function readBody(req, limit) {
  return new Promise((resolve) => {
    let size = 0;
    const parts = [];
    let settled = false;
    const done = (value) => {
      if (settled) return;
      settled = true;
      resolve(value);
    };
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > limit) {
        done(null);
        req.destroy();
        return;
      }
      parts.push(chunk);
    });
    req.on('end', () => {
      if (parts.length === 0) {
        done({});
        return;
      }
      try {
        const body = JSON.parse(Buffer.concat(parts).toString('utf8'));
        done(body && typeof body === 'object' ? body : null);
      } catch (err) {
        done(null);
      }
    });
    req.on('error', () => done(null));
  });
}

function peerFromQuery(params) {
  const room = ROOMS.get(String(params.get('code') || '').toUpperCase());
  if (!room) return null;
  const peer = room.peers.get(Number(params.get('id')));
  if (!peer) return null;
  if (peer.token !== String(params.get('token') || '')) return null;
  return peer;
}

async function answerApi(req, res, url) {
  const reply = (status, body) => {
    res.writeHead(status, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'Access-Control-Allow-Origin': '*'
    });
    res.end(JSON.stringify(body));
  };

  // The numbers on the start screen. A page says it has been opened once, with
  // the name its device keeps, and is told how far the island has got; a page
  // that asks without a name only reads them, which is how they can be looked
  // at again without counting as another visit.
  if (url.pathname === '/api/seen') {
    if (req.method === 'POST') {
      const body = await readBody(req, 1024);
      const who = body && typeof body.id === 'string' ? body.id.trim().slice(0, 64) : '';
      SEEN.views += 1;
      if (who && SEEN.users.size < MAX_NAMED) SEEN.users.add(who);
    }
    reply(200, { users: SEEN.users.size, views: SEEN.views });
    return;
  }

  if (url.pathname === '/api/create' || url.pathname === '/api/join') {
    if (req.method !== 'POST') {
      reply(405, { t: 'error', msg: 'that door only takes a post' });
      return;
    }
    const body = await readBody(req, 4096);
    if (!body) {
      reply(400, { t: 'error', msg: 'that was not a message the island knows' });
      return;
    }
    const peer = pollingPeer();
    if (url.pathname === '/api/create') createRoom(peer, body);
    else joinRoom(peer, body);
    // The room's answer is the first thing in the peer's postbox.
    const first = peer.queue.shift();
    if (!first) {
      reply(500, { t: 'error', msg: 'the island did not answer' });
      return;
    }
    peer.seen = Date.now();
    reply(200, first);
    return;
  }

  if (url.pathname === '/api/send') {
    if (req.method !== 'POST') {
      reply(405, { t: 'error', msg: 'that door only takes a post' });
      return;
    }
    const peer = peerFromQuery(url.searchParams);
    if (!peer) {
      reply(410, { t: 'gone' });
      return;
    }
    peer.seen = Date.now();
    const body = await readBody(req, 32768);
    if (body) {
      if (body.state && typeof body.state === 'object') {
        onPeerMessage(peer, Object.assign({ t: 'state' }, body.state));
      }
      if (body.ops) onPeerMessage(peer, { t: 'tiles', ops: body.ops });
    }
    reply(200, { ok: true });
    return;
  }

  if (url.pathname === '/api/poll') {
    const peer = peerFromQuery(url.searchParams);
    if (!peer) {
      reply(410, { t: 'gone' });
      return;
    }
    peer.seen = Date.now();
    if (peer.queue.length > 0) {
      reply(200, { msgs: peer.queue.splice(0, peer.queue.length) });
      return;
    }
    let settled = false;
    const finish = (body) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      peer.waiter = null;
      reply(200, body);
    };
    const timer = setTimeout(() => finish({ msgs: [] }), POLL_WAIT);
    peer.waiter = (body) => finish(body);
    res.on('close', () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (peer.waiter) peer.waiter = null;
    });
    return;
  }

  reply(404, { t: 'error', msg: 'no such door' });
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://' + (req.headers.host || 'localhost'));

  if (url.pathname === '/ws') {
    res.writeHead(426, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('This address only takes a WebSocket');
    return;
  }

  if (url.pathname.startsWith('/api/')) {
    if (req.method === 'OPTIONS') {
      res.writeHead(204, CORS);
      res.end();
      return;
    }
    answerApi(req, res, url).catch(() => {
      if (!res.headersSent) {
        res.writeHead(500, {
          'Content-Type': 'application/json; charset=utf-8',
          'Access-Control-Allow-Origin': '*'
        });
        res.end(JSON.stringify({ t: 'error', msg: 'the island had a problem' }));
        return;
      }
      res.end();
    });
    return;
  }

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Only a get takes a file from the island');
    return;
  }

  let rel = '/';
  try {
    rel = decodeURIComponent(url.pathname);
  } catch (err) {
    res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('That address is not one the island knows');
    return;
  }
  if (rel.endsWith('/')) rel += 'index.html';
  const filePath = path.normalize(path.join(ROOT, rel));
  if (filePath !== ROOT && !filePath.startsWith(ROOT + path.sep)) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('That is not the island\'s to give');
    return;
  }
  sendFile(filePath, res, req.method === 'HEAD');
});

// -------------------------------------------------------------- the socket --

const wss = new WebSocketServer({
  server: server,
  path: '/ws',
  maxPayload: 128 * 1024
});

wss.on('connection', (ws) => {
  const peer = socketPeer(ws);
  ws.alive = true;
  ws.on('pong', () => {
    ws.alive = true;
  });
  ws.on('message', (raw) => {
    let msg = null;
    try {
      msg = JSON.parse(raw.toString());
    } catch (err) {
      return;
    }
    if (!msg || typeof msg !== 'object' || typeof msg.t !== 'string') return;
    if (msg.t === 'create') {
      leaveRoom(peer);
      createRoom(peer, msg);
      return;
    }
    if (msg.t === 'join') {
      leaveRoom(peer);
      joinRoom(peer, msg);
      return;
    }
    onPeerMessage(peer, msg);
  });
  ws.on('close', () => leaveRoom(peer));
  ws.on('error', () => leaveRoom(peer));
});

// A socket that has gone quiet without saying so is asked, and one that never
// answers is taken out of its room rather than left standing in it.
const beat = setInterval(() => {
  wss.clients.forEach((ws) => {
    if (!ws.alive) {
      ws.terminate();
      return;
    }
    ws.alive = false;
    try {
      ws.ping();
    } catch (err) {
      ws.terminate();
    }
  });
  const now = Date.now();
  ROOMS.forEach((room) => {
    room.peers.forEach((peer) => {
      if (peer.polling && now - peer.seen > POLL_GRACE) leaveRoom(peer);
    });
  });
}, 15000);
if (beat.unref) beat.unref();

server.listen(PORT, '0.0.0.0', () => {
  process.stdout.write('Islefall is on ' + PORT + '\n');
});
