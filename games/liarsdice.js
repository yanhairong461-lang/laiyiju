const crypto = require('crypto');

const FIXED_DICE_COUNT = 5;
const FACES = [1, 2, 3, 4, 5, 6];
const FACE_NAMES = {
  1: '1点',
  2: '2点',
  3: '3点',
  4: '4点',
  5: '5点',
  6: '6点'
};

function rollDice(count = FIXED_DICE_COUNT, prevDice = null) {
  const n = FIXED_DICE_COUNT;
  const rollOnce = () => {
    const arr = [];
    for (let i = 0; i < n; i++) {
      arr.push(crypto.randomInt(1, 7));
    }
    return arr.sort((a, b) => a - b);
  };
  let next = rollOnce();
  if (Array.isArray(prevDice) && prevDice.length === n) {
    const prevKey = prevDice.slice().sort((a, b) => a - b).join(',');
    if (next.join(',') === prevKey) {
      next = rollOnce();
    }
  }
  return next;
}

function getAlivePlayers(state) {
  return state.players;
}

function getTotalDice(state) {
  return state.players.length * FIXED_DICE_COUNT;
}

function findNextAliveIndex(state, fromIdx) {
  const n = state.players.length;
  if (n === 0) return 0;
  return (fromIdx + 1) % n;
}

function isValidBid(prevBid, qty, face, totalDice) {
  if (!Number.isInteger(qty) || !Number.isInteger(face)) return false;
  if (face < 1 || face > 6) return false;
  if (qty < 1 || qty > totalDice) return false;
  if (!prevBid) return true;
  if (qty > prevBid.qty) return true;
  if (qty === prevBid.qty && face > prevBid.face) return true;
  return false;
}

// Ordinary Liar's Dice: 1 is ALWAYS wild for faces 2-6; face 1 counts pure 1s only (no breaking wild)
function countMatchingDice(state, face) {
  let exactCount = 0;
  let wildCount = 0;
  for (const p of state.players) {
    if (!Array.isArray(p.dice)) continue;
    for (const d of p.dice) {
      if (d === face) {
        exactCount += 1;
      } else if (face !== 1 && d === 1) {
        wildCount += 1;
      }
    }
  }
  return {
    total: exactCount + wildCount,
    exactCount,
    wildCount
  };
}

const meta = {
  id: 'liarsdice',
  name: '大话骰 · 摇骰吹牛',
  subtitle: '酒廊王牌心理博弈 · 叫点与开盅的极限拉扯',
  icon: '🎲',
  category: '心理博弈',
  badge: '新',
  featured: true,
  minPlayers: 2,
  maxPlayers: 6,
  duration: '3~10 分钟',
  tags: ['聚会王牌', '心理博弈', '摇骰盲猜'],
  description: '经典普通吹牛大话骰多人联机版！每人每局固定 5 颗真随机骰子，1 点永远百搭，轮流加注叫点或果断开盅！',
  rulesHtml: `
    <h4>🎲 来一局 · 普通吹牛规则</h4>
    <ul>
      <li><b>固定 5 颗</b>：每局开始全员固定发放 <b>5 颗真随机骰子</b>，不扣骰不淘汰。</li>
      <li><b>1 点永远百搭</b>：叫 2–6 点时，<b>1 点永远可当作该点数计入总数</b>；叫 1 点时只算纯 1 点。</li>
      <li><b>轮流叫点</b>：下家必须喊出<b>数量更多</b>，或<b>数量相同但点数更大</b>。</li>
      <li><b>开盅结算</b>：若全场实际点数总数 <b>≥ 所叫数量</b>，叫点方获胜；否则开盅方抓捕成功获胜！</li>
    </ul>
  `
};

function startNewRound(state, starterIdx) {
  state.roundNum += 1;
  state.phase = 'bidding';
  state.diceCount = FIXED_DICE_COUNT;
  state.currentBid = null;
  state.bidHistory = [];
  state.revealInfo = null;
  state.winnerToken = null;

  for (const p of state.players) {
    p.diceCount = FIXED_DICE_COUNT;
    p.eliminated = false;
    p.dice = rollDice(FIXED_DICE_COUNT, p.dice);
  }

  const n = state.players.length;
  const idx = n > 0 ? ((starterIdx % n) + n) % n : 0;
  state.turnIndex = idx;
  state.lastAction = `轮到 ${state.players[idx].name} 先叫点`;
}

