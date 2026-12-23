(function () {
    'use strict';

    const M = window.MonoMod;

    // ===== НАЛАШТУВАННЯ ОПТИМІСТИЧНОГО ВІДОБРАЖЕННЯ =====
    const OPTIMISTIC_CONFIG = {
        defaultTurns: 15,         // null = "Взято…"; число = одразу показати "~15 ходів"
        rollbackMs: 0,            // 0 = не відкочувати взяття через лаг сервера (відкат лише на WS-помилку)
        repayMinBalance: 6000,    // Мінімальний баланс у К-одиницях (6 000К ₴) для погашення
        repayRollbackMs: 0        // 0 = не повертати кредит через лаг сервера (відкат лише на WS-помилку / нове число)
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
        isOptimisticRepay: false,
        optimisticDecrements: 0,
        effectiveTurns: null,
        amountText: '',
        lastRawDomTurns: null,
        lastRawWsTurns: null,
        lastSyncAt: 0,
        isEstimated: false,

        preRepaySnapshot: null,
        repayFromDomTurns: null,
        repayFromWsTurns: null,

        currentTurnNick: null,
        myTurnActive: false,
        turnEpoch: 0,
        lastDecrementedEpoch: -1,

        turnEndTimer: null,
        badgeMissingTimer: null,
        optimisticTimer: null,
        repayTimer: null,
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

    // Повертає суму в К-одиницях гри ("4 800К ₴" -> 4800, "6М ₴" -> 6000)
    function parseMoneyToK(rawText) {
        const compact = normalizeSpaces(rawText).replace(/\u2212/g, '-').replace(/\s+/g, '');
        if (!compact) return null;

        const match = compact.match(/(-?\d+(?:[.,]\d+)?)(тис\.?|млн\.?|[КKМM])?/i);
        if (!match) return null;

        const value = Number(match[1].replace(',', '.'));
        if (!Number.isFinite(value)) return null;

        const suffix = (match[2] || '').toLowerCase();
        if (suffix === 'м' || suffix === 'm' || suffix.startsWith('млн')) {
            return value * 1000;
        }
        return value;
    }

    function getMyCard() {
        return document.querySelector('#playersPanel .pc-card.is-me[data-nick]') || null;
    }

    function getRequiredRepayK() {
        const parsedDebt = cState.amountText ? parseMoneyToK(cState.amountText) : null;
        if (parsedDebt !== null && parsedDebt > OPTIMISTIC_CONFIG.repayMinBalance) {
            return parsedDebt;
        }
        return OPTIMISTIC_CONFIG.repayMinBalance;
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

    function cancelRepayTimer() {
        if (cState.repayTimer) {
            clearTimeout(cState.repayTimer);
            cState.repayTimer = null;
        }
    }

    function cancelAllTimers() {
        cancelPendingDecrement();
        cancelBadgeMissingTimer();
        cancelOptimisticTimer();
        cancelRepayTimer();
    }

    function clearRepayMeta() {
        cState.isOptimisticRepay = false;
        cState.preRepaySnapshot = null;
        cState.repayFromDomTurns = null;
        cState.repayFromWsTurns = null;
    }

    function isStaleRepayTurns(turns) {
        return (
            (cState.repayFromDomTurns !== null && turns === cState.repayFromDomTurns) ||
            (cState.repayFromWsTurns !== null && turns === cState.repayFromWsTurns) ||
            (cState.preRepaySnapshot?.effectiveTurns !== null &&
             cState.preRepaySnapshot?.effectiveTurns !== undefined &&
             turns === cState.preRepaySnapshot.effectiveTurns)
        );
    }

    function emitSnapshot() {
        M.renderCreditWidget?.(M.getCreditSnapshot());
    }

    function clearCredit() {
        cancelAllTimers();
        clearRepayMeta();
        cState.hasCredit = false;
        cState.isOptimistic = false;
        cState.optimisticDecrements = 0;
        cState.effectiveTurns = null;
        cState.amountText = '';
        cState.lastRawDomTurns = null;
        cState.lastRawWsTurns = null;
        cState.isEstimated = false;
        emitSnapshot();
    }

    function restorePreRepayState() {
        const snap = cState.preRepaySnapshot;
        cancelRepayTimer();
        clearRepayMeta();

        if (snap && snap.hasCredit) {
            Object.assign(cState, snap);
        }
        emitSnapshot();
    }

    function triggerOptimisticCredit() {
        if (cState.isOptimistic) return;
        // Дозволяємо нове взяття, навіть якщо висить попередній optimisticRepay
        if (!cState.isOptimisticRepay && cState.hasCredit && cState.effectiveTurns !== null && cState.effectiveTurns > 0) {
            return;
        }

        cancelAllTimers();
        clearRepayMeta();

        cState.hasCredit = true;
        cState.isOptimistic = true;
        cState.optimisticDecrements = 0;
        cState.effectiveTurns = OPTIMISTIC_CONFIG.defaultTurns;
        cState.amountText = '';
        cState.lastRawDomTurns = null;
        cState.lastRawWsTurns = null;
        cState.lastSyncAt = 0;
        cState.isEstimated = true;

        logDebug('take clicked -> optimistic credit', {
            defaultTurns: OPTIMISTIC_CONFIG.defaultTurns,
            rollbackMs: OPTIMISTIC_CONFIG.rollbackMs
        });
        emitSnapshot();

        if (OPTIMISTIC_CONFIG.rollbackMs > 0) {
            cState.optimisticTimer = setTimeout(() => {
                cState.optimisticTimer = null;
                if (!cState.isOptimistic) return;
                logDebug('no confirmation -> rollback optimistic take');
                clearCredit();
            }, OPTIMISTIC_CONFIG.rollbackMs);
        }
    }

    function triggerOptimisticRepay() {
        if (!cState.hasCredit || cState.isOptimisticRepay) return;
        // Якщо вже 0, віджет і так схований; не стираємо lastRawDomTurns до зникнення бейджа
        if (!cState.isOptimistic && cState.effectiveTurns === 0) return;

        const myCard = getMyCard();
        const moneyEl = myCard?.querySelector('.pc-row-val.money');
        const balanceK = moneyEl ? parseMoneyToK(moneyEl.textContent) : null;
        const requiredK = getRequiredRepayK();

        if (balanceK === null || balanceK < requiredK) {
            logDebug('repay clicked, balance check skipped', { balanceK, requiredK });
            return;
        }

        cancelAllTimers();

        cState.preRepaySnapshot = {
            hasCredit: cState.hasCredit,
            isOptimistic: cState.isOptimistic,
            optimisticDecrements: cState.optimisticDecrements,
            effectiveTurns: cState.effectiveTurns,
            amountText: cState.amountText,
            lastRawDomTurns: cState.lastRawDomTurns,
            lastRawWsTurns: cState.lastRawWsTurns,
            lastSyncAt: cState.lastSyncAt,
            isEstimated: cState.isEstimated
        };
        cState.repayFromDomTurns = cState.lastRawDomTurns;
        cState.repayFromWsTurns = cState.lastRawWsTurns;
        cState.isOptimistic = false;
        cState.isOptimisticRepay = true;

        logDebug('repay clicked -> optimistic hide', {
            balanceK,
            requiredK,
            fromDom: cState.repayFromDomTurns,
            fromWs: cState.repayFromWsTurns
        });
        emitSnapshot();

        if (OPTIMISTIC_CONFIG.repayRollbackMs > 0) {
            cState.repayTimer = setTimeout(() => {
                cState.repayTimer = null;
                if (!cState.isOptimisticRepay) return;

                const card = getMyCard();
                if (!card || !parseDomCreditBadge(card)) {
                    logDebug('repay timeout & badge gone -> cleared');
                    clearCredit();
                    return;
                }

                logDebug('repay not confirmed -> rollback credit widget');
                restorePreRepayState();
            }, OPTIMISTIC_CONFIG.repayRollbackMs);
        }
    }

    function classifyCreditButton(btn) {
        const onclickAttr = (btn.getAttribute('onclick') || '').toLowerCase();
        if (onclickAttr.includes('sendcreditrepay')) return 'repay';
        if (onclickAttr.includes('sendcredittake')) return 'take';

        const text = normalizeSpaces(btn.textContent);
        if (/повернути|погасити/i.test(text)) return 'repay';
        if (/кредит|взяти/i.test(text)) return 'take';
        return null;
    }

    function onCreditButtonClick(e) {
        const target = e.target instanceof Element ? e.target : e.target?.parentElement;
        const btn = target?.closest?.(
            'button.player-menu-btn--credit, button[onclick*="sendCreditTake"], button[onclick*="sendCreditRepay"]'
        );
        if (!btn) return;
        if (btn.disabled || btn.classList.contains('is-locked') || btn.getAttribute('aria-disabled') === 'true') {
            return;
        }

        const action = classifyCreditButton(btn);
        if (action === 'repay') {
            triggerOptimisticRepay();
        } else if (action === 'take') {
            triggerOptimisticCredit();
        }
    }

    function bindCreditButtonListener() {
        if (clickListenerBound) return;
        clickListenerBound = true;
        document.addEventListener('click', onCreditButtonClick, true);
    }

    function applyAuthoritativeTurns(turns, source, amountText) {
        cancelBadgeMissingTimer();

        if (cState.isOptimisticRepay) {
            if (turns <= 0) {
                logDebug('reached 0 during optimistic repay -> cleared');
                clearCredit();
                return;
            }
            if (isStaleRepayTurns(turns)) {
                // Захист від старого "замороженого" бейджа або пакета WS під час лагу сервера
                return;
            }
            logDebug('new credit turns arrived during optimistic repay -> syncing', { turns, source });
            cancelRepayTimer();
            clearRepayMeta();
        }

        // Під час очікування нового кредиту ігноруємо запізнілий 0 від попереднього стану
        if (cState.isOptimistic && turns <= 0) {
            return;
        }

        const wasOptimistic = cState.isOptimistic;
        if (amountText) {
            cState.amountText = amountText;
        }

        if (source === 'dom') {
            if (!wasOptimistic && cState.hasCredit && cState.lastRawDomTurns === turns) {
                return;
            }
            cState.lastRawDomTurns = turns;
        } else if (source === 'ws') {
            if (!wasOptimistic && cState.hasCredit && cState.lastRawWsTurns === turns) {
                return;
            }
            cState.lastRawWsTurns = turns;
        }

        cancelPendingDecrement();
        cancelOptimisticTimer();

        // Якщо сервер із запізненням віддав стартове число (напр. 15), поки ми вже локально відрахували ходи
        const laggedInitialMatch =
            wasOptimistic &&
            cState.optimisticDecrements > 0 &&
            OPTIMISTIC_CONFIG.defaultTurns !== null &&
            turns === OPTIMISTIC_CONFIG.defaultTurns;

        cState.hasCredit = true;
        cState.isOptimistic = false;
        cState.lastSyncAt = Date.now();

        if (laggedInitialMatch) {
            cState.effectiveTurns = Math.max(0, turns - cState.optimisticDecrements);
            cState.isEstimated = true;
        } else {
            cState.effectiveTurns = turns;
            cState.optimisticDecrements = 0;
            cState.isEstimated = false;
        }

        logDebug(
            cState.effectiveTurns <= 0
                ? 'reached 0 -> hiding credit widget'
                : (wasOptimistic ? 'optimistic confirmed from ' + source : 'synced from ' + source),
            {
                rawTurns: turns,
                effectiveTurns: cState.effectiveTurns,
                amount: cState.amountText,
                laggedInitialMatch
            }
        );
        emitSnapshot();
    }

    function hasVisibleOfferBadge(card) {
        const offer = card?.querySelector('.pc-credit-badge--offer');
        if (!offer) return false;
        if (offer.hidden || offer.dataset.monoOfferHidden === '1') return false;
        return true;
    }

    function parseDomCreditBadge(card) {
        const badge = card.querySelector('.pc-credit-badge:not(.pc-credit-badge--offer)');
        if (!badge) return null;

        const text = normalizeSpaces(badge.textContent);
        const title = normalizeSpaces(badge.getAttribute('title') || '');

        if (text.includes('⏳') || /перший\s+кредит|наступний\s+кредит|до\s+першого/i.test(title)) {
            return null;
        }

        let turns = null;
        const titleTurnsMatch = title.match(/(?:залишилось|лишилось|залишилося|лишилося|ще|через)[:\s-]*(\d{1,3})/i);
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
        if (M.settings?.creditTracker === false) {
            return { visible: false };
        }
        if (!cState.hasCredit || cState.isOptimisticRepay) {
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
            tooltip += ' · Очікуємо підтвердження сервера (локальний відлік)';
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

        const wasMyTurn = cState.myTurnActive;
        cState.currentTurnNick = cleanNick;

        if (wasMyTurn) {
            cState.myTurnActive = false;
            // Оптимістичний кредит теж рахує ходи, якщо сервер підвисає
            if (
                !cState.hasCredit ||
                cState.isOptimisticRepay ||
                cState.effectiveTurns === null ||
                cState.effectiveTurns <= 0
            ) {
                return;
            }

            const endedEpoch = cState.turnEpoch;
            const turnEndedAt = Date.now();

            cancelPendingDecrement();
            cState.turnEndTimer = setTimeout(() => {
                cState.turnEndTimer = null;

                if (cState.currentTurnNick === cState.myNick) return;
                if (cState.lastDecrementedEpoch === endedEpoch) return;
                if (
                    !cState.hasCredit ||
                    cState.isOptimisticRepay ||
                    cState.effectiveTurns === null ||
                    cState.effectiveTurns <= 0
                ) {
                    return;
                }
                if (cState.lastSyncAt >= turnEndedAt) return;

                cState.lastDecrementedEpoch = endedEpoch;
                cState.effectiveTurns = Math.max(0, cState.effectiveTurns - 1);
                if (cState.isOptimistic) {
                    cState.optimisticDecrements++;
                }
                cState.isEstimated = true;
                logDebug(
                    cState.effectiveTurns === 0
                        ? 'reached 0 -> hiding credit widget'
                        : 'DOM stayed frozen -> local decrement',
                    {
                        newTurns: cState.effectiveTurns,
                        isOptimistic: cState.isOptimistic,
                        optimisticDecrements: cState.optimisticDecrements,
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

        // Видимий бейдж кулдауну (⏳) без активного кредиту — підтвердження, що кредит погашено
        if (cState.hasCredit && !cState.isOptimistic && hasVisibleOfferBadge(myCard)) {
            logDebug('visible offer badge (⏳) without active credit -> cleared immediately');
            clearCredit();
            return;
        }

        if (cState.hasCredit && !cState.isOptimistic && !cState.badgeMissingTimer) {
            cState.badgeMissingTimer = setTimeout(() => {
                cState.badgeMissingTimer = null;
                const mc = getMyCard();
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
            // Під час оптимістичного взяття не стираємо стан старим знімком списку гравців
            if (!cState.isOptimistic && (cState.hasCredit || cState.isOptimisticRepay)) {
                logDebug('ws player list confirmed no credit -> cleared');
                clearCredit();
            }
            return;
        }
        applyAuthoritativeTurns(extracted.turns, 'ws', extracted.amountText);
    };

    M.recordCreditFromWS = function (data, eventTypes) {
        if (!data || typeof data !== 'object' || !cState.myNick) return;

        const eventNick = typeof data.nick === 'string' && data.nick.trim()
            ? data.nick.trim()
            : (typeof data.player?.nick === 'string' ? data.player.nick.trim() : '');
        if (eventNick && eventNick !== cState.myNick) return;

        const isCreditEvent = Array.isArray(eventTypes) &&
            eventTypes.some(t => /(credit|loan|borrow|repay|debt)/.test(t));

        if (!isCreditEvent && !(data.credit !== undefined || data.loan !== undefined)) {
            return;
        }

        logDebug('credit ws event', { eventTypes, data });

        // Помилки перевіряємо ДО перевірки repay, щоб credit_repay_error зробив відкат
        if (
            isCreditEvent &&
            Array.isArray(eventTypes) &&
            eventTypes.some(t => /(error|fail|deny|reject)/.test(t))
        ) {
            if (cState.isOptimistic) {
                logDebug('credit ws error -> rollback optimistic take', { eventTypes });
                clearCredit();
                return;
            }
            if (cState.isOptimisticRepay) {
                logDebug('credit ws error -> rollback optimistic repay', { eventTypes });
                restorePreRepayState();
                return;
            }
        }

        const extracted = extractCreditFromObject(data);
        if (extracted) {
            if (extracted.explicitNone) {
                if (!cState.isOptimistic) {
                    clearCredit();
                }
            } else {
                applyAuthoritativeTurns(extracted.turns, 'ws', extracted.amountText);
            }
            return;
        }

        if (
            !cState.isOptimistic &&
            isCreditEvent &&
            Array.isArray(eventTypes) &&
            eventTypes.some(t => /(repay|repaid|paid|payoff|close|settled)/.test(t))
        ) {
            logDebug('credit ws repay confirmed -> cleared', { eventTypes });
            clearCredit();
        }
    };

    M.resetCreditTracker = function () {
        cancelAllTimers();
        clearRepayMeta();
        cState.myNick = null;
        cState.hasCredit = false;
        cState.isOptimistic = false;
        cState.optimisticDecrements = 0;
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
