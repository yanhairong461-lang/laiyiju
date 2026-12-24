(function () {
  window.GameUIs = window.GameUIs || {};

  const COLOR_MAP = {
    red: { label: '红', hex: '#ef4444' },
    blue: { label: '蓝', hex: '#3b82f6' },
    green: { label: '绿', hex: '#22c55e' },
    yellow: { label: '黄', hex: '#eab308' },
    wild: { label: '万', hex: '#a855f7' }
  };

  const SYMBOL_MAP = {
    skip: '⊘',
    reverse: '⇄',
    draw2: '+2',
    wild: '✦',
    wild4: '+4'
  };

  const SUB_MAP = {
    skip: '禁止',
    reverse: '反转',
    draw2: '罚摸2',
    wild: '变色',
    wild4: '王牌+4'
  };

  let pendingWildCardId = null;

  function renderCardHTML(card, opts = {}) {
    const sym = SYMBOL_MAP[card.value] || card.value;
    const sub = SUB_MAP[card.value] || '';
    const classes = [
      'uno-card',
      `uno-${card.color}`,
      opts.playable ? 'playable' : '',
      opts.dimmed ? 'dimmed' : '',
      opts.large ? 'uno-card-lg' : ''
    ].filter(Boolean).join(' ');

    return `
      <button class="${classes}" data-card-id="${card.id}" data-color="${card.color}" ${opts.disabled ? 'disabled' : ''}>
        <span class="uno-corner tl">${sym}</span>
        <span class="uno-center">
          <span class="uno-sym">${sym}</span>
          ${sub ? `<span class="uno-sub">${sub}</span>` : ''}
        </span>
        <span class="uno-corner br">${sym}</span>
      </button>
    `;
  }

  function render(container, view, sendAction, roomInfo) {
    const me = view.players.find(p => p.token === view.myToken);
    const myIdx = view.players.findIndex(p => p.token === view.myToken);
    const isMyTurn = view.turnToken === view.myToken && !view.winnerToken;
    const playableSet = new Set(view.playableCardIds || []);

    // Order opponents clockwise starting after me
    const opponents = [];
    for (let i = 1; i < view.players.length; i++) {
      const p = view.players[(myIdx + i) % view.players.length];
      if (p) opponents.push(p);
    }

    const roomPlayerMap = {};
    if (roomInfo && roomInfo.players) {
      roomInfo.players.forEach(rp => { roomPlayerMap[rp.token] = rp; });
    }

    const activeColorInfo = COLOR_MAP[view.currentColor] || COLOR_MAP.red;
    const myHand = (me && Array.isArray(me.hand)) ? me.hand : [];

    // Sort hand by color then value for tidy reading
    const colorOrder = { red: 0, yellow: 1, green: 2, blue: 3, wild: 4 };
    const sortedHand = myHand.slice().sort((a, b) => {
      if (colorOrder[a.color] !== colorOrder[b.color]) return colorOrder[a.color] - colorOrder[b.color];
      return String(a.value).localeCompare(String(b.value));
    });

    const opponentsHtml = opponents.map(op => {
      const rp = roomPlayerMap[op.token] || {};
      const isTurn = op.token === view.turnToken && !view.winnerToken;
      const statusBadge = op.isBot
        ? '<span class="pill pill-bot">AI</span>'
        : (!rp.online ? '<span class="pill pill-off">离线</span>' : '');
      const cardBacks = Math.min(op.handCount, 7);
      const fanHtml = Array.from({ length: cardBacks }).map(() => '<span class="mini-back"></span>').join('');
      const catchBtn = op.canBeCaught
        ? `<button class="btn-danger-xs uno-catch-btn" data-target="${op.token}">🚨 举报没喊UNO (+2)</button>`
        : '';

      return `
        <div class="uno-opponent ${isTurn ? 'is-turn' : ''}">
          <div class="op-head">
            <span class="op-avatar">${op.avatar}</span>
            <div class="op-meta">
              <div class="op-name">${escapeHtml(op.name)} ${statusBadge}</div>
              <div class="op-count">手牌 <b>${op.handCount}</b> 张 ${op.calledUno ? '<span class="uno-tag">UNO!</span>' : ''}</div>
            </div>
          </div>
          <div class="mini-fan">${fanHtml}</div>
          ${catchBtn}
        </div>
      `;
    }).join('');

    const handHtml = sortedHand.map(card => {
      const canPlay = isMyTurn && playableSet.has(card.id);
      return renderCardHTML(card, {
        playable: canPlay,
        dimmed: isMyTurn && !canPlay,
        disabled: !canPlay
      });
    }).join('');

    container.innerHTML = `
      <div class="uno-table">
        <div class="uno-opponents-row">${opponentsHtml}</div>

        <div class="uno-center-zone">
          <div class="uno-ring" style="--ring-color:${activeColorInfo.hex}">
            <div class="uno-dir-badge">${view.direction === 1 ? '↻ 顺时针' : '↺ 逆时针'}</div>
            <div class="uno-piles">
              <button class="uno-deck-pile ${isMyTurn && !view.drawnCardId ? 'can-draw' : ''}" id="uno-draw-btn" ${(!isMyTurn || view.drawnCardId) ? 'disabled' : ''}>
                <div class="deck-logo">UNO</div>
                <div class="deck-count">牌堆 ${view.deckCount}</div>
                ${isMyTurn && !view.drawnCardId ? '<div class="deck-hint">点击摸牌</div>' : ''}
              </button>

              <div class="uno-discard-pile">
                ${renderCardHTML(view.topCard, { large: true, disabled: true })}
              </div>
            </div>

            <div class="uno-color-indicator">
              当前颜色：<span class="color-dot" style="background:${activeColorInfo.hex}"></span>
              <b>${activeColorInfo.label}色</b>
            </div>
          </div>

          <div class="uno-banner ${isMyTurn ? 'my-turn-banner' : ''}">
            ${isMyTurn ? '✨ 轮到你出牌！' : ''} ${escapeHtml(view.lastAction)}
          </div>
        </div>

        <div class="uno-my-dock ${isMyTurn ? 'is-turn' : ''}">
          <div class="uno-controls-bar">
            <div class="my-status">
              <span>${me ? me.avatar : '🙂'} <b>${escapeHtml(me ? me.name : '我')}</b> · 手牌 ${myHand.length} 张</span>
              ${me && me.calledUno ? '<span class="uno-tag">已喊 UNO!</span>' : ''}
            </div>
            <div class="uno-action-btns">
              ${view.canCallUno ? '<button class="btn-uno-shout" id="uno-shout-btn">🔥 喊 UNO!</button>' : ''}
              ${isMyTurn && view.drawnCardId ? '<button class="btn-secondary-sm" id="uno-pass-btn">⏭️ 过牌</button>' : ''}
            </div>
          </div>
          <div class="uno-hand-scroll">${handHtml || '<div class="empty-hand">手牌已清空！</div>'}</div>
        </div>

        <div class="wild-modal ${pendingWildCardId ? '' : 'hidden'}" id="uno-wild-modal">
          <div class="wild-box">
            <h4>选择万能牌颜色</h4>
            <div class="wild-grid">
              <button class="wild-pick" data-pick="red" style="background:#ef4444">红色</button>
              <button class="wild-pick" data-pick="blue" style="background:#3b82f6">蓝色</button>
              <button class="wild-pick" data-pick="green" style="background:#22c55e">绿色</button>
              <button class="wild-pick" data-pick="yellow" style="background:#eab308;color:#111">黄色</button>
            </div>
            <button class="btn-ghost-sm" id="uno-wild-cancel">取消</button>
          </div>
        </div>
      </div>
    `;

    // Bind events
    const drawBtn = container.querySelector('#uno-draw-btn');
    if (drawBtn) {
      drawBtn.onclick = () => sendAction({ type: 'DRAW_CARD' });
    }

    const passBtn = container.querySelector('#uno-pass-btn');
    if (passBtn) {
      passBtn.onclick = () => sendAction({ type: 'PASS_TURN' });
    }

    const shoutBtn = container.querySelector('#uno-shout-btn');
    if (shoutBtn) {
      shoutBtn.onclick = () => sendAction({ type: 'CALL_UNO' });
    }

    container.querySelectorAll('.uno-catch-btn').forEach(btn => {
      btn.onclick = () => sendAction({ type: 'CATCH_UNO', targetToken: btn.dataset.target });
    });

    container.querySelectorAll('.uno-hand-scroll .uno-card.playable').forEach(btn => {
      btn.onclick = () => {
        const cardId = btn.dataset.cardId;
        const color = btn.dataset.color;
        if (color === 'wild') {
          pendingWildCardId = cardId;
          const modal = container.querySelector('#uno-wild-modal');
          if (modal) modal.classList.remove('hidden');
        } else {
          sendAction({ type: 'PLAY_CARD', cardId });
        }
      };
    });

    container.querySelectorAll('.wild-pick').forEach(btn => {
      btn.onclick = () => {
        if (!pendingWildCardId) return;
        const cardId = pendingWildCardId;
        pendingWildCardId = null;
        sendAction({ type: 'PLAY_CARD', cardId, chosenColor: btn.dataset.pick });
      };
    });

    const cancelWild = container.querySelector('#uno-wild-cancel');
    if (cancelWild) {
      cancelWild.onclick = () => {
        pendingWildCardId = null;
        const modal = container.querySelector('#uno-wild-modal');
        if (modal) modal.classList.add('hidden');
      };
    }
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  window.GameUIs.uno = {
    render,
    reset() {
      pendingWildCardId = null;
    }
  };
})();