function initGame(roomPlayers) {
  const players = roomPlayers.map(p => ({
    token: p.token,
    name: p.name,
    avatar: p.avatar,
    isBot: !!p.isBot,
    diceCount: FIXED_DICE_COUNT,
    dice: [],
    eliminated: false
  }));

  const state = {
    players,
    roundNum: 0,
    diceCount: FIXED_DICE_COUNT,
    phase: 'bidding', // 'bidding' | 'reveal'
    currentBid: null,
    bidHistory: [],
    revealInfo: null,
    turnIndex: 0,
    winnerToken: null,
    lastAction: ''
  };

  startNewRound(state, 0);
  return state;
}

function getActivePlayerToken(state) {
  if (!state) return null;
  if (state.phase !== 'bidding') return null;
  const p = state.players[state.turnIndex];
  return p ? p.token : null;
}

function isGameOver() {
  return false;
}

function handleAction(state, playerToken, action) {
  if (!action || !action.type) return { ok: false, error: '无效操作' };

  const actorIdx = state.players.findIndex(p => p.token === playerToken);
  if (actorIdx === -1) return { ok: false, error: '你不在当前对局中' };
  const actor = state.players[actorIdx];

  if (action.type === 'NEXT_ROUND') {
    if (state.phase !== 'reveal') {
      return { ok: false, error: '当前不在结算阶段' };
    }
    const nextIdx = state.revealInfo ? state.revealInfo.nextStarterIdx : 0;
    startNewRound(state, nextIdx);
    return { ok: true, eventSound: 'shake' };
  }

  if (state.phase !== 'bidding') {
    return { ok: false, error: '请先点击再来一局' };
  }

  if (actorIdx !== state.turnIndex) {
    return { ok: false, error: '还没轮到你的回合' };
  }

  const totalDice = getTotalDice(state);

  if (action.type === 'BID') {
    const qty = Number(action.qty);
    const face = Number(action.face);
    if (!isValidBid(state.currentBid, qty, face, totalDice)) {
      return { ok: false, error: '叫点必须大于上家（数量更多，或同数量点数更大）且不超过全场总骰数' };
    }

    const bid = {
      qty,
      face,
      bidderToken: actor.token,
      bidderName: actor.name
    };
    state.currentBid = bid;
    state.bidHistory.push(bid);
    if (state.bidHistory.length > 8) state.bidHistory.shift();

    state.turnIndex = findNextAliveIndex(state, actorIdx);
    const nextP = state.players[state.turnIndex];
    state.lastAction = `${actor.name} 叫了 ${qty}个${face}，轮到 ${nextP.name}`;
    return { ok: true, eventSound: 'bid' };
  }

  if (action.type === 'CHALLENGE') {
    if (!state.currentBid) {
      return { ok: false, error: '你是本轮首位叫点者，不能直接开盅' };
    }

    const bid = state.currentBid;
    const bidderIdx = state.players.findIndex(p => p.token === bid.bidderToken);
    const bidder = state.players[bidderIdx];
    const { total: actualCount, exactCount, wildCount } = countMatchingDice(state, bid.face);
    const bidSucceeded = actualCount >= bid.qty;

    const loserIdx = bidSucceeded ? actorIdx : bidderIdx;
    const winnerIdx = bidSucceeded ? bidderIdx : actorIdx;
    const loser = state.players[loserIdx];
    const winner = state.players[winnerIdx];
    const nextStarterIdx = loserIdx;

    state.revealInfo = {
      challengerToken: actor.token,
      challengerName: actor.name,
      bidderToken: bidder.token,
      bidderName: bidder.name,
      bid,
      actualCount,
      exactCount,
      wildCount,
      bidSucceeded,
      winnerToken: winner.token,
      winnerName: winner.name,
      loserToken: loser.token,
      loserName: loser.name,
      nextStarterIdx
    };

    state.phase = 'reveal';
    const wildTxt = (bid.face !== 1 && wildCount > 0) ? `（含 ${wildCount} 个百搭）` : '';
    state.lastAction = `全场共 ${actualCount} 个 ${bid.face}${wildTxt} · ${bidSucceeded ? '抓捕失败' : '抓捕成功'}`;
    return { ok: true, eventSound: 'win' };
  }

  return { ok: false, error: '未知操作类型' };
}

