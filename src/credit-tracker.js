(function () {
    'use strict';

    const M = window.MonoMod;

    // ===== НАЛАШТУВАННЯ ОПТИМІСТИЧНОГО ВІДОБРАЖЕННЯ =====
    const OPTIMISTIC_CONFIG = {
        defaultTurns: 15,    // null = "Взято…"; постав число (напр. 15), щоб одразу показати "~15 ходів"
        rollbackMs: 3500       // Авто-відкат, якщо сервер/DOM не підтвердив кредит за цей час
    };

    const GRACE_AFTER_TURN_END_MS = 900;
    const BADGE_GONE_CLEAR_MS = 1800;

    const CREDIT_OBJ_KEYS = ['credit', 'loan', 'bankLoan', 'debt'];
    const CREDIT_TURNS_KEYS = [
        'creditTurns', 'creditTurnsLeft', 'credit_turns', 'credit_turns_left',
        'creditLeft', 'creditRemaining', 'creditTurnsRemaining',
        'loanTurns', 'loanTurnsLeft', 'loan_turns', 'debtTurns',
        'turnsToRepay', 'creditDueTurns'
    ];
    const CREDIT_AMOUNT_KEYS = [
        'creditAmount', 'creditDebt', 'creditRepay', 'credit_amount',
        'loanAmount', 'debtAmount', 'repayAmount', 'toRepay'
    ];
    const NESTED_TURNS_KEYS = [
        'turnsLeft', 'remainingTurns', 'turns', 'dueTurns', 'left', 'countdown'
    ];
    const NESTED_AMOUNT_KEYS = [
        'repayAmount', 'total', 'amount', 'sum', 'debt', 'toPay', 'repay'
    ];

    const cState = {
        myNick: null,
        hasCredit: false,
        isOptimistic: false,
        effectiveTurns: null,
        amountText: '',
        lastRawDomTurns: null,
        lastRawWsTurns: null,
        lastSyncAt: 0,
        isEstimated: false,

        currentTurnNick: null,
        myTurnActive: false,
        turnEpoch: 0,
        lastDecrementedEpoch: -1,
        turnEndTimer: null,
        badgeMissingTimer: null,
        optimisticTimer: null,
        loggedCreditKeys: false
    };

    let clickListenerBound = false;

    function logDebug(label, payload) {
        if (M.state.debug) {
            console.log('[MonoMod Credit] ' + label, payload);
        }
    }

    function normalizeSpaces(str) {
        return String(str || '').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
    }

    function parseNonNegativeInt(val) {
        if (typeof val === 'number' && Number.isFinite(val) && val >= 0) {
            return Math.floor(val);
        }
        if (typeof val === 'string') {
            const clean = val.trim();
            if (/^\d{1,3}$/.test(clean)) return Number(clean);
        }
        return null;
    }

    function formatTurnsUa(n) {
        const mod100 = n % 100;
        const mod10 = n % 10;
        if (mod100 >= 11 && mod100 <= 14) return n + ' ходів';
        if (mod10 === 1) return n + ' хід';
        if (mod10 >= 2 && mod10 <= 4) return n + ' ходи';
        return n + ' ходів';
    }

    function cancelPendingDecrement() {
        if (cState.turnEndTimer) {
            clearTimeout(cState.turnEndTimer);
            cState.turnEndTimer = null;
        }
    }

    function cancelBadgeMissingTimer() {
        if (cState.badgeMissingTimer) {
            clearTimeout(cState.badgeMissingTimer);
            cState.badgeMissingTimer = null;
        }
    }

    function cancelOptimisticTimer() {
        if (cState.optimisticTimer) {
            clearTimeout(cState.optimisticTimer);
            cState.optimisticTimer = null;
        }
    }

    function emitSnapshot() {
        M.renderCreditWidget?.(M.getCreditSnapshot());
    }

    function clearCredit() {
        cancelPendingDecrement();
        cancelBadgeMissingTimer();
        cancelOptimisticTimer();
        cState.hasCredit = false;
        cState.isOptimistic = false;
        cState.effectiveTurns = null;
        cState.amountText = '';
        cState.lastRawDomTurns = null;
        cState.lastRawWsTurns = null;
        cState.isEstimated = false;
        emitSnapshot();
    }

    function triggerOptimisticCredit() {
        // Не перетираємо вже підтверджений активний кредит або активне очікування
        if (cState.isOptimistic) return;
        if (cState.hasCredit && cState.effectiveTurns !== null && cState.effectiveTurns > 0) return;

        cancelPendingDecrement();
        cancelBadgeMissingTimer();
        cancelOptimisticTimer();

        cState.hasCredit = true;
        cState.isOptimistic = true;
        cState.effectiveTurns = OPTIMISTIC_CONFIG.defaultTurns;
        cState.amountText = '';
        cState.lastRawDomTurns = null;
        cState.lastRawWsTurns = null;
        cState.isEstimated = true;

        logDebug('credit button clicked -> optimistic state', {
            defaultTurns: OPTIMISTIC_CONFIG.defaultTurns,
            rollbackMs: OPTIMISTIC_CONFIG.rollbackMs
        });
        emitSnapshot();

        cState.optimisticTimer = setTimeout(() => {
            cState.optimisticTimer = null;
            if (!cState.isOptimistic) return;
            logDebug('no confirmation from server/DOM -> rollback optimistic credit');
            clearCredit();
        }, OPTIMISTIC_CONFIG.rollbackMs);
    }

    function onCreditButtonClick(e) {
        const target = e.target instanceof Element ? e.target : e.target?.parentElement;
        const btn = target?.closest?.('button.player-menu-btn--credit, button[onclick*="sendCreditTake"]');
        if (!btn) return;
        if (btn.disabled || btn.classList.contains('is-locked') || btn.getAttribute('aria-disabled') === 'true') {
            return;
        }
        triggerOptimisticCredit();
    }

    function bindCreditButtonListener() {
        if (clickListenerBound) return;
        clickListenerBound = true;
        document.addEventListener('click', onCreditButtonClick, true);
    }

    function applyAuthoritativeTurns(turns, source, amountText) {
        cancelBadgeMissingTimer();
        const wasOptimistic = cState.isOptimistic;

        if (amountText) {
            cState.amountText = amountText;
        }

        if (source === 'dom') {
            // Ігноруємо повторне читання того самого "замороженого" числа (включно після досягнення 0)
            if (!wasOptimistic && cState.hasCredit && cState.lastRawDomTurns === turns) {
                emitSnapshot();
                return;
            }
            cState.lastRawDomTurns = turns;
        } else if (source === 'ws') {
            if (!wasOptimistic && cState.hasCredit && cState.lastRawWsTurns === turns) {
                emitSnapshot();
                return;
            }
            cState.lastRawWsTurns = turns;
        }

        cancelPendingDecrement();
        cancelOptimisticTimer();
        cState.hasCredit = true;
        cState.isOptimistic = false;
        cState.effectiveTurns = turns;
        cState.lastSyncAt = Date.now();
        cState.isEstimated = false;
        logDebug(
            turns <= 0
                ? 'reached 0 -> hiding credit widget'
                : (wasOptimistic ? 'optimistic confirmed from ' + source : 'synced from ' + source),
            { turns, amount: cState.amountText }
        );
        emitSnapshot();
    }

    function parseDomCreditBadge(card) {
        const badge = card.querySelector('.pc-credit-badge:not(.pc-credit-badge--offer)');
        if (!badge) return null;

        const text = normalizeSpaces(badge.textContent);
        const title = normalizeSpaces(badge.getAttribute('title') || '');

        if (text.includes('⏳') || /перший\s+кредит|до\s+першого/i.test(title)) {
            return null;
        }

        let turns = null;
        const titleTurnsMatch = title.match(/(?:залишилось|лишилось|залишилося|лишилося|ще|через)\s*(\d{1,3})/i);
        if (titleTurnsMatch) {
            turns = Number(titleTurnsMatch[1]);
        } else {
            const textMatch = text.match(/(\d{1,3})/);
            if (textMatch) turns = Number(textMatch[1]);
        }

        if (turns === null || !Number.isFinite(turns) || turns < 0) return null;

        let amountText = '';
        const amountMatch =
            title.match(/(?:повернення|повернути|борг|сума)[:\s]*([\d\s.,]+[КKМM]?\s*₴)/i) ||
            title.match(/([\d\s.,]+[КKМM]?\s*₴)/i);
        if (amountMatch) {
            amountText = normalizeSpaces(amountMatch[1]);
        }

        return { turns, amountText };
    }

    function extractCreditFromObject(obj) {
        if (!obj || typeof obj !== 'object') return null;

        // 1. Вкладений об'єкт credit / loan / debt
        for (const key of CREDIT_OBJ_KEYS) {
            if (!(key in obj)) continue;
            const val = obj[key];
            if (val === null || val === false || val === 0) {
                return { explicitNone: true };
            }
            if (val && typeof val === 'object') {
                let turns = null;
                let amountText = '';
                for (const tk of NESTED_TURNS_KEYS) {
                    const parsed = parseNonNegativeInt(val[tk]);
                    if (parsed !== null) {
                        turns = parsed;
                        break;
                    }
                }
                for (const ak of NESTED_AMOUNT_KEYS) {
                    const av = val[ak];
                    if (typeof av === 'number' && av > 0) {
                        amountText = av.toLocaleString('uk-UA') + ' ₴';
                        break;
                    }
                    if (typeof av === 'string' && av.trim()) {
                        amountText = normalizeSpaces(av);
                        break;
                    }
                }
                if (turns !== null) {
                    return { turns, amountText };
                }
            }
        }

        // 2. Плоскі поля creditTurns / loanTurnsLeft ...
        let flatTurns = null;
        for (const tk of CREDIT_TURNS_KEYS) {
            if (tk in obj) {
                const parsed = parseNonNegativeInt(obj[tk]);
                if (parsed !== null) {
                    flatTurns = parsed;
                    break;
                }
            }
        }

        let flatAmount = '';
        for (const ak of CREDIT_AMOUNT_KEYS) {
            const av = obj[ak];
            if (typeof av === 'number' && av > 0) {
                flatAmount = av.toLocaleString('uk-UA') + ' ₴';
                break;
            }
            if (typeof av === 'string' && av.trim()) {
                flatAmount = normalizeSpaces(av);
                break;
            }
        }

        if (flatTurns !== null) {
            return { turns: flatTurns, amountText: flatAmount };
        }

        if (obj.hasCredit === false || obj.hasLoan === false) {
            return { explicitNone: true };
        }

        return null;
    }

    M.getCreditSnapshot = function () {
        if (!cState.hasCredit) {
            return { visible: false };
        }

        if (cState.isOptimistic && cState.effectiveTurns === null) {
            return {
                visible: true,
                turns: null,
                label: 'Кредит',
                valText: 'Взято…',
                tooltip: 'Кнопку «Кредит» натиснуто — очікуємо підтвердження та точних даних від сервера',
                isEstimated: true,
                level: 'normal'
            };
        }

        if (cState.effectiveTurns === null || cState.effectiveTurns <= 0) {
            return { visible: false };
        }

        const turns = cState.effectiveTurns;
        const label = cState.amountText ? ('Кредит · ' + cState.amountText) : 'Кредит';
        const valText = (cState.isEstimated ? '~' : '') + formatTurnsUa(turns);

        let tooltip = 'До повернення кредиту: ' + formatTurnsUa(turns);
        if (cState.amountText) tooltip += ' (' + cState.amountText + ')';
        if (cState.isOptimistic) {
            tooltip += ' · Очікуємо підтвердження сервера';
        } else if (cState.isEstimated && cState.lastRawDomTurns !== null) {
            tooltip += ' · На сайті зависло ' + cState.lastRawDomTurns + ' (скориговано за твоїми ходами)';
        }

        return {
            visible: true,
            turns,
            label,
            valText,
            tooltip,
            isEstimated: cState.isEstimated,
            level: turns <= 2 ? 'danger' : turns <= 5 ? 'warn' : 'normal'
        };
    };

    M.notifyActiveTurn = function (nick) {
        if (!nick || typeof nick !== 'string') return;
        const cleanNick = nick.trim();
        if (!cleanNick || !cState.myNick) return;

        const isMeNow = cleanNick === cState.myNick;

        if (isMeNow) {
            cState.currentTurnNick = cleanNick;
            if (!cState.myTurnActive) {
                cState.myTurnActive = true;
                cState.turnEpoch++;
                cancelPendingDecrement();
                logDebug('my turn started', { epoch: cState.turnEpoch, turns: cState.effectiveTurns });
            }
            return;
        }

        // Хід перейшов до іншого гравця (ігноруємо порожні значення/анімації)
        const wasMyTurn = cState.myTurnActive;
        cState.currentTurnNick = cleanNick;

        if (wasMyTurn) {
            cState.myTurnActive = false;
            if (!cState.hasCredit || cState.isOptimistic || cState.effectiveTurns === null || cState.effectiveTurns <= 0) {
                return;
            }

            const endedEpoch = cState.turnEpoch;
            const turnEndedAt = Date.now();

            cancelPendingDecrement();
            cState.turnEndTimer = setTimeout(() => {
                cState.turnEndTimer = null;

                // Захист від мерехтіння: якщо хід повернувся назад чи вже синхронізувалось сервером — пропускаємо
                if (cState.currentTurnNick === cState.myNick) return;
                if (cState.lastDecrementedEpoch === endedEpoch) return;
                if (!cState.hasCredit || cState.isOptimistic || cState.effectiveTurns === null || cState.effectiveTurns <= 0) {
                    return;
                }
                if (cState.lastSyncAt >= turnEndedAt) return;

                cState.lastDecrementedEpoch = endedEpoch;
                cState.effectiveTurns = Math.max(0, cState.effectiveTurns - 1);
                cState.isEstimated = true;
                logDebug(
                    cState.effectiveTurns === 0
                        ? 'reached 0 -> hiding credit widget'
                        : 'DOM stayed frozen -> local decrement',
                    {
                        newTurns: cState.effectiveTurns,
                        domStillShows: cState.lastRawDomTurns
                    }
                );
                emitSnapshot();
            }, GRACE_AFTER_TURN_END_MS);
        }
    };

    M.syncCreditFromDOM = function () {
        const panel = document.getElementById('playersPanel');
        if (!panel) return;

        const myCard = panel.querySelector('.pc-card.is-me[data-nick]');
        if (!myCard) return;

        const myNick = myCard.getAttribute('data-nick')?.trim();
        if (myNick) {
            if (cState.myNick && cState.myNick !== myNick) {
                M.resetCreditTracker();
            }
            cState.myNick = myNick;
        }

        // Синхронізуємо активний хід напряму з .is-turn (незалежно від видимості .pc-turn-timer)
        const turnCard = panel.querySelector('.pc-card.is-turn[data-nick]');
        const turnNick = turnCard?.getAttribute('data-nick')?.trim();
        if (turnNick) {
            M.notifyActiveTurn(turnNick);
        }

        const badgeData = parseDomCreditBadge(myCard);
        if (badgeData) {
            applyAuthoritativeTurns(badgeData.turns, 'dom', badgeData.amountText);
            return;
        }

        // Якщо бейдж зник (кредит погашено), чекаємо трохи, щоб не блимав на перерендерах.
        // Під час оптимістичного очікування цим керує optimisticTimer.
        if (cState.hasCredit && !cState.isOptimistic && !cState.badgeMissingTimer) {
            cState.badgeMissingTimer = setTimeout(() => {
                cState.badgeMissingTimer = null;
                const p = document.getElementById('playersPanel');
                const mc = p?.querySelector('.pc-card.is-me[data-nick]');
                if (mc && !parseDomCreditBadge(mc)) {
                    logDebug('credit badge disappeared -> cleared');
                    clearCredit();
                }
            }, BADGE_GONE_CLEAR_MS);
        }
    };

    M.recordCreditPlayersFromWS = function (validPlayers) {
        if (!Array.isArray(validPlayers) || !cState.myNick) return;
        const me = validPlayers.find(p => p.nick === cState.myNick);
        if (!me) return;

        if (M.state.debug && !cState.loggedCreditKeys) {
            const interesting = Object.keys(me).filter(k => /credit|loan|debt|repay|borrow|turn/i.test(k));
            if (interesting.length > 0) {
                cState.loggedCreditKeys = true;
                logDebug('my player credit-like keys', interesting.reduce((acc, k) => {
                    acc[k] = me[k];
                    return acc;
                }, {}));
            }
        }

        const extracted = extractCreditFromObject(me);
        if (!extracted) return;

        if (extracted.explicitNone) {
            if (cState.hasCredit) clearCredit();
            return;
        }
        applyAuthoritativeTurns(extracted.turns, 'ws', extracted.amountText);
    };

    M.recordCreditFromWS = function (data, eventTypes) {
        if (!data || typeof data !== 'object' || !cState.myNick) return;
        if (data.nick && data.nick !== cState.myNick) return;

        const isCreditEvent = Array.isArray(eventTypes) &&
            eventTypes.some(t => /(credit|loan|borrow|repay|debt)/.test(t));

        if (!isCreditEvent && !(data.credit !== undefined || data.loan !== undefined)) {
            return;
        }

        logDebug('credit ws event', { eventTypes, data });

        if (
            cState.isOptimistic &&
            isCreditEvent &&
            Array.isArray(eventTypes) &&
            eventTypes.some(t => /(error|fail|deny|reject)/.test(t))
        ) {
            logDebug('credit ws error -> rollback optimistic credit', { eventTypes });
            clearCredit();
            return;
        }

        const extracted = extractCreditFromObject(data);
        if (extracted) {
            if (extracted.explicitNone) {
                clearCredit();
            } else {
                applyAuthoritativeTurns(extracted.turns, 'ws', extracted.amountText);
            }
            return;
        }

        if (isCreditEvent && Array.isArray(eventTypes) && eventTypes.some(t => /(repay|paid|payoff|close)/.test(t))) {
            clearCredit();
        }
    };

    M.resetCreditTracker = function () {
        cancelPendingDecrement();
        cancelBadgeMissingTimer();
        cancelOptimisticTimer();
        cState.myNick = null;
        cState.hasCredit = false;
        cState.isOptimistic = false;
        cState.effectiveTurns = null;
        cState.amountText = '';
        cState.lastRawDomTurns = null;
        cState.lastRawWsTurns = null;
        cState.lastSyncAt = 0;
        cState.isEstimated = false;
        cState.currentTurnNick = null;
        cState.myTurnActive = false;
        cState.turnEpoch = 0;
        cState.lastDecrementedEpoch = -1;
        cState.loggedCreditKeys = false;
        emitSnapshot();
    };

    M.initCreditTracker = function () {
        bindCreditButtonListener();
        M.syncCreditFromDOM();
    };
})();
