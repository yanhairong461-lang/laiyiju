const COLORS = ['red', 'blue', 'green', 'yellow'];
const COLOR_LABELS = {
  red: '红色',
  blue: '蓝色',
  green: '绿色',
  yellow: '黄色'
};

function shuffle(arr) {
  const copy = arr.slice();
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function buildDeck() {
  const deck = [];
  let seq = 1;
  for (const color of COLORS) {
    deck.push({ id: `u_${seq++}`, color, value: '0' });
    const values = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'skip', 'reverse', 'draw2'];
    for (const value of values) {
      deck.push({ id: `u_${seq++}`, color, value });
      deck.push({ id: `u_${seq++}`, color, value });
    }
  }
  for (let i = 0; i < 4; i++) {
    deck.push({ id: `u_${seq++}`, color: 'wild', value: 'wild' });
    deck.push({ id: `u_${seq++}`, color: 'wild', value: 'wild4' });
  }
  return shuffle(deck);
}

function canPlayCard(card, topCard, currentColor) {
  if (!card || !topCard) return false;
  if (card.color === 'wild') return true;
  if (card.color === currentColor) return true;
  if (card.value === topCard.value) return true;
  return false;
}

function formatCardName(card, chosenColor) {
  const valMap = {
    skip: '禁止',
    reverse: '反转',
    draw2: '+2',
    wild: '变色',
    wild4: '王牌+4'
  };
  const label = valMap[card.value] || card.value;
  if (card.color === 'wild') {
    return chosenColor ? `${label}(切${COLOR_LABELS[chosenColor] || ''})` : label;
  }
  return `${COLOR_LABELS[card.color] || ''}${label}`;
}

function drawOne(state) {
  if (state.deck.length === 0) {
    if (state.discard.length <= 1) return null;
    const top = state.discard.pop();
    const recycled = state.discard.map(c => ({
      id: c.id,
      color: (c.value === 'wild' || c.value === 'wild4') ? 'wild' : c.color,
      value: c.value
    }));
    state.deck = shuffle(recycled);
    state.discard = [top];
  }
  return state.deck.pop() || null;
}

function advanceTurn(state, steps = 1) {
  const n = state.players.length;
  state.turnIndex = ((state.turnIndex + state.direction * steps) % n + n) % n;
  state.drawnCardId = null;
  state.turnSeq += 1;
}

const meta = {
  id: 'uno',
  name: '霓虹 UNO · 派对卡牌',
  subtitle: '经典变色、反转、+4 互坑派对',
  icon: '🃏',
  category: '派对聚会',
  badge: '热门',
  minPlayers: 2,
  maxPlayers: 4,
  duration: '5~15 分钟',
  tags: ['派对聚会', '快节奏', '手牌暗置'],
  description: '服务端严格防偷看手牌，支持 2~4 人实时联机与 AI 补位。率先清空手牌者获胜，别忘了剩 1 张牌时喊 UNO！',
  rulesHtml: `
    <h4>🃏 霓虹 UNO 规则速览</h4>
    <ul>
      <li><b>出牌条件</b>：打出与弃牌堆顶牌<b>同颜色</b>或<b>同数字/功能</b>的牌，或随时打出万能黑牌（变色 / +4）。</li>
      <li><b>功能牌效果</b>：<b>禁止</b>跳过下家；<b>反转</b>改变出牌方向（2人局等同禁止）；<b>+2 / +4</b> 让下家罚摸并跳过回合。</li>
      <li><b>摸牌规则</b>：无牌可出时点击中央牌堆摸 1 张。若摸到的牌恰好可出，可立即打出或点击「过牌」。</li>
      <li><b>喊 UNO 与举报</b>：当你只剩 2 张或 1 张牌时，点击<b>「喊 UNO!」</b>开启保护；若降到 1 张牌且未喊 UNO，其他玩家可点击<b>「举报 +2」</b>让你罚摸两张！</li>
    </ul>
  `
};

