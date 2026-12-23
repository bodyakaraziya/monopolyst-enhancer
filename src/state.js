(function () {
    'use strict';

    const M = (window.MonoMod = window.MonoMod || {});

    M.FALLBACK_COLOR = '#ec4899';
    const NON_ACTIVE_SETTLE_MS = 4500;
    const pendingTimers = new Map();

    M.state = {
        playerPositions: {},
        pendingTargets: {},
        playerColors: {},
        playerMeta: {},
        wsRosterOrder: [],
        lockedTeamNumbers: {},
        lockedTeamSources: {},
        lockedTeamSizes: {},
        currentActiveNick: null,
        myNick: null,
        lastUrl: location.href,
        lastRosterKey: '',
        renderScheduled: false,
        debug: false
    };

    function clearTimer(nick) {
        const timerId = pendingTimers.get(nick);
        if (timerId) {
            clearTimeout(timerId);
            pendingTimers.delete(nick);
        }
    }

    M.clearPendingTarget = function (nick) {
        if (!nick) return;
        clearTimer(nick);
        delete M.state.pendingTargets[nick];
    };

    M.clearAllPendingTargets = function () {
        pendingTimers.forEach(id => clearTimeout(id));
        pendingTimers.clear();
        M.state.pendingTargets = {};
    };

    M.setPendingTarget = function (nick, cellId, isNewRoll) {
        if (!nick || typeof cellId !== 'number') return;

        const prev = M.state.pendingTargets[nick];
        // Повторний кидок (дубль) у межах того самого ходу: попередня ціль стає поточною позицією
        if (isNewRoll && prev && typeof prev.cellId === 'number' && prev.cellId !== cellId) {
            M.state.playerPositions[nick] = prev.cellId;
        }

        clearTimer(nick);

        const isActiveNow = !M.state.currentActiveNick || M.state.currentActiveNick === nick;
        const setAt = Date.now();
        const keepUntilMs = isActiveNow ? 0 : setAt + NON_ACTIVE_SETTLE_MS;

        M.state.pendingTargets[nick] = { cellId, setAt, keepUntilMs };

        if (!isActiveNow) {
            const timerId = setTimeout(() => {
                pendingTimers.delete(nick);
                const cur = M.state.pendingTargets[nick];
                if (!cur || cur.setAt !== setAt) return;
                // Захист від мікро-гонки WS/DOM, якщо гравець усе ж став активним
                if (M.state.currentActiveNick === nick) {
                    cur.keepUntilMs = 0;
                    return;
                }
                M.state.playerPositions[nick] = cur.cellId;
                delete M.state.pendingTargets[nick];
                M.scheduleRender?.();
            }, NON_ACTIVE_SETTLE_MS);
            pendingTimers.set(nick, timerId);
        }
    };

    M.commitPendingTargetsExcept = function (activeNick) {
        if (!activeNick) return false;
        let changed = false;
        const now = Date.now();

        Object.entries(M.state.pendingTargets).forEach(([nick, target]) => {
            if (nick === activeNick) return;
            if (target && target.keepUntilMs && now < target.keepUntilMs) return;
            if (target && typeof target.cellId === 'number') {
                M.state.playerPositions[nick] = target.cellId;
            }
            clearTimer(nick);
            delete M.state.pendingTargets[nick];
            changed = true;
        });

        return changed;
    };

    M.clearBoardMarkers = function () {
        document.querySelectorAll('.cell.player-here, .cell.player-active-turn').forEach(el => {
            el.classList.remove('player-here', 'player-active-turn');
            el.style.removeProperty('--p-color');
        });
        document.querySelectorAll('.my-neon-arrow-wrap').forEach(el => el.remove());
    };

    M.resetTeamState = function () {
        M.state.playerMeta = {};
        M.state.wsRosterOrder = [];
        M.state.lockedTeamNumbers = {};
        M.state.lockedTeamSources = {};
        M.state.lockedTeamSizes = {};
    };

    M.resetAllMarkers = function () {
        M.clearAllPendingTargets();
        M.state.playerPositions = {};
        M.state.playerColors = {};
        M.state.currentActiveNick = null;
        M.state.myNick = null;
        M.state.lastRosterKey = '';
        M.resetTeamState();
        M.clearBoardMarkers();
    };
})();
