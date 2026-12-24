(function () {
  window.GameUIs = window.GameUIs || {};

  const PIP_COORDS = {
    1: [[50, 50]],
    2: [[28, 28], [72, 72]],
    3: [[28, 28], [50, 50], [72, 72]],
    4: [[28, 28], [72, 28], [28, 72], [72, 72]],
    5: [[28, 28], [72, 28], [50, 50], [28, 72], [72, 72]],
    6: [[28, 25], [72, 25], [28, 50], [72, 50], [28, 75], [72, 75]]
  };

  let cupCovered = false;
  let selectedQty = 2;
  let selectedFace = 2;
  let lastBidSyncKey = '';
  let lastRoundSeen = 0;

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function renderDieSVG(face, { size = 46, highlight = false, wildHit = false, mini = false } = {}) {
    const coords = PIP_COORDS[face] || PIP_COORDS[1];
    const isOne = face === 1;
    const pipR = mini ? 9.5 : 8.5;
    const pips = coords.map(([cx, cy]) => {
      const fill = isOne ? '#e11d48' : (highlight ? '#0b0d13' : '#181c26');
      return `<circle cx="${cx}" cy="${cy}" r="${isOne ? pipR + 2 : pipR}" fill="${fill}"/>`;
    }).join('');

    const cls = [
      'ld-die',
      mini ? 'ld-die-mini' : '',
      highlight ? 'ld-die-hit' : '',
      wildHit ? 'ld-die-wild' : ''
    ].filter(Boolean).join(' ');

    return `
      <span class="${cls}" style="width:${size}px;height:${size}px">
        <svg viewBox="0 0 100 100" width="${size}" height="${size}">
          <rect x="4" y="4" width="92" height="92" rx="20" fill="${highlight ? '#f3d28e' : '#f8f5ef'}" stroke="${highlight ? '#e5c07b' : 'rgba(255,255,255,0.65)'}" stroke-width="5"/>
          ${pips}
        </svg>
      </span>
    `;
  }

  function isBidLegal(prevBid, qty, face, totalDice) {
    if (qty < 1 || qty > totalDice || face < 1 || face > 6) return false;
    if (!prevBid) return true;
    if (qty > prevBid.qty) return true;
    if (qty === prevBid.qty && face > prevBid.face) return true;
    return false;
  }

  function getMinValidBid(prevBid, totalDice, aliveCount) {
    if (!prevBid) {
      return { qty: Math.min(totalDice, Math.max(2, aliveCount)), face: 2 };
    }
    if (prevBid.face < 6) {
      return { qty: prevBid.qty, face: prevBid.face + 1 };
    }
    return { qty: Math.min(totalDice, prevBid.qty + 1), face: 2 };
  }

  function render(container, view, sendAction, roomInfo) {
    const me = view.players.find(p => p.token === view.myToken);
    const myIdx = view.players.findIndex(p => p.token === view.myToken);
    const isMyTurn = view.turnToken === view.myToken && view.phase === 'bidding' && !view.winnerToken;
    const aliveCount = view.players.filter(p => !p.eliminated).length;

    const syncKey = `${view.roundNum}_${view.currentBid ? view.currentBid.qty + '_' + view.currentBid.face : 'none'}`;
    if (syncKey !== lastBidSyncKey) {
      const def = getMinValidBid(view.currentBid, view.totalDice, aliveCount);
      selectedQty = def.qty;
      selectedFace = def.face;
      lastBidSyncKey = syncKey;
    }

    const triggerInitialShake = view.roundNum !== lastRoundSeen;
    if (triggerInitialShake) {
      lastRoundSeen = view.roundNum;
      cupCovered = false;
    }

    const opponents = [];
    for (let i = 1; i < view.players.length; i++) {
      const p = view.players[(myIdx + i) % view.players.length];
      if (p) opponents.push(p);
    }

    const roomPlayerMap = {};
    if (roomInfo && roomInfo.players) {
      roomInfo.players.forEach(rp => { roomPlayerMap[rp.token] = rp; });
    }

    const rev = view.revealInfo;
    const isMatchedDie = (d) => {
      if (!rev) return false;
      const target = rev.bid.face;
      return d === target || (rev.onesWild && target !== 1 && d === 1);
    };

    const drawUI = () => {
      const opponentsHtml = opponents.map(op => {
        const rp = roomPlayerMap[op.token] || {};
        const isTurn = op.token === view.turnToken && view.phase === 'bidding';
        const isLoser = rev && rev.loserToken === op.token;
        const statusBadge = op.eliminated
          ? '<span class="pill pill-off">已淘汰</span>'
          : (op.isBot ? '<span class="pill pill-bot">AI</span>' : (!rp.online ? '<span class="pill pill-off">离线</span>' : ''));

        let diceDisplay = '';
        if (op.eliminated && !(rev && rev.loserToken === op.token && op.dice && op.dice.length)) {
          diceDisplay = '<div class="ld-elim-text">骰子已耗尽</div>';
        } else if (Array.isArray(op.dice) && op.dice.length > 0) {
          diceDisplay = `<div class="ld-op-dice-revealed">${op.dice.map(d =>
            renderDieSVG(d, { size: 30, mini: true, highlight: isMatchedDie(d), wildHit: rev && rev.onesWild && rev.bid.face !== 1 && d === 1 })
          ).join('')}</div>`;
        } else {
          const dots = Array.from({ length: op.diceCount }).map(() => '<span class="ld-cup-dot"></span>').join('');
          diceDisplay = `<div class="ld-op-cup"><span class="cup-emoji">🥃</span><div class="ld-cup-dots">${dots}</div></div>`;
        }

        return `
          <div class="ld-op-card ${isTurn ? 'is-turn' : ''} ${op.eliminated ? 'is-elim' : ''} ${isLoser ? 'is-loser' : ''}">
            <div class="ld-op-head">
              <span class="op-avatar">${op.avatar}</span>
              <div class="op-meta">
                <div class="op-name">${escapeHtml(op.name)} ${statusBadge}</div>
                <div class="op-count">剩余 <b>${op.diceCount}</b> 颗骰子</div>
              </div>
            </div>
            ${diceDisplay}
          </div>
        `;
      }).join('');

      // Center Arena
      let centerBodyHtml = '';
      if (view.phase === 'reveal' && rev) {
        centerBodyHtml = `
          <div class="ld-reveal-panel">
            <div class="ld-reveal-badge ${rev.bidSucceeded ? 'badge-gold' : 'badge-red'}">
              ${rev.bidSucceeded ? '🛡️ 叫点成立 · 质疑失败' : '🎯 吹牛抓包 · 质疑成功'}
            </div>
            <div class="ld-reveal-numbers">
              <div class="rev-col">
                <span class="rev-label">${escapeHtml(rev.bidderName)} 叫点</span>
                <div class="rev-val">${rev.bid.qty} × ${renderDieSVG(rev.bid.face, { size: 34, mini: true, highlight: true })}</div>
              </div>
              <div class="rev-vs">VS</div>
              <div class="rev-col">
                <span class="rev-label">全场实际共</span>
                <div class="rev-val rev-actual">${rev.actualCount} 颗</div>
              </div>
            </div>
            <div class="ld-reveal-desc">
              <b>${escapeHtml(rev.loserName)}</b> 扣除 1 颗骰子（剩余 ${rev.loserRemaining} 颗${rev.loserEliminated ? ' · 已淘汰' : ''}）
            </div>
            <button class="btn-gold ld-next-round-btn" id="ld-next-round-btn">🎲 摇骰开始第 ${view.roundNum + 1} 轮</button>
          </div>
        `;
      } else {
        const bid = view.currentBid;
        centerBodyHtml = `
          <div class="ld-bid-showcase">
            <div class="ld-meta-pills">
              <span class="ld-pill">第 ${view.roundNum} 轮</span>
              <span class="ld-pill">全场共 <b>${view.totalDice}</b> 颗骰</span>
              <span class="ld-pill ${view.onesWild ? 'ld-pill-wild' : 'ld-pill-pure'}">
                ${view.onesWild ? '✨ 1点百搭中' : '🔒 已破斋 (1点不百搭)'}
              </span>
            </div>

            ${bid ? `
              <div class="ld-current-bid">
                <div class="ld-bid-qty">${bid.qty} <small>个</small></div>
                ${renderDieSVG(bid.face, { size: 58, highlight: true })}
              </div>
              <div class="ld-bidder-line">当前最高叫点 · <b>${escapeHtml(bid.bidderName)}</b></div>
            ` : `
              <div class="ld-current-bid ld-bid-empty">
                <div class="ld-empty-cup">🎲</div>
                <div>等待首位玩家开叫</div>
              </div>
            `}
          </div>
        `;
      }

      // My dice dock
      const myDice = (me && Array.isArray(me.dice)) ? me.dice : [];
      const showMyDice = !cupCovered || view.phase !== 'bidding';
      const myDiceHtml = me && me.eliminated
        ? '<div class="ld-elim-banner">你已淘汰，正在观战本局剩余对决...</div>'
        : `
          <div class="ld-my-cup-area ${triggerInitialShake ? 'cup-shake-anim' : ''}" id="ld-cup-box">
            <div class="ld-cup-header">
              <div class="my-status">
                ${me ? me.avatar : '🎲'} <b>${escapeHtml(me ? me.name : '我')}</b> · 我的骰盅 (${me ? me.diceCount : 0} 颗)
              </div>
              <div class="ld-cup-tools">
                <button class="btn-glass-xs" id="ld-shake-btn">🫨 摇一摇</button>
                ${view.phase === 'bidding' ? `<button class="btn-glass-xs" id="ld-peek-btn">${cupCovered ? '👀 掀开偷看' : '🙈 盖上骰盅'}</button>` : ''}
              </div>
            </div>

            <div class="ld-my-dice-tray ${showMyDice ? '' : 'is-covered'}">
              ${showMyDice
                ? myDice.map(d => renderDieSVG(d, {
                    size: 50,
                    highlight: view.phase !== 'bidding' ? isMatchedDie(d) : (view.currentBid && (d === view.currentBid.face || (view.onesWild && view.currentBid.face !== 1 && d === 1)))
                  })).join('')
                : '<div class="ld-covered-mask">🥃 骰盅已盖住（点击「掀开偷看」查看点数）</div>'
              }
            </div>
          </div>
        `;

      // Bidding controls
      const legal = isBidLegal(view.currentBid, selectedQty, selectedFace, view.totalDice);
      const willBreakWild = view.onesWild && selectedFace === 1;
      const controlsHtml = (isMyTurn && me && !me.eliminated)
        ? `
          <div class="ld-controls-panel">
            <div class="ld-picker-row">
              <div class="ld-qty-stepper">
                <button class="ld-step-btn" id="ld-qty-minus" ${selectedQty <= 1 ? 'disabled' : ''}>−</button>
                <div class="ld-qty-val"><b>${selectedQty}</b><span>个</span></div>
                <button class="ld-step-btn" id="ld-qty-plus" ${selectedQty >= view.totalDice ? 'disabled' : ''}>+</button>
              </div>
              <div class="ld-face-grid">
                ${[1, 2, 3, 4, 5, 6].map(f => {
                  const okForFace = isBidLegal(view.currentBid, selectedQty, f, view.totalDice);
                  return `
                    <button class="ld-face-btn ${selectedFace === f ? 'selected' : ''} ${!okForFace ? 'invalid-hint' : ''}" data-face="${f}">
                      ${renderDieSVG(f, { size: 32, mini: true, highlight: selectedFace === f })}
                    </button>
                  `;
                }).join('')}
              </div>
            </div>
            ${willBreakWild ? '<div class="ld-wild-warn">⚠️ 注意：叫 1 点将立即破斋，本轮 1 点不再百搭</div>' : ''}
            <div class="ld-action-row">
              <button class="btn-gold ld-bid-submit" id="ld-bid-submit" ${legal ? '' : 'disabled'}>
                📢 叫 ${selectedQty} 个 ${selectedFace} 点
              </button>
              <button class="btn-crimson ld-challenge-btn" id="ld-challenge-btn" ${view.currentBid ? '' : 'disabled'}>
                💥 开盅抓吹牛!
              </button>
            </div>
          </div>
        `
        : '';

      container.innerHTML = `
        <div class="ld-table">
          <div class="ld-opponents-row">${opponentsHtml}</div>

          <div class="ld-center-zone">
            ${centerBodyHtml}
            <div class="ld-banner ${isMyTurn ? 'my-turn-banner' : ''}">
              ${isMyTurn ? '✨ 轮到你叫点或开盅！' : ''} ${escapeHtml(view.lastAction)}
            </div>
          </div>

          <div class="ld-bottom-dock ${isMyTurn ? 'is-turn' : ''}">
            ${myDiceHtml}
            ${controlsHtml}
          </div>
        </div>
      `;

      // Bind interactive handlers
      const nextBtn = container.querySelector('#ld-next-round-btn');
      if (nextBtn) {
        nextBtn.onclick = () => sendAction({ type: 'NEXT_ROUND' });
      }

      const peekBtn = container.querySelector('#ld-peek-btn');
      if (peekBtn) {
        peekBtn.onclick = () => {
          cupCovered = !cupCovered;
          window.Sound.play('click');
          drawUI();
        };
      }

      const shakeBtn = container.querySelector('#ld-shake-btn');
      if (shakeBtn) {
        shakeBtn.onclick = () => {
          window.Sound.play('shake');
          const box = container.querySelector('#ld-cup-box');
          if (box) {
            box.classList.remove('cup-shake-anim');
            void box.offsetWidth;
            box.classList.add('cup-shake-anim');
          }
        };
      }

      const minusBtn = container.querySelector('#ld-qty-minus');
      if (minusBtn) {
        minusBtn.onclick = () => {
          if (selectedQty > 1) {
            selectedQty -= 1;
            drawUI();
          }
        };
      }

      const plusBtn = container.querySelector('#ld-qty-plus');
      if (plusBtn) {
        plusBtn.onclick = () => {
          if (selectedQty < view.totalDice) {
            selectedQty += 1;
            drawUI();
          }
        };
      }

      container.querySelectorAll('.ld-face-btn').forEach(btn => {
        btn.onclick = () => {
          const f = Number(btn.dataset.face);
          selectedFace = f;
          // Auto-bump quantity by 1 if current qty+face is below prevBid
          if (view.currentBid && !isBidLegal(view.currentBid, selectedQty, f, view.totalDice)) {
            if (view.currentBid.qty + 1 <= view.totalDice) {
              selectedQty = view.currentBid.qty + 1;
            }
          }
          drawUI();
        };
      });

      const bidSubmit = container.querySelector('#ld-bid-submit');
      if (bidSubmit) {
        bidSubmit.onclick = () => {
          if (!isBidLegal(view.currentBid, selectedQty, selectedFace, view.totalDice)) return;
          sendAction({ type: 'BID', qty: selectedQty, face: selectedFace });
        };
      }

      const chalBtn = container.querySelector('#ld-challenge-btn');
      if (chalBtn) {
        chalBtn.onclick = () => sendAction({ type: 'CHALLENGE' });
      }
    };

    drawUI();
  }

  window.GameUIs.liarsdice = {
    render,
    reset() {
      cupCovered = false;
      selectedQty = 2;
      selectedFace = 2;
      lastBidSyncKey = '';
      lastRoundSeen = 0;
    }
  };
})();