function initGame(roomPlayers) {
  const deck = buildDeck();
  const players = roomPlayers.map(p => ({
    token: p.token,
    name: p.name,
    avatar: p.avatar,
    isBot: !!p.isBot,
    hand: [],
    calledUno: false
  }));

  for (let r = 0; r < 7; r++) {
    for (const p of players) {
      p.hand.push(deck.pop());
    }
  }

  // Flip a number card to start
  let firstIdx = deck.findIndex(c => c.color !== 'wild' && /^[0-9]$/.test(c.value));
  if (firstIdx === -1) firstIdx = deck.length - 1;
  const [firstCard] = deck.splice(firstIdx, 1);

  return {
    players,
    deck,
    discard: [firstCard],
    currentColor: firstCard.color === 'wild' ? 'red' : firstCard.color,
    turnIndex: 0,
    direction: 1,
    drawnCardId: null,
    winnerToken: null,
    lastAction: `发牌完成！起始牌为 ${formatCardName(firstCard)}，轮到 ${players[0].name} 出牌`,
    turnSeq: 1
  };
}

function getActivePlayerToken(state) {
  if (!state || state.winnerToken) return null;
  const p = state.players[state.turnIndex];
  return p ? p.token : null;
}

function isGameOver(state) {
  return Boolean(state && state.winnerToken);
}

