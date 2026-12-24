(function () {
  const AVATARS = ['😎', '🦊', '🐱', '🐶', '🐼', '🦁', '🐸', '🦄', '👾', '🧙'];
  const QUICK_EMOJIS = ['🎲 绝对吹牛!', '😂 哈哈哈', '😱 别开我!', '🤔 让我算算概率', '🔥 快点出牌!', '👏 漂亮!'];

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

  function loadStats() {
    try {
      const raw = JSON.parse(localStorage.getItem('tth_stats') || '{}');
      return { played: Number(raw.played) || 0, wins: Number(raw.wins) || 0 };
    } catch (_) {
      return { played: 0, wins: 0 };
    }
  }

  function saveStats(stats) {
    localStorage.setItem('tth_stats', JSON.stringify(stats));
  }

  const state = {
    token: getOrCreateToken(),
    name: localStorage.getItem('tth_player_name') || `玩家${Math.floor(100 + Math.random() * 900)}`,
    avatar: localStorage.getItem('tth_player_avatar') || AVATARS[Math.floor(Math.random() * AVATARS.length)],
    stats: loadStats(),
    activeTab: 'games',
    activeCategory: '全部',
    games: [],
    rooms: [],
    currentRoom: null,
    currentView: null,
    lastCountedWinKey: '',
    chat: [],
    unreadChat: 0,
    chatOpen: false,
    pendingRoomCodeFromUrl: new URLSearchParams(window.location.search).get('room')
  };

  const $ = (id) => document.getElementById(id);
  const socket = io({ reconnection: true, reconnectionDelay: 1000 });

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function showToast(message, type = 'info') {
    const host = $('toast-container');
    const el = document.createElement('div');
    el.className = `toast toast-${type}`;
    el.textContent = message;
    host.appendChild(el);
    setTimeout(() => {
      el.classList.add('fade-out');
      setTimeout(() => el.remove(), 260);
    }, 2800);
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

  // Handcrafted Vector Art Covers for Noir Lounge cards
  function getCoverArtSVG(gameId) {
    if (gameId === 'liarsdice') {
      return `
        <svg viewBox="0 0 320 180" class="cover-svg" preserveAspectRatio="xMidYMid slice">
          <defs>
            <linearGradient id="bg-ld" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stop-color="#2b1e12"/>
              <stop offset="55%" stop-color="#141118"/>
              <stop offset="100%" stop-color="#0b151a"/>
            </linearGradient>
            <radialGradient id="glow-ld" cx="55%" cy="45%" r="55%">
              <stop offset="0%" stop-color="#e5c07b" stop-opacity="0.38"/>
              <stop offset="100%" stop-color="#e5c07b" stop-opacity="0"/>
            </radialGradient>
          </defs>
          <rect width="320" height="180" fill="url(#bg-ld)"/>
          <circle cx="176" cy="84" r="95" fill="url(#glow-ld)"/>
          <!-- Leather dice cup silhouette -->
          <path d="M98 142 L114 48 C116 38 168 38 170 48 L186 142 C188 154 96 154 98 142 Z" fill="#1d1816" stroke="#e5c07b" stroke-width="2.5"/>
          <ellipse cx="142" cy="48" rx="28" ry="8" fill="#2c221b" stroke="#e5c07b" stroke-width="2"/>
          <path d="M108 92 Q142 104 176 92" fill="none" stroke="#e5c07b" stroke-opacity="0.45" stroke-width="1.5"/>
          <!-- Floating gold-trimmed dice -->
          <g transform="translate(192,42) rotate(14)">
            <rect width="48" height="48" rx="11" fill="#f7f2e8" stroke="#e5c07b" stroke-width="2.5"/>
            <circle cx="24" cy="24" r="6.5" fill="#e11d48"/>
          </g>
          <g transform="translate(212,96) rotate(-12)">
            <rect width="46" height="46" rx="10" fill="#f3d28e" stroke="#fff4d6" stroke-width="2"/>
            <circle cx="13" cy="13" r="4" fill="#18181b"/>
            <circle cx="33" cy="13" r="4" fill="#18181b"/>
            <circle cx="23" cy="23" r="4" fill="#18181b"/>
            <circle cx="13" cy="33" r="4" fill="#18181b"/>
            <circle cx="33" cy="33" r="4" fill="#18181b"/>
          </g>
        </svg>
      `;
    }
    if (gameId === 'uno') {
      return `
        <svg viewBox="0 0 320 180" class="cover-svg" preserveAspectRatio="xMidYMid slice">
          <defs>
            <linearGradient id="bg-uno" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stop-color="#2b1224"/>
              <stop offset="55%" stop-color="#131626"/>
              <stop offset="100%" stop-color="#0b1f29"/>
            </linearGradient>
          </defs>
          <rect width="320" height="180" fill="url(#bg-uno)"/>
          <circle cx="160" cy="90" r="80" fill="#f43f5e" fill-opacity="0.16"/>
          <g transform="translate(94,38) rotate(-16)">
            <rect width="62" height="92" rx="11" fill="#2563eb" stroke="#fff" stroke-opacity="0.8" stroke-width="2.5"/>
            <ellipse cx="31" cy="46" rx="20" ry="30" fill="rgba(0,0,0,0.25)"/>
            <text x="31" y="54" text-anchor="middle" fill="#fff" font-size="24" font-weight="900">+2</text>
          </g>
          <g transform="translate(132,34) rotate(2)">
            <rect width="64" height="96" rx="11" fill="#dc2626" stroke="#fff" stroke-width="2.5"/>
            <ellipse cx="32" cy="48" rx="21" ry="31" fill="rgba(0,0,0,0.24)"/>
            <text x="32" y="57" text-anchor="middle" fill="#fde047" font-size="25" font-weight="900">UNO</text>
          </g>
          <g transform="translate(172,46) rotate(18)">
            <rect width="62" height="92" rx="11" fill="#18181b" stroke="#e5c07b" stroke-width="2.5"/>
            <circle cx="31" cy="46" r="18" fill="none" stroke="#f59e0b" stroke-width="5" stroke-dasharray="28 12"/>
            <text x="31" y="53" text-anchor="middle" fill="#fff" font-size="20" font-weight="900">+4</text>
          </g>
        </svg>
      `;
    }
    return `
      <svg viewBox="0 0 320 180" class="cover-svg" preserveAspectRatio="xMidYMid slice">
        <defs>
          <linearGradient id="bg-sp" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#0d2324"/>
            <stop offset="55%" stop-color="#111827"/>
            <stop offset="100%" stop-color="#21190f"/>
          </linearGradient>
        </defs>
        <rect width="320" height="180" fill="url(#bg-sp)"/>
        <circle cx="160" cy="88" r="82" fill="#10b981" fill-opacity="0.16"/>
        <!-- Center Emerald Diamond -->
        <polygon points="160,30 206,74 160,146 114,74" fill="#10b981" stroke="#a7f3d0" stroke-width="2.5"/>
        <polygon points="160,30 184,74 160,146 136,74" fill="#34d399" fill-opacity="0.45"/>
        <line x1="114" y1="74" x2="206" y2="74" stroke="#ecfdf5" stroke-opacity="0.65" stroke-width="2"/>
        <!-- Side Ruby & Sapphire -->
        <polygon points="88,68 110,94 88,132 66,94" fill="#e11d48" stroke="#fda4af" stroke-width="2"/>
        <polygon points="232,68 254,94 232,132 210,94" fill="#2563eb" stroke="#93c5fd" stroke-width="2"/>
        <!-- Gold Coin -->
        <circle cx="160" cy="144" r="14" fill="#e5c07b" stroke="#fef3c7" stroke-width="2"/>
        <text x="160" y="149" text-anchor="middle" fill="#1c1917" font-size="13" font-weight="900">★</text>
      </svg>
    `;
  }

  function switchView(viewName) {
    $('view-lobby').classList.toggle('hidden', viewName !== 'lobby');
    $('view-waiting').classList.toggle('hidden', viewName !== 'waiting');
    $('view-game').classList.toggle('hidden', viewName !== 'game');
    if (viewName === 'lobby') {
      closeChat();
      $('victory-modal').classList.add('hidden');
    }
  }

  function switchLobbyTab(tabName) {
    state.activeTab = tabName;
    ['games', 'rooms', 'me'].forEach(t => {
      $(`tab-${t}`).classList.toggle('hidden', t !== tabName);
    });
    document.querySelectorAll('.floating-nav .nav-item').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.tab === tabName);
    });
    if (tabName === 'rooms') {
      socket.emit('get_rooms');
    }
    if (tabName === 'me') {
      renderMeTab();
    }
  }

  function renderMeTab() {
    $('profile-name-input').value = state.name;
    $('me-big-avatar').textContent = state.avatar;
    $('stat-played').textContent = String(state.stats.played);
    $('stat-wins').textContent = String(state.stats.wins);
    $('btn-me-sound').textContent = window.Sound.muted ? '已静音' : '已开启';

    const grid = $('avatar-picker-grid');
    grid.innerHTML = AVATARS.map(av => `
      <button class="av-choice ${av === state.avatar ? 'selected' : ''}" data-av="${av}">${av}</button>
    `).join('');
    grid.querySelectorAll('.av-choice').forEach(btn => {
      btn.onclick = () => {
        state.avatar = btn.dataset.av;
        localStorage.setItem('tth_player_avatar', state.avatar);
        socket.emit('update_profile', { name: state.name, avatar: state.avatar });
        window.Sound.play('click');
        renderMeTab();
      };
    });
  }

  function renderCategoryBar() {
    const cats = ['全部', ...Array.from(new Set(state.games.map(g => g.category).filter(Boolean)))];
    const bar = $('category-bar');
    bar.innerHTML = cats.map(c => `
      <button class="cat-pill ${state.activeCategory === c ? 'active' : ''}" data-cat="${escapeHtml(c)}">${escapeHtml(c)}</button>
    `).join('');
    bar.querySelectorAll('.cat-pill').forEach(btn => {
      btn.onclick = () => {
        state.activeCategory = btn.dataset.cat;
        window.Sound.play('click');
        renderCategoryBar();
        renderLobbyGames();
      };
    });
  }

  function renderLobbyGames() {
    const featured = state.games.find(g => g.featured) || state.games[0];
    const heroSlot = $('hero-slot');

    if (featured && state.activeCategory === '全部') {
      heroSlot.innerHTML = `
        <div class="hero-card" data-create-game="${featured.id}">
          <div class="hero-art">${getCoverArtSVG(featured.id)}</div>
          <div class="hero-overlay">
            <div class="hero-top-tags">
              <span class="hero-eyebrow">✨ 今晚主打 · NEW</span>
              <span class="hero-meta">${featured.minPlayers}–${featured.maxPlayers}人 · ${escapeHtml(featured.duration)}</span>
            </div>
            <div class="hero-bottom">
              <div>
                <h2 class="hero-title">${escapeHtml(featured.name)}</h2>
                <p class="hero-sub">${escapeHtml(featured.subtitle)}</p>
              </div>
              <button class="btn-gold hero-cta" data-create-game="${featured.id}">立即开桌</button>
            </div>
          </div>
        </div>
      `;
    } else {
      heroSlot.innerHTML = '';
    }

    const filtered = state.activeCategory === '全部'
      ? state.games
      : state.games.filter(g => g.category === state.activeCategory);

    const grid = $('games-grid');
    const cards = filtered.map(g => `
      <article class="art-card" data-create-game="${g.id}">
        <div class="art-cover">
          ${getCoverArtSVG(g.id)}
          ${g.badge ? `<span class="art-badge badge-${g.badge === '新' ? 'new' : 'hot'}">${escapeHtml(g.badge)}</span>` : ''}
        </div>
        <div class="art-info">
          <h3>${escapeHtml(g.name.split('·')[0].trim())}</h3>
          <div class="art-meta">${g.minPlayers}–${g.maxPlayers}人 · ${escapeHtml(g.category || '桌游')} · ${escapeHtml(g.duration)}</div>
        </div>
      </article>
    `).join('');

    const slotCard = `
      <article class="art-card art-card-coming" id="card-coming-slot">
        <div class="art-cover art-cover-slot">
          <div class="slot-plus">🧩</div>
          <div class="slot-txt">扩展卡带位</div>
        </div>
        <div class="art-info">
          <h3>更多桌游敬请期待</h3>
          <div class="art-meta">插件架构 · 谁是卧底 / 截码战</div>
        </div>
      </article>
    `;

    grid.innerHTML = cards + slotCard;

    document.querySelectorAll('[data-create-game]').forEach(el => {
      el.onclick = (e) => {
        e.stopPropagation();
        window.Sound.play('click');
        if (el.dataset.createGame === 'liarsdice') {
          window.location.href = 'dice.html';
          return;
        }
        socket.emit('create_room', { gameId: el.dataset.createGame });
      };
    });

    const coming = $('card-coming-slot');
    if (coming) {
      coming.onclick = () => $('feedback-modal').classList.remove('hidden');
    }
  }

  function renderLobbyRooms() {
    const listEl = $('rooms-list');
    const openCount = (state.rooms || []).filter(r => r.status === 'waiting').length;
    const badge = $('nav-rooms-badge');
    if (openCount > 0) {
      badge.textContent = String(openCount);
      badge.classList.remove('hidden');
    } else {
      badge.classList.add('hidden');
    }

    if (!state.rooms || state.rooms.length === 0) {
      listEl.innerHTML = '<div class="empty-rooms">当前大厅暂无公开牌桌，回「游戏」页点击封面立即开一桌吧！</div>';
      return;
    }

    listEl.innerHTML = state.rooms.map(r => {
      const canJoin = r.status === 'waiting' && r.playerCount < r.maxPlayers;
      return `
        <div class="glass-card room-item">
          <div class="room-item-left">
            <span class="room-icon">${r.gameIcon}</span>
            <div>
              <div class="room-title">
                <b>${escapeHtml(r.gameName)}</b>
                <span class="room-code-pill">#${r.code}</span>
              </div>
              <div class="room-sub">房主：${escapeHtml(r.hostName)} · 人数 ${r.playerCount}/${r.maxPlayers} · ${r.status === 'waiting' ? '招人中' : '激战中'}</div>
            </div>
          </div>
          <button class="${canJoin ? 'btn-gold-sm' : 'btn-glass-xs'}" data-join-code="${r.code}" data-join-game="${r.gameId}" ${canJoin ? '' : 'disabled'}>
            ${canJoin ? '入座' : (r.status === 'waiting' ? '已满' : '进行中')}
          </button>
        </div>
      `;
    }).join('');

    listEl.querySelectorAll('[data-join-code]').forEach(btn => {
      btn.onclick = () => {
        if (btn.dataset.joinGame === 'liarsdice') {
          window.location.href = `dice.html?room=${btn.dataset.joinCode}`;
          return;
        }
        socket.emit('join_room', { code: btn.dataset.joinCode });
      };
    });
  }

  function renderWaitingRoom() {
    const room = state.currentRoom;
    if (!room) return;
    const isHost = room.hostToken === state.token;
    const meta = room.gameMeta || {};

    $('wait-game-title').textContent = `${meta.icon || '🎲'} ${meta.name || room.gameId}`;
    $('wait-room-code').textContent = room.code;
    $('wait-count-hint').textContent = `当前 ${room.players.length} / ${meta.maxPlayers || 4} 人（至少 ${meta.minPlayers || 2} 人开局）`;

    const seatsEl = $('wait-seats');
    seatsEl.innerHTML = room.players.map(p => {
      const hostCrown = p.token === room.hostToken ? '<span class="pill pill-host">👑 房主</span>' : '';
      const botPill = p.isBot ? '<span class="pill pill-bot">🤖 AI</span>' : '';
      const offPill = !p.isBot && !p.online ? '<span class="pill pill-off">离线</span>' : '';
      const meTag = p.token === state.token ? '<span class="pill pill-me">我</span>' : '';
      const removeBtn = isHost && p.isBot
        ? `<button class="btn-glass-xs" data-remove-bot="${p.token}">移除</button>`
        : '';

      return `
        <div class="seat-card ${p.token === state.token ? 'is-me' : ''}">
          <div class="seat-left">
            <span class="seat-avatar">${p.avatar}</span>
            <div>
              <div class="seat-name">${escapeHtml(p.name)} ${meTag} ${hostCrown} ${botPill} ${offPill}</div>
              <div class="seat-sub">${p.isBot ? '服务端智能 AI 补位' : (p.online ? '已就座准备' : '等待重新连接...')}</div>
            </div>
          </div>
          ${removeBtn}
        </div>
      `;
    }).join('');

    seatsEl.querySelectorAll('[data-remove-bot]').forEach(btn => {
      btn.onclick = () => socket.emit('remove_bot', { botToken: btn.dataset.removeBot });
    });

    $('btn-add-bot').classList.toggle('hidden', !isHost);
    $('btn-add-bot').disabled = room.players.length >= (meta.maxPlayers || 4);
    $('btn-start-game').classList.toggle('hidden', !isHost);
    $('btn-start-game').disabled = room.players.length < (meta.minPlayers || 2);
    $('wait-guest-tip').classList.toggle('hidden', isHost);
  }

  function renderGameHud() {
    const room = state.currentRoom;
    if (!room) return;
    const meta = room.gameMeta || {};
    $('hud-game-title').textContent = `${meta.icon || ''} ${meta.name ? meta.name.split('·')[0].trim() : room.gameId}`;
    $('hud-room-code').textContent = `#${room.code}`;
    $('rules-modal-body').innerHTML = meta.rulesHtml || '<p>暂无规则说明</p>';
  }

  function renderGameBoard() {
    const room = state.currentRoom;
    const view = state.currentView;
    if (!room || !view) return;

    renderGameHud();
    const ui = window.GameUIs && window.GameUIs[view.gameId];
    if (ui) {
      ui.render($('game-stage'), view, (action) => {
        socket.emit('game_action', { action });
      }, room);
    }

    if (view.winnerToken) {
      const winKey = `${room.code}_${view.gameId}_${view.winnerToken}_${view.lastAction}`;
      if (winKey !== state.lastCountedWinKey) {
        state.lastCountedWinKey = winKey;
        state.stats.played += 1;
        if (view.winnerToken === state.token) state.stats.wins += 1;
        saveStats(state.stats);
      }

      const isHost = room.hostToken === state.token;
      const isMe = view.winnerToken === state.token;
      $('victory-title').textContent = isMe ? '🎉 恭喜你赢得本局胜利！' : `🏆 ${view.winnerName} 获得胜利！`;
      $('victory-sub').textContent = view.lastAction || '';
      $('victory-host-actions').classList.toggle('hidden', !isHost);
      $('victory-guest-tip').classList.toggle('hidden', isHost);
      $('victory-modal').classList.remove('hidden');
    } else {
      $('victory-modal').classList.add('hidden');
    }
  }

  function renderChat() {
    const list = $('chat-messages');
    list.innerHTML = state.chat.map(m => {
      if (m.system) {
        return `<div class="chat-msg chat-sys">${escapeHtml(m.text)}</div>`;
      }
      return `
        <div class="chat-msg">
          <div class="chat-meta">${m.senderAvatar} <b>${escapeHtml(m.senderName)}</b></div>
          <div class="chat-bubble">${escapeHtml(m.text)}</div>
        </div>
      `;
    }).join('');
    list.scrollTop = list.scrollHeight;

    const badge = $('chat-unread-badge');
    if (state.unreadChat > 0 && !state.chatOpen) {
      badge.textContent = state.unreadChat > 9 ? '9+' : String(state.unreadChat);
      badge.classList.remove('hidden');
    } else {
      badge.classList.add('hidden');
    }
  }

  function openChat() {
    state.chatOpen = true;
    state.unreadChat = 0;
    $('chat-drawer').classList.remove('hidden');
    renderChat();
  }

  function closeChat() {
    state.chatOpen = false;
    $('chat-drawer').classList.add('hidden');
  }

  // Socket handlers
  socket.on('connect', () => {
    $('conn-status').className = 'conn-dot online';
    $('conn-status').title = '已连接联机服';
    $('reconnect-banner').classList.add('hidden');
    socket.emit('auth', {
      token: state.token,
      name: state.name,
      avatar: state.avatar
    });
  });

  socket.on('disconnect', () => {
    $('conn-status').className = 'conn-dot offline';
    $('conn-status').title = '网络断开，重连中';
    $('reconnect-banner').classList.remove('hidden');
  });

  socket.on('auth_ok', (data) => {
    state.games = data.games || [];
    state.rooms = data.rooms || [];
    renderCategoryBar();
    renderLobbyGames();
    renderLobbyRooms();

    if (state.pendingRoomCodeFromUrl && !state.currentRoom) {
      const code = state.pendingRoomCodeFromUrl.trim().toUpperCase();
      state.pendingRoomCodeFromUrl = null;
      if (code) {
        socket.emit('join_room', { code });
      }
    }
  });

  socket.on('rooms_list', (rooms) => {
    state.rooms = rooms || [];
    renderLobbyRooms();
  });

  socket.on('room_joined', (data) => {
    state.currentRoom = data.room;
    state.chat = data.chat || [];
    state.unreadChat = 0;
    window.history.replaceState({}, '', `?room=${data.room.code}`);

    if (data.reconnected) {
      showToast(`⚡ 已自动重连回到房间 #${data.room.code}`, 'success');
    }

    if (data.room.status === 'waiting') {
      state.currentView = null;
      switchView('waiting');
      renderWaitingRoom();
    } else {
      switchView('game');
      renderGameHud();
    }
    renderChat();
  });

  socket.on('room_updated', (data) => {
    state.currentRoom = data.room;
    if (data.room.status === 'waiting') {
      state.currentView = null;
      Object.values(window.GameUIs || {}).forEach(ui => ui.reset && ui.reset());
      switchView('waiting');
      renderWaitingRoom();
    } else {
      switchView('game');
      if (state.currentView) renderGameBoard();
      else renderGameHud();
    }
  });

  socket.on('game_state', (data) => {
    state.currentView = data.view;
    if (data.eventSound) window.Sound.play(data.eventSound);
    switchView('game');
    renderGameBoard();
  });

  socket.on('room_left', () => {
    state.currentRoom = null;
    state.currentView = null;
    state.chat = [];
    window.history.replaceState({}, '', window.location.pathname);
    switchView('lobby');
    socket.emit('get_rooms');
  });

  socket.on('chat_message', (msg) => {
    state.chat.push(msg);
    if (state.chat.length > 60) state.chat.shift();
    if (!state.chatOpen && !msg.system) {
      state.unreadChat += 1;
      window.Sound.play('notify');
    }
    renderChat();
  });

  socket.on('error_msg', (data) => {
    showToast(data.message || '操作失败', 'error');
  });

  socket.on('toast', (data) => {
    showToast(data.message || '', data.type || 'info');
  });

  function initUI() {
    renderMeTab();
    $('btn-sound-toggle').textContent = window.Sound.muted ? '🔇' : '🔊';

    // Bottom floating nav
    document.querySelectorAll('.floating-nav .nav-item').forEach(btn => {
      btn.onclick = () => {
        window.Sound.play('click');
        switchLobbyTab(btn.dataset.tab);
      };
    });

    $('btn-refresh-rooms').onclick = () => {
      socket.emit('get_rooms');
      showToast('已刷新大厅房间');
    };

    $('profile-name-input').addEventListener('change', (e) => {
      const val = e.target.value.trim().slice(0, 16);
      if (!val) {
        e.target.value = state.name;
        return;
      }
      state.name = val;
      localStorage.setItem('tth_player_name', val);
      socket.emit('update_profile', { name: state.name, avatar: state.avatar });
      showToast('昵称已更新', 'success');
    });

    $('btn-me-sound').onclick = () => {
      const muted = window.Sound.toggleMute();
      $('btn-sound-toggle').textContent = muted ? '🔇' : '🔊';
      $('btn-me-sound').textContent = muted ? '已静音' : '已开启';
    };

    $('btn-join-code').onclick = () => {
      const code = $('join-code-input').value.trim().toUpperCase();
      if (!code) {
        showToast('请输入 4 位房间号', 'warn');
        return;
      }
      socket.emit('join_room', { code });
    };

    $('join-code-input').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') $('btn-join-code').click();
    });

    $('btn-copy-invite').onclick = () => {
      if (!state.currentRoom) return;
      const url = `${window.location.origin}/?room=${state.currentRoom.code}`;
      copyText(url).then((ok) => {
        showToast(ok ? `已复制邀请链接（房间号 ${state.currentRoom.code}）` : `请手动分享链接：${url}`, 'success');
      });
    };

    $('btn-add-bot').onclick = () => socket.emit('add_bot');
    $('btn-start-game').onclick = () => socket.emit('start_game');
    $('btn-wait-leave').onclick = () => socket.emit('leave_room');

    $('btn-hud-leave').onclick = () => {
      if (state.currentRoom && state.currentRoom.status === 'playing') {
        if (!confirm('确定要退出当前对局吗？退出后将由 AI 接管你的座位。')) return;
      }
      socket.emit('leave_room');
    };

    $('btn-hud-invite').onclick = () => {
      if (!state.currentRoom) return;
      const url = `${window.location.origin}/?room=${state.currentRoom.code}`;
      copyText(url).then(() => showToast(`已复制房间 #${state.currentRoom.code} 链接`, 'success'));
    };

    $('btn-sound-toggle').onclick = () => {
      const muted = window.Sound.toggleMute();
      $('btn-sound-toggle').textContent = muted ? '🔇' : '🔊';
      $('btn-me-sound').textContent = muted ? '已静音' : '已开启';
      showToast(muted ? '音效已静音' : '音效已开启');
    };

    // Modals
    $('btn-rules-open').onclick = () => $('rules-modal').classList.remove('hidden');
    $('btn-rules-close').onclick = () => $('rules-modal').classList.add('hidden');
    $('rules-modal').addEventListener('click', (e) => {
      if (e.target.id === 'rules-modal') $('rules-modal').classList.add('hidden');
    });

    $('btn-announce-open').onclick = () => {
      $('announce-dot').classList.add('hidden');
      $('announce-modal').classList.remove('hidden');
    };
    $('btn-announce-close').onclick = () => $('announce-modal').classList.add('hidden');
    $('announce-modal').addEventListener('click', (e) => {
      if (e.target.id === 'announce-modal') $('announce-modal').classList.add('hidden');
    });

    $('btn-feedback-open').onclick = () => $('feedback-modal').classList.remove('hidden');
    $('btn-feedback-close').onclick = () => $('feedback-modal').classList.add('hidden');
    $('feedback-modal').addEventListener('click', (e) => {
      if (e.target.id === 'feedback-modal') $('feedback-modal').classList.add('hidden');
    });

    $('btn-chat-toggle').onclick = () => (state.chatOpen ? closeChat() : openChat());
    $('btn-wait-chat').onclick = () => openChat();
    $('btn-chat-close').onclick = () => closeChat();

    $('chat-quick-bar').innerHTML = QUICK_EMOJIS.map(t =>
      `<button class="quick-chip" data-q="${escapeHtml(t)}">${escapeHtml(t)}</button>`
    ).join('');
    $('chat-quick-bar').querySelectorAll('.quick-chip').forEach(btn => {
      btn.onclick = () => socket.emit('chat_send', { text: btn.dataset.q });
    });

    const sendChat = () => {
      const input = $('chat-input');
      const text = input.value.trim();
      if (!text) return;
      socket.emit('chat_send', { text });
      input.value = '';
    };
    $('btn-chat-send').onclick = sendChat;
    $('chat-input').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') sendChat();
    });

    $('btn-rematch').onclick = () => socket.emit('restart_game', { mode: 'rematch' });
    $('btn-back-room').onclick = () => socket.emit('restart_game', { mode: 'lobby' });
  }

  initUI();
})();
