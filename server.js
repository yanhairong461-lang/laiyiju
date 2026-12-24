const fs = require('fs');
const path = require('path');
const http = require('http');
const https = require('https');
const zlib = require('zlib');
const express = require('express');
const { Server } = require('socket.io');
const { getGame, getPublicGameList } = require('./games/registry');

const PORT = process.env.PORT || 3000;
const AI_NAMES = ['黑金狐狸 AI', '翡翠猫头鹰 AI', '爵士柴犬 AI', '红心骑士 AI', '午夜黑猫 AI', '霓虹企鹅 AI'];
const AI_AVATARS = ['🦊', '🦉', '🐕', '🤖', '🐈‍⬛', '🐧'];
const DISCONNECT_AI_GRACE_MS = 12000; // 断线 12 秒后 AI 自动临时托管，防止房间卡死
const ROOM_IDLE_EXPIRE_MS = 15 * 60 * 1000; // 全员离线 15 分钟自动清理房间

const app = express();
app.set('trust proxy', 1);
app.use(express.json());
let isHttps = false;
let server;
if (process.env.HTTPS_KEY && process.env.HTTPS_CERT && fs.existsSync(process.env.HTTPS_KEY) && fs.existsSync(process.env.HTTPS_CERT)) {
  server = https.createServer({
    key: fs.readFileSync(process.env.HTTPS_KEY),
    cert: fs.readFileSync(process.env.HTTPS_CERT)
  }, app);
  isHttps = true;
} else {
  server = http.createServer(app);
}
const io = new Server(server, {
  pingInterval: 15000,
  pingTimeout: 20000
});

const PUBLIC_DIR = path.join(__dirname, 'public');
const STATIC_MIME = {
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml; charset=utf-8',
  '.json': 'application/json; charset=utf-8'
};
const compressedCache = new Map();
let diceHtmlCache = { mtimeMs: -1, raw: '', byProtoHost: new Map() };

function negotiateEncoding(req) {
  const ae = String(req.headers['accept-encoding'] || '').toLowerCase();
  if (ae.includes('br')) return 'br';
  if (ae.includes('gzip')) return 'gzip';
  return '';
}

function getCompressedBuffer(cacheKey, buf, enc) {
  const fullKey = `${cacheKey}:${enc}`;
  const hit = compressedCache.get(fullKey);
  if (hit) return hit;
  let out;
  if (enc === 'br') {
    out = zlib.brotliCompressSync(buf, {
      params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 5 }
    });
  } else {
    out = zlib.gzipSync(buf, { level: 6 });
  }
  if (compressedCache.size > 128) compressedCache.clear();
  compressedCache.set(fullKey, out);
  return out;
}

function sendDiceHtml(req, res) {
  const htmlPath = path.join(PUBLIC_DIR, 'dice.html');
  fs.stat(htmlPath, (statErr, stat) => {
    if (statErr) {
      return res.status(500).send('Failed to load dice.html');
    }
    const xfProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim();
    const proto = xfProto || (isHttps ? 'https' : req.protocol || 'http');
    const host = req.headers['x-forwarded-host'] || req.headers.host || `localhost:${PORT}`;

    const respond = (template) => {
      const phKey = `${proto}://${host}`;
      let rendered = diceHtmlCache.byProtoHost.get(phKey);
      if (!rendered) {
        const ogImageUrl = `${phKey}/assets/logo.png`;
        rendered = Buffer.from(template.replace(/__OG_IMAGE_URL__/g, ogImageUrl), 'utf8');
        if (diceHtmlCache.byProtoHost.size > 32) diceHtmlCache.byProtoHost.clear();
        diceHtmlCache.byProtoHost.set(phKey, rendered);
      }
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache');
      res.setHeader('Vary', 'Accept-Encoding');
      const enc = negotiateEncoding(req);
      if (enc) {
        const packed = getCompressedBuffer(`dice.html:${stat.mtimeMs}:${phKey}`, rendered, enc);
        res.setHeader('Content-Encoding', enc);
        res.setHeader('Content-Length', packed.length);
        return res.send(packed);
      }
      res.setHeader('Content-Length', rendered.length);
      return res.send(rendered);
    };

    if (diceHtmlCache.mtimeMs === stat.mtimeMs && diceHtmlCache.raw) {
      return respond(diceHtmlCache.raw);
    }
    fs.readFile(htmlPath, 'utf8', (err, html) => {
      if (err) {
        return res.status(500).send('Failed to load dice.html');
      }
      diceHtmlCache = { mtimeMs: stat.mtimeMs, raw: html, byProtoHost: new Map() };
      return respond(html);
    });
  });
}