function handleAction(state, playerToken, action) {
  if (!action || !action.type) return { ok: false, error: '无效操作' };
  if (state.winnerToken) return { ok: false, error: '本局游戏已结束' };

  const actorIdx = state.players.findIndex(p => p.token === playerToken);
  if (actorIdx === -1) return { ok: false, error: '你不在当前对局中' };
  const actor = state.players[actorIdx];

  // Out-of-turn allowed actions: CALL_UNO & CATCH_UNO
  if (action.type === 'CALL_UNO') {
    if (actor.hand.length > 2) {
      return { ok: false, error: '手牌剩 2 张及以下时才能喊 UNO！' };
    }
    if (actor.calledUno) {
      return { ok: false, error: '你已经喊过 UNO 了！' };
    }
    actor.calledUno = true;
    state.lastAction = `🔥 ${actor.name} 大喊了一声「UNO！」`;
    return { ok: true, eventSound: 'uno' };
  }

  if (action.type === 'CATCH_UNO') {
    const target = state.players.find(p => p.token === action.targetToken);
    if (!target || target.token === actor.token) {
      return { ok: false, error: '无效的举报目标' };
    }
    if (target.hand.length !== 1 || target.calledUno) {
      return { ok: false, error: '对方已喊 UNO 或手牌不为 1 张' };
    }
    for (let i = 0; i < 2; i++) {
      const c = drawOne(state);
      if (c) target.hand.push(c);
    }
    target.calledUno = false;
    state.lastAction = `🚨 ${actor.name} 抓包 ${target.name} 忘记喊 UNO！罚摸 2 张牌！`;
    return { ok: true, eventSound: 'penalty' };
  }

  // Turn-restricted actions
  if (actorIdx !== state.turnIndex) {
    return { ok: false, error: '还没轮到你的回合' };
  }

  const topCard = state.discard[state.discard.length - 1];

  if (action.type === 'PLAY_CARD') {
    const { cardId, chosenColor } = action;
    if (state.drawnCardId && state.drawnCardId !== cardId) {
      return { ok: false, error: '摸牌后只能打出刚摸到的那张牌，或选择过牌' };
    }
    const cardIdx = actor.hand.findIndex(c => c.id === cardId);
    if (cardIdx === -1) return { ok: false, error: '手牌中找不到该卡牌' };

    const card = actor.hand[cardIdx];
    if (!canPlayCard(card, topCard, state.currentColor)) {
      return { ok: false, error: '这张牌不符合当前颜色或数字规则' };
    }

    let nextColor = card.color;
    if (card.color === 'wild') {
      if (!COLORS.includes(chosenColor)) {
        return { ok: false, error: '请先选择要切换的颜色' };
      }
      nextColor = chosenColor;
    }

    actor.hand.splice(cardIdx, 1);
    state.discard.push(card);
    state.currentColor = nextColor;

    // Reset UNO flag if player still has >= 2 cards
    if (actor.hand.length >= 2) {
      actor.calledUno = false;
    }

    if (actor.hand.length === 0) {
      state.winnerToken = actor.token;
      state.drawnCardId = null;
      state.lastAction = `🏆 ${actor.name} 打出最后一张 ${formatCardName(card, nextColor)}，大获全胜！`;
      return { ok: true, eventSound: 'win' };
    }

    const n = state.players.length;
    const nextPlayer = state.players[((state.turnIndex + state.direction) % n + n) % n];

    if (card.value === 'skip') {
      state.lastAction = `${actor.name} 打出 ${formatCardName(card)}，跳过了 ${nextPlayer.name}！`;
      advanceTurn(state, 2);
      return { ok: true, eventSound: 'special' };
    }

    if (card.value === 'reverse') {
      if (n === 2) {
        state.lastAction = `${actor.name} 打出 ${formatCardName(card)}（两人局等同禁止），继续出牌！`;
        advanceTurn(state, 2);
      } else {
        state.direction *= -1;
        state.lastAction = `${actor.name} 打出 ${formatCardName(card)}，出牌方向反转！`;
        advanceTurn(state, 1);
      }
      return { ok: true, eventSound: 'special' };
    }

    if (card.value === 'draw2') {
      for (let i = 0; i < 2; i++) {
        const c = drawOne(state);
        if (c) nextPlayer.hand.push(c);
      }
      nextPlayer.calledUno = false;
      state.lastAction = `${actor.name} 打出 ${formatCardName(card)}，${nextPlayer.name} 罚摸 2 张并跳过回合！`;
      advanceTurn(state, 2);
      return { ok: true, eventSound: 'penalty' };
    }

    if (card.value === 'wild4') {
      for (let i = 0; i < 4; i++) {
        const c = drawOne(state);
        if (c) nextPlayer.hand.push(c);
      }
      nextPlayer.calledUno = false;
      state.lastAction = `💥 ${actor.name} 打出 ${formatCardName(card, nextColor)}，${nextPlayer.name} 罚摸 4 张并跳过！`;
      advanceTurn(state, 2);
      return { ok: true, eventSound: 'penalty' };
    }

    if (card.value === 'wild') {
      state.lastAction = `🌈 ${actor.name} 打出 ${formatCardName(card, nextColor)}`;
      advanceTurn(state, 1);
      return { ok: true, eventSound: 'special' };
    }

    state.lastAction = `${actor.name} 打出 ${formatCardName(card)}`;
    advanceTurn(state, 1);
    return { ok: true, eventSound: 'card' };
  }

  if (action.type === 'DRAW_CARD') {
    if (state.drawnCardId) {
      return { ok: false, error: '本回合已经摸过牌了，请出牌或点击过牌' };
    }
    const drawn = drawOne(state);
    if (!drawn) {
      state.lastAction = `${actor.name} 尝试摸牌，但牌堆已空，自动过牌`;
      advanceTurn(state, 1);
      return { ok: true, eventSound: 'pass' };
    }
    actor.hand.push(drawn);
    actor.calledUno = false;

    if (canPlayCard(drawn, topCard, state.currentColor)) {
      state.drawnCardId = drawn.id;
      state.lastAction = `${actor.name} 摸了一张牌（可立即打出或过牌）`;
      return { ok: true, eventSound: 'draw' };
    }

    state.lastAction = `${actor.name} 摸了一张牌，无牌可出，回合结束`;
    advanceTurn(state, 1);
    return { ok: true, eventSound: 'draw' };
  }

  if (action.type === 'PASS_TURN') {
    if (!state.drawnCardId) {
      return { ok: false, error: '请先出牌或摸牌' };
    }
    state.lastAction = `${actor.name} 选择保留手牌并过牌`;
    advanceTurn(state, 1);
    return { ok: true, eventSound: 'pass' };
  }

  return { ok: false, error: '未知的操作类型' };
}

