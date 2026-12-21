(function () {
    'use strict';

    const M = window.MonoMod;

    const GRACE_AFTER_TURN_END_MS = 900;
    const BADGE_GONE_CLEAR_MS = 1800;

    // Ключі можливих полів кулдауну кредиту у WebSocket-пакеті гравця
    const OFFER_TURNS_KEYS = [
        'creditCooldown', 'creditCooldownTurns', 'credit_cooldown', 'credit_cooldown_turns',
        'nextCreditTurns', 'next_credit_turns', 'creditOfferTurns', 'credit_offer_turns',
        'creditAvailableIn', 'credit_available_in', 'creditUnlockTurns', 'credit_unlock_turns',
        'loanCooldown', 'loan_cooldown', 'turnsUntilCredit', 'turnsToCredit', 'creditWaitTurns'
    ];

    const offerMap = new Map(); // nick -> OfferEntry
    let currentTurnNick = null;
    let currentTurnEpoch = 0;
    let loggedOfferKeys = false;

    function logDebug(label, payload) {
        if (M.state.debug) {
            console.log('[MonoMod CreditOffer] ' + label, payload);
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

    function formatCountdownUa(n, hasVash) {
        const mod100 = n % 100;
        const mod10 = n % 10;
        if (mod100 < 11 || mod100 > 14) {
            if (mod10 === 1) return hasVash ? (n + ' ваш хід') : (n + ' хід');
            if (mod10 >= 2 && mod10 <= 4) return hasVash ? (n + ' ваших ходи') : (n + ' ходи');
        }
        return hasVash ? (n + ' ваших ходів') : (n + ' ходів');
    }

    function buildPatchedTitle(template, turns) {
        if (!template) return '';
        let updated = template.replace(/(ще\s+)\d{1,3}/i, '$1' + turns);
        updated = updated.replace(
            /(через\s+)\d{1,3}\s+(?:(ваш(?:ого|их)?)\s+)?(?:ходів|ходи|хід|ходу)/i,
            (_, prefix, vashWord) => prefix + formatCountdownUa(turns, !!vashWord)
        );
        return updated;
    }

    function parseOfferBadge(badge) {
        const rawText = normalizeSpaces(badge.textContent);
        const rawTitle = normalizeSpaces(badge.getAttribute('title') || '');

        const textParts = rawText.match(/^(\D*?)(\d{1,3})(\D*)$/);
        const titleMatch = rawTitle.match(/(?:ще|через)\s*(\d{1,3})/i);

        let turns = null;
        if (titleMatch) {
            turns = Number(titleMatch[1]);
        } else if (textParts) {
            turns = Number(textParts[2]);
        }

        if (turns === null || !Number.isFinite(turns) || turns < 0) {
            return null;
        }

        return {
            turns,
            rawText,
            rawTitle,
            prefix: textParts ? textParts[1] : '⏳',
            suffix: textParts ? textParts[3] : ''
        };
    }

    function setBadgeHidden(badge, hidden) {
        if (!badge) return;
        if (hidden) {
            if (badge.dataset.monoOfferHidden !== '1') {
                badge.dataset.monoOfferHidden = '1';
            }
            if (!badge.hidden) {
                badge.hidden = true;
            }
            if (
                badge.style.getPropertyValue('display') !== 'none' ||
                badge.style.getPropertyPriority('display') !== 'important'
            ) {
                badge.style.setProperty('display', 'none', 'important');
            }
        } else {
            if (badge.dataset.monoOfferHidden) {
                delete badge.dataset.monoOfferHidden;
            }
            if (badge.hidden) {
                badge.hidden = false;
            }
            if (badge.style.getPropertyValue('display') === 'none') {
                badge.style.removeProperty('display');
            }
        }
    }

    function getOrCreateEntry(nick) {
        let entry = offerMap.get(nick);
        if (!entry) {
            entry = {
                nick,
                effectiveTurns: null,
                lastRawDomTurns: null,
                lastRawWsTurns: null,
                lastSyncAt: 0,
                isEstimated: false,
                prefix: '⏳',
                suffix: '',
                rawTitleTemplate: '',
                lastWrittenText: null,
                lastWrittenTitle: null,
                lastDecrementedEpoch: -1,
                turnEndTimer: null,
                missingTimer: null
            };
            offerMap.set(nick, entry);
        }
        return entry;
    }

    function cancelEntryTimers(entry) {
        if (entry.turnEndTimer) {
            clearTimeout(entry.turnEndTimer);
            entry.turnEndTimer = null;
        }
        if (entry.missingTimer) {
            clearTimeout(entry.missingTimer);
            entry.missingTimer = null;
        }
    }

    function deleteEntry(nick) {
        const entry = offerMap.get(nick);
        if (!entry) return;
        cancelEntryTimers(entry);
        offerMap.delete(nick);
    }

    function findOfferBadgeForNick(nick) {
        const panel = document.getElementById('playersPanel');
        if (!panel) return null;
        const cards = panel.querySelectorAll('.pc-card:not(.is-eliminated)[data-nick]');
        for (const card of cards) {
            if (card.getAttribute('data-nick')?.trim() === nick) {
                return card.querySelector('.pc-credit-badge--offer');
            }
        }
        return null;
    }

    function applyDomPatch(badge, entry) {
        if (!badge || entry.effectiveTurns === null) return;

        // Коли дійшло до 0 — просто приховуємо бейдж, не чіпаючи текст під ним
        if (entry.effectiveTurns <= 0) {
            entry.lastWrittenText = normalizeSpaces(badge.textContent);
            entry.lastWrittenTitle = normalizeSpaces(badge.getAttribute('title') || '');
            if (badge.dataset.monoOfferPatched) {
                delete badge.dataset.monoOfferPatched;
            }
            setBadgeHidden(badge, true);
            return;
        }

        setBadgeHidden(badge, false);

        const nextText = entry.prefix + entry.effectiveTurns + entry.suffix;
        const nextTitle = entry.rawTitleTemplate
            ? buildPatchedTitle(entry.rawTitleTemplate, entry.effectiveTurns)
            : '';

        entry.lastWrittenText = nextText;
        entry.lastWrittenTitle = nextTitle;
        badge.dataset.monoOfferPatched = '1';

        if (normalizeSpaces(badge.textContent) !== nextText) {
            badge.textContent = nextText;
        }
        if (nextTitle && normalizeSpaces(badge.getAttribute('title') || '') !== nextTitle) {
            badge.setAttribute('title', nextTitle);
        }
    }

    function applyAuthoritativeOffer(entry, turns, source, domMeta) {
        if (entry.missingTimer) {
            clearTimeout(entry.missingTimer);
            entry.missingTimer = null;
        }

        if (domMeta) {
            entry.prefix = domMeta.prefix;
            entry.suffix = domMeta.suffix;
            if (domMeta.rawTitle) entry.rawTitleTemplate = domMeta.rawTitle;
        }

        if (source === 'dom') {
            if (entry.lastRawDomTurns === turns) return false;
            entry.lastRawDomTurns = turns;
        } else if (source === 'ws') {
            if (entry.lastRawWsTurns === turns) return false;
            entry.lastRawWsTurns = turns;
        }

        if (entry.turnEndTimer) {
            clearTimeout(entry.turnEndTimer);
            entry.turnEndTimer = null;
        }

        entry.effectiveTurns = turns;
        entry.lastSyncAt = Date.now();
        entry.isEstimated = false;
        logDebug('synced ' + entry.nick + ' from ' + source, { turns });
        return true;
    }

    M.notifyOfferActiveTurn = function (nick) {
        if (!nick || typeof nick !== 'string') return;
        const cleanNick = nick.trim();
        if (!cleanNick || cleanNick === currentTurnNick) return;

        const prevNick = currentTurnNick;
        const prevEpoch = currentTurnEpoch;

        currentTurnNick = cleanNick;
        currentTurnEpoch++;

        if (!prevNick) return;
        const prevEntry = offerMap.get(prevNick);
        if (!prevEntry || prevEntry.effectiveTurns === null || prevEntry.effectiveTurns <= 0) return;

        const turnEndedAt = Date.now();
        if (prevEntry.turnEndTimer) {
            clearTimeout(prevEntry.turnEndTimer);
        }

        prevEntry.turnEndTimer = setTimeout(() => {
            prevEntry.turnEndTimer = null;

            // Захист від короткого мерехтіння .is-turn або якщо сервер уже оновив значення
            if (currentTurnNick === prevNick) return;
            if (prevEntry.lastDecrementedEpoch === prevEpoch) return;
            if (prevEntry.effectiveTurns === null || prevEntry.effectiveTurns <= 0 || prevEntry.lastSyncAt >= turnEndedAt) return;

            prevEntry.lastDecrementedEpoch = prevEpoch;
            prevEntry.effectiveTurns = Math.max(0, prevEntry.effectiveTurns - 1);
            prevEntry.isEstimated = true;

            logDebug(
                prevEntry.effectiveTurns === 0
                    ? 'reached 0 -> hiding badge for ' + prevNick
                    : 'DOM stayed frozen -> local decrement for ' + prevNick,
                {
                    newTurns: prevEntry.effectiveTurns,
                    domStillShows: prevEntry.lastRawDomTurns
                }
            );

            const liveBadge = findOfferBadgeForNick(prevNick);
            if (liveBadge) {
                applyDomPatch(liveBadge, prevEntry);
            }
        }, GRACE_AFTER_TURN_END_MS);
    };

    M.syncCreditOfferFromDOM = function () {
        const panel = document.getElementById('playersPanel');
        if (!panel) return;

        const cards = panel.querySelectorAll('.pc-card[data-nick]');
        const activeBadgesNicks = new Set();
        let turnNick = null;

        cards.forEach(card => {
            const nick = card.getAttribute('data-nick')?.trim();
            if (!nick) return;

            if (card.classList.contains('is-eliminated')) {
                deleteEntry(nick);
                return;
            }

            if (card.classList.contains('is-turn')) {
                turnNick = nick;
            }

            const badge = card.querySelector('.pc-credit-badge--offer');
            if (!badge) return;

            activeBadgesNicks.add(nick);
            const entry = offerMap.get(nick);

            const curText = normalizeSpaces(badge.textContent);
            const curTitle = normalizeSpaces(badge.getAttribute('title') || '');

            // Ігноруємо власну зміну (текст або приховування), щоб не створити цикл MutationObserver
            if (
                entry &&
                entry.effectiveTurns === 0 &&
                badge.dataset.monoOfferHidden === '1' &&
                curText === entry.lastWrittenText &&
                curTitle === entry.lastWrittenTitle
            ) {
                setBadgeHidden(badge, true);
                return;
            }

            if (
                entry &&
                badge.dataset.monoOfferPatched === '1' &&
                curText === entry.lastWrittenText &&
                curTitle === entry.lastWrittenTitle
            ) {
                return;
            }

            const parsed = parseOfferBadge(badge);
            if (!parsed) return;

            const target = entry || getOrCreateEntry(nick);
            const isSameFrozenRaw = target.lastRawDomTurns === parsed.turns;

            if (isSameFrozenRaw) {
                // Сайт повторно відрендерив те саме "заморожене" значення — тримаємо нашу поправку (або приховуємо)
                target.prefix = parsed.prefix;
                target.suffix = parsed.suffix;
                if (parsed.rawTitle) target.rawTitleTemplate = parsed.rawTitle;

                if (
                    target.effectiveTurns !== null &&
                    (target.effectiveTurns <= 0 || target.isEstimated || target.effectiveTurns !== parsed.turns)
                ) {
                    applyDomPatch(badge, target);
                }
                return;
            }

            // Гра сама оновила число: 0 -> ховаємо, > 0 -> показуємо без правок
            applyAuthoritativeOffer(target, parsed.turns, 'dom', parsed);
            if (target.effectiveTurns <= 0) {
                applyDomPatch(badge, target);
            } else {
                setBadgeHidden(badge, false);
                if (badge.dataset.monoOfferPatched) {
                    delete badge.dataset.monoOfferPatched;
                }
            }
        });

        if (turnNick) {
            M.notifyOfferActiveTurn(turnNick);
        }

        // Прибираємо запис, якщо бейдж реально зник із DOM
        offerMap.forEach((entry, nick) => {
            if (activeBadgesNicks.has(nick)) return;
            if (entry.missingTimer) return;

            entry.missingTimer = setTimeout(() => {
                entry.missingTimer = null;
                if (!findOfferBadgeForNick(nick)) {
                    logDebug('offer badge disappeared -> cleared ' + nick);
                    deleteEntry(nick);
                }
            }, BADGE_GONE_CLEAR_MS);
        });
    };

    M.recordCreditOfferPlayersFromWS = function (validPlayers) {
        if (!Array.isArray(validPlayers)) return;

        validPlayers.forEach(item => {
            const nick = typeof item?.nick === 'string' ? item.nick.trim() : '';
            if (!nick) return;

            if (M.state.debug && !loggedOfferKeys) {
                const interesting = Object.keys(item).filter(k => /credit|loan|cooldown|offer|unlock|next/i.test(k));
                if (interesting.length > 0) {
                    loggedOfferKeys = true;
                    logDebug('player offer-like keys', interesting.reduce((acc, k) => {
                        acc[k] = item[k];
                        return acc;
                    }, {}));
                }
            }

            for (const key of OFFER_TURNS_KEYS) {
                if (!(key in item)) continue;
                const val = parseNonNegativeInt(item[key]);
                if (val === null) continue;

                const entry = getOrCreateEntry(nick);
                if (applyAuthoritativeOffer(entry, val, 'ws', null)) {
                    const liveBadge = findOfferBadgeForNick(nick);
                    if (liveBadge) {
                        if (entry.effectiveTurns <= 0 || entry.lastRawDomTurns !== val) {
                            applyDomPatch(liveBadge, entry);
                        } else {
                            setBadgeHidden(liveBadge, false);
                            if (liveBadge.dataset.monoOfferPatched) {
                                delete liveBadge.dataset.monoOfferPatched;
                            }
                        }
                    }
                }
                break;
            }
        });
    };

    M.resetCreditOfferTracker = function () {
        offerMap.forEach(entry => cancelEntryTimers(entry));
        offerMap.clear();
        currentTurnNick = null;
        currentTurnEpoch = 0;
        loggedOfferKeys = false;
    };

    M.initCreditOfferTracker = function () {
        M.syncCreditOfferFromDOM();
    };
})();