app.get('/dice', sendDiceHtml);
app.get('/dice.html', sendDiceHtml);

// Fast cached Brotli/Gzip compression for JS/CSS/SVG/JSON static assets
app.use((req, res, next) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') return next();
  const urlPath = req.path || '';
  if (urlPath.startsWith('/socket.io/')) return next();
  const ext = path.extname(urlPath).toLowerCase();
  const mime = STATIC_MIME[ext];
  if (!mime) return next();

  let rel;
  try {
    rel = decodeURIComponent(urlPath).replace(/^\/+/, '');
  } catch (_) {
    return next();
  }
  const filePath = path.resolve(PUBLIC_DIR, rel);
  if (!filePath.startsWith(PUBLIC_DIR + path.sep)) return next();

  fs.stat(filePath, (err, stat) => {
    if (err || !stat.isFile()) return next();
    const isImmutableDir = urlPath.startsWith('/libs/') || urlPath.startsWith('/assets/');
    res.setHeader('Cache-Control', isImmutableDir ? 'public, max-age=604800' : 'no-cache');
    res.setHeader('Content-Type', mime);
    res.setHeader('Vary', 'Accept-Encoding');

    const enc = negotiateEncoding(req);
    if (!enc) return next();

    const cacheKey = `${filePath}:${stat.mtimeMs}`;
    const fullKey = `${cacheKey}:${enc}`;
    const cached = compressedCache.get(fullKey);
    if (cached) {
      res.setHeader('Content-Encoding', enc);
      res.setHeader('Content-Length', cached.length);
      return req.method === 'HEAD' ? res.end() : res.end(cached);
    }

    fs.readFile(filePath, (readErr, buf) => {
      if (readErr) return next();
      const packed = getCompressedBuffer(cacheKey, buf, enc);
      res.setHeader('Content-Encoding', enc);
      res.setHeader('Content-Length', packed.length);
      return req.method === 'HEAD' ? res.end() : res.end(packed);
    });
  });
});

app.use(express.static(PUBLIC_DIR, {
  setHeaders: (res, filePath) => {
    if (filePath.includes(`${path.sep}libs${path.sep}`) || filePath.includes(`${path.sep}assets${path.sep}`)) {
      res.setHeader('Cache-Control', 'public, max-age=604800');
    } else if (filePath.endsWith('.js') || filePath.endsWith('.css')) {
      res.setHeader('Cache-Control', 'no-cache');
    }
  }
}));

app.post('/api/verify-pass', (req, res) => {
  const expected = String(process.env.PASSCODE || '6868').trim();
  const code = String((req.body && req.body.code) || '').trim();
  if (code && code === expected) {
    return res.json({ ok: true });
  }
  return res.status(401).json({ ok: false });
});

app.get('/api/ice-config', (_req, res) => {
  const iceServers = [
    { urls: 'stun:stun.qq.com:3478' },
    { urls: 'stun:stun.miwifi.com:3478' },
    { urls: 'stun:stun.l.google.com:19302' }
  ];
  if (process.env.ICE_SERVERS_JSON) {
    try {
      const extra = JSON.parse(process.env.ICE_SERVERS_JSON);
      if (Array.isArray(extra)) iceServers.push(...extra);
    } catch (_) {}
  } else if (process.env.TURN_URL) {
    const turn = { urls: process.env.TURN_URL };
    if (process.env.TURN_USERNAME) turn.username = process.env.TURN_USERNAME;
    if (process.env.TURN_CREDENTIAL) turn.credential = process.env.TURN_CREDENTIAL;
    iceServers.push(turn);
  }
  res.setHeader('Cache-Control', 'no-cache');
  res.json({ iceServers });
});

app.get('/health', (_req, res) => {
  res.json({
    ok: true,
    uptime: Math.floor(process.uptime()),
    activeRooms: rooms.size
  });
});

// In-memory store
const rooms = new Map();       // code -> room
const tokenToRoom = new Map(); // playerToken -> roomCode
const socketToUser = new Map();// socketId -> { token, name, avatar }

function generateRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (let attempt = 0; attempt < 50; attempt++) {
    let code = '';
    for (let i = 0; i < 4; i++) {
      code += chars[Math.floor(Math.random() * chars.length)];
    }
    if (!rooms.has(code)) return code;
  }
  return String(Date.now()).slice(-4);
}

function sanitizeText(str, maxLen = 60) {
  return String(str || '').trim().replace(/\s+/g, ' ').slice(0, maxLen);
}

