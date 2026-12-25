(function () {
  const $ = (id) => document.getElementById(id);

  const PIP_SVG_COORDS = {
    1: [[50, 50]],
    2: [[27, 27], [73, 73]],
    3: [[27, 27], [50, 50], [73, 73]],
    4: [[27, 27], [73, 27], [27, 73], [73, 73]],
    5: [[27, 27], [73, 27], [50, 50], [27, 73], [73, 73]],
    6: [[27, 23], [73, 23], [27, 50], [73, 50], [27, 77], [73, 77]]
  };

  const QUICK_CALLS = ['3个6', '4个5', '5个4', '6个3', '顺子重摇', '绝对吹牛', '开你！', '别开我'];
  const POKE_TAUNTS = ['戳了戳你，快叫点！', '稳住别慌 👀', '你是不是在吹牛？', '别装了，快开！'];
  const SENS_THRESHOLDS = { high: 10, medium: 14, low: 20 };
  const PEEK_STRIP_THRESHOLD = 0.32;
  const PEEK_LOCK_THRESHOLD = 0.75;
  const AUTO_SHAKE_MS = 650;
  const SHAKE_COOLDOWN_MS = 650;
  const SHAKE_SETTLE_MS = 350;
  const FIXED_DICE_COUNT = 5;
  const PASS_KEY = 'lyj_pass_ok';
  const NICK_KEY = 'lyj_wx_nick';

  function getStoredNick() {
    return (localStorage.getItem(NICK_KEY) || '').trim().slice(0, 16);
  }

  function getOrCreateToken() {
    let token = localStorage.getItem('tth_player_token');
    if (!token) {
      token = (window.crypto && crypto.randomUUID)
        ? crypto.randomUUID()
        : `p_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
      localStorage.setItem('tth_player_token', token);
    }
    return token;
  }

  function getOrCreateName(token) {
    const wxNick = getStoredNick();
    if (wxNick) return wxNick;
    let name = localStorage.getItem('tth_player_name');
    if (!name) {
      name = `玩家${String(token).slice(-3).toUpperCase()}`;
      localStorage.setItem('tth_player_name', name);
    }
    return name;
  }

  function getOrCreateAvatar() {
    let av = localStorage.getItem('tth_player_avatar');
    if (!av) {
      const pool = ['😎', '🦊', '🐱', '🐼', '🦁', '🐸'];
      av = pool[Math.floor(Math.random() * pool.length)];
      localStorage.setItem('tth_player_avatar', av);
    }
    return av;
  }

  function cryptoRollDie() {
    if (window.crypto && typeof window.crypto.getRandomValues === 'function') {
      const buf = new Uint8Array(1);
      while (true) {
        window.crypto.getRandomValues(buf);
        if (buf[0] < 252) return (buf[0] % 6) + 1;
      }
    }
    return 1 + Math.floor(Math.random() * 6);
  }

  function rollLocalDice(count = 5, prevDice = null) {
    const n = Math.max(1, count || 5);
    const rollOnce = () => {
      const out = [];
      for (let i = 0; i < n; i++) out.push(cryptoRollDie());
      return out;
    };
    let next = rollOnce();
    if (n >= 3 && Array.isArray(prevDice) && prevDice.length === n) {
      const prevKey = prevDice.slice().sort((a, b) => a - b).join(',');
      const nextKey = next.slice().sort((a, b) => a - b).join(',');
      if (nextKey === prevKey) {
        next = rollOnce();
      }
    }
    return next;
  }

  function detectPattern(dice) {
    if (!Array.isArray(dice) || dice.length !== 5) return '';
    const counts = {};
    dice.forEach((d) => { counts[d] = (counts[d] || 0) + 1; });
    const freqs = Object.values(counts).sort((a, b) => b - a);
    if (freqs[0] === 5) return '豹子';
    if (freqs[0] === 4) return '炸弹';
    if (freqs[0] === 3 && freqs[1] === 2) return '满堂红';
    const uniq = Object.keys(counts).map(Number).sort((a, b) => a - b).join(',');
    if (uniq === '1,2,3,4,5' || uniq === '2,3,4,5,6') return '顺子';
    return '';
  }

  function dieSvgMarkup(face, extraClass = '') {
    const coords = PIP_SVG_COORDS[face] || PIP_SVG_COORDS[1];
    const isOne = face === 1;
    const r = isOne ? 13 : 9.2;
    const fill = isOne ? '#ff4d1c' : '#081b45';
    const pips = coords.map(([cx, cy]) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}" />`).join('');
    return `
      <svg class="mini-die-svg ${extraClass}" viewBox="0 0 100 100" aria-hidden="true">
        <rect x="4" y="4" width="92" height="92" rx="22" fill="#faf2e4" stroke="#e2d5be" stroke-width="4" />
        ${pips}
      </svg>
    `;
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function vibrate(pattern) {
    try {
      if (navigator.vibrate) navigator.vibrate(pattern);
    } catch (_) {}
  }

  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text).then(() => true).catch(() => fallbackCopy(text));
    }
    return Promise.resolve(fallbackCopy(text));
  }

  function fallbackCopy(text) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch (_) {}
    ta.remove();
    return ok;
  }

  const token = getOrCreateToken();
  const initialUrlRoom = (new URLSearchParams(window.location.search).get('room') || '').trim().toUpperCase();
  if (initialUrlRoom) {
    try { sessionStorage.setItem('pendingRoomId', initialUrlRoom); } catch (_) {}
  }
  const pendingSavedRoom = (() => {
    try { return (sessionStorage.getItem('pendingRoomId') || '').trim().toUpperCase(); } catch (_) { return ''; }
  })();

  const state = {
    token,
    name: getOrCreateName(token),
    avatar: getOrCreateAvatar(),
    mode: 'solo',
    dice: rollLocalDice(5),
    peekProgress: 0,
    isRevealed: false,
    isLocked: false,
    isShaking: false,
    sensitivity: localStorage.getItem('tth_shake_sens') || 'medium',
    history: [],
    // Online room state
    socket: null,
    socketAuthed: false,
    roomCodeFromUrl: initialUrlRoom || pendingSavedRoom,
    currentRoom: null,
    gameView: null,
    copyAfterCreate: false,
    openPosterAfterCreate: false,
    bidQty: 2,
    bidFace: 2,
    lastBidSyncKey: '',
    lastRoundSeen: 0,
    revealModalDismissedKey: '',
    lastCelebratedKey: '',
    lastOppBidBubbleKey: '',
    lastPokeSentTs: 0,
    showdownDelayTimer: null
  };

  /* ====== 微信防坑底层 ====== */
  function syncAppHeight() {
    const h = window.visualViewport ? window.visualViewport.height : window.innerHeight;
    document.documentElement.style.setProperty('--app-h', `${Math.round(h)}px`);
  }

  let stage = null;
  function sync3DSize() {
    syncAppHeight();
    if (stage && typeof stage.sync3DSize === 'function') {
      stage.sync3DSize();
    }
  }

  function initWeChatGuards() {
    sync3DSize();
    window.addEventListener('resize', sync3DSize);
    window.addEventListener('orientationchange', () => setTimeout(sync3DSize, 80));
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', sync3DSize);
      window.visualViewport.addEventListener('scroll', sync3DSize);
    }

    document.addEventListener('touchmove', (e) => {
      if (e.target.closest && e.target.closest('.scrollable-sheet')) return;
      if (e.target.closest && e.target.closest('#poster-modal')) return;
      if (e.target.tagName === 'INPUT') return;
      e.preventDefault();
    }, { passive: false });

    document.addEventListener('contextmenu', (e) => {
      if (e.target && e.target.id === 'poster-img') return;
      if (e.target.tagName !== 'INPUT') e.preventDefault();
    });

    document.addEventListener('gesturestart', (e) => e.preventDefault(), { passive: false });

    let lastTapTs = 0;
    document.addEventListener('touchend', (e) => {
      const now = Date.now();
      if (e.target && (e.target.id === 'poster-img' || (e.target.closest && e.target.closest('#poster-modal')))) return;
      if (now - lastTapTs < 260 && e.target.tagName !== 'INPUT' && !(e.target.closest && e.target.closest('.pass-key'))) {
        e.preventDefault();
      }
      lastTapTs = now;
    }, { passive: false });

    const lockWxFont = () => {
      try {
        if (window.WeixinJSBridge) {
          WeixinJSBridge.invoke('setFontSizeCallback', { fontSize: 0 });
          WeixinJSBridge.on('menu:setfont', () => {
            WeixinJSBridge.invoke('setFontSizeCallback', { fontSize: 0 });
          });
        }
      } catch (_) {}
      if (window.DiceAudio) window.DiceAudio.unlock();
    };
    if (window.WeixinJSBridge) lockWxFont();
    else document.addEventListener('WeixinJSBridgeReady', lockWxFont, false);

    let wakeLock = null;
    const reqWakeLock = async () => {
      try {
        if ('wakeLock' in navigator && document.visibilityState === 'visible') {
          wakeLock = await navigator.wakeLock.request('screen');
        }
      } catch (_) {}
    };
    reqWakeLock();
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && (!wakeLock || wakeLock.released)) {
        reqWakeLock();
      }
    });
  }

  /* ====== UI Helpers ====== */
  function showToast(msg) {
    const host = $('toast-host');
    const el = document.createElement('div');
    el.className = 'dice-toast';
    el.textContent = msg;
    host.appendChild(el);
    setTimeout(() => {
      el.style.transition = 'opacity 0.2s ease';
      el.style.opacity = '0';
      setTimeout(() => el.remove(), 220);
    }, 2100);
  }

  function showSpeechBubble(text, senderName = '') {
    const layer = $('speech-bubble-layer');
    const el = document.createElement('div');
    el.className = 'speech-bubble';
    if (senderName) {
      el.innerHTML = `<span class="sb-name">${escapeHtml(senderName)}</span>${escapeHtml(text)}`;
    } else {
      el.textContent = text;
    }
    layer.appendChild(el);
    setTimeout(() => el.remove(), 2450);
  }

  function pulseLock() {
    const btn = $('btn-lock-toggle');
    btn.classList.remove('lock-pulse');
    void btn.offsetWidth;
    btn.classList.add('lock-pulse');
    if (window.DiceAudio) window.DiceAudio.tick();
  }

  function isOverlayOpen() {
    return !$('room-sheet').classList.contains('hidden') ||
      !$('menu-drawer').classList.contains('hidden') ||
      !$('reveal-modal').classList.contains('hidden') ||
      !$('quick-chat-popover').classList.contains('hidden') ||
      !$('pass-gate').classList.contains('hidden') ||
      !$('nick-modal').classList.contains('hidden') ||
      !$('wx-share-guide').classList.contains('hidden') ||
      !$('poster-modal').classList.contains('hidden');
  }

  function renderMiniDiceStrip() {
    const strip = $('dice-result-strip');
    const row = $('mini-dice-row');
    const badge = $('pattern-badge');
    const show = (state.isRevealed || state.peekProgress > PEEK_STRIP_THRESHOLD) && !state.isShaking && state.dice.length > 0;

    if (!show) {
      strip.classList.add('is-hidden');
      return;
    }

    const sorted = state.dice.slice().sort((a, b) => a - b);
    row.innerHTML = sorted.map((d) => dieSvgMarkup(d)).join('');
    const pat = detectPattern(sorted);
    if (pat) {
      badge.textContent = pat;
      badge.classList.remove('hidden');
    } else {
      badge.classList.add('hidden');
    }
    strip.classList.remove('is-hidden');
  }

  function renderHistory() {
    const list = $('history-list');
    if (!state.history.length) {
      list.innerHTML = '<div class="history-empty">暂无摇骰记录</div>';
      return;
    }
    list.innerHTML = state.history.map((item) => {
      const diceHtml = item.dice.map((d) => dieSvgMarkup(d)).join('');
      const badgeHtml = item.pattern ? `<span class="pattern-badge">${escapeHtml(item.pattern)}</span>` : '';
      return `<div class="history-item"><div class="history-dice">${diceHtml}</div>${badgeHtml}</div>`;
    }).join('');
  }

  function recordHistory(dice) {
    if (!Array.isArray(dice) || dice.length === 0) return;
    const sorted = dice.slice().sort((a, b) => a - b);
    const pat = detectPattern(sorted);
    state.history.unshift({ dice: sorted, pattern: pat });
    if (state.history.length > 12) state.history.pop();
    renderHistory();
  }

  function updateRevealButton() {
    const btn = $('btn-reveal');
    if (state.isRevealed) {
      btn.textContent = '盖盅';
      btn.classList.add('is-open');
    } else {
      btn.textContent = '开盅';
      btn.classList.remove('is-open');
    }
  }

  function updatePeekGuide(pctVisible, pctValue) {
    const guide = $('peek-guide');
    const pctEl = $('peek-pct');
    if (state.isRevealed || state.isShaking) {
      guide.classList.add('is-faded');
    } else {
      guide.classList.remove('is-faded');
    }
    if (pctVisible && !state.isRevealed) {
      pctEl.textContent = `${Math.round(pctValue * 100)}%`;
      pctEl.classList.add('is-visible');
    } else {
      pctEl.classList.remove('is-visible');
    }
  }

  function updateRoomPill() {
    const pill = $('btn-room-pill');
    const voiceWrap = $('voice-ctrl-wrap');
    if (state.mode === 'online' && state.currentRoom) {
      pill.textContent = `#${state.currentRoom.code}`;
      pill.classList.add('is-online');
      if (voiceWrap) voiceWrap.classList.remove('hidden');
    } else {
      pill.textContent = '🎲 单机';
      pill.classList.remove('is-online');
      if (voiceWrap) voiceWrap.classList.add('hidden');
      if ($('voice-wave-badge')) $('voice-wave-badge').classList.add('hidden');
    }
  }

  /* ====== 专属 Logo 启动加载页 ====== */
  function setSplashProgress(pct) {
    const fill = $('splash-progress-fill');
    if (fill) fill.style.width = `${Math.max(12, Math.min(100, pct))}%`;
  }

  function hideSplashScreen() {
    const splash = $('splash-screen');
    if (!splash) return;
    setSplashProgress(100);
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        setTimeout(() => {
          splash.classList.add('is-done');
          setTimeout(sync3DSize, 80);
          setTimeout(sync3DSize, 300);
        }, 40);
      });
    });
  }

  /* ====== 3D Stage Init (Local /libs/three.min.js Only) ====== */
  setSplashProgress(24);
  stage = new window.PorcelainDiceStage({
    mount3d: $('dice-stage-3d'),
    errorEl: $('webgl-error-banner'),
    initialDice: state.dice,
    onProgress: (pct) => setSplashProgress(pct),
    onGuideUpdate: (pt) => {
      const guide = $('peek-guide');
      guide.style.left = `${pt.x.toFixed(1)}px`;
      guide.style.top = `${pt.y.toFixed(1)}px`;
    },
    onOppPosUpdate: (pt) => {
      const anchor = $('opp-cup-anchor');
      if (!anchor) return;
      if (pt.visible && state.mode === 'online') {
        anchor.style.left = `${pt.x.toFixed(1)}px`;
        anchor.style.top = `${pt.y.toFixed(1)}px`;
        anchor.classList.remove('hidden');
      } else {
        anchor.classList.add('hidden');
      }
    }
  });
  stage.setDiceValues(state.dice, true);

  let oppBubbleTimer = null;
  let oppRattleTimer = null;
  let oppShakeWatchdog = null;
  let oppPeekWatchdog = null;
  let lastPeekEmitTs = 0;

  function genSyncRoomCode() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let out = '';
    for (let i = 0; i < 4; i++) {
      out += chars[Math.floor(Math.random() * chars.length)];
    }
    return out;
  }

  function buildRoomInvitePayload(roomCode) {
    const code = String(roomCode || '').trim().toUpperCase();
    const url = code ? `${window.location.origin}/dice?room=${code}` : window.location.href;
    const title = `来一局 · 3D大话骰（房间 ${code}）`;
    const text = '快来和我面对面摇骰吹牛！门禁暗号：6868';
    return { code, url, title, text };
  }

  function ensureRoomRegisteredAsync(roomId) {
    if (state.currentRoom && state.currentRoom.code === roomId) return;
    const sock = ensureSocket();
    if (!sock) return;
    const emitCreate = () => sock.emit('create_room', { gameId: 'liarsdice', code: roomId });
    if (state.socketAuthed) emitCreate();
    else sock.once('auth_ok', emitCreate);
  }

  function fallbackShareCopy(roomId, url) {
    const msg = `来一局 · 3D大话骰（房间 ${roomId}）\n快来和我面对面摇骰吹牛！门禁暗号：6868\n${url}`;
    copyText(msg).then((ok) => {
      showToast(ok ? `已复制房间 #${roomId} 邀请链接` : url);
    });
    showInvitePosterNow();
  }

  // Strictly synchronous user-gesture handler: zero await / setTimeout before navigator.share()
  function triggerNativeShareSync() {
    const roomId = (state.currentRoom && state.currentRoom.code)
      || state.pendingShareRoomCode
      || genSyncRoomCode();
    state.pendingShareRoomCode = roomId;

    const { url, title, text } = buildRoomInvitePayload(roomId);
    window.history.replaceState(null, '', `/dice?room=${roomId}`);
    document.title = title;

    if (typeof navigator.share === 'function') {
      navigator.share({ title, text, url }).catch((err) => {
        if (err && err.name === 'AbortError') return;
        fallbackShareCopy(roomId, url);
      });
    } else {
      fallbackShareCopy(roomId, url);
    }

    // Register room on backend asynchronously AFTER navigator.share has been synchronously invoked
    ensureRoomRegisteredAsync(roomId);
  }

  async function showInvitePosterNow() {
    if (!window.LaiYiJuPoster || typeof window.LaiYiJuPoster.generate !== 'function') {
      showToast('海报组件未就绪');
      return;
    }
    try {
      showToast('正在生成邀请卡...');
      const roomCode = state.currentRoom ? state.currentRoom.code : '';
      const inviteUrl = roomCode
        ? `${window.location.origin}/dice?room=${roomCode}`
        : window.location.href;
      const dataUrl = await window.LaiYiJuPoster.generate(inviteUrl, roomCode);
      $('poster-img').src = dataUrl;
      const shareBtn = $('btn-poster-share');
      if (shareBtn) {
        shareBtn.classList.toggle('hidden', typeof navigator.share !== 'function');
      }
      $('poster-modal').classList.remove('hidden');
    } catch (err) {
      console.error('[Poster Error]', err);
      showToast('海报生成失败');
    }
  }

  function getPrimaryOpponent() {
    const list = (state.gameView && state.gameView.players) || (state.currentRoom && state.currentRoom.players) || [];
    return list.find((p) => p.token !== state.token) || null;
  }

  function syncDuelVisualState() {
    const opp = state.mode === 'online' ? getPrimaryOpponent() : null;
    const isDuel = Boolean(opp);
    if (stage) stage.setDuelMode(isDuel);
    const nameEl = $('opp-name-text');
    const avEl = $('opp-avatar');
    if (nameEl) nameEl.textContent = opp ? (opp.name || '') : '';
    if (avEl) avEl.textContent = opp ? (opp.avatar || '🦊') : '🦊';
    if (!isDuel && $('opp-cup-anchor')) {
      $('opp-cup-anchor').classList.add('hidden');
    }
  }

  function showOpponentBubble(text, durationMs = 2500) {
    const el = $('opp-bid-bubble');
    if (!el || !text) return;
    el.textContent = text;
    el.classList.remove('hidden');
    clearTimeout(oppBubbleTimer);
    oppBubbleTimer = setTimeout(() => {
      el.classList.add('hidden');
    }, durationMs);
  }

  function emitMyPeek(p) {
    if (state.mode !== 'online' || !state.socket) return;
    const now = performance.now();
    if (p > 0 && now - lastPeekEmitTs < 85) return;
    lastPeekEmitTs = now;
    state.socket.emit('player-peeking', { peek: p });
  }

  /* ====== Core Actions: Peek / Reveal / Shake ====== */
  function setPeek(p, isDragging = false, lateralTilt = 0) {
    state.peekProgress = Math.max(0, Math.min(1, p));
    stage.setPeekProgress(state.peekProgress, isDragging, lateralTilt);
    updatePeekGuide(isDragging && state.peekProgress > 0.04, state.peekProgress);
    renderMiniDiceStrip();
    emitMyPeek(state.peekProgress);
  }

  function setRevealed(open, withSound = true) {
    if (state.isRevealed === open) return;
    state.isRevealed = open;
    state.peekProgress = open ? 1 : 0;
    stage.setRevealed(open);
    updateRevealButton();
    updatePeekGuide(false, open ? 1 : 0);
    renderMiniDiceStrip();
    if (withSound && window.DiceAudio) {
      if (open) window.DiceAudio.revealChime();
      else window.DiceAudio.feltThud(0.85);
    }
  }

  let rattleTimer = null;
  let autoShakeTimer = null;
  let motionSettleTimer = null;
  let shakeStartTs = 0;

  function stopShaking(commitRoll = true) {
    if (!state.isShaking) return;
    state.isShaking = false;
    stage.setShaking(false);
    if (state.mode === 'online' && state.socket) {
      state.socket.emit('player-shaking', { active: false, shaking: false });
    }
    $('btn-shake').classList.remove('is-pressing');
    clearInterval(rattleTimer);
    rattleTimer = null;
    clearTimeout(autoShakeTimer);
    autoShakeTimer = null;
    clearTimeout(motionSettleTimer);
    motionSettleTimer = null;

    if (commitRoll) {
      if (state.mode === 'solo') {
        state.dice = rollLocalDice(FIXED_DICE_COUNT, state.dice);
        stage.setDiceValues(state.dice, true);
        recordHistory(state.dice);
      } else {
        stage.triggerScatter();
      }
      if (window.DiceAudio) window.DiceAudio.feltThud(1.0);
    }
    updatePeekGuide(false, 0);
    renderMiniDiceStrip();
  }

  function startShaking(broadcastToPeer = true) {
    if (state.isLocked) {
      pulseLock();
      return;
    }
    if (window.DiceAudio) window.DiceAudio.unlock();
    if (state.isRevealed) setRevealed(false, false);
    if (state.peekProgress > 0) setPeek(0, false);

    clearTimeout(autoShakeTimer);
    autoShakeTimer = null;

    if (!state.isShaking) {
      state.isShaking = true;
      shakeStartTs = performance.now();
      stage.setShaking(true);
      if (broadcastToPeer && state.mode === 'online' && state.socket) {
        state.socket.emit('player-shaking', { active: true, shaking: true });
      }
      $('btn-shake').classList.add('is-pressing');
      updatePeekGuide(false, 0);
      renderMiniDiceStrip();
      if (window.DiceAudio) window.DiceAudio.rattleTick(1.0);
      rattleTimer = setInterval(() => {
        if (window.DiceAudio) window.DiceAudio.rattleTick(0.9);
      }, 92);
    }
  }

  function triggerAutoShake(durationMs = AUTO_SHAKE_MS, broadcastToPeer = true) {
    if (state.isLocked) {
      pulseLock();
      return;
    }
    startShaking(broadcastToPeer);
    clearTimeout(autoShakeTimer);
    autoShakeTimer = setTimeout(() => stopShaking(true), Math.min(820, durationMs));
  }

  /* ====== 方向锁手势状态机 ====== */
  const stageWrap = $('stage-wrap');
  let dragState = null;

  stageWrap.addEventListener('pointerdown', (e) => {
    if (e.button !== undefined && e.button !== 0) return;
    if (isOverlayOpen()) return;
    if (window.DiceAudio) window.DiceAudio.unlock();

    const hitOpp = Boolean(state.mode === 'online' && stage && stage.hitTestOpponentCup(e.clientX, e.clientY));
    const inOppCorner = Boolean(
      state.mode === 'online' &&
      getPrimaryOpponent() &&
      e.clientX > window.innerWidth * 0.66 &&
      e.clientY < window.innerHeight * 0.44
    );

    dragState = {
      id: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      startPeek: state.isRevealed ? 1 : state.peekProgress,
      startedRevealed: state.isRevealed,
      mode: null,
      ignoreDrag: hitOpp || inOppCorner,
      lastStripShown: state.peekProgress > PEEK_STRIP_THRESHOLD
    };
    try { stageWrap.setPointerCapture(e.pointerId); } catch (_) {}
  });

  stageWrap.addEventListener('pointermove', (e) => {
    if (!dragState || e.pointerId !== dragState.id) return;
    if (dragState.ignoreDrag) return;
    const dx = e.clientX - dragState.startX;
    const dy = e.clientY - dragState.startY;
    const dist = Math.hypot(dx, dy);

    if (!dragState.mode) {
      if (dist < 8) return;
      if (state.isLocked) {
        pulseLock();
        dragState = null;
        return;
      }
      if (!state.isRevealed && dy < -6 && Math.abs(dy) >= Math.abs(dx) * 0.55) {
        dragState.mode = 'peek';
        if (state.isShaking) stopShaking(false);
      } else if (state.isRevealed && dy > 8 && Math.abs(dy) >= Math.abs(dx) * 0.65) {
        dragState.mode = 'peek';
        if (state.isShaking) stopShaking(false);
      } else if (Math.abs(dx) >= 30 && Math.abs(dx) > Math.abs(dy) * 1.85 && Math.abs(dy) < 22) {
        dragState.mode = 'swipe-shake';
        triggerAutoShake(AUTO_SHAKE_MS);
        dragState = null;
        return;
      }
    }

    if (dragState && dragState.mode === 'peek') {
      const span = Math.max(145, Math.min(260, window.innerHeight * 0.32));
      const nextP = Math.max(0, Math.min(1, dragState.startPeek + (-dy / span)));
      const lateralTilt = nextP >= 0.99 ? 0 : Math.max(-1, Math.min(1, dx / Math.max(90, window.innerWidth * 0.28)));
      if (dragState.startedRevealed && state.isRevealed && nextP < 0.96) {
        state.isRevealed = false;
        stage.setRevealed(false);
        updateRevealButton();
      }
      setPeek(nextP, true, lateralTilt);

      const nowShown = state.peekProgress > PEEK_STRIP_THRESHOLD;
      if (nowShown && !dragState.lastStripShown && window.DiceAudio) {
        window.DiceAudio.tick();
      }
      dragState.lastStripShown = nowShown;
    }
  });

  const endStageDrag = (e) => {
    if (!dragState || (e.pointerId !== undefined && e.pointerId !== dragState.id)) return;
    const dx = (e.clientX || 0) - dragState.startX;
    const dy = (e.clientY || 0) - dragState.startY;
    const moved = Math.hypot(dx, dy);
    if (!dragState.mode && moved < 10) {
      let pokedOpp = false;
      if (state.mode === 'online' && state.socket && stage) {
        const opp = getPrimaryOpponent();
        if (opp && stage.hitTestOpponentCup(e.clientX, e.clientY)) {
          pokedOpp = true;
          const now = performance.now();
          if (now - state.lastPokeSentTs >= 3000) {
            state.lastPokeSentTs = now;
            const taunt = POKE_TAUNTS[Math.floor(Math.random() * POKE_TAUNTS.length)];
            state.socket.emit('poke-cup', { targetToken: opp.token, text: taunt });
          }
        }
      }
      if (!pokedOpp && !state.isLocked && state.isRevealed && stage && stage.hitTestSelfCup && stage.hitTestSelfCup(e.clientX, e.clientY)) {
        setRevealed(false, true);
      }
    }
    if (dragState.mode === 'peek') {
      if (state.peekProgress >= PEEK_LOCK_THRESHOLD) {
        // Swiped >= 75%: brake & lock open steady at 100% until swipe-down / tap / button / shake
        if (!state.isRevealed) {
          setRevealed(true, true);
        } else {
          state.peekProgress = 1;
          stage.setRevealed(true);
          updateRevealButton();
          updatePeekGuide(false, 1);
          renderMiniDiceStrip();
        }
      } else {
        // Quick peek < 75%: smoothly close back onto tabletop
        const closedFrom = state.peekProgress;
        if (state.isRevealed) {
          setRevealed(false, true);
        } else {
          setPeek(0, false, 0);
          updateRevealButton();
          const thudDelay = Math.round(Math.max(35, Math.min(130, closedFrom * 125)));
          setTimeout(() => {
            if (!state.isRevealed && (!dragState || dragState.mode !== 'peek') && window.DiceAudio) {
              window.DiceAudio.feltThud(Math.max(0.55, Math.min(1.0, 0.55 + closedFrom * 0.45)));
            }
          }, thudDelay);
        }
      }
    }
    dragState = null;
  };
  stageWrap.addEventListener('pointerup', endStageDrag);
  stageWrap.addEventListener('pointercancel', endStageDrag);

  /* ====== 微信 / iPhone 高灵敏「手腕轻摇」引擎 ====== */
  let motionStarted = false;
  let motionGranted = false;
  let motionPermState = 'unknown'; // 'granted' | 'denied' | 'prompt' | 'unsupported'
  let hasReceivedMotionData = false;
  let lastX = null, lastY = null, lastZ = null;
  let lastShakeTriggerTs = 0;
  let lastDelta = 0;

  function needsIOSMotionPermission() {
    return typeof window.DeviceMotionEvent !== 'undefined' && typeof DeviceMotionEvent.requestPermission === 'function';
  }

  function updateSensorDiagnostics(deltaVal = lastDelta) {
    const threshold = SENS_THRESHOLDS[state.sensitivity] || SENS_THRESHOLDS.medium;
    const isHttps = !!window.isSecureContext;
    const protoText = isHttps ? 'HTTPS ✅' : 'HTTP ❌';
    let permText = '待检测';
    if (!window.DeviceMotionEvent) permText = '不支持';
    else if (motionGranted || hasReceivedMotionData) permText = '已开启';
    else if (motionPermState === 'denied') permText = '已拒绝';
    else if (needsIOSMotionPermission()) permText = '待授权';
    else permText = '监听中';

    const diag = $('sensor-diag-line');
    if (diag) {
      diag.textContent = `协议: ${protoText} ｜ 授权: ${permText} ｜ 力度 ${deltaVal.toFixed(1)} / ${threshold.toFixed(1)}`;
    }
    const meterFill = $('shake-meter-fill');
    const meterVal = $('shake-meter-val');
    if (meterFill && meterVal && !$('menu-drawer').classList.contains('hidden')) {
      const pct = Math.min(100, (deltaVal / (threshold * 1.8)) * 100);
      meterFill.style.width = `${pct.toFixed(1)}%`;
      meterVal.textContent = deltaVal.toFixed(1);
    }
  }

  function onDeviceMotion(e) {
    const accG = e.accelerationIncludingGravity;
    if (!accG || (accG.x === null && accG.y === null && accG.z === null)) return;

    hasReceivedMotionData = true;
    const x = Number(accG.x) || 0;
    const y = Number(accG.y) || 0;
    const z = Number(accG.z) || 0;

    if (lastX === null) {
      lastX = x;
      lastY = y;
      lastZ = z;
      return;
    }

    // Zero-lag 3-axis delta for instant wrist-flick sensitivity
    const delta = Math.abs(x - lastX) + Math.abs(y - lastY) + Math.abs(z - lastZ);
    lastX = x;
    lastY = y;
    lastZ = z;
    lastDelta = delta;

    updateSensorDiagnostics(delta);

    if (state.isLocked || isOverlayOpen()) return;
    const threshold = SENS_THRESHOLDS[state.sensitivity] || SENS_THRESHOLDS.medium;
    const now = performance.now();

    if (delta >= threshold) {
      if (state.isShaking) {
        // Extend rattle smoothly while user keeps shaking, stop 350ms after stopping
        clearTimeout(motionSettleTimer);
        motionSettleTimer = setTimeout(() => stopShaking(true), SHAKE_SETTLE_MS);
        return;
      }
      if (now - lastShakeTriggerTs < SHAKE_COOLDOWN_MS) return;
      lastShakeTriggerTs = now;
      vibrate([25, 35, 25]);
      startShaking();
      clearTimeout(motionSettleTimer);
      motionSettleTimer = setTimeout(() => stopShaking(true), Math.max(AUTO_SHAKE_MS, SHAKE_SETTLE_MS));
    }
  }

  function startMotionListener() {
    if (motionStarted || !window.DeviceMotionEvent) return;
    motionStarted = true;
    window.addEventListener('devicemotion', onDeviceMotion, { passive: true });
    $('btn-motion-perm').classList.add('hidden');
    $('btn-top-motion').classList.add('hidden');
    updateSensorDiagnostics();
  }

  // Must be invoked synchronously on line 1 of a native click handler for iOS 13+ WeChat
  function requestMotionPermissionSync(fromExplicitBtn = false) {
    if (!window.DeviceMotionEvent) {
      motionPermState = 'unsupported';
      updateSensorDiagnostics();
      return;
    }
    if (!needsIOSMotionPermission()) {
      motionGranted = true;
      motionPermState = 'granted';
      startMotionListener();
      return;
    }
    if (motionGranted) return;

    try {
      const p = DeviceMotionEvent.requestPermission();
      if (p && typeof p.then === 'function') {
        p.then((res) => {
          if (res === 'granted') {
            motionGranted = true;
            motionPermState = 'granted';
            startMotionListener();
            vibrate(20);
            if (fromExplicitBtn) showToast('已开启摇一摇');
          } else {
            motionPermState = 'denied';
            $('btn-motion-perm').classList.remove('hidden');
            $('btn-top-motion').classList.remove('hidden');
            if (fromExplicitBtn) showToast('请在系统设置中允许运动权限');
          }
          updateSensorDiagnostics();
        }).catch(() => {
          updateSensorDiagnostics();
        });
      }
    } catch (_) {
      updateSensorDiagnostics();
    }
  }

  function scheduleSensorCheck() {
    setTimeout(() => {
      if (!window.isSecureContext) {
        $('top-http-notice').classList.remove('hidden');
        $('http-motion-tip').classList.remove('hidden');
      } else {
        $('top-http-notice').classList.add('hidden');
        $('http-motion-tip').classList.add('hidden');
        if (needsIOSMotionPermission() && !motionGranted && !hasReceivedMotionData) {
          $('btn-top-motion').classList.remove('hidden');
          $('btn-motion-perm').classList.remove('hidden');
        }
      }
      updateSensorDiagnostics();
    }, 600);
  }

  if (!needsIOSMotionPermission()) {
    startMotionListener();
  }

  /* ====== 私人门禁 ====== */
  let enteredDigits = '';

  function renderPassDots() {
    const dots = document.querySelectorAll('#pass-dots .pass-dot');
    dots.forEach((dot, idx) => {
      dot.classList.toggle('is-filled', idx < enteredDigits.length);
    });
  }

  function saveWeChatNick(raw, silent = false) {
    const clean = String(raw || '').trim().slice(0, 16);
    if (!clean) {
      showToast('请输入你的微信昵称');
      return false;
    }
    localStorage.setItem(NICK_KEY, clean);
    localStorage.setItem('tth_player_name', clean);
    state.name = clean;
    const drawerInput = $('input-drawer-nick');
    if (drawerInput) drawerInput.value = clean;
    if (state.socket && state.socket.connected) {
      state.socket.emit('update_profile', { name: state.name, avatar: state.avatar });
    }
    if (!silent) showToast(`已保存昵称：${clean}`);
    return true;
  }

  function maybePromptNick() {
    const modal = $('nick-modal');
    if (!modal) return;
    if (!getStoredNick()) {
      modal.classList.remove('hidden');
      const input = $('input-wx-nick');
      if (input) {
        input.value = '';
        setTimeout(() => { try { input.focus(); } catch (_) {} }, 120);
      }
    } else {
      modal.classList.add('hidden');
    }
  }

  function tryAutoJoinPendingRoom() {
    let targetCode = state.roomCodeFromUrl;
    if (!targetCode) {
      try { targetCode = (sessionStorage.getItem('pendingRoomId') || '').trim().toUpperCase(); } catch (_) {}
    }
    if (!targetCode || state.currentRoom) return;
    state.roomCodeFromUrl = targetCode;

    const doJoin = () => {
      const sock = ensureSocket();
      if (!sock) return;
      if (state.socketAuthed && state.roomCodeFromUrl && !state.currentRoom) {
        const code = state.roomCodeFromUrl;
        state.roomCodeFromUrl = '';
        sock.emit('join_room', { code });
      }
    };

    if (typeof window.io === 'function') {
      doJoin();
    } else {
      window.addEventListener('DOMContentLoaded', doJoin, { once: true });
    }
  }

  function unlockPassGate() {
    localStorage.setItem(PASS_KEY, 'ok');
    $('pass-gate').classList.add('hidden');
    maybePromptNick();
    tryAutoJoinPendingRoom();
    scheduleSensorCheck();
    setTimeout(sync3DSize, 100);
    setTimeout(sync3DSize, 350);
  }

  function rejectPassCode() {
    const dotsWrap = $('pass-dots');
    dotsWrap.classList.remove('is-error');
    void dotsWrap.offsetWidth;
    dotsWrap.classList.add('is-error');
    vibrate(60);
    if (window.DiceAudio) window.DiceAudio.lockSound(true);
    setTimeout(() => {
      enteredDigits = '';
      renderPassDots();
    }, 260);
  }

  function verifyPassCode(code) {
    fetch('/api/verify-pass', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code })
    })
      .then((r) => (r.ok ? r.json() : { ok: false }))
      .then((data) => {
        if (data && data.ok) unlockPassGate();
        else rejectPassCode();
      })
      .catch(() => rejectPassCode());
  }

  function initPassGate() {
    const gate = $('pass-gate');
    const keypad = $('pass-keypad');
    if (keypad) {
      keypad.querySelectorAll('.pass-key').forEach((btn) => {
        // Native click event ensures iOS DeviceMotionEvent.requestPermission runs synchronously
        btn.addEventListener('click', () => {
          const digit = btn.dataset.digit;
          const action = btn.dataset.action;

          if (action === 'clear') {
            enteredDigits = '';
            renderPassDots();
            if (window.DiceAudio) window.DiceAudio.tick();
            return;
          }
          if (action === 'del') {
            enteredDigits = enteredDigits.slice(0, -1);
            renderPassDots();
            if (window.DiceAudio) window.DiceAudio.tick();
            return;
          }
          if (digit !== undefined && enteredDigits.length < 4) {
            // Sync unlock audio + iOS shake permission on the final 4th digit BEFORE any fetch()
            if (enteredDigits.length === 3) {
              requestMotionPermissionSync(false);
              if (window.DiceAudio) window.DiceAudio.unlock();
            } else if (window.DiceAudio) {
              window.DiceAudio.unlock();
              window.DiceAudio.tick();
            }
            enteredDigits += digit;
            renderPassDots();
            if (enteredDigits.length === 4) {
              const code = enteredDigits;
              verifyPassCode(code);
            }
          }
        });
      });
    }

    if (localStorage.getItem(PASS_KEY) === 'ok') {
      gate.classList.add('hidden');
      maybePromptNick();
      tryAutoJoinPendingRoom();
      scheduleSensorCheck();
      setTimeout(sync3DSize, 100);
      setTimeout(sync3DSize, 350);
    } else {
      gate.classList.remove('hidden');
    }
  }

  /* ====== 联机 Socket.io（复用 games/liarsdice.js） ====== */
  function isBidLegal(prevBid, qty, face, totalDice) {
    if (qty < 1 || qty > totalDice || face < 1 || face > 6) return false;
    if (!prevBid) return true;
    if (qty > prevBid.qty) return true;
    if (qty === prevBid.qty && face > prevBid.face) return true;
    return false;
  }

  function getMinValidBid(prevBid, totalDice, aliveCount) {
    if (!prevBid) return { qty: Math.min(totalDice, Math.max(2, aliveCount)), face: 2 };
    if (prevBid.face < 6) return { qty: prevBid.qty, face: prevBid.face + 1 };
    return { qty: Math.min(totalDice, prevBid.qty + 1), face: 2 };
  }

  /* ====== 联机内置实时语音（WebRTC + 5G 对讲兜底） ====== */
  let voiceCtrl = null;
  let voiceLongPressTimer = null;
  let voiceLongPressTriggered = false;

  function renderVoiceButton(vState) {
    const btn = $('btn-voice-main');
    const ptt = $('btn-voice-ptt');
    const hang = $('btn-voice-hangup');
    if (!btn || !hang) return;
    btn.classList.remove('is-connecting', 'is-active', 'is-muted', 'is-ptt', 'is-recording');
    if (ptt) {
      ptt.classList.toggle('is-recording', !!vState.recording);
      ptt.textContent = vState.recording ? '松开发送' : '按住说话';
    }
    if (vState.mode === 'idle') {
      btn.textContent = '🎙️ 连麦';
      hang.classList.add('hidden');
    } else if (vState.mode === 'acquiring') {
      btn.textContent = '🎙️ 获取麦克风';
      btn.classList.add('is-connecting');
      hang.classList.remove('hidden');
    } else if (vState.mode === 'connecting') {
      btn.textContent = '⏳ 建立连接中';
      btn.classList.add('is-connecting');
      hang.classList.remove('hidden');
    } else if (vState.mode === 'ptt') {
      btn.textContent = '🎙️ 对讲模式';
      btn.classList.add('is-ptt');
      hang.classList.remove('hidden');
    } else if (vState.muted) {
      btn.textContent = '🔇 已静音';
      btn.classList.add('is-muted');
      hang.classList.remove('hidden');
    } else {
      btn.textContent = '🟢 实时语音中';
      btn.classList.add('is-active');
      hang.classList.remove('hidden');
    }
  }

  function renderVoiceSpeaking(info) {
    const badge = $('voice-wave-badge');
    const nameEl = $('voice-wave-name');
    if (!badge || !nameEl) return;
    if (state.mode !== 'online') {
      badge.classList.add('hidden');
      return;
    }
    const names = [];
    if (info.remoteSpeakers && info.remoteSpeakers.length > 0) {
      info.remoteSpeakers.forEach((s) => {
        if (s.name) names.push(s.name);
      });
    }
    if (info.localSpeaking && info.localName) {
      names.push(info.localName);
    }
    if (names.length > 0) {
      nameEl.textContent = names.join(' · ');
      badge.classList.remove('hidden');
    } else {
      badge.classList.add('hidden');
    }
    const oppWave = $('opp-wave');
    if (oppWave) {
      const oppSpeaking = !!(info.remoteSpeakers && info.remoteSpeakers.length > 0);
      oppWave.classList.toggle('hidden', !oppSpeaking);
    }
  }

  function ensureVoiceController() {
    if (voiceCtrl) return voiceCtrl;
    if (typeof window.LaiYiJuVoice !== 'function') return null;
    voiceCtrl = new window.LaiYiJuVoice({
      getSocket: () => state.socket,
      getMyToken: () => state.token,
      getMyName: () => state.name,
      getHostToken: () => (state.currentRoom ? state.currentRoom.hostToken : ''),
      onStateChange: renderVoiceButton,
      onSpeakingChange: renderVoiceSpeaking,
      onToast: showToast
    });
    if (state.socket) voiceCtrl.bindSocket(state.socket);
    return voiceCtrl;
  }

  function ensureSocket() {
    if (state.socket) return state.socket;
    if (typeof window.io !== 'function') {
      showToast('联机模块未就绪');
      return null;
    }
    const socket = window.io({ reconnection: true, reconnectionDelay: 1000 });
    state.socket = socket;
    const vc = ensureVoiceController();
    if (vc) vc.bindSocket(socket);

    socket.on('connect', () => {
      socket.emit('auth', {
        token: state.token,
        name: state.name,
        avatar: state.avatar
      });
    });

    socket.on('auth_ok', () => {
      state.socketAuthed = true;
      let pending = state.roomCodeFromUrl;
      if (!pending) {
        try { pending = (sessionStorage.getItem('pendingRoomId') || '').trim().toUpperCase(); } catch (_) {}
      }
      if (pending && !state.currentRoom) {
        state.roomCodeFromUrl = '';
        socket.emit('join_room', { code: pending });
      }
    });

    socket.on('room_joined', (data) => {
      if (data.room.gameId !== 'liarsdice') {
        window.location.replace(`/?room=${data.room.code}`);
        return;
      }
      try { sessionStorage.removeItem('pendingRoomId'); } catch (_) {}
      state.roomCodeFromUrl = '';
      state.mode = 'online';
      state.currentRoom = data.room;
      window.history.replaceState(null, '', `/dice?room=${data.room.code}`);
      document.title = `来一局 · 房间${data.room.code} 邀你摇骰吹牛`;
      updateRoomPill();
      renderRoomSheet();
      renderOnlineOverlay();
      syncDuelVisualState();
      $('quick-chat-input-row').classList.remove('hidden');

      if (state.openPosterAfterCreate) {
        state.openPosterAfterCreate = false;
        showInvitePosterNow();
      } else if (state.copyAfterCreate) {
        state.copyAfterCreate = false;
        const url = `${window.location.origin}/dice?room=${data.room.code}`;
        copyText(`${url}\n入场暗号：6868 · 点开直接进房和我来一局！`).then((ok) => {
          showToast(ok ? `已建房 #${data.room.code} 并复制微信邀请` : `房间 #${data.room.code}`);
        });
      } else if (data.reconnected) {
        showToast(`已重连 #${data.room.code}`);
      }
    });

    socket.on('room_updated', (data) => {
      state.currentRoom = data.room;
      updateRoomPill();
      renderRoomSheet();
      renderOnlineOverlay();
      syncDuelVisualState();
    });

    socket.on('game_state', (data) => {
      if (data.gameId !== 'liarsdice') return;
      state.mode = 'online';
      state.gameView = data.view;
      const view = data.view;
      const me = (view.players || []).find((p) => p.token === state.token);

      if (view.roundNum !== state.lastRoundSeen) {
        state.lastRoundSeen = view.roundNum;
        state.revealModalDismissedKey = '';
        state.lastOppBidBubbleKey = '';
        clearTimeout(state.showdownDelayTimer);
        state.showdownDelayTimer = null;
        if (stage) stage.setDualReveal(false);
        setRevealed(false, false);
        triggerAutoShake(480, false);
      }

      if (view.currentBid && view.currentBid.bidderToken !== state.token && view.phase === 'bidding') {
        const bKey = `${view.roundNum}_${view.currentBid.qty}_${view.currentBid.face}_${view.currentBid.bidderToken}`;
        if (bKey !== state.lastOppBidBubbleKey) {
          state.lastOppBidBubbleKey = bKey;
          showOpponentBubble(`叫：${view.currentBid.qty}个${view.currentBid.face}`, 2500);
        }
      }

      if (me && Array.isArray(me.dice) && me.dice.length > 0) {
        const expectedCount = FIXED_DICE_COUNT;
        const incoming = me.dice.slice(0, expectedCount);
        const stageLen = stage && stage.state && Array.isArray(stage.state.diceValues)
          ? stage.state.diceValues.length
          : 0;
        const needsRebuild = incoming.length !== expectedCount || state.dice.length !== expectedCount || stageLen !== expectedCount;
        state.dice = incoming.length === expectedCount ? incoming : rollLocalDice(expectedCount);
        stage.setDiceValues(state.dice, needsRebuild);
        renderMiniDiceStrip();
      }

      if (data.eventSound === 'win' && window.DiceAudio) window.DiceAudio.revealChime();
      else if (data.eventSound === 'reveal' && window.DiceAudio) window.DiceAudio.revealChime();
      else if (data.eventSound === 'shake' && window.DiceAudio) window.DiceAudio.feltThud(0.95);
      else if (data.eventSound === 'bid' && window.DiceAudio) window.DiceAudio.tick();

      syncDuelVisualState();
      renderOnlineOverlay();
      renderRevealModal();
    });

    socket.on('player-shaking', (data) => {
      if (!data || data.fromToken === state.token) return;
      const active = data.active !== undefined ? !!data.active : !!data.shaking;
      clearTimeout(oppShakeWatchdog);
      oppShakeWatchdog = null;
      clearInterval(oppRattleTimer);
      oppRattleTimer = null;
      if (stage) stage.setOpponentShaking(active);
      if (active) {
        if (window.DiceAudio) window.DiceAudio.ceramicClink(0.42);
        oppRattleTimer = setInterval(() => {
          if (window.DiceAudio) window.DiceAudio.ceramicClink(0.36);
        }, 125);
        // Watchdog: auto-stop opponent cup shake after 1.2s if release packet dropped
        oppShakeWatchdog = setTimeout(() => {
          oppShakeWatchdog = null;
          clearInterval(oppRattleTimer);
          oppRattleTimer = null;
          if (stage) stage.setOpponentShaking(false);
        }, 1200);
      } else if (window.DiceAudio) {
        window.DiceAudio.feltThud(0.45);
      }
    });

    socket.on('player-peeking', (data) => {
      if (!data || data.fromToken === state.token) return;
      const peek = Number(data.peek) || 0;
      clearTimeout(oppPeekWatchdog);
      oppPeekWatchdog = null;
      if (stage) stage.setOpponentPeek(peek);
      if (peek > 0.02) {
        // Watchdog: auto-close opponent peek tilt after 1.5s if release missed
        oppPeekWatchdog = setTimeout(() => {
          oppPeekWatchdog = null;
          if (stage) stage.setOpponentPeek(0);
        }, 1500);
      } else {
        setTimeout(() => {
          if (stage && !oppPeekWatchdog) stage.setOpponentPeek(0);
        }, 500);
      }
    });

    socket.on('voice-mute-state', (data) => {
      if (!data || data.fromToken === state.token) return;
      const micEl = $('opp-mic-status');
      if (micEl) micEl.textContent = data.muted ? '🔇' : '🎙️';
    });

    socket.on('poke-cup', (data) => {
      if (!data) return;
      const pokedMe = data.targetToken === state.token;
      if (stage) stage.triggerPoke(pokedMe ? 'self' : 'opponent');
      if (window.DiceAudio) window.DiceAudio.ceramicClink(0.85);
      vibrate(25);
      if (pokedMe) {
        showSpeechBubble(data.text || '戳了戳你！', data.fromName || '');
      } else {
        showOpponentBubble(data.text || '戳了戳你！', 2400);
      }
    });

    socket.on('chat_message', (msg) => {
      if (msg && !msg.system) {
        showSpeechBubble(msg.text, msg.senderName);
      }
    });

    socket.on('room_left', () => {
      if (voiceCtrl) voiceCtrl.leave(true);
      clearInterval(oppRattleTimer);
      oppRattleTimer = null;
      clearTimeout(state.showdownDelayTimer);
      state.showdownDelayTimer = null;
      state.mode = 'solo';
      state.currentRoom = null;
      state.gameView = null;
      state.lastRoundSeen = 0;
      if (stage) stage.setDuelMode(false);
      window.history.replaceState({}, '', window.location.pathname);
      $('quick-chat-input-row').classList.add('hidden');
      $('online-hud').classList.add('hidden');
      $('online-bid-bar').classList.add('hidden');
      $('reveal-modal').classList.add('hidden');
      if ($('opp-cup-anchor')) $('opp-cup-anchor').classList.add('hidden');
      updateRoomPill();
      renderRoomSheet();
      state.dice = rollLocalDice(5, state.dice);
      stage.setDiceValues(state.dice, true);
      renderMiniDiceStrip();
    });

    socket.on('error_msg', (data) => {
      showToast(data.message || '操作失败');
      if (state.mode !== 'online') {
        window.history.replaceState({}, '', window.location.pathname);
      }
    });

    socket.on('toast', (data) => {
      if (data.message) showToast(data.message);
    });

    return socket;
  }

  function renderRoomSheet() {
    const isOnline = state.mode === 'online' && state.currentRoom;
    $('room-sheet-solo').classList.toggle('hidden', !!isOnline);
    $('room-sheet-online').classList.toggle('hidden', !isOnline);
    if (!isOnline) {
      $('room-sheet-title').textContent = '联机房间';
      return;
    }

    const room = state.currentRoom;
    const isHost = room.hostToken === state.token;
    $('room-sheet-title').textContent = `房间 #${room.code}`;
    $('sheet-room-code').textContent = `#${room.code}`;

    $('sheet-seats').innerHTML = room.players.map((p) => {
      const tags = [];
      if (p.token === room.hostToken) tags.push('房主');
      if (p.isBot) tags.push('AI');
      if (!p.isBot && !p.online) tags.push('离线');
      return `<div class="seat-row"><span>${escapeHtml(p.avatar)} ${escapeHtml(p.name)}</span><span class="seat-tag">${tags.join(' · ') || '就绪'}</span></div>`;
    }).join('');

    const waiting = room.status === 'waiting';
    $('btn-sheet-add-bot').classList.toggle('hidden', !(isHost && waiting));
    $('btn-sheet-start').classList.toggle('hidden', !(isHost && waiting));
  }

  function renderOnlineOverlay() {
    const hud = $('online-hud');
    const bidBar = $('online-bid-bar');
    if (state.mode !== 'online' || !state.currentRoom) {
      hud.classList.add('hidden');
      bidBar.classList.add('hidden');
      return;
    }

    const room = state.currentRoom;
    const view = state.gameView;
    hud.classList.remove('hidden');

    if (!view || room.status === 'waiting') {
      hud.classList.remove('is-my-turn');
      hud.textContent = `${room.players.length} 人等待开局`;
      bidBar.classList.add('hidden');
      return;
    }

    // Keep only ONE sleek status capsule below top bar in online mode
    $('top-http-notice').classList.add('hidden');

    if (view.phase === 'reveal' && view.revealInfo) {
      hud.classList.remove('is-my-turn');
      hud.textContent = `${view.revealInfo.winnerName} 获胜！`;
      bidBar.classList.add('hidden');
      return;
    }

    const isMyTurn = view.turnToken === state.token && view.phase === 'bidding';
    const turnPlayer = (view.players || []).find((p) => p.token === view.turnToken);
    const turnName = view.turnName || (turnPlayer ? turnPlayer.name : '');
    hud.classList.toggle('is-my-turn', isMyTurn);

    const activeControls = $('bid-controls-active');
    const waitControls = $('bid-controls-wait');

    if (view.currentBid) {
      const b = view.currentBid;
      const who = b.bidderToken === state.token ? state.name : (b.bidderName || '');
      hud.textContent = `当前叫点：${b.qty} 个 ${b.face}（${who}）`;
    } else {
      hud.textContent = isMyTurn ? '轮到你先叫点' : `轮到 ${turnName} 先叫点`;
    }

    bidBar.classList.remove('hidden');

    if (!isMyTurn) {
      if (activeControls) activeControls.classList.add('hidden');
      if (waitControls) waitControls.classList.remove('hidden');
      const waitText = $('bid-wait-text');
      const curBadge = $('bid-current-badge');
      if (waitText) waitText.textContent = `⏳ 等待【${turnName || '对手'}】叫点…`;
      if (curBadge) {
        if (view.currentBid) {
          curBadge.textContent = `当前：${view.currentBid.qty} 个 ${view.currentBid.face}`;
          curBadge.classList.remove('hidden');
        } else {
          curBadge.classList.add('hidden');
        }
      }
      return;
    }

    if (activeControls) activeControls.classList.remove('hidden');
    if (waitControls) waitControls.classList.add('hidden');

    const playerCount = (view.players || []).length || 2;
    const minQty = view.currentBid
      ? (view.currentBid.face < 6 ? view.currentBid.qty : Math.min(view.totalDice, view.currentBid.qty + 1))
      : 2;
    const syncKey = `${view.roundNum}_${view.currentBid ? view.currentBid.qty + '_' + view.currentBid.face : 'none'}`;
    if (syncKey !== state.lastBidSyncKey) {
      const def = getMinValidBid(view.currentBid, view.totalDice, playerCount);
      state.bidQty = Math.max(minQty, def.qty);
      state.bidFace = def.face;
      state.lastBidSyncKey = syncKey;
    }
    if (state.bidQty < minQty) state.bidQty = minQty;
    if (state.bidQty > view.totalDice) state.bidQty = view.totalDice;

    $('bid-qty-display').textContent = `${state.bidQty} 个`;
    $('btn-bid-minus').disabled = state.bidQty <= minQty;
    $('btn-bid-plus').disabled = state.bidQty >= view.totalDice;

    const faceRow = $('bid-face-row');
    faceRow.innerHTML = [1, 2, 3, 4, 5, 6].map((f) => {
      const legal = isBidLegal(view.currentBid, state.bidQty, f, view.totalDice);
      const wildBadge = f === 1 ? '<span class="bid-wild-tag">百搭</span>' : '';
      return `
        <button class="bid-face-btn ${state.bidFace === f ? 'selected' : ''}" type="button" data-face="${f}" ${legal ? '' : 'disabled'}>
          ${dieSvgMarkup(f)}
          ${wildBadge}
        </button>
      `;
    }).join('');
    faceRow.querySelectorAll('.bid-face-btn').forEach((btn) => {
      btn.onclick = () => {
        const f = Number(btn.dataset.face);
        if (!isBidLegal(view.currentBid, state.bidQty, f, view.totalDice)) return;
        state.bidFace = f;
        renderOnlineOverlay();
      };
    });

    $('btn-bid-submit').disabled = !isBidLegal(view.currentBid, state.bidQty, state.bidFace, view.totalDice);
    $('btn-bid-challenge').disabled = !view.currentBid;
  }

  /* ====== 60FPS 香槟金箔庆祝粒子引擎 ====== */
  let victoryFxRaf = 0;
  function stopVictoryParticles() {
    if (victoryFxRaf) {
      cancelAnimationFrame(victoryFxRaf);
      victoryFxRaf = 0;
    }
    const cvs = $('victory-fx-canvas');
    if (cvs) {
      const ctx = cvs.getContext('2d');
      if (ctx) ctx.clearRect(0, 0, cvs.width, cvs.height);
    }
  }

  function launchVictoryParticles() {
    stopVictoryParticles();
    const cvs = $('victory-fx-canvas');
    if (!cvs) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = window.innerWidth;
    const h = window.innerHeight;
    cvs.width = Math.round(w * dpr);
    cvs.height = Math.round(h * dpr);
    const ctx = cvs.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Strictly matching luxury palette: champagne gold foil, warm bone-china ivory, coral micro-stars
    const palette = ['#f2dca6', '#e6be68', '#d4a342', '#faf2e4', '#eb643d'];
    const particles = [];
    const cx = w * 0.5;
    const cy = h * 0.44;
    for (let i = 0; i < 64; i++) {
      const angle = -Math.PI * 0.5 + (Math.random() - 0.5) * Math.PI * 1.35;
      const speed = 2.6 + Math.random() * 6.8;
      const kind = Math.random() < 0.55 ? 'foil' : (Math.random() < 0.6 ? 'orb' : 'star');
      particles.push({
        x: cx + (Math.random() - 0.5) * 44,
        y: cy + (Math.random() - 0.5) * 32,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 1.8,
        size: kind === 'foil' ? (4 + Math.random() * 5.5) : (2.2 + Math.random() * 3.4),
        color: palette[Math.floor(Math.random() * palette.length)],
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 0.16,
        alpha: 0.95,
        kind,
        drag: 0.982
      });
    }

    const startTs = performance.now();
    const tick = (ts) => {
      const elapsed = ts - startTs;
      ctx.clearRect(0, 0, w, h);
      let alive = 0;
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        p.vx *= p.drag;
        p.vy = p.vy * p.drag + 0.11;
        p.x += p.vx;
        p.y += p.vy;
        p.rot += p.vrot;
        if (elapsed > 1700) {
          p.alpha = Math.max(0, p.alpha - 0.018);
        }
        if (p.alpha <= 0.01 || p.y > h + 30) continue;
        alive += 1;

        ctx.save();
        ctx.globalAlpha = p.alpha;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        if (p.kind === 'foil') {
          ctx.fillRect(-p.size * 0.65, -p.size * 0.32, p.size * 1.3, p.size * 0.64);
        } else if (p.kind === 'star') {
          const s = p.size;
          ctx.beginPath();
          ctx.moveTo(0, -s);
          ctx.lineTo(s * 0.28, -s * 0.28);
          ctx.lineTo(s, 0);
          ctx.lineTo(s * 0.28, s * 0.28);
          ctx.lineTo(0, s);
          ctx.lineTo(-s * 0.28, s * 0.28);
          ctx.lineTo(-s, 0);
          ctx.lineTo(-s * 0.28, -s * 0.28);
          ctx.closePath();
          ctx.fill();
        } else {
          ctx.beginPath();
          ctx.arc(0, 0, p.size * 0.55, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
      if (alive > 0 && elapsed < 3800) {
        victoryFxRaf = requestAnimationFrame(tick);
      } else {
        stopVictoryParticles();
      }
    };
    victoryFxRaf = requestAnimationFrame(tick);
  }

  function renderRevealModal() {
    const modal = $('reveal-modal');
    const view = state.gameView;
    if (state.mode !== 'online' || !view || view.phase !== 'reveal' || !view.revealInfo) {
      clearTimeout(state.showdownDelayTimer);
      state.showdownDelayTimer = null;
      if (stage) stage.setDualReveal(false);
      modal.classList.add('hidden');
      stopVictoryParticles();
      return;
    }

    const rev = view.revealInfo;
    const key = `${view.roundNum}_${rev.bid ? rev.bid.qty + '_' + rev.bid.face : 'rev'}`;
    const isMeWinner = rev.winnerToken === state.token;
    const opp = getPrimaryOpponent();

    // Step 1: Dual-cup simultaneous lift showing all 10 3D dice with golden match glow for 0.9s
    if (stage && opp && Array.isArray(opp.dice) && opp.dice.length > 0) {
      stage.setDualReveal(true, opp.dice, rev.bid ? rev.bid.face : 0);
    }

    const showCardNow = () => {
      $('reveal-modal-badge').textContent = `${rev.winnerName} 获胜！`;
      const subEl = $('reveal-modal-sub');
      if (subEl) {
        subEl.textContent = isMeWinner ? '漂亮！拿下本局' : '差一点，下把赢回来';
      }

      const calledFace = rev.bid ? rev.bid.face : 0;
      const wildCount = rev.wildCount || 0;
      const wildTxt = (calledFace !== 1 && wildCount > 0) ? `（含 ${wildCount} 个百搭）` : '';
      $('reveal-modal-summary').textContent = rev.bid
        ? `全场共 ${rev.actualCount} 个 ${calledFace}${wildTxt} · ${rev.bidSucceeded ? '抓捕失败' : '抓捕成功'}`
        : '';

      const ordered = (view.players || []).slice().sort((a, b) => {
        if (a.token === state.token) return -1;
        if (b.token === state.token) return 1;
        return 0;
      });
      $('reveal-modal-players').innerHTML = ordered.map((p) => {
        const isWinnerRow = rev.winnerToken === p.token;
        const diceHtml = Array.isArray(p.dice) ? p.dice.map((d) => {
          const isExact = d === calledFace;
          const isWild = calledFace !== 1 && d === 1;
          const cls = isExact ? 'is-match-die' : (isWild ? 'is-wild-die' : '');
          return dieSvgMarkup(d, cls);
        }).join('') : '';
        return `
          <div class="victory-player-row ${isWinnerRow ? 'is-winner-row' : ''}">
            <span class="victory-player-name">${escapeHtml(p.name)}</span>
            <div class="victory-player-dice">${diceHtml}</div>
          </div>
        `;
      }).join('');

      const nextBtn = $('btn-reveal-next');
      nextBtn.textContent = '再来一局';
      nextBtn.disabled = false;
      modal.classList.remove('hidden');

      launchVictoryParticles();
      if (window.DiceAudio) window.DiceAudio.victoryChord();
      if (isMeWinner) vibrate([30, 45, 30, 45, 55]);
    };

    if (state.lastCelebratedKey !== key) {
      state.lastCelebratedKey = key;
      clearTimeout(state.showdownDelayTimer);
      state.showdownDelayTimer = setTimeout(() => {
        state.showdownDelayTimer = null;
        if (state.gameView && state.gameView.phase === 'reveal') {
          showCardNow();
        }
      }, 900);
    }
  }

  /* ====== Bind All DOM Controls ====== */
  function bindControls() {
    $('btn-room-pill').onclick = () => {
      renderRoomSheet();
      $('room-sheet').classList.remove('hidden');
    };

    // Voice chat controls (native click for iOS WeChat getUserMedia + audio unlock)
    const btnVoice = $('btn-voice-main');
    const btnVoiceHang = $('btn-voice-hangup');
    if (btnVoice) {
      btnVoice.addEventListener('click', () => {
        if (voiceLongPressTriggered) {
          voiceLongPressTriggered = false;
          return;
        }
        const vc = ensureVoiceController();
        if (!vc) {
          showToast('语音组件加载中，请稍候再试');
          return;
        }
        if (vc.mode === 'idle') {
          vc.join();
        } else if (vc.mode === 'active' || vc.mode === 'connecting') {
          vc.toggleMute();
          if (window.DiceAudio) window.DiceAudio.tick();
        }
      });

      btnVoice.addEventListener('pointerdown', (e) => {
        const vc = ensureVoiceController();
        if (!vc) return;
        if (vc.mode === 'ptt') {
          e.preventDefault();
          vc.startPTT();
          try { btnVoice.setPointerCapture(e.pointerId); } catch (_) {}
        } else if (vc.mode === 'active' || vc.mode === 'connecting') {
          voiceLongPressTriggered = false;
          clearTimeout(voiceLongPressTimer);
          voiceLongPressTimer = setTimeout(() => {
            voiceLongPressTriggered = true;
            vc.leave(false);
            vibrate(25);
          }, 680);
        }
      });

      const endVoicePress = () => {
        clearTimeout(voiceLongPressTimer);
        voiceLongPressTimer = null;
        if (voiceCtrl && voiceCtrl.mode === 'ptt' && voiceCtrl.recording) {
          voiceCtrl.stopPTT();
        }
      };
      btnVoice.addEventListener('pointerup', endVoicePress);
      btnVoice.addEventListener('pointercancel', endVoicePress);
    }
    if (btnVoiceHang) {
      btnVoiceHang.addEventListener('click', () => {
        if (voiceCtrl) voiceCtrl.leave(false);
      });
    }

    // Always-available Push-to-Talk button (100% WeChat compatible)
    const btnVoicePtt = $('btn-voice-ptt');
    if (btnVoicePtt) {
      btnVoicePtt.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        const vc = ensureVoiceController();
        if (!vc) return;
        vc.startPTT();
        try { btnVoicePtt.setPointerCapture(e.pointerId); } catch (_) {}
      });
      const stopPttBtn = () => {
        if (voiceCtrl && voiceCtrl.recording) voiceCtrl.stopPTT();
      };
      btnVoicePtt.addEventListener('pointerup', stopPttBtn);
      btnVoicePtt.addEventListener('pointercancel', stopPttBtn);
    }

    $('btn-poster-open').onclick = () => triggerNativeShareSync();
    $('btn-drawer-poster').onclick = () => {
      $('menu-drawer').classList.add('hidden');
      triggerNativeShareSync();
    };
    $('btn-poster-close').onclick = () => $('poster-modal').classList.add('hidden');
    $('poster-modal').onclick = (e) => {
      if (e.target.id === 'poster-modal') $('poster-modal').classList.add('hidden');
    };
    $('btn-poster-copy').onclick = () => {
      const roomCode = state.currentRoom ? state.currentRoom.code : '';
      const url = roomCode ? `${window.location.origin}/dice?room=${roomCode}` : window.location.href;
      copyText(`${url}\n入场暗号：6868 · 点开直接进房和我来一局！`).then((ok) => {
        showToast(ok ? '已复制微信邀请链接' : url);
      });
    };
    if ($('btn-poster-share')) {
      $('btn-poster-share').onclick = () => {
        const roomCode = state.currentRoom ? state.currentRoom.code : '';
        const url = roomCode ? `${window.location.origin}/dice?room=${roomCode}` : window.location.href;
        if (typeof navigator.share === 'function') {
          navigator.share({
            title: '来一局 · 双人摇骰对战',
            text: '暗号 6868，点开直接进房和我来一局！',
            url
          }).catch(() => {});
        }
      };
    }
    $('btn-room-sheet-close').onclick = () => $('room-sheet').classList.add('hidden');
    $('room-sheet').onclick = (e) => {
      if (e.target.id === 'room-sheet') $('room-sheet').classList.add('hidden');
    };

    $('btn-create-room').onclick = () => {
      const s = ensureSocket();
      if (!s) return;
      state.copyAfterCreate = true;
      s.emit('create_room', { gameId: 'liarsdice' });
    };

    $('btn-join-room').onclick = () => {
      const code = $('input-join-code').value.trim().toUpperCase();
      if (code.length < 4) {
        showToast('请输入4位房号');
        return;
      }
      const s = ensureSocket();
      if (!s) return;
      s.emit('join_room', { code });
    };

    $('btn-copy-link').onclick = () => {
      if (!state.currentRoom) return;
      const url = `${window.location.origin}/dice.html?room=${state.currentRoom.code}`;
      copyText(url).then((ok) => showToast(ok ? '已复制微信邀请链接' : url));
    };

    $('btn-sheet-add-bot').onclick = () => state.socket && state.socket.emit('add_bot');
    $('btn-sheet-start').onclick = () => {
      if (state.socket) state.socket.emit('start_game');
      $('room-sheet').classList.add('hidden');
    };
    $('btn-leave-room').onclick = () => {
      if (state.socket) state.socket.emit('leave_room');
      $('room-sheet').classList.add('hidden');
    };

    // Top-right WeChat capsule
    $('btn-menu-drawer').onclick = () => {
      $('sound-status-text').textContent = window.DiceAudio && window.DiceAudio.muted ? '关' : '开';
      const drawerNick = $('input-drawer-nick');
      if (drawerNick) drawerNick.value = getStoredNick() || state.name || '';
      updateSensorDiagnostics();
      renderHistory();
      $('menu-drawer').classList.remove('hidden');
    };

    const submitFirstNick = () => {
      const input = $('input-wx-nick');
      if (saveWeChatNick(input ? input.value : '', true)) {
        $('nick-modal').classList.add('hidden');
        if (window.DiceAudio) window.DiceAudio.tick();
      }
    };
    if ($('btn-nick-confirm')) $('btn-nick-confirm').onclick = submitFirstNick;
    if ($('input-wx-nick')) {
      $('input-wx-nick').addEventListener('keydown', (e) => {
        if (e.key === 'Enter') submitFirstNick();
      });
    }

    const saveDrawerNick = () => {
      const input = $('input-drawer-nick');
      if (saveWeChatNick(input ? input.value : '', false)) {
        if (window.DiceAudio) window.DiceAudio.tick();
      }
    };
    if ($('btn-drawer-nick-save')) $('btn-drawer-nick-save').onclick = saveDrawerNick;
    if ($('input-drawer-nick')) {
      $('input-drawer-nick').addEventListener('keydown', (e) => {
        if (e.key === 'Enter') saveDrawerNick();
      });
    }
    $('btn-menu-drawer-close').onclick = () => $('menu-drawer').classList.add('hidden');
    $('menu-drawer').onclick = (e) => {
      if (e.target.id === 'menu-drawer') $('menu-drawer').classList.add('hidden');
    };

    $('btn-lock-toggle').textContent = state.isLocked ? '🔒' : '🔓';
    $('btn-lock-toggle').onclick = () => {
      state.isLocked = !state.isLocked;
      $('btn-lock-toggle').textContent = state.isLocked ? '🔒' : '🔓';
      $('btn-lock-toggle').classList.toggle('is-locked', state.isLocked);
      if (window.DiceAudio) window.DiceAudio.lockSound(state.isLocked);
      showToast(state.isLocked ? '已开启防误触锁' : '已解锁操作');
    };

    // Sensitivity segmented buttons
    document.querySelectorAll('.sens-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.sens === state.sensitivity);
      btn.onclick = () => {
        state.sensitivity = btn.dataset.sens;
        localStorage.setItem('tth_shake_sens', state.sensitivity);
        document.querySelectorAll('.sens-btn').forEach((b) => b.classList.toggle('active', b === btn));
        updateSensorDiagnostics();
        if (window.DiceAudio) window.DiceAudio.tick();
      };
    });

    // Native click handlers calling requestPermission synchronously on line 1
    $('btn-motion-perm').addEventListener('click', () => requestMotionPermissionSync(true));
    $('btn-top-motion').addEventListener('click', () => requestMotionPermissionSync(true));

    $('btn-sound-toggle').onclick = () => {
      if (!window.DiceAudio) return;
      const muted = window.DiceAudio.toggleMute();
      $('sound-status-text').textContent = muted ? '关' : '开';
    };

    // Bottom 3-button row
    const btnShake = $('btn-shake');
    btnShake.addEventListener('click', () => {
      requestMotionPermissionSync(false);
    });
    btnShake.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (window.DiceAudio) window.DiceAudio.unlock();
      if (state.isLocked) {
        pulseLock();
        return;
      }
      startShaking();
      try { btnShake.setPointerCapture(e.pointerId); } catch (_) {}
    });

    const releaseShake = () => {
      if (!state.isShaking) return;
      const elapsed = performance.now() - shakeStartTs;
      if (elapsed < 260) {
        clearTimeout(autoShakeTimer);
        autoShakeTimer = setTimeout(() => stopShaking(true), Math.max(80, AUTO_SHAKE_MS - elapsed));
      } else {
        stopShaking(true);
      }
    };
    btnShake.addEventListener('pointerup', releaseShake);
    btnShake.addEventListener('pointercancel', releaseShake);

    $('btn-reveal').onclick = () => {
      if (state.isLocked) {
        pulseLock();
        return;
      }
      if (window.DiceAudio) window.DiceAudio.unlock();
      setRevealed(!state.isRevealed, true);
    };

    // Quick chat popover
    const chatGrid = $('quick-chat-grid');
    chatGrid.innerHTML = QUICK_CALLS.map((t) => `<button class="quick-chip" type="button" data-call="${escapeHtml(t)}">${escapeHtml(t)}</button>`).join('');
    chatGrid.querySelectorAll('.quick-chip').forEach((chip) => {
      chip.onclick = () => {
        const text = chip.dataset.call;
        if (state.mode === 'online' && state.socket) {
          state.socket.emit('chat_send', { text });
        } else {
          showSpeechBubble(text);
        }
        $('quick-chat-popover').classList.add('hidden');
        if (window.DiceAudio) window.DiceAudio.tick();
      };
    });

    $('btn-chat-quick').onclick = () => {
      $('quick-chat-popover').classList.toggle('hidden');
    };

    const sendChat = () => {
      const val = $('input-quick-chat').value.trim();
      if (!val) return;
      if (state.mode === 'online' && state.socket) {
        state.socket.emit('chat_send', { text: val });
      } else {
        showSpeechBubble(val);
      }
      $('input-quick-chat').value = '';
      $('quick-chat-popover').classList.add('hidden');
    };
    $('btn-send-chat').onclick = sendChat;
    $('input-quick-chat').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') sendChat();
    });

    // Online bid controls
    $('btn-bid-minus').onclick = () => {
      if (!state.gameView) return;
      const prev = state.gameView.currentBid;
      const minQty = prev ? (prev.face < 6 ? prev.qty : Math.min(state.gameView.totalDice, prev.qty + 1)) : 2;
      if (state.bidQty > minQty) {
        state.bidQty -= 1;
        if (prev && !isBidLegal(prev, state.bidQty, state.bidFace, state.gameView.totalDice)) {
          state.bidFace = Math.min(6, prev.face + 1);
        }
        renderOnlineOverlay();
      }
    };
    $('btn-bid-plus').onclick = () => {
      const maxQ = state.gameView ? state.gameView.totalDice : 10;
      if (state.bidQty < maxQ) {
        state.bidQty += 1;
        renderOnlineOverlay();
      }
    };
    $('btn-bid-submit').onclick = () => {
      if (state.socket) state.socket.emit('game_action', { action: { type: 'BID', qty: state.bidQty, face: state.bidFace } });
    };
    $('btn-bid-challenge').onclick = () => {
      if (state.socket) state.socket.emit('game_action', { action: { type: 'CHALLENGE' } });
    };

    // Reveal modal single primary CTA: 再来一局
    $('btn-reveal-next').onclick = () => {
      if (!state.socket || !state.gameView) return;
      if (stage) stage.setDualReveal(false);
      state.socket.emit('game_action', { action: { type: 'NEXT_ROUND' } });
      stopVictoryParticles();
      $('reveal-modal').classList.add('hidden');
    };
  }

  /* ====== Boot ====== */
  initWeChatGuards();
  bindControls();
  updateRoomPill();
  updateRevealButton();
  renderMiniDiceStrip();
  renderHistory();
  updateSensorDiagnostics();
  initPassGate();
  hideSplashScreen();

  if (state.roomCodeFromUrl) {
    if (typeof window.io === 'function') {
      ensureSocket();
    } else {
      window.addEventListener('DOMContentLoaded', () => ensureSocket(), { once: true });
    }
  }
})();
