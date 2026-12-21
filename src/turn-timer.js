(function () {
    'use strict';

    const M = window.MonoMod;
    const POS_STORAGE_KEY = 'mono_turn_timer_pos_v1';
    const EDGE_MARGIN = 8;

    let hudEl = null;
    let topRowEl = null;
    let nickEl = null;
    let meBadgeEl = null;
    let secEl = null;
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

    const timerState = {
        activeNick: null,
        isMe: false,
        color: M.FALLBACK_COLOR,
        lastDomSeconds: null,
        deadlineMs: null,
        maxSeconds: 30,
        visible: false
    };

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
        if (!timerEl) {
            timerEl = panel.querySelector('.pc-turn-timer:not([hidden])');
        }
        if (!timerEl) return null;

        const seconds = parseTimerText(timerEl.textContent);
        if (seconds === null) return null;

        const card = timerEl.closest('.pc-card');
        const nick = (timerEl.getAttribute('data-nick') || card?.getAttribute('data-nick') || '').trim();
        const isMe = !!card?.classList.contains('is-me');
        const rawColor = card?.style.getPropertyValue('--pc-color') ||
                         card?.querySelector('.pc-token-dot')?.style.backgroundColor ||
                         M.state.playerColors[nick] ||
                         M.FALLBACK_COLOR;
        const color = M.normalizeColor(rawColor) || M.FALLBACK_COLOR;

        return { nick, isMe, color, seconds };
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

        const hasTimer = timerState.visible && timerState.deadlineMs !== null;
        const hasCredit = applyCreditSection(creditSnapshot);

        if (!hasTimer && !hasCredit) {
            hudEl.classList.add('is-hidden');
            hudEl.classList.remove('is-credit-only', 'is-warn', 'is-danger');
            return;
        }

        hudEl.classList.remove('is-hidden');
        hudEl.classList.toggle('is-credit-only', !hasTimer && hasCredit);

        topRowEl.hidden = !hasTimer;
        barEl.hidden = !hasTimer;

        if (!hasTimer) {
            hudEl.classList.remove('is-warn', 'is-danger');
            return;
        }

        const remainingMs = Math.max(0, timerState.deadlineMs - Date.now());
        const remainingSec = Math.ceil(remainingMs / 1000);
        const pct = timerState.maxSeconds > 0
            ? Math.max(0, Math.min(100, (remainingMs / (timerState.maxSeconds * 1000)) * 100))
            : 0;

        hudEl.style.setProperty('--timer-color', timerState.color);
        hudEl.classList.toggle('is-warn', remainingSec <= 15 && remainingSec > 7);
        hudEl.classList.toggle('is-danger', remainingSec <= 7);

        nickEl.textContent = timerState.activeNick || 'Хід';
        meBadgeEl.hidden = !timerState.isMe;
        secEl.textContent = remainingSec + 's';
        barFillEl.style.width = pct.toFixed(1) + '%';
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

        const info = readActiveTimerFromDOM();
        if (!info) {
            timerState.visible = false;
            timerState.deadlineMs = null;
            timerState.lastDomSeconds = null;
            renderHud();
            return;
        }

        const now = Date.now();
        const turnChanged = info.nick !== timerState.activeNick;

        if (turnChanged) {
            timerState.activeNick = info.nick;
            timerState.lastDomSeconds = info.seconds;
            timerState.maxSeconds = Math.max(15, info.seconds);
            timerState.deadlineMs = now + info.seconds * 1000;
        } else if (info.seconds !== timerState.lastDomSeconds) {
            timerState.lastDomSeconds = info.seconds;
            if (info.seconds > timerState.maxSeconds) {
                timerState.maxSeconds = info.seconds;
            }
            timerState.deadlineMs = now + info.seconds * 1000;
        }

        timerState.isMe = info.isMe;
        timerState.color = info.color;
        timerState.visible = true;
        renderHud();
    }

    M.renderCreditWidget = function (snapshot) {
        renderHud(snapshot);
    };

    M.resetTurnTimer = function () {
        timerState.activeNick = null;
        timerState.lastDomSeconds = null;
        timerState.deadlineMs = null;
        timerState.visible = false;
        timerState.maxSeconds = 30;
        lastCreditKey = '';
        renderHud({ visible: false });
    };

    M.initTurnTimer = function () {
        ensureHud();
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
