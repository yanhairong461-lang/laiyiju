const COLORS = ['white', 'blue', 'green', 'red', 'black'];
const ALL_GEMS = ['white', 'blue', 'green', 'red', 'black', 'gold'];
const GEM_LABELS = {
  white: '钻石',
  blue: '蓝宝石',
  green: '祖母绿',
  red: '红宝石',
  black: '黑玛瑙',
  gold: '黄金'
};

function shuffle(arr) {
  const copy = arr.slice();
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function c(id, tier, bonus, points, w, u, g, r, k) {
  const cost = {};
  if (w) cost.white = w;
  if (u) cost.blue = u;
  if (g) cost.green = g;
  if (r) cost.red = r;
  if (k) cost.black = k;
  return { id, tier, bonus, points, cost };
}

function buildDecks() {
  // Authentic balanced Splendor-style decks across 3 tiers (w, u, g, r, k)
  const tier1 = [
    c('t1_01', 1, 'black', 0, 1, 1, 1, 1, 0),
    c('t1_02', 1, 'black', 0, 1, 2, 1, 1, 0),
    c('t1_03', 1, 'black', 0, 2, 2, 0, 1, 0),
    c('t1_04', 1, 'black', 0, 0, 0, 1, 3, 1),
    c('t1_05', 1, 'black', 0, 0, 0, 2, 1, 0),
    c('t1_06', 1, 'black', 0, 2, 0, 2, 0, 0),
    c('t1_07', 1, 'black', 0, 0, 0, 3, 0, 0),
    c('t1_08', 1, 'black', 1, 0, 4, 0, 0, 0),

    c('t1_09', 1, 'blue', 0, 1, 0, 1, 1, 1),
    c('t1_10', 1, 'blue', 0, 1, 0, 1, 2, 1),
    c('t1_11', 1, 'blue', 0, 1, 0, 2, 2, 0),
    c('t1_12', 1, 'blue', 0, 0, 1, 3, 1, 0),
    c('t1_13', 1, 'blue', 0, 1, 0, 0, 0, 2),
    c('t1_14', 1, 'blue', 0, 0, 0, 2, 0, 2),
    c('t1_15', 1, 'blue', 0, 0, 0, 0, 0, 3),
    c('t1_16', 1, 'blue', 1, 0, 0, 0, 4, 0),

    c('t1_17', 1, 'white', 0, 0, 1, 1, 1, 1),
    c('t1_18', 1, 'white', 0, 0, 1, 2, 1, 1),
    c('t1_19', 1, 'white', 0, 0, 2, 2, 0, 1),
    c('t1_20', 1, 'white', 0, 3, 1, 0, 0, 1),
    c('t1_21', 1, 'white', 0, 0, 0, 0, 2, 1),
    c('t1_22', 1, 'white', 0, 0, 2, 0, 0, 2),
    c('t1_23', 1, 'white', 0, 0, 3, 0, 0, 0),
    c('t1_24', 1, 'white', 1, 0, 0, 4, 0, 0),

    c('t1_25', 1, 'green', 0, 1, 1, 0, 1, 1),
    c('t1_26', 1, 'green', 0, 1, 1, 0, 1, 2),
    c('t1_27', 1, 'green', 0, 0, 1, 0, 2, 2),
    c('t1_28', 1, 'green', 0, 1, 3, 1, 0, 0),
    c('t1_29', 1, 'green', 0, 2, 1, 0, 0, 0),
    c('t1_30', 1, 'green', 0, 0, 2, 0, 2, 0),
    c('t1_31', 1, 'green', 0, 0, 0, 0, 3, 0),
    c('t1_32', 1, 'green', 1, 0, 0, 0, 0, 4),

    c('t1_33', 1, 'red', 0, 1, 1, 1, 0, 1),
    c('t1_34', 1, 'red', 0, 2, 1, 1, 0, 1),
    c('t1_35', 1, 'red', 0, 2, 0, 1, 0, 2),
    c('t1_36', 1, 'red', 0, 1, 0, 0, 1, 3),
    c('t1_37', 1, 'red', 0, 0, 2, 1, 0, 0),
    c('t1_38', 1, 'red', 0, 2, 0, 0, 2, 0),
    c('t1_39', 1, 'red', 0, 3, 0, 0, 0, 0),
    c('t1_40', 1, 'red', 1, 4, 0, 0, 0, 0)
  ];

  const tier2 = [
    c('t2_01', 2, 'black', 1, 3, 2, 2, 0, 0),
    c('t2_02', 2, 'black', 1, 3, 0, 3, 0, 2),
    c('t2_03', 2, 'black', 2, 0, 1, 4, 2, 0),
    c('t2_04', 2, 'black', 2, 0, 0, 5, 3, 0),
    c('t2_05', 2, 'black', 2, 5, 0, 0, 0, 0),
    c('t2_06', 2, 'black', 3, 0, 0, 0, 0, 6),

    c('t2_07', 2, 'blue', 1, 0, 2, 2, 3, 0),
    c('t2_08', 2, 'blue', 1, 0, 2, 3, 0, 3),
    c('t2_09', 2, 'blue', 2, 5, 3, 0, 0, 0),
    c('t2_10', 2, 'blue', 2, 2, 0, 0, 1, 4),
    c('t2_11', 2, 'blue', 2, 0, 5, 0, 0, 0),
    c('t2_12', 2, 'blue', 3, 0, 6, 0, 0, 0),

    c('t2_13', 2, 'white', 1, 0, 0, 3, 2, 2),
    c('t2_14', 2, 'white', 1, 2, 3, 0, 3, 0),
    c('t2_15', 2, 'white', 2, 0, 0, 1, 4, 2),
    c('t2_16', 2, 'white', 2, 0, 0, 0, 5, 3),
    c('t2_17', 2, 'white', 2, 0, 0, 0, 5, 0),
    c('t2_18', 2, 'white', 3, 6, 0, 0, 0, 0),

    c('t2_19', 2, 'green', 1, 3, 0, 2, 3, 0),
    c('t2_20', 2, 'green', 1, 2, 3, 0, 0, 2),
    c('t2_21', 2, 'green', 2, 4, 2, 0, 0, 1),
    c('t2_22', 2, 'green', 2, 0, 5, 3, 0, 0),
    c('t2_23', 2, 'green', 2, 0, 0, 5, 0, 0),
    c('t2_24', 2, 'green', 3, 0, 0, 6, 0, 0),

    c('t2_25', 2, 'red', 1, 2, 0, 0, 2, 3),
    c('t2_26', 2, 'red', 1, 0, 3, 0, 2, 3),
    c('t2_27', 2, 'red', 2, 1, 4, 2, 0, 0),
    c('t2_28', 2, 'red', 2, 3, 0, 0, 0, 5),
    c('t2_29', 2, 'red', 2, 0, 0, 0, 0, 5),
    c('t2_30', 2, 'red', 3, 0, 0, 0, 6, 0)
  ];

  const tier3 = [
    c('t3_01', 3, 'black', 3, 3, 3, 5, 3, 0),
    c('t3_02', 3, 'black', 4, 0, 0, 0, 7, 0),
    c('t3_03', 3, 'black', 4, 0, 0, 3, 6, 3),
    c('t3_04', 3, 'black', 5, 0, 0, 0, 7, 3),

    c('t3_05', 3, 'blue', 3, 3, 0, 3, 3, 5),
    c('t3_06', 3, 'blue', 4, 7, 0, 0, 0, 0),
    c('t3_07', 3, 'blue', 4, 6, 3, 0, 0, 3),
    c('t3_08', 3, 'blue', 5, 7, 3, 0, 0, 0),

    c('t3_09', 3, 'white', 3, 0, 3, 3, 5, 3),
    c('t3_10', 3, 'white', 4, 0, 0, 0, 0, 7),
    c('t3_11', 3, 'white', 4, 3, 0, 0, 3, 6),
    c('t3_12', 3, 'white', 5, 3, 0, 0, 0, 7),

    c('t3_13', 3, 'green', 3, 5, 3, 0, 3, 3),
    c('t3_14', 3, 'green', 4, 0, 7, 0, 0, 0),
    c('t3_15', 3, 'green', 4, 3, 6, 3, 0, 0),
    c('t3_16', 3, 'green', 5, 0, 7, 3, 0, 0),

    c('t3_17', 3, 'red', 3, 3, 5, 3, 0, 3),
    c('t3_18', 3, 'red', 4, 0, 0, 7, 0, 0),
    c('t3_19', 3, 'red', 4, 0, 3, 6, 3, 0),
    c('t3_20', 3, 'red', 5, 0, 0, 7, 3, 0)
  ];

  return {
    1: shuffle(tier1),
    2: shuffle(tier2),
    3: shuffle(tier3)
  };
}

function buildNobles() {
  return shuffle([
    { id: 'n_1', name: '文艺复兴公爵', points: 3, req: { white: 4, blue: 4 } },
    { id: 'n_2', name: '威尼斯总督', points: 3, req: { blue: 4, green: 4 } },
    { id: 'n_3', name: '翡翠女伯爵', points: 3, req: { green: 4, red: 4 } },
    { id: 'n_4', name: '红宝石亲王', points: 3, req: { red: 4, black: 4 } },
    { id: 'n_5', name: '黑曜石皇后', points: 3, req: { black: 4, white: 4 } },
    { id: 'n_6', name: '美第奇银行家', points: 3, req: { white: 3, blue: 3, green: 3 } },
    { id: 'n_7', name: '香料商会领袖', points: 3, req: { blue: 3, green: 3, red: 3 } },
    { id: 'n_8', name: '皇家珠宝匠', points: 3, req: { green: 3, red: 3, black: 3 } },
    { id: 'n_9', name: '奥地利大公', points: 3, req: { red: 3, black: 3, white: 3 } },
    { id: 'n_10', name: '法兰西国王', points: 3, req: { black: 3, white: 3, blue: 3 } }
  ]);
}

function totalGems(gems) {
  return ALL_GEMS.reduce((acc, g) => acc + (gems[g] || 0), 0);
}

function canAfford(player, card) {
  let goldNeeded = 0;
  for (const col of COLORS) {
    const cost = card.cost[col] || 0;
    const short = Math.max(0, cost - (player.bonuses[col] || 0) - (player.gems[col] || 0));
    goldNeeded += short;
  }
  return goldNeeded <= (player.gems.gold || 0);
}

const meta = {
  id: 'splendor',
  name: '璀璨宝石 · 策略商战',
  subtitle: '经典德式引擎构筑，争夺 15 分贵族荣耀',
  icon: '💎',
  category: '策略经营',
  badge: '经典',
  minPlayers: 2,
  maxPlayers: 4,
  duration: '15~25 分钟',
  tags: ['德式策略', '引擎构筑', '零运气'],
  description: '完整还原 5 色宝石 + 黄金百搭、3 级发展卡、预订保留、贵族自动拜访与 10 枚筹码上限规则。',
  rulesHtml: `
    <h4>💎 璀璨宝石规则速览</h4>
    <ul>
      <li><b>每回合四选一</b>：
        <br>1) 拿取 <b>3 枚不同色</b>宝石；
        <br>2) 当某色宝石余量 ≥ 4 时，拿取 <b>2 枚同色</b>宝石；
        <br>3) <b>购买</b>桌面或自己预订的发展卡（已购卡牌提供永久颜色折扣！）；
        <br>4) <b>预订</b> 1 张桌面卡（最多保留 3 张）并免费获得 1 枚<b>黄金（万能色）</b>。
      </li>
      <li><b>筹码上限</b>：手头宝石总数超过 10 枚时，需立刻弃置多余宝石至 10 枚。</li>
      <li><b>贵族拜访</b>：当你的永久宝石折扣满足某位贵族条件时，回合末自动获得其 <b>+3 声望分</b>！</li>
      <li><b>终局胜利</b>：任意玩家达到 <b>15 分</b> 触发最后一轮，本轮全员行动完毕后分数最高者胜（同分则买卡少者胜）。</li>
    </ul>
  `
};

function initGame(roomPlayers) {
  const n = roomPlayers.length;
  const gemPerColor = n === 2 ? 4 : (n === 3 ? 5 : 7);
  const decks = buildDecks();
  const board = {
    1: decks[1].splice(0, 4),
    2: decks[2].splice(0, 4),
    3: decks[3].splice(0, 4)
  };
  const nobles = buildNobles().slice(0, n + 1);

  const players = roomPlayers.map(p => ({
    token: p.token,
    name: p.name,
    avatar: p.avatar,
    isBot: !!p.isBot,
    gems: { white: 0, blue: 0, green: 0, red: 0, black: 0, gold: 0 },
    bonuses: { white: 0, blue: 0, green: 0, red: 0, black: 0 },
    reserved: [],
    nobles: [],
    boughtCount: 0,
    points: 0
  }));

  return {
    players,
    bank: { white: gemPerColor, blue: gemPerColor, green: gemPerColor, red: gemPerColor, black: gemPerColor, gold: 5 },
    decks,
    board,
    nobles,
    turnIndex: 0,
    mustDiscard: 0,
    finalRound: false,
    winnerToken: null,
    lastAction: `宝石商战开始！轮到 ${players[0].name} 行动`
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

function checkNoblesAndAdvance(state, player) {
  let nobleGained = false;
  // Auto-visit first eligible noble
  for (let i = 0; i < state.nobles.length; i++) {
    const noble = state.nobles[i];
    const ok = COLORS.every(col => (player.bonuses[col] || 0) >= (noble.req[col] || 0));
    if (ok) {
      state.nobles.splice(i, 1);
      player.nobles.push(noble);
      player.points += noble.points;
      state.lastAction += ` 👑 ${noble.name} 拜访 (+${noble.points}分)！`;
      nobleGained = true;
      break;
    }
  }

  const tot = totalGems(player.gems);
  if (tot > 10) {
    state.mustDiscard = tot - 10;
    state.lastAction += `（持有 ${tot} 枚宝石，需弃置 ${state.mustDiscard} 枚）`;
    return nobleGained ? 'noble' : null;
  }

  state.mustDiscard = 0;

  if (player.points >= 15 && !state.finalRound) {
    state.finalRound = true;
    state.lastAction += ' ⚡ 已达 15 分，触发最后一轮！';
  }

  const nextIdx = (state.turnIndex + 1) % state.players.length;
  if (state.finalRound && nextIdx === 0) {
    const ranked = state.players.slice().sort((a, b) => {
      if (b.points !== a.points) return b.points - a.points;
      return a.boughtCount - b.boughtCount;
    });
    state.winnerToken = ranked[0].token;
    state.lastAction = `🏆 游戏结束！${ranked[0].name} 以 ${ranked[0].points} 分加冕宝石大师！`;
    return 'win';
  }

  state.turnIndex = nextIdx;
  return nobleGained ? 'noble' : null;
}

function handleAction(state, playerToken, action) {
  if (!action || !action.type) return { ok: false, error: '无效操作' };
  if (state.winnerToken) return { ok: false, error: '本局游戏已结束' };

  const actorIdx = state.players.findIndex(p => p.token === playerToken);
  if (actorIdx === -1) return { ok: false, error: '你不在当前对局中' };
  if (actorIdx !== state.turnIndex) return { ok: false, error: '还没轮到你的回合' };

  const player = state.players[actorIdx];

  // Must discard excess gems first
  if (state.mustDiscard > 0) {
    if (action.type !== 'DISCARD_GEMS') {
      return { ok: false, error: `请先弃置 ${state.mustDiscard} 枚宝石至 10 枚以内` };
    }
    const list = Array.isArray(action.gems) ? action.gems : [];
    if (list.length !== state.mustDiscard) {
      return { ok: false, error: `必须正好选择 ${state.mustDiscard} 枚宝石弃置` };
    }
    const counts = {};
    for (const g of list) {
      if (!ALL_GEMS.includes(g)) return { ok: false, error: '无效的宝石类型' };
      counts[g] = (counts[g] || 0) + 1;
    }
    for (const g of Object.keys(counts)) {
      if ((player.gems[g] || 0) < counts[g]) {
        return { ok: false, error: `${GEM_LABELS[g]} 数量不足` };
      }
    }
    for (const g of list) {
      player.gems[g] -= 1;
      state.bank[g] += 1;
    }
    state.lastAction = `${player.name} 弃置了 ${list.map(g => GEM_LABELS[g]).join('、')}`;
    const specialSound = checkNoblesAndAdvance(state, player);
    return { ok: true, eventSound: specialSound || 'gem' };
  }

  if (action.type === 'TAKE_GEMS') {
    const gems = Array.isArray(action.gems) ? action.gems : [];
    if (gems.length === 0 || gems.length > 3) {
      return { ok: false, error: '请选择 1~3 枚宝石' };
    }
    if (gems.some(g => !COLORS.includes(g))) {
      return { ok: false, error: '不能直接从银行拿取黄金' };
    }

    if (gems.length === 2 && gems[0] === gems[1]) {
      if (state.bank[gems[0]] < 4) {
        return { ok: false, error: `${GEM_LABELS[gems[0]]} 剩余不足 4 枚，不能双拿` };
      }
      state.bank[gems[0]] -= 2;
      player.gems[gems[0]] += 2;
      state.lastAction = `${player.name} 拿取了 2 枚${GEM_LABELS[gems[0]]}`;
    } else {
      const unique = new Set(gems);
      if (unique.size !== gems.length) {
        return { ok: false, error: '拿取不同色宝石时不能重复选同一种颜色' };
      }
      for (const g of gems) {
        if (state.bank[g] < 1) {
          return { ok: false, error: `银行中已没有${GEM_LABELS[g]}` };
        }
      }
      for (const g of gems) {
        state.bank[g] -= 1;
        player.gems[g] += 1;
      }
      state.lastAction = `${player.name} 拿取了 ${gems.map(g => GEM_LABELS[g]).join(' + ')}`;
    }

    const specialSound = checkNoblesAndAdvance(state, player);
    return { ok: true, eventSound: specialSound || 'gem' };
  }

  if (action.type === 'BUY_CARD') {
    const { source, tier, cardId } = action;
    let card = null;
    let idx = -1;

    if (source === 'reserved') {
      idx = player.reserved.findIndex(item => item.id === cardId);
      if (idx === -1) return { ok: false, error: '未在你的预订区找到该卡牌' };
      card = player.reserved[idx];
    } else {
      const t = Number(tier);
      if (![1, 2, 3].includes(t)) return { ok: false, error: '无效的卡牌等级' };
      idx = state.board[t].findIndex(item => item.id === cardId);
      if (idx === -1) return { ok: false, error: '桌面上找不到该卡牌' };
      card = state.board[t][idx];
    }

    if (!canAfford(player, card)) {
      return { ok: false, error: '宝石和折扣不足，无法购买此卡' };
    }

    // Pay gems
    for (const col of COLORS) {
      const need = Math.max(0, (card.cost[col] || 0) - (player.bonuses[col] || 0));
      const useColor = Math.min(player.gems[col], need);
      const useGold = need - useColor;
      player.gems[col] -= useColor;
      state.bank[col] += useColor;
      if (useGold > 0) {
        player.gems.gold -= useGold;
        state.bank.gold += useGold;
      }
    }

    player.bonuses[card.bonus] += 1;
    player.points += card.points;
    player.boughtCount += 1;

    if (source === 'reserved') {
      player.reserved.splice(idx, 1);
    } else {
      const t = Number(tier);
      const nextCard = state.decks[t].shift();
      if (nextCard) {
        state.board[t].splice(idx, 1, nextCard);
      } else {
        state.board[t].splice(idx, 1);
      }
    }

    state.lastAction = `${player.name} 购买了 ${GEM_LABELS[card.bonus]} 发展卡` + (card.points > 0 ? `（+${card.points}分）` : '');
    const specialSound = checkNoblesAndAdvance(state, player);
    return { ok: true, eventSound: specialSound || 'buy' };
  }

  if (action.type === 'RESERVE_CARD') {
    if (player.reserved.length >= 3) {
      return { ok: false, error: '最多只能同时预订 3 张发展卡' };
    }
    const t = Number(action.tier);
    if (![1, 2, 3].includes(t)) return { ok: false, error: '无效的卡牌等级' };
    const idx = state.board[t].findIndex(item => item.id === action.cardId);
    if (idx === -1) return { ok: false, error: '桌面上找不到该卡牌' };

    const card = state.board[t][idx];
    player.reserved.push(card);
    const nextCard = state.decks[t].shift();
    if (nextCard) {
      state.board[t].splice(idx, 1, nextCard);
    } else {
      state.board[t].splice(idx, 1);
    }

    let gotGold = false;
    if (state.bank.gold > 0) {
      state.bank.gold -= 1;
      player.gems.gold += 1;
      gotGold = true;
    }

    state.lastAction = `${player.name} 预订了 1 张 ${t} 级卡牌` + (gotGold ? '并获得 1 枚黄金' : '');
    const specialSound = checkNoblesAndAdvance(state, player);
    return { ok: true, eventSound: specialSound || 'special' };
  }

  return { ok: false, error: '未知操作类型' };
}

function getPlayerView(state, viewerToken) {
  const turnPlayer = state.players[state.turnIndex];
  const turnToken = turnPlayer ? turnPlayer.token : null;
  const viewer = state.players.find(p => p.token === viewerToken);

  const annotateCard = (card) => ({
    ...card,
    affordable: Boolean(viewer && viewerToken === turnToken && state.mustDiscard === 0 && !state.winnerToken && canAfford(viewer, card))
  });

  return {
    gameId: 'splendor',
    myToken: viewerToken,
    turnToken,
    bank: state.bank,
    deckCounts: {
      1: state.decks[1].length,
      2: state.decks[2].length,
      3: state.decks[3].length
    },
    board: {
      1: state.board[1].map(annotateCard),
      2: state.board[2].map(annotateCard),
      3: state.board[3].map(annotateCard)
    },
    nobles: state.nobles,
    players: state.players.map(p => ({
      token: p.token,
      name: p.name,
      avatar: p.avatar,
      isBot: p.isBot,
      gems: p.gems,
      gemTotal: totalGems(p.gems),
      bonuses: p.bonuses,
      nobles: p.nobles,
      boughtCount: p.boughtCount,
      points: p.points,
      reserved: p.reserved.map(card => (p.token === viewerToken ? annotateCard(card) : card))
    })),
    mustDiscard: viewerToken === turnToken ? state.mustDiscard : 0,
    finalRound: state.finalRound,
    winnerToken: state.winnerToken,
    winnerName: state.winnerToken ? (state.players.find(p => p.token === state.winnerToken)?.name || '') : null,
    lastAction: state.lastAction
  };
}

function computeAIMove(state, botToken) {
  const bot = state.players.find(p => p.token === botToken);
  if (!bot) return null;

  // 1. Discard excess gems if required
  if (state.mustDiscard > 0) {
    const discards = [];
    const temp = { ...bot.gems };
    for (let i = 0; i < state.mustDiscard; i++) {
      // Prefer discarding non-gold gem with highest count
      const pool = COLORS.filter(c => temp[c] > 0).sort((a, b) => temp[b] - temp[a]);
      const pick = pool.length > 0 ? pool[0] : 'gold';
      temp[pick] -= 1;
      discards.push(pick);
    }
    return { type: 'DISCARD_GEMS', gems: discards };
  }

  // 2. Check all affordable cards (reserved + board)
  const candidates = [];
  for (const card of bot.reserved) {
    if (canAfford(bot, card)) candidates.push({ source: 'reserved', card });
  }
  for (const tier of [3, 2, 1]) {
    for (const card of state.board[tier]) {
      if (canAfford(bot, card)) candidates.push({ source: 'board', tier, card });
    }
  }

  if (candidates.length > 0) {
    const score = ({ card }) => {
      let nobleBonus = 0;
      for (const n of state.nobles) {
        if ((n.req[card.bonus] || 0) > (bot.bonuses[card.bonus] || 0)) nobleBonus += 1.2;
      }
      return card.points * 4 + nobleBonus + (card.tier === 1 ? 0.8 : 0.4);
    };
    candidates.sort((a, b) => score(b) - score(a));
    const best = candidates[0];
    return { type: 'BUY_CARD', source: best.source, tier: best.tier, cardId: best.card.id };
  }

  // 3. Pick a target card to work towards
  const targetPool = [...bot.reserved, ...state.board[1], ...state.board[2]];
  let bestTarget = null;
  let bestDeficit = 999;
  for (const card of targetPool) {
    let deficit = 0;
    for (const col of COLORS) {
      deficit += Math.max(0, (card.cost[col] || 0) - bot.bonuses[col] - bot.gems[col]);
    }
    const weighted = deficit - card.points * 0.7;
    if (weighted < bestDeficit) {
      bestDeficit = weighted;
      bestTarget = card;
    }
  }

  const availableColors = COLORS.filter(c => state.bank[c] > 0);
  if (availableColors.length > 0) {
    // Score needed colors
    const colorNeed = {};
    for (const col of COLORS) {
      colorNeed[col] = bestTarget
        ? Math.max(0, (bestTarget.cost[col] || 0) - bot.bonuses[col] - bot.gems[col])
        : 1;
    }

    // Double take if a heavily needed color has >= 4 left and bot has room
    const doubleCand = COLORS.find(c => colorNeed[c] >= 2 && state.bank[c] >= 4 && totalGems(bot.gems) <= 8);
    if (doubleCand) {
      return { type: 'TAKE_GEMS', gems: [doubleCand, doubleCand] };
    }

    // Otherwise take up to 3 distinct prioritizing needed colors
    const sorted = availableColors.slice().sort((a, b) => {
      if (colorNeed[b] !== colorNeed[a]) return colorNeed[b] - colorNeed[a];
      return state.bank[b] - state.bank[a];
    });
    return { type: 'TAKE_GEMS', gems: sorted.slice(0, 3) };
  }

  // 4. Fallback: reserve a card
  if (bot.reserved.length < 3) {
    for (const tier of [2, 1, 3]) {
      if (state.board[tier].length > 0) {
        return { type: 'RESERVE_CARD', tier, cardId: state.board[tier][0].id };
      }
    }
  }

  return null;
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