function getPlayerView(state, viewerToken) {
  const showAllDice = state.phase === 'reveal';
  const turnPlayer = state.players[state.turnIndex];
  const turnToken = (state.phase === 'bidding' && turnPlayer) ? turnPlayer.token : null;

  return {
    gameId: 'liarsdice',
    myToken: viewerToken,
    turnToken,
    turnName: turnPlayer ? turnPlayer.name : '',
    roundNum: state.roundNum,
    diceCount: FIXED_DICE_COUNT,
    phase: state.phase,
    totalDice: getTotalDice(state),
    currentBid: state.currentBid,
    bidHistory: state.bidHistory,
    revealInfo: state.revealInfo,
    winnerToken: null,
    winnerName: null,
    lastAction: state.lastAction,
    players: state.players.map(p => ({
      token: p.token,
      name: p.name,
      avatar: p.avatar,
      isBot: p.isBot,
      diceCount: FIXED_DICE_COUNT,
      eliminated: false,
      // Strict anti-cheat: only send own dice during bidding; send all dice on reveal
      dice: (p.token === viewerToken || showAllDice) ? p.dice : null
    }))
  };
}

function computeAIMove(state, botToken) {
  if (state.phase !== 'bidding') return null;
  const bot = state.players.find(p => p.token === botToken);
  if (!bot) return null;

  const totalDice = getTotalDice(state);
  const otherDice = Math.max(0, totalDice - FIXED_DICE_COUNT);

  const countOwn = (face) => {
    let n = 0;
    for (const d of bot.dice) {
      if (d === face || (face !== 1 && d === 1)) n++;
    }
    return n;
  };

  // Opening bid
  if (!state.currentBid) {
    let bestFace = 2;
    let bestScore = -1;
    for (const f of [2, 3, 4, 5, 6]) {
      const cnt = countOwn(f);
      const score = cnt + Math.random() * 0.6;
      if (score > bestScore) {
        bestScore = score;
        bestFace = f;
      }
    }
    const baseQty = Math.max(2, Math.min(totalDice, Math.round(totalDice / 4) + (countOwn(bestFace) >= 2 ? 1 : 0)));
    return { type: 'BID', qty: Math.min(totalDice, baseQty), face: bestFace };
  }

  const prev = state.currentBid;
  const prob = prev.face !== 1 ? (1 / 3) : (1 / 6);
  const myMatches = countOwn(prev.face);
  const expected = myMatches + otherDice * prob;

  if (prev.qty >= totalDice) {
    return { type: 'CHALLENGE' };
  }
  const excess = prev.qty - expected;
  if (excess >= 1.35 || (excess >= 0.75 && Math.random() < 0.65) || (excess >= 0.25 && Math.random() < 0.22)) {
    return { type: 'CHALLENGE' };
  }

  const candidates = [];
  for (let f = prev.face + 1; f <= 6; f++) {
    const exp = countOwn(f) + otherDice * (f !== 1 ? 1 / 3 : 1 / 6);
    candidates.push({ qty: prev.qty, face: f, margin: exp - prev.qty });
  }
  if (prev.qty + 1 <= totalDice) {
    for (const f of FACES) {
      const exp = countOwn(f) + otherDice * (f !== 1 ? 1 / 3 : 1 / 6);
      candidates.push({ qty: prev.qty + 1, face: f, margin: exp - (prev.qty + 1) - (f === 1 ? 0.5 : 0) });
    }
  }

  if (candidates.length === 0) {
    return { type: 'CHALLENGE' };
  }

  candidates.sort((a, b) => b.margin - a.margin);
  const best = candidates[0];
  if (best.margin < -1.6 && Math.random() < 0.75) {
    return { type: 'CHALLENGE' };
  }

  return { type: 'BID', qty: best.qty, face: best.face };
}

module.exports = {
  meta,
  initGame,
  handleAction,
  getPlayerView,
  getActivePlayerToken,
  isGameOver,
  computeAIMove
};
