(function () {
    'use strict';

    const M = window.MonoMod;
    let loggedPlayerKeys = false;

    function logDebug(label, payload) {
        if (M.state.debug) {
            console.log('[MonoMod WS] ' + label, payload);
        }
    }

    function applyPlayerList(list, fromNamedPlayerList) {
        const state = M.state;
        const validPlayers = list.filter(item => M.looksLikePlayerItem(item, !fromNamedPlayerList));
        if (validPlayers.length === 0) return false;

        M.recordPlayerMetaFromWS(validPlayers, fromNamedPlayerList);
        M.recordCreditPlayersFromWS?.(validPlayers);
        M.recordCreditOfferPlayersFromWS?.(validPlayers);


        if (M.state.debug && !loggedPlayerKeys) {
            loggedPlayerKeys = true;
            logDebug('sample player object keys', Object.keys(validPlayers[0]));
            logDebug('sample players', validPlayers.slice(0, 4));
        }

        let updated = false;

        validPlayers.forEach(item => {
            if (item.bankrupt || item.isBankrupt) {
                delete state.playerPositions[item.nick];
                updated = true;
            } else {
                const pos = M.extractPlayerPosition(item, fromNamedPlayerList);
                if (pos !== null) {
                    state.playerPositions[item.nick] = pos;
                    updated = true;
                }
            }

            const foundColor = M.extractPlayerColorFromObj(item);
            if (foundColor && !state.playerColors[item.nick]) {
                state.playerColors[item.nick] = foundColor;
            }
        });

        return updated;
    }

    M.scanAnyPlayers = function (obj, depth = 0) {
        if (!obj || typeof obj !== 'object' || depth > 5) return false;
        const state = M.state;
        let updated = false;

        if (typeof obj.activeNick === 'string' && obj.activeNick) {
            state.currentActiveNick = obj.activeNick;
            M.notifyActiveTurn?.(obj.activeNick);
            M.notifyOfferActiveTurn?.(obj.activeNick);

            updated = true;
        }

        if (Array.isArray(obj)) {
            if (applyPlayerList(obj, false)) updated = true;
        } else {
            Object.entries(obj).forEach(([key, val]) => {
                if (M.shouldSkipScanKey(key)) return;
                if (val && typeof val === 'object') {
                    if (M.scanAnyPlayers(val, depth + 1)) updated = true;
                }
            });
        }
        return updated;
    };

    M.processServerMessage = function (rawData) {
        try {
            if (typeof rawData !== 'string' || !rawData.startsWith('{')) return;
            const data = JSON.parse(rawData);
            const state = M.state;

            const eventTypes = M.getEventTypes(data);
            const isNonMove = M.isNonMoveEvent(eventTypes);
            const isMove = M.isMoveEvent(eventTypes);

            M.recordCreditFromWS?.(data, eventTypes);

            if ((eventTypes.includes('bankrupt') || eventTypes.includes('player_left')) && data.nick) {
                delete state.playerPositions[data.nick];
                delete state.playerColors[data.nick];
                logDebug('player removed', data.nick);
                M.scheduleRender();
                return;
            }

            let changed = false;

            if (!isNonMove && typeof data.activeNick === 'string' && data.activeNick) {
                state.currentActiveNick = data.activeNick;
                M.notifyActiveTurn?.(data.activeNick);
                M.notifyOfferActiveTurn?.(data.activeNick);
                changed = true;
            }

            if (eventTypes.includes('roll') && data.nick && M.isValidCellIndex(data.finalCell)) {
                state.playerPositions[data.nick] = data.finalCell;
                changed = true;
                logDebug('roll ->', { nick: data.nick, cell: data.finalCell });
            } else if (!isNonMove && data.nick) {
                const moveDest = isMove
                    ? (data.finalCell ?? data.toCell ?? data.newCell ?? data.cellId ?? data.pos ?? data.position ?? data.cell)
                    : (!M.hasNonMovePayload(data) ? (data.finalCell ?? data.toCell ?? data.newCell) : null);

                if (M.isValidCellIndex(moveDest)) {
                    state.playerPositions[data.nick] = moveDest;
                    changed = true;
                    logDebug('move ->', { types: eventTypes, nick: data.nick, cell: moveDest });
                }
            } else if (isNonMove && (data.cellId !== undefined || data.toCell !== undefined)) {
                logDebug('ignored non-move', { types: eventTypes, nick: data.nick, cellId: data.cellId });
            }

            const namedPlayers = M.findPlayerArray(data);
            if (namedPlayers) {
                if (applyPlayerList(namedPlayers, true)) {
                    changed = true;
                    logDebug('synced named players', namedPlayers.length);
                }
            } else if (rawData.length > 1000 && !isNonMove) {
                if (M.scanAnyPlayers(data)) {
                    changed = true;
                }
            }

            if (changed) {
                M.scheduleRender();
            }
        } catch (e) {
            console.error('[MonoMod WS]', e);
        }
    };
})();