function getPlayerView(state, viewerToken) {
  const topCard = state.discard[state.discard.length - 1];
  const turnPlayer = state.players[state.turnIndex];
  const turnToken = turnPlayer ? turnPlayer.token : null;
  const viewer = state.players.find(p => p.token === viewerToken);

  let playableCardIds = [];
  if (viewer && viewerToken === turnToken && !state.winnerToken) {
    if (state.drawnCardId) {
      playableCardIds = [state.drawnCardId];
    } else {
      playableCardIds = viewer.hand
        .filter(c => canPlayCard(c, topCard, state.currentColor))
        .map(c => c.id);
    }
  }

  const playersView = state.players.map(p => ({
    token: p.token,
    name: p.name,
    avatar: p.avatar,
    isBot: p.isBot,
    handCount: p.hand.length,
    calledUno: p.calledUno,
    canBeCaught: p.hand.length === 1 && !p.calledUno && p.token !== viewerToken,
    // Strictly hide other players' hands!
    hand: p.token === viewerToken ? p.hand : null
  }));

  return {
    gameId: 'uno',
    players: playersView,
    myToken: viewerToken,
    turnToken,
    direction: state.direction,
    currentColor: state.currentColor,
    topCard,
    deckCount: state.deck.length,
    drawnCardId: viewerToken === turnToken ? state.drawnCardId : null,
    playableCardIds,
    winnerToken: state.winnerToken,
    winnerName: state.winnerToken ? (state.players.find(p => p.token === state.winnerToken)?.name || '') : null,
    lastAction: state.lastAction,
    canCallUno: Boolean(viewer && viewer.hand.length <= 2 && !viewer.calledUno && !state.winnerToken)
  };
}

function computeAIMove(state, botToken) {
  const bot = state.players.find(p => p.token === botToken);
  if (!bot) return null;

  // Catch someone who forgot UNO
  const vulnerable = state.players.find(p => p.token !== botToken && p.hand.length === 1 && !p.calledUno);
  if (vulnerable && Math.random() < 0.65) {
    return { type: 'CATCH_UNO', targetToken: vulnerable.token };
  }

  const topCard = state.discard[state.discard.length - 1];

  // Pick dominant color for wild cards
  const pickBestColor = (excludeId) => {
    const counts = { red: 0, blue: 0, green: 0, yellow: 0 };
    for (const c of bot.hand) {
      if (c.id !== excludeId && COLORS.includes(c.color)) counts[c.color]++;
    }
    return COLORS.slice().sort((a, b) => counts[b] - counts[a])[0];
  };

  // If bot just drew a playable card
  if (state.drawnCardId) {
    const card = bot.hand.find(c => c.id === state.drawnCardId);
    if (card && canPlayCard(card, topCard, state.currentColor)) {
      return {
        type: 'PLAY_CARD',
        cardId: card.id,
        chosenColor: card.color === 'wild' ? pickBestColor(card.id) : undefined
      };
    }
    return { type: 'PASS_TURN' };
  }

  const playable = bot.hand.filter(c => canPlayCard(c, topCard, state.currentColor));

  // Remember to shout UNO 85% of the time when about to drop to 1 card
  if (bot.hand.length === 2 && !bot.calledUno && playable.length > 0 && Math.random() < 0.85) {
    return { type: 'CALL_UNO' };
  }

  if (playable.length === 0) {
    return { type: 'DRAW_CARD' };
  }

  // Score cards: prefer colored action cards -> high numbers -> wild -> wild4 last
  const scoreCard = (c) => {
    if (c.value === 'wild4') return 1;
    if (c.value === 'wild') return 2;
    if (c.value === 'draw2') return 10;
    if (c.value === 'skip' || c.value === 'reverse') return 9;
    return 4 + (parseInt(c.value, 10) || 0) * 0.3;
  };
  playable.sort((a, b) => scoreCard(b) - scoreCard(a));
  const chosen = playable[0];

  return {
    type: 'PLAY_CARD',
    cardId: chosen.id,
    chosenColor: chosen.color === 'wild' ? pickBestColor(chosen.id) : undefined
  };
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