function getRoomPublicInfo(room) {
  const game = getGame(room.gameId);
  return {
    code: room.code,
    gameId: room.gameId,
    gameMeta: game ? game.meta : null,
    hostToken: room.hostToken,
    status: room.status,
    players: room.players.map(p => ({
      token: p.token,
      name: p.name,
      avatar: p.avatar,
      isBot: p.isBot,
      online: p.online,
      autoPlay: p.autoPlay
    }))
  };
}

function getPublicRoomList() {
  const list = [];
  for (const room of rooms.values()) {
    const game = getGame(room.gameId);
    const onlineHumans = room.players.filter(p => !p.isBot && p.online).length;
    if (onlineHumans === 0 && room.status === 'waiting') continue;
    list.push({
      code: room.code,
      gameId: room.gameId,
      gameName: game ? game.meta.name : room.gameId,
      gameIcon: game ? game.meta.icon : '🎲',
      status: room.status,
      playerCount: room.players.length,
      maxPlayers: game ? game.meta.maxPlayers : 4,
      hostName: room.players.find(p => p.token === room.hostToken)?.name || '房主'
    });
  }
  return list.sort((a, b) => (a.status === 'waiting' ? -1 : 1));
}

function broadcastRoomList() {
  io.emit('rooms_list', getPublicRoomList());
}

function pushChat(room, { senderName, senderAvatar, text, system = false }) {
  const msg = {
    id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    senderName: senderName || '系统',
    senderAvatar: senderAvatar || '🔔',
    text,
    system,
    ts: Date.now()
  };
  room.chat.push(msg);
  if (room.chat.length > 60) room.chat.shift();
  io.to(room.code).emit('chat_message', msg);
}

function broadcastRoomUpdate(room) {
  io.to(room.code).emit('room_updated', { room: getRoomPublicInfo(room) });
}

function broadcastGameState(room, eventSound = null) {
  if (!room.state) return;
  const engine = getGame(room.gameId);
  if (!engine) return;

  // Send strictly filtered private view to each connected human player
  for (const p of room.players) {
    if (!p.isBot && p.socketId && p.online) {
      const view = engine.getPlayerView(room.state, p.token);
      io.to(p.socketId).emit('game_state', {
        gameId: room.gameId,
        view,
        eventSound
      });
    }
  }
}

function clearRoomTimers(room) {
  if (room.aiTimer) {
    clearTimeout(room.aiTimer);
    room.aiTimer = null;
  }
  for (const p of room.players) {
    if (p.graceTimer) {
      clearTimeout(p.graceTimer);
      p.graceTimer = null;
    }
  }
}

function scheduleNextAI(room) {
  if (room.aiTimer) {
    clearTimeout(room.aiTimer);
    room.aiTimer = null;
  }
  if (room.status !== 'playing' || !room.state) return;

  const engine = getGame(room.gameId);
  if (!engine || engine.isGameOver(room.state)) return;

  const activeToken = engine.getActivePlayerToken(room.state);
  if (!activeToken) return;

  const activePlayer = room.players.find(p => p.token === activeToken);
  if (!activePlayer) return;

  if (activePlayer.isBot || activePlayer.autoPlay) {
    const delay = activePlayer.isBot ? 950 : 1200;
    room.aiTimer = setTimeout(() => {
      room.aiTimer = null;
      if (!rooms.has(room.code) || room.status !== 'playing' || !room.state) return;
      const currToken = engine.getActivePlayerToken(room.state);
      if (currToken !== activeToken) return;

      const aiAction = engine.computeAIMove(room.state, activeToken);
      if (aiAction) {
        processGameAction(room, activeToken, aiAction);
      }
    }, delay);
  }
}

function processGameAction(room, playerToken, action) {
  const engine = getGame(room.gameId);
  if (!engine || !room.state) return { ok: false, error: '游戏尚未开始' };

  const res = engine.handleAction(room.state, playerToken, action);
  if (!res.ok) return res;

  room.lastActivity = Date.now();
  if (engine.isGameOver(room.state)) {
    room.status = 'finished';
    broadcastRoomUpdate(room);
    broadcastRoomList();
  }

  broadcastGameState(room, res.eventSound || null);
  scheduleNextAI(room);
  return { ok: true };
}

function destroyRoom(code) {
  const room = rooms.get(code);
  if (!room) return;
  clearRoomTimers(room);
  for (const p of room.players) {
    if (!p.isBot && tokenToRoom.get(p.token) === code) {
      tokenToRoom.delete(p.token);
    }
  }
  rooms.delete(code);
  broadcastRoomList();
}

