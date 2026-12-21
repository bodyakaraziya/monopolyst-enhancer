(function () {
    'use strict';

    const M = window.MonoMod;

    // Не включаємо active/isActive, бо часто це ознака поточного ходу, а не стану "живий"
    const ELIM_BOOL_KEYS = [
        'bankrupt', 'isBankrupt',
        'eliminated', 'isEliminated',
        'surrendered', 'isSurrendered',
        'resigned', 'isResigned',
        'forfeited', 'isForfeited',
        'dead', 'isDead',
        'defeated', 'isDefeated',
        'left', 'isLeft', 'hasLeft'
    ];

    const ELIM_STATUS_SET = new Set([
        'bankrupt', 'eliminated', 'surrendered', 'resigned',
        'forfeited', 'dead', 'defeated', 'left', 'out'
    ]);

    const ELIMINATION_EVENT_RE = /(bankrupt|eliminat|surrend|resign|give_?up|forfeit|defeat|player_left|player_kick|player_dead)/;
    const NON_ELIMINATION_HINT_RE = /(warning|warn|offer|hint|preview|prompt|confirm|dialog|modal)/;

    const eliminatedMap = new Map(); // nick -> 'dom' | 'ws'

    function logDebug(label, payload) {
        if (M.state.debug) {
            console.log('[MonoMod Elim] ' + label, payload);
        }
    }

    function normalizeNick(nick) {
        return typeof nick === 'string' ? nick.trim() : '';
    }

    function isCardEliminated(card) {
        return card.classList.contains('is-eliminated') ||
               Boolean(card.querySelector('.pc-av--eliminated, .pc-av-skull'));
    }

    function clearPlayerFromState(nick) {
        const state = M.state;
        let changed = false;

        if (state.playerPositions && nick in state.playerPositions) {
            delete state.playerPositions[nick];
            changed = true;
        }
        if (state.playerColors && nick in state.playerColors) {
            delete state.playerColors[nick];
            changed = true;
        }
        if (state.currentActiveNick === nick) {
            state.currentActiveNick = null;
            changed = true;
        }

        return changed;
    }

    M.isPlayerEliminated = function (nick) {
        const clean = normalizeNick(nick);
        return clean ? eliminatedMap.has(clean) : false;
    };

    M.isPlayerItemEliminated = function (item) {
        if (!item || typeof item !== 'object') return false;

        for (const key of ELIM_BOOL_KEYS) {
            if (item[key] === true) return true;
        }
        if (item.alive === false || item.isAlive === false) {
            return true;
        }

        const rawStatus = typeof item.status === 'string'
            ? item.status
            : (typeof item.state === 'string' ? item.state : '');

        const status = rawStatus.trim().toLowerCase();
        return Boolean(status && ELIM_STATUS_SET.has(status));
    };

    M.isEliminationEvent = function (eventTypes) {
        if (!Array.isArray(eventTypes) || eventTypes.length === 0) return false;
        return eventTypes.some(t => {
            if (typeof t !== 'string') return false;
            const lower = t.toLowerCase();
            if (NON_ELIMINATION_HINT_RE.test(lower)) return false;
            return ELIMINATION_EVENT_RE.test(lower);
        });
    };

    M.markPlayerEliminated = function (nick, source) {
        const clean = normalizeNick(nick);
        if (!clean) return false;

        const prevSource = eliminatedMap.get(clean);
        const isNew = !prevSource;

        // Підтвердження від DOM має пріоритет над WS-евристикою
        if (isNew || (source === 'dom' && prevSource !== 'dom')) {
            eliminatedMap.set(clean, source || 'ws');
        }

        const removedFromState = clearPlayerFromState(clean);
        if (isNew) {
            logDebug('marked eliminated', { nick: clean, source: source || 'ws' });
        }
        return isNew || removedFromState;
    };

    M.syncEliminatedFromDOM = function () {
        const panel = document.getElementById('playersPanel');
        if (!panel) return;

        let changed = false;
        const cards = panel.querySelectorAll('.pc-card[data-nick]');

        cards.forEach(card => {
            const nick = normalizeNick(card.getAttribute('data-nick'));
            if (!nick) return;

            if (isCardEliminated(card)) {
                if (M.markPlayerEliminated(nick, 'dom')) {
                    changed = true;
                }
            } else if (eliminatedMap.get(nick) === 'dom') {
                // Картка повернулась живою (почалась нова партія без повного reset)
                eliminatedMap.delete(nick);
                logDebug('player active again -> cleared', { nick });
            }
        });

        if (changed) {
            M.scheduleRender?.();
        }
    };

    M.resetEliminatedTracker = function () {
        eliminatedMap.clear();
    };

    M.initEliminatedTracker = function () {
        M.syncEliminatedFromDOM();
    };
})();
