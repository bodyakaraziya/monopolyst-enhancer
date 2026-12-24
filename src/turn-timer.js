(function () {
    'use strict';

    const M = window.MonoMod;
    const POS_STORAGE_KEY = 'mono_turn_timer_pos_v1';
    const EDGE_MARGIN = 8;

    // Локальні 60s після прибуття фішки, якщо сервер після roll лишає turn.paused: true
    // (ставити false, якщо потрібно тримати суто серверний стан)
    const ENABLE_LOCAL_DECISION_TIMER = true;
    const ROLL_LAND_DELAY_MS = 4200;       // за логами анімація ходу ~3.2–3.9 с
    const ROLL_CONFIRM_MS = 2500;          // страховка, якщо після кліку не прийшов WS roll
    const TRADE_FALLBACK_MS = 30500;
    const TURN_NULL_GRACE_MS = 500;
    const AUCTION_END_GRACE_MS = 800;

    const TRADE_END_RE = /^trade_(complet|reject|declin|cancel|expir|timeout|fail|clos)/i;
    const MATCH_END_RE = /^(game_over|game_end|match_end|match_over|game_finished|winner)$/i;

    let hudEl = null;
    let topRowEl = null;
    let nickEl = null;
    let meBadgeEl = null;
    let secEl = null;
    let statusEl = null;
    let barEl = null;
    let barFillEl = null;
    let creditRowEl = null;
    let creditLeftEl = null;
    let creditValEl = null;

    let tickInterval = null;
    let panelObserver = null;
    let observedPanel = null;
    let dragSession = null;
    let lastCreditKey = '';
    let lastStatusKey = '';
    let rollClickBound = false;

    const pauseReasons = new Set(); // 'roll' | 'server_pause' | 'auction' | 'trade'
    let rollConfirmTimer = null;
    let rollLandTimer = null;
    let tradeFallbackTimer = null;
    let turnNullGraceUntil = 0;
    let auctionEndGraceUntil = 0;
    let hasServerTimerState = false;
    let localDecisionActive = false;

    const tradeState = {
        recipient: '',
        deadlineMs: null
    };

    const timerState = {
        activeNick: null,
        isMe: false,
        color: M.FALLBACK_COLOR,
        lastDomSeconds: null,
        lastTurnSeq: null,
        deadlineMs: null,
        frozenMs: null,
        totalSeconds: 60,
        maxSeconds: 60,
        visible: false
    };

    function getRemainingMs(obj, serverNow) {
        if (!obj || typeof obj !== 'object') return null;
        if (typeof obj.remainingMs === 'number' && Number.isFinite(obj.remainingMs)) {
            return Math.max(0, obj.remainingMs);
        }
        if (
            typeof obj.deadlineMs === 'number' && Number.isFinite(obj.deadlineMs) &&
            typeof serverNow === 'number' && Number.isFinite(serverNow)
        ) {
            return Math.max(0, obj.deadlineMs - serverNow);
        }
        return null;
    }

    function clearRollConfirmTimer() {
        if (rollConfirmTimer) {
            clearTimeout(rollConfirmTimer);
            rollConfirmTimer = null;
        }
    }

    function clearRollLandTimer() {
        if (rollLandTimer) {
            clearTimeout(rollLandTimer);
            rollLandTimer = null;
        }
    }

    function clearTradeFallbackTimer() {
        if (tradeFallbackTimer) {
            clearTimeout(tradeFallbackTimer);
            tradeFallbackTimer = null;
        }
    }

    function findPlayerCard(nick) {
        if (!nick) return null;
        const panel = document.getElementById('playersPanel');
        if (!panel) return null;
        const cards = panel.querySelectorAll('.pc-card[data-nick]');
        for (const card of cards) {
            if ((card.getAttribute('data-nick') || '').trim() === nick) {
                return card;
            }
        }
        return null;
    }

    function resolvePlayerMeta(nick) {
        const card = findPlayerCard(nick);
        const isMe = card
            ? card.classList.contains('is-me')
            : Boolean(nick && M.state?.myNick && nick === M.state.myNick);
        const rawColor = card?.style.getPropertyValue('--pc-color') ||
                         card?.querySelector('.pc-token-dot')?.style.backgroundColor ||
                         M.state?.playerColors?.[nick] ||
                         M.FALLBACK_COLOR;
        const color = M.normalizeColor(rawColor) || M.FALLBACK_COLOR;
        return { isMe, color };
    }

    function applyPlayerMeta(nick) {
        if (!nick) return;
        const meta = resolvePlayerMeta(nick);
        timerState.isMe = meta.isMe;
        timerState.color = meta.color;
    }

    function captureFrozenMs() {
        if (timerState.deadlineMs !== null) {
            timerState.frozenMs = Math.max(0, timerState.deadlineMs - Date.now());
        } else if (timerState.frozenMs === null && timerState.lastDomSeconds !== null) {
            timerState.frozenMs = timerState.lastDomSeconds * 1000;
        }
        timerState.deadlineMs = null;
    }

    function scheduleRollLandTimer(expectedSeq) {
        if (!ENABLE_LOCAL_DECISION_TIMER) return;
        clearRollLandTimer();

        rollLandTimer = setTimeout(() => {
            rollLandTimer = null;
            if (expectedSeq !== null && timerState.lastTurnSeq !== expectedSeq) return;
            if (pauseReasons.has('auction') || pauseReasons.has('trade')) return;

            pauseReasons.delete('roll');
            pauseReasons.delete('server_pause');

            if (pauseReasons.size === 0 && timerState.visible) {
                localDecisionActive = true;
                const sec = timerState.totalSeconds || 60;
                timerState.maxSeconds = sec;
                timerState.frozenMs = null;
                timerState.deadlineMs = Date.now() + sec * 1000;
                renderHud();
            }
        }, ROLL_LAND_DELAY_MS);
    }

    function addPause(reason, opts) {
        const wasPaused = pauseReasons.size > 0;
        pauseReasons.add(reason);

        if (!wasPaused) {
            captureFrozenMs();
        }

        if (reason === 'roll') {
            clearRollConfirmTimer();
            if (opts?.optimistic) {
                rollConfirmTimer = setTimeout(() => {
                    rollConfirmTimer = null;
                    if (pauseReasons.has('roll')) {
                        removePause('roll');
                        syncTimerFromDOM();
                    }
                }, ROLL_CONFIRM_MS);
            }
        } else if (reason === 'trade') {
            // Не розморожуємо кидок посеред трейду
            clearRollLandTimer();
            clearTradeFallbackTimer();
            const ms = typeof opts?.tradeMs === 'number' && opts.tradeMs > 0
                ? opts.tradeMs + 500
                : TRADE_FALLBACK_MS;
            tradeFallbackTimer = setTimeout(() => {
                tradeFallbackTimer = null;
                if (pauseReasons.has('trade')) {
                    tradeState.recipient = '';
                    tradeState.deadlineMs = null;
                    removePause('trade');
                    syncTimerFromDOM();
                }
            }, ms);
        } else if (reason === 'auction') {
            clearRollConfirmTimer();
            clearRollLandTimer();
            auctionEndGraceUntil = 0;
        }
    }

    function removePause(reason) {
        if (reason === 'roll') {
            clearRollConfirmTimer();
        } else if (reason === 'trade') {
            clearTradeFallbackTimer();
        }

        if (!pauseReasons.delete(reason)) return;

        if (pauseReasons.size === 0 && !localDecisionActive) {
            const resumeMs = timerState.frozenMs !== null
                ? timerState.frozenMs
                : (timerState.lastDomSeconds !== null ? timerState.lastDomSeconds * 1000 : null);
            if (resumeMs !== null) {
                timerState.deadlineMs = Date.now() + resumeMs;
            }
            timerState.frozenMs = null;
        }
    }

    function clearAllPauses() {
        clearRollConfirmTimer();
        clearRollLandTimer();
        clearTradeFallbackTimer();
        pauseReasons.clear();
        tradeState.recipient = '';
        tradeState.deadlineMs = null;
        turnNullGraceUntil = 0;
        auctionEndGraceUntil = 0;
        localDecisionActive = false;
        timerState.frozenMs = null;
    }

    function loadSavedPos() {
        try {
            const raw = localStorage.getItem(POS_STORAGE_KEY);
            if (!raw) return null;
            const parsed = JSON.parse(raw);
            if (typeof parsed?.x === 'number' && typeof parsed?.y === 'number') {
                return { x: parsed.x, y: parsed.y };
            }
        } catch (e) {}
        return null;
    }

    function savePos(x, y) {
        try {
            localStorage.setItem(POS_STORAGE_KEY, JSON.stringify({ x: Math.round(x), y: Math.round(y) }));
        } catch (e) {}
    }

    function clearSavedPos() {
        try {
            localStorage.removeItem(POS_STORAGE_KEY);
        } catch (e) {}
    }

    function clampToViewport(x, y) {
        if (!hudEl) return { x, y };
        const rect = hudEl.getBoundingClientRect();
        const w = rect.width || hudEl.offsetWidth || 215;
        const h = rect.height || hudEl.offsetHeight || 60;
        const maxX = Math.max(EDGE_MARGIN, window.innerWidth - w - EDGE_MARGIN);
        const maxY = Math.max(EDGE_MARGIN, window.innerHeight - h - EDGE_MARGIN);
        return {
            x: Math.min(Math.max(EDGE_MARGIN, x), maxX),
            y: Math.min(Math.max(EDGE_MARGIN, y), maxY)
        };
    }

    function applyPos(x, y) {
        if (!hudEl) return;
        const clamped = clampToViewport(x, y);
        hudEl.classList.add('is-custom-pos');
        hudEl.style.setProperty('left', clamped.x + 'px', 'important');
        hudEl.style.setProperty('top', clamped.y + 'px', 'important');
        return clamped;
    }

    function resetPosToDefault() {
        clearSavedPos();
        if (!hudEl) return;
        hudEl.classList.remove('is-custom-pos');
        hudEl.style.removeProperty('left');
        hudEl.style.removeProperty('top');
    }

    function bindDragEvents() {
        if (!hudEl || hudEl.dataset.dragBound === '1') return;
        hudEl.dataset.dragBound = '1';

        hudEl.addEventListener('pointerdown', (e) => {
            if (e.button !== 0) return;
            if (e.altKey) {
                resetPosToDefault();
                return;
            }

            const rect = hudEl.getBoundingClientRect();
            dragSession = {
                pointerId: e.pointerId,
                startX: e.clientX,
                startY: e.clientY,
                offsetX: e.clientX - rect.left,
                offsetY: e.clientY - rect.top,
                moved: false
            };

            hudEl.setPointerCapture(e.pointerId);
            hudEl.classList.add('is-custom-pos', 'is-dragging');
            hudEl.style.setProperty('left', rect.left + 'px', 'important');
            hudEl.style.setProperty('top', rect.top + 'px', 'important');
        });

        hudEl.addEventListener('pointermove', (e) => {
            if (!dragSession || e.pointerId !== dragSession.pointerId) return;
            if (Math.hypot(e.clientX - dragSession.startX, e.clientY - dragSession.startY) > 3) {
                dragSession.moved = true;
            }
            applyPos(e.clientX - dragSession.offsetX, e.clientY - dragSession.offsetY);
        });

        const finishDrag = (e) => {
            if (!dragSession || e.pointerId !== dragSession.pointerId) return;
            if (hudEl.hasPointerCapture(e.pointerId)) {
                hudEl.releasePointerCapture(e.pointerId);
            }
            hudEl.classList.remove('is-dragging');

            if (dragSession.moved) {
                const rect = hudEl.getBoundingClientRect();
                const clamped = applyPos(rect.left, rect.top);
                savePos(clamped.x, clamped.y);
            }
            dragSession = null;
        };

        hudEl.addEventListener('pointerup', finishDrag);
        hudEl.addEventListener('pointercancel', finishDrag);

        hudEl.addEventListener('dblclick', () => {
            resetPosToDefault();
        });
    }

    function bindRollClick() {
        if (rollClickBound) return;
        rollClickBound = true;

        // Capture-фаза: встигаємо до того, як rollDice() зробить кнопку disabled
        document.addEventListener('click', (e) => {
            const btn = e.target?.closest?.('#rollBtn');
            if (!btn || btn.disabled) return;
            if (!timerState.visible || !timerState.activeNick) return;
            localDecisionActive = false;
            addPause('roll', { optimistic: true });
            renderHud();
        }, true);
    }

    function ensureHud() {
        if (hudEl && document.body?.contains(hudEl)) return true;
        if (!document.body) return false;

        hudEl = document.createElement('div');
        hudEl.id = 'monoTurnTimer';
        hudEl.className = 'is-hidden';
        hudEl.title = 'Перетягни для зміни позиції · Подвійний клік — скинути';

        hudEl.innerHTML = `
            <div class="mono-tt-top">
                <div class="mono-tt-who">
                    <span class="mono-tt-dot"></span>
                    <span class="mono-tt-nick"></span>
                    <span class="mono-tt-me" hidden>ТВІЙ ХІД</span>
                </div>
                <span class="mono-tt-sec">0</span>
            </div>
            <div class="mono-tt-status" hidden></div>
            <div class="mono-tt-bar">
                <div class="mono-tt-bar-fill"></div>
            </div>
            <div class="mono-tt-credit" hidden>
                <span class="mono-tt-credit-left"></span>
                <span class="mono-tt-credit-val"></span>
            </div>
        `;

        topRowEl = hudEl.querySelector('.mono-tt-top');
        nickEl = hudEl.querySelector('.mono-tt-nick');
        meBadgeEl = hudEl.querySelector('.mono-tt-me');
        secEl = hudEl.querySelector('.mono-tt-sec');
        statusEl = hudEl.querySelector('.mono-tt-status');
        barEl = hudEl.querySelector('.mono-tt-bar');
        barFillEl = hudEl.querySelector('.mono-tt-bar-fill');
        creditRowEl = hudEl.querySelector('.mono-tt-credit');
        creditLeftEl = hudEl.querySelector('.mono-tt-credit-left');
        creditValEl = hudEl.querySelector('.mono-tt-credit-val');

        document.body.appendChild(hudEl);
        bindDragEvents();

        const saved = loadSavedPos();
        if (saved) {
            applyPos(saved.x, saved.y);
        }
        return true;
    }

    function parseTimerText(text) {
        if (!text || typeof text !== 'string') return null;
        const clean = text.trim();
        if (!clean) return null;

        const mmss = clean.match(/^(\d{1,2}):(\d{2})$/);
        if (mmss) return Number(mmss[1]) * 60 + Number(mmss[2]);

        const sec = clean.match(/(\d{1,3})/);
        return sec ? Number(sec[1]) : null;
    }

    function readActiveTimerFromDOM() {
        const panel = document.getElementById('playersPanel');
        if (!panel) return null;

        let timerEl = panel.querySelector('.pc-card.is-turn .pc-turn-timer:not([hidden])');
        if (!timerEl && !pauseReasons.has('trade') && !pauseReasons.has('auction')) {
            timerEl = panel.querySelector('.pc-turn-timer:not([hidden])');
        }
        if (!timerEl) return null;

        const seconds = parseTimerText(timerEl.textContent);
        if (seconds === null) return null;

        const card = timerEl.closest('.pc-card');
        const nick = (timerEl.getAttribute('data-nick') || card?.getAttribute('data-nick') || '').trim();
        const meta = resolvePlayerMeta(nick);

        return { nick, isMe: meta.isMe, color: meta.color, seconds };
    }

    function readTradeResponderFromDOM() {
        const panel = document.getElementById('playersPanel');
        if (!panel) return null;
        const el = panel.querySelector('.pc-card:not(.is-turn) .pc-turn-timer:not([hidden])');
        if (!el) return null;
        const seconds = parseTimerText(el.textContent);
        if (seconds === null) return null;
        const nick = (el.getAttribute('data-nick') || el.closest('.pc-card')?.getAttribute('data-nick') || '').trim();
        return { nick, seconds };
    }

    function getPauseStatusText() {
        if (pauseReasons.has('auction')) {
            return '⏸ ПАУЗА · АУКЦІОН';
        }
        if (pauseReasons.has('trade')) {
            if (tradeState.deadlineMs !== null) {
                const sec = Math.max(0, Math.ceil((tradeState.deadlineMs - Date.now()) / 1000));
                return `⏸ ТРЕЙД · ${tradeState.recipient || 'Відповідь'} · ${sec}s`;
            }
            const resp = readTradeResponderFromDOM();
            if (resp) {
                return `⏸ ТРЕЙД · ${resp.nick || 'Відповідь'} · ${resp.seconds}s`;
            }
            return '⏸ ПАУЗА · ТРЕЙД';
        }
        return '';
    }

    function applyCreditSection(snapshot) {
        if (!creditRowEl) return false;
        const credit = snapshot || M.getCreditSnapshot?.() || { visible: false };

        if (!credit.visible) {
            if (lastCreditKey !== 'hidden') {
                lastCreditKey = 'hidden';
                creditRowEl.hidden = true;
                creditRowEl.classList.remove('is-credit-warn', 'is-credit-danger');
                hudEl?.style.removeProperty('--credit-accent');
            }
            return false;
        }

        const key = credit.label + '|' + credit.valText + '|' + credit.level + '|' + credit.tooltip;
        if (key !== lastCreditKey) {
            lastCreditKey = key;
            creditRowEl.hidden = false;
            creditRowEl.title = credit.tooltip;
            creditRowEl.classList.toggle('is-credit-warn', credit.level === 'warn');
            creditRowEl.classList.toggle('is-credit-danger', credit.level === 'danger');

            creditLeftEl.textContent = '🏦 ' + credit.label;
            creditValEl.textContent = credit.valText;

            const accent = credit.level === 'danger' ? '#ef4444' :
                           credit.level === 'warn' ? '#f59e0b' : '#38bdf8';
            hudEl?.style.setProperty('--credit-accent', accent);
        }
        return true;
    }

    function renderHud(creditSnapshot) {
        if (!ensureHud()) return;

        const isPaused = pauseReasons.size > 0;
        const showPausedBadge = pauseReasons.has('auction') || pauseReasons.has('trade');
        const rawRemainingMs = isPaused
            ? timerState.frozenMs
            : (timerState.deadlineMs !== null ? timerState.deadlineMs - Date.now() : null);

        const hasTimer = timerState.visible && rawRemainingMs !== null;
        const hasCredit = applyCreditSection(creditSnapshot);

        if (!hasTimer && !hasCredit) {
            hudEl.classList.add('is-hidden');
            hudEl.classList.remove('is-credit-only', 'is-warn', 'is-danger', 'is-paused');
            return;
        }

        hudEl.classList.remove('is-hidden');
        hudEl.classList.toggle('is-credit-only', !hasTimer && hasCredit);

        topRowEl.hidden = !hasTimer;
        barEl.hidden = !hasTimer;

        if (!hasTimer) {
            if (statusEl) {
                statusEl.hidden = true;
                lastStatusKey = '';
            }
            hudEl.classList.remove('is-warn', 'is-danger', 'is-paused');
            return;
        }

        const remainingMs = Math.max(0, rawRemainingMs);
        const remainingSec = Math.ceil(remainingMs / 1000);
        const pct = timerState.maxSeconds > 0
            ? Math.max(0, Math.min(100, (remainingMs / (timerState.maxSeconds * 1000)) * 100))
            : 0;

        hudEl.style.setProperty('--timer-color', timerState.color);
        hudEl.classList.toggle('is-paused', showPausedBadge);
        hudEl.classList.toggle('is-warn', !showPausedBadge && remainingSec <= 15 && remainingSec > 7);
        hudEl.classList.toggle('is-danger', !showPausedBadge && remainingSec <= 7);

        nickEl.textContent = timerState.activeNick || 'Хід';
        meBadgeEl.hidden = !timerState.isMe;
        secEl.textContent = remainingSec + 's';
        barFillEl.style.width = pct.toFixed(1) + '%';

        if (statusEl) {
            const statusText = showPausedBadge ? getPauseStatusText() : '';
            if (statusText !== lastStatusKey) {
                lastStatusKey = statusText;
                statusEl.hidden = !statusText;
                statusEl.textContent = statusText;
            }
        }
    }

    function applyServerTimerState(data) {
        const now = Date.now();
        const serverNow = data.serverNow;

        const hasTradeObj = Boolean(data.trade && typeof data.trade === 'object');
        if ('trade' in data) {
            if (hasTradeObj) {
                const tradeMs = getRemainingMs(data.trade, serverNow);
                if (Array.isArray(data.trade.recipients) && data.trade.recipients.length > 0) {
                    tradeState.recipient = data.trade.recipients.join(', ');
                }
                tradeState.deadlineMs = tradeMs !== null ? now + tradeMs : null;
                addPause('trade', { tradeMs });
            } else {
                tradeState.recipient = '';
                tradeState.deadlineMs = null;
                removePause('trade');
            }
        }

        if (!('turn' in data)) {
            renderHud();
            return;
        }

        if (data.turn === null) {
            turnNullGraceUntil = now + TURN_NULL_GRACE_MS;
            renderHud();
            return;
        }

        if (typeof data.turn !== 'object') {
            renderHud();
            return;
        }

        hasServerTimerState = true;
        turnNullGraceUntil = 0;
        auctionEndGraceUntil = 0;

        const turn = data.turn;
        const nick = typeof turn.nick === 'string' ? turn.nick.trim() : '';
        const seq = typeof turn.turnSeq === 'number' ? turn.turnSeq : null;
        const isNewSeq = seq !== null && seq !== timerState.lastTurnSeq;
        const isDiffNick = Boolean(nick && nick !== timerState.activeNick);

        if (isNewSeq || isDiffNick) {
            clearRollConfirmTimer();
            clearRollLandTimer();
            pauseReasons.delete('roll');
            pauseReasons.delete('server_pause');
            pauseReasons.delete('auction');
            localDecisionActive = false;
            if (nick) timerState.activeNick = nick;
            if (seq !== null) timerState.lastTurnSeq = seq;
            timerState.lastDomSeconds = null;
        } else if (nick && !timerState.activeNick) {
            timerState.activeNick = nick;
        }

        if (typeof turn.totalMs === 'number' && turn.totalMs > 0) {
            const totalSec = Math.round(turn.totalMs / 1000);
            timerState.totalSeconds = totalSec;
            timerState.maxSeconds = Math.max(15, totalSec);
        }

        const remMs = getRemainingMs(turn, serverNow);
        if (remMs !== null) {
            timerState.lastDomSeconds = Math.ceil(remMs / 1000);
        }

        applyPlayerMeta(timerState.activeNick);
        timerState.visible = true;

        if (turn.paused === true) {
            localDecisionActive = false;
            if (remMs !== null) {
                timerState.frozenMs = remMs;
                timerState.deadlineMs = null;
            } else {
                captureFrozenMs();
            }

            if (hasTradeObj) {
                // Пауза через трейд вже активна
            } else if (!pauseReasons.has('roll') && !pauseReasons.has('auction')) {
                pauseReasons.add('server_pause');
            }
        } else {
            // Сервер дав активний відлік — оновлюємо до точного серверного часу
            clearRollConfirmTimer();
            clearRollLandTimer();
            pauseReasons.delete('roll');
            pauseReasons.delete('server_pause');
            pauseReasons.delete('auction');
            localDecisionActive = false;

            if (!hasTradeObj && !pauseReasons.has('trade')) {
                timerState.frozenMs = null;
                if (remMs !== null) {
                    timerState.deadlineMs = now + remMs;
                    if (remMs / 1000 > timerState.maxSeconds) {
                        timerState.maxSeconds = Math.ceil(remMs / 1000);
                    }
                }
            } else if (remMs !== null) {
                timerState.frozenMs = remMs;
                timerState.deadlineMs = null;
            }
        }

        renderHud();
    }

    function syncTimerFromDOM() {
        const panel = document.getElementById('playersPanel');
        if (panel && panel !== observedPanel) {
            if (panelObserver) panelObserver.disconnect();
            observedPanel = panel;
            panelObserver = new MutationObserver(syncTimerFromDOM);
            panelObserver.observe(panel, {
                childList: true,
                subtree: true,
                characterData: true,
                attributes: true,
                attributeFilter: ['hidden', 'class', 'style', 'title']
            });
        }

        M.syncEliminatedFromDOM?.();
        M.syncCreditFromDOM?.();
        M.syncCreditOfferFromDOM?.();

        if (!panel) {
            clearAllPauses();
            hasServerTimerState = false;
            timerState.visible = false;
            timerState.deadlineMs = null;
            timerState.lastDomSeconds = null;
            renderHud();
            return;
        }

        // Якщо партія вже шле точні WS timer_state, DOM не повинен перебивати таймер
        if (hasServerTimerState) {
            if (timerState.activeNick) {
                applyPlayerMeta(timerState.activeNick);
            }
            renderHud();
            return;
        }

        const now = Date.now();
        const info = readActiveTimerFromDOM();

        if (!info) {
            if (
                pauseReasons.has('auction') ||
                now < turnNullGraceUntil ||
                now < auctionEndGraceUntil
            ) {
                renderHud();
                return;
            }

            clearAllPauses();
            timerState.visible = false;
            timerState.deadlineMs = null;
            timerState.lastDomSeconds = null;
            renderHud();
            return;
        }

        turnNullGraceUntil = 0;
        auctionEndGraceUntil = 0;

        if (info.nick !== timerState.activeNick) {
            clearAllPauses();
            timerState.activeNick = info.nick;
            timerState.lastDomSeconds = info.seconds;
            timerState.totalSeconds = Math.max(15, info.seconds);
            timerState.maxSeconds = timerState.totalSeconds;
            timerState.deadlineMs = now + info.seconds * 1000;
        } else if (info.seconds !== timerState.lastDomSeconds) {
            timerState.lastDomSeconds = info.seconds;
            if (info.seconds > timerState.maxSeconds) {
                timerState.maxSeconds = info.seconds;
            }
            if (pauseReasons.size > 0) {
                timerState.frozenMs = info.seconds * 1000;
            } else if (!localDecisionActive) {
                timerState.deadlineMs = now + info.seconds * 1000;
            }
        }

        timerState.isMe = info.isMe;
        timerState.color = info.color;
        timerState.visible = true;
        renderHud();
    }

    M.recordTimerFromWS = function (data, eventTypes) {
        if (!data || !Array.isArray(eventTypes) || eventTypes.length === 0) return;

        if (eventTypes.some(t => MATCH_END_RE.test(t))) {
            M.resetTurnTimer();
            return;
        }

        if (eventTypes.includes('timer_state')) {
            applyServerTimerState(data);
        }

        if (eventTypes.includes('roll')) {
            const rollNick = typeof data.nick === 'string' ? data.nick.trim() : '';
            if (!rollNick || !timerState.activeNick || rollNick === timerState.activeNick) {
                localDecisionActive = false;
                pauseReasons.delete('server_pause');
                addPause('roll', { optimistic: false });
                scheduleRollLandTimer(timerState.lastTurnSeq);
                renderHud();
            }
            return;
        }

        if ((eventTypes.includes('rent_paid') && data.paid === true) || eventTypes.includes('jail_move')) {
            clearRollLandTimer();
            return;
        }

        if (eventTypes.includes('auction_start')) {
            if (typeof data.nick === 'string' && data.nick.trim() && !timerState.activeNick) {
                timerState.activeNick = data.nick.trim();
                applyPlayerMeta(timerState.activeNick);
            }
            localDecisionActive = false;
            addPause('auction');
            renderHud();
            return;
        }

        if (eventTypes.includes('auction_end')) {
            auctionEndGraceUntil = Date.now() + AUCTION_END_GRACE_MS;
            removePause('auction');
            renderHud();
            return;
        }

        if (eventTypes.includes('trade_sent')) {
            if (typeof data.toNick === 'string' && data.toNick.trim()) {
                tradeState.recipient = data.toNick.trim();
            }
            if (tradeState.deadlineMs === null) {
                tradeState.deadlineMs = Date.now() + 30000;
            }
            addPause('trade');
            renderHud();
            return;
        }

        if (eventTypes.some(t => TRADE_END_RE.test(t))) {
            tradeState.recipient = '';
            tradeState.deadlineMs = null;
            removePause('trade');
            renderHud();
            return;
        }

        if (eventTypes.includes('turn')) {
            const nextNick = (typeof data.activeNick === 'string' && data.activeNick.trim()) ||
                             (typeof data.nick === 'string' && data.nick.trim()) || '';
            const nextSeq = typeof data.turnSeq === 'number' ? data.turnSeq : null;
            const isNewSeq = nextSeq !== null && nextSeq !== timerState.lastTurnSeq;
            const isDiffNick = Boolean(nextNick && nextNick !== timerState.activeNick);

            if (isNewSeq || isDiffNick) {
                clearAllPauses();
                if (nextNick) timerState.activeNick = nextNick;
                if (nextSeq !== null) timerState.lastTurnSeq = nextSeq;
                applyPlayerMeta(timerState.activeNick);
                if (!hasServerTimerState) {
                    timerState.lastDomSeconds = null;
                    timerState.deadlineMs = null;
                    syncTimerFromDOM();
                } else {
                    renderHud();
                }
            } else if (data.phase === 'await_roll') {
                clearRollLandTimer();
                removePause('roll');
                removePause('server_pause');
                removePause('auction');
                renderHud();
            }
        }
    };

    M.renderCreditWidget = function (snapshot) {
        renderHud(snapshot);
    };

    M.resetTurnTimer = function () {
        clearAllPauses();
        hasServerTimerState = false;
        timerState.activeNick = null;
        timerState.lastDomSeconds = null;
        timerState.lastTurnSeq = null;
        timerState.deadlineMs = null;
        timerState.totalSeconds = 60;
        timerState.maxSeconds = 60;
        timerState.visible = false;
        lastCreditKey = '';
        lastStatusKey = '';
        renderHud({ visible: false });
    };

    M.initTurnTimer = function () {
        ensureHud();
        bindRollClick();
        syncTimerFromDOM();

        window.addEventListener('resize', () => {
            if (hudEl?.classList.contains('is-custom-pos')) {
                const rect = hudEl.getBoundingClientRect();
                const clamped = applyPos(rect.left, rect.top);
                savePos(clamped.x, clamped.y);
            }
        });

        if (!tickInterval) {
            tickInterval = setInterval(() => {
                if (!observedPanel || !document.body?.contains(observedPanel)) {
                    syncTimerFromDOM();
                } else {
                    renderHud();
                }
            }, 200);
        }
    };
})();
