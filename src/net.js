// The wire to the island's own server. A room is opened by one survivor with a
// password, and joined by the friends who are told its code and password. Over
// it go only two small things while the game is played: where each survivor is,
// and the tiles anyone has changed. The island is never sent, because its seed
// makes the same island on every screen.
//
// A socket is tried first, because it is the live one. Where a host will not
// pass a WebSocket through, the same room is kept over small HTTP requests and
// the game plays the same.
//
// The rooms are not kept by the copy of the page that is being played. A copy
// served as plain files — GitHub Pages — knocks at the island's own addresses
// instead, so a room is one room whichever copy of the island the two friends
// opened.

// How long the socket is given to open, and the room to answer once it has.
const SOCKET_WAIT = 6000;
const ANSWER_WAIT = 9000;

// Where the rooms are kept, in the one order every copy of the game uses: the
// island's public address first, and the preview built from this repository
// behind it until that address serves the island itself. The two numbers on the
// start screen are asked of the same places, in the same order.
export const ROOM_SERVERS = [
  'https://islefall-i08j.freemilk.app',
  'https://islefall-i08j--preview.freemilk.app'
];

// The last place a room can be is the server that served this page: on Render
// the same server hands out the game's files, so a copy put there still keeps
// rooms if the island's own addresses are not answering. A copy kept as plain
// files — GitHub Pages — has nothing behind it, so its own address is asked once
// when the page loads and is dropped when no server answers there. The two
// addresses above are always asked first, so a friend on either copy of the game
// is still in the same room.
let ownServer = '';