function transferHostIfNeeded(room) {
  const currentHost = room.players.find(p => p.token === room.hostToken && !p.isBot);
  if (currentHost) return;
  const nextHuman = room.players.find(p => !p.isBot && p.online) || room.players.find(p => !p.isBot);
  if (nextHuman) {
    room.hostToken = nextHuman.token;
    pushChat(room, { text: `👑 房主已自动移交给 ${nextHuman.name}`, system: true });
  }
}

io.on('connection', (socket) => {
  socket.on('auth', (payload = {}) => {
    const token = sanitizeText(payload.token, 64);
    if (!token) {
      socket.emit('error_msg', { message: '客户端身份令牌缺失，请刷新页面' });
      return;
    }
    const name = sanitizeText(payload.name, 16) || `玩家${token.slice(-4).toUpperCase()}`;
    const avatar = sanitizeText(payload.avatar, 4) || '😎';

    socketToUser.set(socket.id, { token, name, avatar });

    // Check if this player is reconnecting to an existing room
    const existingCode = tokenToRoom.get(token);
    const existingRoom = existingCode ? rooms.get(existingCode) : null;

    socket.emit('auth_ok', {
      games: getPublicGameList(),
      rooms: getPublicRoomList()
    });

    if (existingRoom) {
      const seat = existingRoom.players.find(p => p.token === token);
      if (seat) {
        if (seat.graceTimer) {
          clearTimeout(seat.graceTimer);
          seat.graceTimer = null;
        }
        seat.socketId = socket.id;
        seat.online = true;
        seat.autoPlay = false;
        seat.name = name;
        seat.avatar = avatar;
        if (existingRoom.state && Array.isArray(existingRoom.state.players)) {
          const gp = existingRoom.state.players.find(p => p.token === token);
          if (gp) {
            gp.name = name;
            gp.avatar = avatar;
          }
        }
        existingRoom.lastActivity = Date.now();
        socket.join(existingRoom.code);

        socket.emit('room_joined', {
          room: getRoomPublicInfo(existingRoom),
          chat: existingRoom.chat,
          reconnected: true
        });
        broadcastRoomUpdate(existingRoom);
        pushChat(existingRoom, { text: `⚡ ${name} 已断线重连归队！`, system: true });

        if (existingRoom.status === 'playing' || existingRoom.status === 'finished') {
          const engine = getGame(existingRoom.gameId);
          if (engine && existingRoom.state) {
            socket.emit('game_state', {
              gameId: existingRoom.gameId,
              view: engine.getPlayerView(existingRoom.state, token),
              eventSound: null
            });
          }
        }
        broadcastRoomList();
        return;
      }
      tokenToRoom.delete(token);
    }
  });

  socket.on('update_profile', (payload = {}) => {
    const user = socketToUser.get(socket.id);
    if (!user) return;
    user.name = sanitizeText(payload.name, 16) || user.name;
    user.avatar = sanitizeText(payload.avatar, 4) || user.avatar;

    const code = tokenToRoom.get(user.token);
    const room = code ? rooms.get(code) : null;
    if (room) {
      const seat = room.players.find(p => p.token === user.token);
      if (seat) {
        seat.name = user.name;
        seat.avatar = user.avatar;
        if (room.state && Array.isArray(room.state.players)) {
          const gp = room.state.players.find(p => p.token === user.token);
          if (gp) {
            gp.name = user.name;
            gp.avatar = user.avatar;
          }
        }
        broadcastRoomUpdate(room);
        if (room.state) broadcastGameState(room, null);
      }
    }
  });

  socket.on('get_rooms', () => {
    socket.emit('rooms_list', getPublicRoomList());
  });

  socket.on('create_room', (payload = {}) => {
    const user = socketToUser.get(socket.id);
    if (!user) return;
    const game = getGame(payload.gameId);
    if (!game) {
      socket.emit('error_msg', { message: '未找到该桌游卡带' });
      return;
    }

    // Leave previous room if any
    if (tokenToRoom.has(user.token)) {
      handleLeaveRoom(socket, user);
    }

    const requestedCode = sanitizeText(payload.code, 4).toUpperCase();
    const code = (/^[A-Z0-9]{4}$/.test(requestedCode) && !rooms.has(requestedCode))
      ? requestedCode
      : generateRoomCode();
    const room = {
      code,
      gameId: game.meta.id,
      hostToken: user.token,
      status: 'waiting',
      players: [{
        token: user.token,
        socketId: socket.id,
        name: user.name,
        avatar: user.avatar,
        isBot: false,
        online: true,
        autoPlay: false,
        graceTimer: null
      }],
      state: null,
      chat: [],
      createdAt: Date.now(),
      lastActivity: Date.now(),
      aiTimer: null
    };

    rooms.set(code, room);
    tokenToRoom.set(user.token, code);
    socket.join(code);

    pushChat(room, { text: `🎉 ${user.name} 创建了「${game.meta.name}」房间 (${code})`, system: true });
    socket.emit('room_joined', {
      room: getRoomPublicInfo(room),
      chat: room.chat,
      reconnected: false
    });
    broadcastRoomList();
  });

  socket.on('join_room', (payload = {}) => {
    const user = socketToUser.get(socket.id);
    if (!user) return;
    const code = sanitizeText(payload.code, 8).toUpperCase();
    const room = rooms.get(code);
    if (!room) {
      socket.emit('error_msg', { message: `找不到房间号 ${code || '(空)'}，请检查是否输入正确` });
      return;
    }

    // Already in this room
    const existingSeat = room.players.find(p => p.token === user.token);
    if (existingSeat) {
      existingSeat.socketId = socket.id;
      existingSeat.online = true;
      existingSeat.autoPlay = false;
      socket.join(room.code);
      socket.emit('room_joined', { room: getRoomPublicInfo(room), chat: room.chat, reconnected: true });
      broadcastRoomUpdate(room);
      if (room.state) {
        const engine = getGame(room.gameId);
        socket.emit('game_state', { gameId: room.gameId, view: engine.getPlayerView(room.state, user.token) });
      }
      return;
    }

    if (room.status !== 'waiting') {
      socket.emit('error_msg', { message: '该房间对局已经开始，无法中途加入' });
      return;
    }

    const game = getGame(room.gameId);
    if (room.players.length >= game.meta.maxPlayers) {
      socket.emit('error_msg', { message: '房间已满员！' });
      return;
    }

    if (tokenToRoom.has(user.token)) {
      handleLeaveRoom(socket, user);
    }

    room.players.push({
      token: user.token,
      socketId: socket.id,
      name: user.name,
      avatar: user.avatar,
      isBot: false,
      online: true,
      autoPlay: false,
      graceTimer: null
    });
    room.lastActivity = Date.now();
    tokenToRoom.set(user.token, code);
    socket.join(code);

    pushChat(room, { text: `👋 ${user.name} 加入了房间`, system: true });
    socket.emit('room_joined', {
      room: getRoomPublicInfo(room),
      chat: room.chat,
      reconnected: false
    });

    // Auto-start 2-player Liar's Dice immediately when friend joins so both enter active duel table!
    if (room.gameId === 'liarsdice' && room.status === 'waiting' && room.players.length >= 2) {
      clearRoomTimers(room);
      room.status = 'playing';
      room.state = game.initGame(room.players);
      room.lastActivity = Date.now();
      pushChat(room, { text: `🎲 双人已就座，自动开局！`, system: true });
      broadcastRoomUpdate(room);
      broadcastGameState(room, 'shake');
      broadcastRoomList();
      scheduleNextAI(room);
      return;
    }

    broadcastRoomUpdate(room);
    broadcastRoomList();
  });

  socket.on('add_bot', () => {
    const user = socketToUser.get(socket.id);
    if (!user) return;
    const code = tokenToRoom.get(user.token);
    const room = code ? rooms.get(code) : null;
    if (!room || room.status !== 'waiting') return;
    if (room.hostToken !== user.token) {
      socket.emit('error_msg', { message: '只有房主可以添加 AI 机器人' });
      return;
    }
    const game = getGame(room.gameId);
    if (room.players.length >= game.meta.maxPlayers) {
      socket.emit('error_msg', { message: '房间人数已达上限' });
      return;
    }

    const usedBots = room.players.filter(p => p.isBot).length;
    const botIdx = usedBots % AI_NAMES.length;
    const bot = {
      token: `bot_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      socketId: null,
      name: AI_NAMES[botIdx],
      avatar: AI_AVATARS[botIdx],
      isBot: true,
      online: true,
      autoPlay: true,
      graceTimer: null
    };
    room.players.push(bot);
    room.lastActivity = Date.now();
    pushChat(room, { text: `🤖 已添加 ${bot.name} 补位`, system: true });
    broadcastRoomUpdate(room);
    broadcastRoomList();
  });

  socket.on('remove_bot', (payload = {}) => {
    const user = socketToUser.get(socket.id);
    if (!user) return;
    const code = tokenToRoom.get(user.token);
    const room = code ? rooms.get(code) : null;
    if (!room || room.status !== 'waiting') return;
    if (room.hostToken !== user.token) return;

    const idx = room.players.findIndex(p => p.isBot && (!payload.botToken || p.token === payload.botToken));
    if (idx === -1) return;
    const [removed] = room.players.splice(idx, 1);
    pushChat(room, { text: `已移出 ${removed.name}`, system: true });
    broadcastRoomUpdate(room);
    broadcastRoomList();
  });

  socket.on('start_game', () => {
    const user = socketToUser.get(socket.id);
    if (!user) return;
    const code = tokenToRoom.get(user.token);
    const room = code ? rooms.get(code) : null;
    if (!room) return;
    if (room.hostToken !== user.token) {
      socket.emit('error_msg', { message: '只有房主可以开始游戏' });
      return;
    }
    const engine = getGame(room.gameId);
    if (room.players.length < engine.meta.minPlayers) {
      socket.emit('error_msg', { message: `至少需要 ${engine.meta.minPlayers} 名玩家（可点击「添加 AI」补位）` });
      return;
    }

    clearRoomTimers(room);
    room.status = 'playing';
    room.state = engine.initGame(room.players);
    room.lastActivity = Date.now();

    pushChat(room, { text: `🚀 对局正式开始！祝大家好运！`, system: true });
    broadcastRoomUpdate(room);
    broadcastGameState(room, 'notify');
    broadcastRoomList();
    scheduleNextAI(room);
  });

  socket.on('restart_game', (payload = {}) => {
    const user = socketToUser.get(socket.id);
    if (!user) return;
    const code = tokenToRoom.get(user.token);
    const room = code ? rooms.get(code) : null;
    if (!room) return;
    if (room.hostToken !== user.token) {
      socket.emit('error_msg', { message: '只有房主可以重置对局' });
      return;
    }

    clearRoomTimers(room);
    if (payload.mode === 'rematch') {
      const engine = getGame(room.gameId);
      room.status = 'playing';
      room.state = engine.initGame(room.players);
      pushChat(room, { text: `🔄 房主开启了新一局对战！`, system: true });
      broadcastRoomUpdate(room);
      broadcastGameState(room, 'notify');
      broadcastRoomList();
      scheduleNextAI(room);
    } else {
      room.status = 'waiting';
      room.state = null;
      // Remove players who permanently left/went bot during match if desired; keep humans & bots
      pushChat(room, { text: `🏠 已返回房间等待区`, system: true });
      broadcastRoomUpdate(room);
      broadcastRoomList();
    }
  });

  socket.on('game_action', (payload = {}) => {
    const user = socketToUser.get(socket.id);
    if (!user) return;
    const code = tokenToRoom.get(user.token);
    const room = code ? rooms.get(code) : null;
    if (!room || room.status !== 'playing') return;

    const res = processGameAction(room, user.token, payload.action);
    if (!res.ok) {
      socket.emit('toast', { message: res.error || '操作无效', type: 'warn' });
    }
  });

  socket.on('chat_send', (payload = {}) => {
    const user = socketToUser.get(socket.id);
    if (!user) return;
    const code = tokenToRoom.get(user.token);
    const room = code ? rooms.get(code) : null;
    if (!room) return;

    const text = sanitizeText(payload.text, 120);
    if (!text) return;
    room.lastActivity = Date.now();
    pushChat(room, {
      senderName: user.name,
      senderAvatar: user.avatar,
      text,
      system: false
    });
  });

  // ====== Built-in Room WebRTC Voice Signaling & PTT Clip Relay ======
  socket.on('voice-join', () => {
    const user = socketToUser.get(socket.id);
    if (!user) return;
    const code = tokenToRoom.get(user.token);
    const room = code ? rooms.get(code) : null;
    if (!room) return;
    if (!room.voicePeers) room.voicePeers = new Map();

    const existing = [];
    for (const [tk, info] of room.voicePeers.entries()) {
      if (tk !== user.token) existing.push({ token: tk, name: info.name, muted: !!info.muted });
    }
    room.voicePeers.set(user.token, { name: user.name, muted: false });
    socket.emit('voice-peers', { peers: existing, hostToken: room.hostToken });
    socket.to(room.code).emit('voice-join', {
      fromToken: user.token,
      fromName: user.name,
      hostToken: room.hostToken
    });
  });

  socket.on('voice-leave', () => {
    const user = socketToUser.get(socket.id);
    if (!user) return;
    const code = tokenToRoom.get(user.token);
    const room = code ? rooms.get(code) : null;
    if (!room) return;
    if (room.voicePeers) room.voicePeers.delete(user.token);
    socket.to(room.code).emit('voice-leave', { fromToken: user.token, fromName: user.name });
  });

  const relayVoiceSignal = (eventName, payload = {}) => {
    const user = socketToUser.get(socket.id);
    if (!user) return;
    const code = tokenToRoom.get(user.token);
    const room = code ? rooms.get(code) : null;
    if (!room || !payload.targetToken) return;
    const target = room.players.find(p => p.token === payload.targetToken && !p.isBot && p.socketId);
    if (!target) return;
    io.to(target.socketId).emit(eventName, {
      fromToken: user.token,
      fromName: user.name,
      sdp: payload.sdp,
      candidate: payload.candidate
    });
  };
  socket.on('voice-offer', (p) => relayVoiceSignal('voice-offer', p));
  socket.on('voice-answer', (p) => relayVoiceSignal('voice-answer', p));
  socket.on('voice-ice', (p) => relayVoiceSignal('voice-ice', p));

  socket.on('voice-mute-state', (payload = {}) => {
    const user = socketToUser.get(socket.id);
    if (!user) return;
    const code = tokenToRoom.get(user.token);
    const room = code ? rooms.get(code) : null;
    if (!room) return;
    if (room.voicePeers && room.voicePeers.has(user.token)) {
      room.voicePeers.get(user.token).muted = !!payload.muted;
    }
    socket.to(room.code).emit('voice-mute-state', {
      fromToken: user.token,
      fromName: user.name,
      muted: !!payload.muted
    });
  });

  socket.on('voice-clip', (payload = {}) => {
    const user = socketToUser.get(socket.id);
    if (!user) return;
    const code = tokenToRoom.get(user.token);
    const room = code ? rooms.get(code) : null;
    if (!room || !payload.audio) return;
    const durationMs = Number(payload.durationMs) || 0;
    const byteLen = Buffer.isBuffer(payload.audio)
      ? payload.audio.length
      : (payload.audio.byteLength || 0);
    if (durationMs > 15500 || byteLen === 0 || byteLen > 300 * 1024) return;
    socket.to(room.code).emit('voice-clip', {
      fromToken: user.token,
      fromName: user.name,
      mimeType: sanitizeText(payload.mimeType || 'audio/webm', 40),
      durationMs,
      audio: payload.audio
    });
  });

  // ====== Dual-Cup Live Table Interactions (Zero Dice Leakage) ======
  socket.on('player-shaking', (payload = {}) => {
    const user = socketToUser.get(socket.id);
    if (!user) return;
    const code = tokenToRoom.get(user.token);
    const room = code ? rooms.get(code) : null;
    if (!room) return;
    const active = payload.active !== undefined ? !!payload.active : !!payload.shaking;
    socket.to(room.code).emit('player-shaking', {
      fromToken: user.token,
      fromName: user.name,
      active,
      shaking: active
    });
  });

  socket.on('player-peeking', (payload = {}) => {
    const user = socketToUser.get(socket.id);
    if (!user) return;
    const code = tokenToRoom.get(user.token);
    const room = code ? rooms.get(code) : null;
    if (!room) return;
    const peek = Math.max(0, Math.min(1, Number(payload.peek) || 0));
    socket.to(room.code).emit('player-peeking', {
      fromToken: user.token,
      fromName: user.name,
      peek
    });
  });

  socket.on('poke-cup', (payload = {}) => {
    const user = socketToUser.get(socket.id);
    if (!user) return;
    const code = tokenToRoom.get(user.token);
    const room = code ? rooms.get(code) : null;
    if (!room) return;
    const now = Date.now();
    if (socket._lastPokeTs && now - socket._lastPokeTs < 2800) return;
    socket._lastPokeTs = now;
    const text = sanitizeText(payload.text, 32) || '戳了戳你，快叫点！';
    io.to(room.code).emit('poke-cup', {
      fromToken: user.token,
      fromName: user.name,
      targetToken: sanitizeText(payload.targetToken, 64),
      text
    });
  });

  socket.on('leave_room', () => {
    const user = socketToUser.get(socket.id);
    if (!user) return;
    handleLeaveRoom(socket, user);
  });

  socket.on('disconnect', () => {
    const user = socketToUser.get(socket.id);
    socketToUser.delete(socket.id);
    if (!user) return;

    const code = tokenToRoom.get(user.token);
    const room = code ? rooms.get(code) : null;
    if (!room) return;

    const seat = room.players.find(p => p.token === user.token);
    if (!seat || seat.socketId !== socket.id) return;

    seat.online = false;
    seat.socketId = null;
    if (room.voicePeers && room.voicePeers.delete(user.token)) {
      socket.to(room.code).emit('voice-leave', { fromToken: user.token, fromName: user.name });
    }
    broadcastRoomUpdate(room);

    if (room.status === 'playing') {
      pushChat(room, { text: `⚠️ ${seat.name} 暂时掉线（12秒内未重连将由 AI 临时托管）`, system: true });
      seat.graceTimer = setTimeout(() => {
        seat.graceTimer = null;
        if (!rooms.has(room.code) || seat.online) return;
        seat.autoPlay = true;
        broadcastRoomUpdate(room);
        pushChat(room, { text: `🤖 AI 已临时接管 ${seat.name} 的回合，重连后自动归还控制权`, system: true });
        scheduleNextAI(room);
      }, DISCONNECT_AI_GRACE_MS);
    } else {
      pushChat(room, { text: `⚠️ ${seat.name} 已离线`, system: true });
    }
    broadcastRoomList();
  });
});

function handleLeaveRoom(socket, user) {
  const code = tokenToRoom.get(user.token);
  const room = code ? rooms.get(code) : null;
  tokenToRoom.delete(user.token);
  socket.emit('room_left', {});

  if (!room) return;
  if (room.voicePeers && room.voicePeers.delete(user.token)) {
    socket.to(room.code).emit('voice-leave', { fromToken: user.token, fromName: user.name });
  }
  socket.leave(code);

  const idx = room.players.findIndex(p => p.token === user.token);
  if (idx === -1) return;

  const seat = room.players[idx];
  if (seat.graceTimer) {
    clearTimeout(seat.graceTimer);
    seat.graceTimer = null;
  }

  if (room.status === 'waiting') {
    room.players.splice(idx, 1);
    const remainingHumans = room.players.filter(p => !p.isBot);
    if (remainingHumans.length === 0) {
      destroyRoom(code);
      return;
    }
    pushChat(room, { text: `🚪 ${seat.name} 离开了房间`, system: true });
    transferHostIfNeeded(room);
    broadcastRoomUpdate(room);
    broadcastRoomList();
  } else {
    // Mid-game leave: convert seat to AI bot so remaining players can finish cleanly!
    seat.isBot = true;
    seat.autoPlay = true;
    seat.online = true;
    seat.socketId = null;
    seat.name = `${seat.name}(AI接管)`;
    if (room.state && Array.isArray(room.state.players)) {
      const gp = room.state.players.find(p => p.token === seat.token);
      if (gp) {
        gp.isBot = true;
        gp.name = seat.name;
      }
    }
    const remainingHumans = room.players.filter(p => !p.isBot);
    if (remainingHumans.length === 0) {
      destroyRoom(code);
      return;
    }
    pushChat(room, { text: `🚪 ${user.name} 退出对局，已由 AI 接管完成剩余回合`, system: true });
    transferHostIfNeeded(room);
    broadcastRoomUpdate(room);
    broadcastGameState(room, null);
    broadcastRoomList();
    scheduleNextAI(room);
  }
}

// Periodic cleanup of abandoned rooms
setInterval(() => {
  const now = Date.now();
  for (const [code, room] of rooms.entries()) {
    const anyOnlineHuman = room.players.some(p => !p.isBot && p.online);
    if (!anyOnlineHuman && now - room.lastActivity > ROOM_IDLE_EXPIRE_MS) {
      destroyRoom(code);
    }
  }
}, 5 * 60 * 1000);

server.listen(PORT, '0.0.0.0', () => {
  const proto = isHttps ? 'https' : 'http';
  console.log(`\n🎲 聚乐桌游屋 (TableTop Hub) 多人联机服务器已启动！`);
  console.log(`   本机访问: ${proto}://localhost:${PORT}`);
  console.log(`   大话骰页: ${proto}://localhost:${PORT}/dice`);
  console.log(`   健康检查: ${proto}://localhost:${PORT}/health`);
  if (!isHttps) {
    console.log(`   提示: iPhone 微信摇一摇需 HTTPS，可传入 HTTPS_KEY/HTTPS_CERT 环境变量，或使用 cloudflared tunnel --url http://localhost:${PORT} / 部署至 Render 获取 https:// 地址`);
  }
  console.log('');
});
