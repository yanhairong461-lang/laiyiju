(function () {
  window.GameUIs = window.GameUIs || {};

  const COLORS = ['white', 'blue', 'green', 'red', 'black'];
  const ALL_GEMS = ['white', 'blue', 'green', 'red', 'black', 'gold'];
  const GEM_META = {
    white: { name: '钻石', short: '白', cls: 'gem-white' },
    blue: { name: '蓝宝', short: '蓝', cls: 'gem-blue' },
    green: { name: '祖母绿', short: '绿', cls: 'gem-green' },
    red: { name: '红宝', short: '红', cls: 'gem-red' },
    black: { name: '黑玛瑙', short: '黑', cls: 'gem-black' },
    gold: { name: '黄金', short: '金', cls: 'gem-gold' }
  };

  let stagedGems = [];
  let discardSelection = [];
  let lastTurnKey = '';

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function renderCostPills(cost) {
    return COLORS
      .filter(c => (cost[c] || 0) > 0)
      .map(c => `<span class="cost-dot ${GEM_META[c].cls}">${cost[c]}</span>`)
      .join('');
  }

  function renderCard(card, { source, tier, isMyTurn, canReserve }) {
    const bm = GEM_META[card.bonus] || GEM_META.white;
    return `
      <div class="sp-card tier-${card.tier} ${card.affordable ? 'affordable' : ''}">
        <div class="sp-card-top">
          <span class="sp-pts">${card.points > 0 ? card.points : ''}</span>
          <span class="sp-bonus-gem ${bm.cls}" title="${bm.name}永久折扣"></span>
        </div>
        <div class="sp-card-costs">${renderCostPills(card.cost)}</div>
        <div class="sp-card-actions">
          ${isMyTurn && card.affordable
            ? `<button class="sp-btn-buy" data-source="${source}" data-tier="${tier || card.tier}" data-id="${card.id}">购买</button>`
            : ''}
          ${isMyTurn && source === 'board' && canReserve
            ? `<button class="sp-btn-res" data-tier="${tier}" data-id="${card.id}">预订</button>`
            : ''}
        </div>
      </div>
    `;
  }

  function render(container, view, sendAction, roomInfo) {
    const turnKey = `${view.turnToken}_${view.mustDiscard}_${view.lastAction}`;
    if (turnKey !== lastTurnKey) {
      stagedGems = [];
      discardSelection = [];
      lastTurnKey = turnKey;
    }

    const me = view.players.find(p => p.token === view.myToken);
    const isMyTurn = view.turnToken === view.myToken && !view.winnerToken;
    const canReserve = Boolean(me && me.reserved.length < 3 && view.mustDiscard === 0);

    const roomPlayerMap = {};
    if (roomInfo && roomInfo.players) {
      roomInfo.players.forEach(rp => { roomPlayerMap[rp.token] = rp; });
    }

    const drawUI = () => {
      const noblesHtml = view.nobles.map(n => `
        <div class="sp-noble" title="${escapeHtml(n.name)}">
          <div class="sp-noble-pts">👑 ${n.points}</div>
          <div class="sp-noble-req">
            ${COLORS.filter(c => (n.req[c] || 0) > 0).map(c =>
              `<span class="req-pill ${GEM_META[c].cls}">${n.req[c]}</span>`
            ).join('')}
          </div>
        </div>
      `).join('');

      const tiersHtml = [3, 2, 1].map(t => `
        <div class="sp-tier-row">
          <div class="sp-deck-badge tier-badge-${t}">
            <div class="tier-roman">${'I'.repeat(t)}</div>
            <div class="tier-rem">余 ${view.deckCounts[t]}</div>
          </div>
          <div class="sp-cards-row">
            ${view.board[t].map(card => renderCard(card, {
              source: 'board',
              tier: t,
              isMyTurn: isMyTurn && view.mustDiscard === 0,
              canReserve
            })).join('')}
          </div>
        </div>
      `).join('');

      // Count staged per color
      const stagedCount = {};
      stagedGems.forEach(g => { stagedCount[g] = (stagedCount[g] || 0) + 1; });

      const bankHtml = ALL_GEMS.map(g => {
        const meta = GEM_META[g];
        const count = view.bank[g] || 0;
        const picked = stagedCount[g] || 0;
        const disabled = g === 'gold' || !isMyTurn || view.mustDiscard > 0 || count === 0;
        return `
          <button class="sp-bank-chip ${meta.cls} ${picked > 0 ? 'picked' : ''}" data-gem="${g}" ${disabled ? 'disabled' : ''}>
            <span class="chip-name">${meta.short}</span>
            <span class="chip-count">${count}</span>
            ${picked > 0 ? `<span class="chip-picked">+${picked}</span>` : ''}
          </button>
        `;
      }).join('');

      const playersHtml = view.players.map(p => {
        const rp = roomPlayerMap[p.token] || {};
        const active = p.token === view.turnToken && !view.winnerToken;
        const isMe = p.token === view.myToken;
        const statusTag = p.isBot
          ? '<span class="pill pill-bot">AI</span>'
          : (!rp.online ? '<span class="pill pill-off">离线</span>' : '');

        const statsRow = COLORS.map(c => `
          <div class="sp-p-col">
            <span class="sp-mini-bonus ${GEM_META[c].cls}" title="永久折扣">${p.bonuses[c]}</span>
            <span class="sp-mini-gem ${GEM_META[c].cls}" title="持有宝石">${p.gems[c]}</span>
          </div>
        `).join('');

        return `
          <div class="sp-player-card ${active ? 'is-turn' : ''} ${isMe ? 'is-me' : ''}">
            <div class="sp-p-head">
              <div class="sp-p-id">
                <span>${p.avatar}</span>
                <b>${escapeHtml(p.name)}</b>
                ${statusTag}
              </div>
              <div class="sp-p-score">🏆 <b>${p.points}</b><small>/15</small></div>
            </div>
            <div class="sp-p-grid">
              ${statsRow}
              <div class="sp-p-col">
                <span class="sp-mini-gold" title="黄金百搭">★${p.gems.gold}</span>
                <span class="sp-mini-tot" title="宝石总数/上限">${p.gemTotal}/10</span>
              </div>
            </div>
            <div class="sp-p-foot">
              <span>🃏 购卡 ${p.boughtCount}</span>
              <span>📌 预订 ${p.reserved.length}/3</span>
              <span>👑 贵族 ${p.nobles.length}</span>
            </div>
          </div>
        `;
      }).join('');

      const myReservedHtml = (me && me.reserved.length > 0)
        ? `
          <div class="sp-reserved-box">
            <div class="sp-sec-title">📌 我的预订卡 (${me.reserved.length}/3)</div>
            <div class="sp-reserved-list">
              ${me.reserved.map(card => renderCard(card, {
                source: 'reserved',
                tier: card.tier,
                isMyTurn: isMyTurn && view.mustDiscard === 0,
                canReserve: false
              })).join('')}
            </div>
          </div>
        `
        : '';

      // Discard modal if player exceeded 10 gems
      let discardModalHtml = '';
      if (isMyTurn && view.mustDiscard > 0 && me) {
        const selectedCounts = {};
        discardSelection.forEach(g => { selectedCounts[g] = (selectedCounts[g] || 0) + 1; });
        discardModalHtml = `
          <div class="wild-modal">
            <div class="wild-box">
              <h4>⚠️ 宝石超过 10 枚上限</h4>
              <p class="modal-sub">请选择 <b>${view.mustDiscard}</b> 枚宝石弃置（已选 ${discardSelection.length}/${view.mustDiscard}）</p>
              <div class="discard-grid">
                ${ALL_GEMS.filter(g => me.gems[g] > 0).map(g => {
                  const rem = me.gems[g] - (selectedCounts[g] || 0);
                  return `
                    <button class="sp-bank-chip ${GEM_META[g].cls}" data-disc="${g}" ${rem <= 0 ? 'disabled' : ''}>
                      <span class="chip-name">${GEM_META[g].short}</span>
                      <span class="chip-count">${rem}</span>
                      ${selectedCounts[g] ? `<span class="chip-picked">-${selectedCounts[g]}</span>` : ''}
                    </button>
                  `;
                }).join('')}
              </div>
              <div class="discard-actions">
                <button class="btn-ghost-sm" id="sp-disc-clear">重选</button>
                <button class="btn-primary-sm" id="sp-disc-confirm" ${discardSelection.length !== view.mustDiscard ? 'disabled' : ''}>确认弃置</button>
              </div>
            </div>
          </div>
        `;
      }

      const stageValid = stagedGems.length > 0 && (
        (stagedGems.length === 2 && stagedGems[0] === stagedGems[1]) ||
        (new Set(stagedGems).size === stagedGems.length)
      );

      container.innerHTML = `
        <div class="sp-layout">
          <div class="sp-main">
            <div class="sp-top-strip">
              <div class="sp-banner ${isMyTurn ? 'my-turn-banner' : ''}">
                ${view.finalRound ? '<span class="final-tag">⚡ 最后一轮</span>' : ''}
                ${isMyTurn ? '✨ 轮到你行动！' : ''} ${escapeHtml(view.lastAction)}
              </div>
              <div class="sp-nobles-bar">
                <span class="nobles-label">贵族</span>
                ${noblesHtml || '<span class="muted">暂无</span>'}
              </div>
            </div>

            <div class="sp-board-tiers">${tiersHtml}</div>

            <div class="sp-bank-dock">
              <div class="sp-bank-chips">${bankHtml}</div>
              <div class="sp-bank-controls">
                <div class="sp-stage-preview">
                  ${stagedGems.length > 0
                    ? `已选：${stagedGems.map(g => GEM_META[g].name).join(' + ')}`
                    : (isMyTurn ? '点击宝石选 3 个不同色，或双击 ≥4 的同色拿 2 个' : '等待其他玩家行动...')}
                </div>
                <div class="sp-stage-btns">
                  ${stagedGems.length > 0 ? '<button class="btn-ghost-sm" id="sp-clear-gems">清空</button>' : ''}
                  <button class="btn-primary-sm" id="sp-take-gems" ${(!isMyTurn || !stageValid) ? 'disabled' : ''}>拿取宝石</button>
                </div>
              </div>
            </div>
          </div>

          <div class="sp-sidebar">
            <div class="sp-sec-title">👥 玩家商会（上排=永久折扣 / 下排=持有宝石）</div>
            <div class="sp-players-list">${playersHtml}</div>
            ${myReservedHtml}
          </div>

          ${discardModalHtml}
        </div>
      `;

      // Bind bank gem click
      container.querySelectorAll('.sp-bank-dock .sp-bank-chip').forEach(btn => {
        btn.onclick = () => {
          const g = btn.dataset.gem;
          if (!COLORS.includes(g)) return;
          const cnt = stagedGems.filter(x => x === g).length;

          // If already 2 same selected, reset to new click
          if (stagedGems.length === 2 && stagedGems[0] === stagedGems[1]) {
            if (stagedGems[0] === g) {
              stagedGems = [];
            } else {
              stagedGems = [g];
            }
          } else if (cnt === 1) {
            // Clicked same gem a second time: if only 1 gem staged & bank >= 4 -> double take! Else toggle off
            if (stagedGems.length === 1 && view.bank[g] >= 4) {
              stagedGems.push(g);
            } else {
              stagedGems = stagedGems.filter(x => x !== g);
            }
          } else if (stagedGems.length < 3) {
            stagedGems.push(g);
          }
          drawUI();
        };
      });

      const clearBtn = container.querySelector('#sp-clear-gems');
      if (clearBtn) clearBtn.onclick = () => { stagedGems = []; drawUI(); };

      const takeBtn = container.querySelector('#sp-take-gems');
      if (takeBtn) {
        takeBtn.onclick = () => {
          if (stagedGems.length === 0) return;
          const payload = stagedGems.slice();
          stagedGems = [];
          sendAction({ type: 'TAKE_GEMS', gems: payload });
        };
      }

      container.querySelectorAll('.sp-btn-buy').forEach(btn => {
        btn.onclick = () => sendAction({
          type: 'BUY_CARD',
          source: btn.dataset.source,
          tier: Number(btn.dataset.tier),
          cardId: btn.dataset.id
        });
      });

      container.querySelectorAll('.sp-btn-res').forEach(btn => {
        btn.onclick = () => sendAction({
          type: 'RESERVE_CARD',
          tier: Number(btn.dataset.tier),
          cardId: btn.dataset.id
        });
      });

      // Discard modal handlers
      container.querySelectorAll('[data-disc]').forEach(btn => {
        btn.onclick = () => {
          if (discardSelection.length < view.mustDiscard) {
            discardSelection.push(btn.dataset.disc);
            drawUI();
          }
        };
      });

      const discClear = container.querySelector('#sp-disc-clear');
      if (discClear) discClear.onclick = () => { discardSelection = []; drawUI(); };

      const discConfirm = container.querySelector('#sp-disc-confirm');
      if (discConfirm) {
        discConfirm.onclick = () => {
          const payload = discardSelection.slice();
          discardSelection = [];
          sendAction({ type: 'DISCARD_GEMS', gems: payload });
        };
      }
    };

    drawUI();
  }

  window.GameUIs.splendor = {
    render,
    reset() {
      stagedGems = [];
      discardSelection = [];
      lastTurnKey = '';
    }
  };
})();