function askOwnServer() {
  let origin = '';
  try {
    origin = window.location.origin;
  } catch (err) {
    return;
  }
  if (!/^https?:\/\//.test(origin)) return;
  if (ROOM_SERVERS.indexOf(origin) !== -1) return;
  fetch(origin + '/api/seen', { cache: 'no-store' }).then((res) => {
    if (!res.ok) return null;
    return res.json();
  }).then((data) => {
    if (!data || typeof data.users !== 'number' || typeof data.views !== 'number') return;
    ownServer = origin;
  }).catch(() => {
    // Nothing is behind this page: it is one of the plain copies.
  });
}

askOwnServer();

export class Link {
  constructor(handlers) {
    this.handlers = handlers || {};
    this.kind = '';
    this.base = '';
    this.ws = null;
    this.pollTimer = 0;
    this.tiles = new Map();
    this.state = null;
    this.id = 0;
    this.code = '';
    this.token = '';
    this.hosted = false;
    this.closed = false;
  }

  // Opens a room with a password of the host's choosing, on the seed and in the
  // mode the host has picked.
  host(pass, seed, mode) {
    return this.begin({ t: 'create', pass: pass, seed: seed, mode: mode });
  }

  join(code, pass) {
    return this.begin({ t: 'join', code: code, pass: pass });
  }

  // The doors are knocked on in turn, and the first one that answers keeps the
  // room. A door that is not a server at all — a copy of the game served as
  // plain files — is passed, and the next one is tried.
  async begin(message) {
    const bases = this.bases();
    for (let i = 0; i < bases.length; i += 1) {
      try {
        return await this.openAt(bases[i], message);
      } catch (err) {
        if (err && err.fatal) throw err;
      }
    }
    throw new Error('No island server answered: online rooms need the island published with its server');
  }

  // One door: the socket if it takes one, and small HTTP requests if it will
  // not pass a socket through.
  async openAt(base, message) {
    let socketError = null;
    try {
      const answer = await this.overSocket(base, message);
      this.base = base;
      this.kind = 'socket';
      return answer;
    } catch (err) {
      if (err && err.fatal) throw err;
      socketError = err;
    }
    try {
      const answer = await this.overPolling(base, message);
      this.base = base;
      this.kind = 'poll';
      return answer;
    } catch (err) {
      if (err && err.fatal) throw err;
      throw socketError || err;
    }
  }

  // Where a room can be. It is the island's own addresses rather than the
  // address the page itself was opened from, so that a friend playing the
  // GitHub copy and one playing the island's own copy are in the same room; the
  // server this page was served by is asked only once neither of them answers.
  bases() {
    const bases = ROOM_SERVERS.slice(0);
    if (ownServer && bases.indexOf(ownServer) === -1) bases.push(ownServer);
    return bases;
  }

  // The live way: one socket, and everything said over it as it is said.
  overSocket(base, message) {
    return new Promise((resolve, reject) => {
      let finished = false;
      let socket = null;
      let openTimer = 0;
      let answerTimer = 0;

      const fail = (text, fatal) => {
        if (finished) return;
        finished = true;
        window.clearTimeout(openTimer);
        window.clearTimeout(answerTimer);
        if (socket) {
          try {
            socket.close();
          } catch (err) {
            // It was never open.
          }
        }
        const error = new Error(text);
        if (fatal) error.fatal = true;
        reject(error);
      };

      try {
        socket = new WebSocket(this.socketAddress(base));
      } catch (err) {
        reject(new Error('this page cannot open a socket to the island'));
        return;
      }

      openTimer = window.setTimeout(() => fail('the island would not take a socket'), SOCKET_WAIT);

      socket.addEventListener('open', () => {
        window.clearTimeout(openTimer);
        if (finished) return;
        try {
          socket.send(JSON.stringify(message));
        } catch (err) {
          fail('the island would not take the room');
          return;
        }
        answerTimer = window.setTimeout(() => fail('the room did not answer'), ANSWER_WAIT);
      });

      socket.addEventListener('message', (event) => {
        let msg = null;
        try {
          msg = JSON.parse(event.data);
        } catch (err) {
          return;
        }
        if (!msg || typeof msg !== 'object') return;
        if (!finished) {
          if (msg.t === 'joined') {
            finished = true;
            window.clearTimeout(openTimer);
            window.clearTimeout(answerTimer);
            this.adopt(msg);
            this.ws = socket;
            resolve(this.roomInfo(msg));
            return;
          }
          if (msg.t === 'error') {
            fail(typeof msg.msg === 'string' ? msg.msg : 'the room refused that', true);
            return;
          }
        }
        this.receive(msg);
      });

      socket.addEventListener('error', () => {
        fail('the island would not take a socket');
      });

      socket.addEventListener('close', () => {
        fail('the socket to the island closed');
        if (this.ws === socket) {
          this.ws = null;
          this.lost();
        }
      });
    });
  }

  // The quiet way: the room answers when it is asked, and messages wait for
  // the next question rather than arriving on their own.
  overPolling(base, message) {
    const path = message.t === 'create' ? '/api/create' : '/api/join';
    return this.post(base + path, message).then((msg) => {
      if (!msg) {
        throw new Error('No island server answered: online play needs the game published with its server, not as plain files');
      }
      if (msg.t === 'error') {
        const error = new Error(typeof msg.msg === 'string' ? msg.msg : 'the room refused that');
        error.fatal = true;
        throw error;
      }
      if (msg.t !== 'joined') throw new Error('the island answered with something else');
      this.adopt(msg);
      this.base = base;
      this.kind = 'poll';
      this.pollLoop();
      return this.roomInfo(msg);
    });
  }

  pollLoop() {
    if (this.closed || this.kind !== 'poll') return;
    this.pollTimer = 0;
    this.get(this.base + this.roomUrl('/api/poll')).then((msg) => {
      if (this.closed) return;
      if (!msg) {
        this.lost();
        return;
      }
      if (msg.t === 'gone') {
        this.lost();
        return;
      }
      const msgs = Array.isArray(msg.msgs) ? msg.msgs : [];
      for (let i = 0; i < msgs.length; i += 1) this.receive(msgs[i]);
      this.pollTimer = window.setTimeout(() => this.pollLoop(), 40);
    }).catch(() => {
      if (this.closed) return;
      this.pollTimer = window.setTimeout(() => this.pollLoop(), 1200);
    });
  }

  socketAddress(base) {
    return base.replace(/^http/, 'ws') + '/ws';
  }

  roomUrl(path) {
    return path + '?code=' + encodeURIComponent(this.code) +
      '&id=' + this.id + '&token=' + encodeURIComponent(this.token);
  }

  adopt(msg) {
    this.id = Number(msg.id) || 0;
    this.token = typeof msg.token === 'string' ? msg.token : '';
    this.code = typeof msg.code === 'string' ? msg.code : '';
    this.hosted = !!msg.host;
  }

  roomInfo(msg) {
    return {
      code: this.code,
      host: this.hosted,
      seed: typeof msg.seed === 'string' ? msg.seed : 'islefall',
      mode: msg.mode === 'peaceful' ? 'peaceful' : 'adventure',
      peers: Array.isArray(msg.peers) ? msg.peers : [],
      tiles: Array.isArray(msg.tiles) ? msg.tiles : []
    };
  }

  // What the island says while the game is played.
  receive(msg) {
    if (!msg || typeof msg !== 'object') return;
    const h = this.handlers;
    if (msg.t === 'state' && h.onState) h.onState(msg);
    else if (msg.t === 'tiles' && h.onTiles) h.onTiles(msg.ops);
    else if (msg.t === 'peer-in' && h.onJoin) h.onJoin(msg);
    else if (msg.t === 'peer-out' && h.onLeave) h.onLeave(msg.id);
    else if (msg.t === 'host' && h.onHost) h.onHost(msg.id);
    else if (msg.t === 'error' && h.onError) {
      h.onError(typeof msg.msg === 'string' ? msg.msg : 'the room had a problem');
    }
  }

  // Where this survivor is, kept until the next flush so both ways in send one
  // small message a dozen times a second instead of a dozen.
  send(msg) {
    this.state = msg;
  }

  queueTile(tx, ty, id) {
    this.tiles.set(tx + ',' + ty, [tx, ty, id]);
  }

  flush() {
    const ops = this.takeTiles();
    const state = this.state;
    this.state = null;
    if (!ops && !state) return;
    if (this.kind === 'socket') {
      if (state) this.write(state);
      if (ops) this.write({ t: 'tiles', ops: ops });
      return;
    }
    this.post(this.base + this.roomUrl('/api/send'), { state: state, ops: ops }).catch(() => {
      // A lost message is a lost step: the next one is a dozen a second away.
    });
  }

  write(msg) {
    if (!this.ws || this.ws.readyState !== 1) return;
    try {
      this.ws.send(JSON.stringify(msg));
    } catch (err) {
      // The socket is gone, and the close it raises says so.
    }
  }

  takeTiles() {
    if (this.tiles.size === 0) return null;
    const ops = [];
    this.tiles.forEach((op) => ops.push(op));
    this.tiles.clear();
    return ops;
  }

  post(url, body) {
    return fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body || {})
    }).then((res) => {
      if (!res.ok) return null;
      return res.json().catch(() => null);
    });
  }

  get(url) {
    return fetch(url, { cache: 'no-store' }).then((res) => {
      if (!res.ok) return null;
      return res.json().catch(() => null);
    });
  }

  // The room is gone: the phone lost its signal, the server had enough, or the
  // doors were shut on it. Either way this survivor is alone on the island now.
  lost() {
    if (this.closed) return;
    this.closed = true;
    window.clearTimeout(this.pollTimer);
    if (this.handlers.onClose) this.handlers.onClose();
  }

  close() {
    this.closed = true;
    window.clearTimeout(this.pollTimer);
    if (this.ws) {
      try {
        this.ws.close();
      } catch (err) {
        // It was already shut.
      }
      this.ws = null;
    }
  }
}
