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
            const nick = typeof item?.nick === 'string' ? item.nick.trim() : '';
            if (!nick) return;

            const isElimNow = M.isPlayerItemEliminated
                ? M.isPlayerItemEliminated(item)
                : Boolean(item.bankrupt || item.isBankrupt);

            if (isElimNow) {
                if (M.markPlayerEliminated?.(nick, 'ws')) {
                    M.clearPendingTarget?.(nick);
                    updated = true;
                } else if (nick in state.playerPositions || nick in state.pendingTargets) {
                    delete state.playerPositions[nick];
                    M.clearPendingTarget?.(nick);
                    delete state.playerColors[nick];
                    updated = true;
                }
                return;
            }

            // Не даємо старим WS-пакетам повернути стрілку вже вибулому гравцю
            if (M.isPlayerEliminated?.(nick)) {
                if (nick in state.playerPositions || nick in state.pendingTargets || nick in state.playerColors) {
                    delete state.playerPositions[nick];
                    M.clearPendingTarget?.(nick);
                    delete state.playerColors[nick];
                    updated = true;
                }
                return;
            }

            const pos = M.extractPlayerPosition(item, fromNamedPlayerList);
            if (pos !== null) {
                const pending = state.pendingTargets[nick];
                if (pending) {
                    // Поки триває хід, сервер у players часто вже пише фінальну клітинку —
                    // не перезаписуємо стару позицію, а оновлюємо ціль, якщо вона ще змінилась
                    if (pos !== pending.cellId && pos !== state.playerPositions[nick]) {
                        pending.cellId = pos;
                        updated = true;
                    }
                } else {
                    state.playerPositions[nick] = pos;
                    updated = true;
                }
            }

            const foundColor = M.extractPlayerColorFromObj(item);
            if (foundColor && !state.playerColors[nick]) {
                state.playerColors[nick] = foundColor;
            }
        });

        return updated;
    }

    M.scanAnyPlayers = function (obj, depth = 0) {
        if (!obj || typeof obj !== 'object' || depth > 5) return false;
        const state = M.state;
        let updated = false;

        if (typeof obj.activeNick === 'string' && obj.activeNick) {
            const activeNick = obj.activeNick.trim();
            if (activeNick && !M.isPlayerEliminated?.(activeNick)) {
                if (state.currentActiveNick !== activeNick) {
                    M.commitPendingTargetsExcept?.(activeNick);
                }
                state.currentActiveNick = activeNick;
                M.notifyActiveTurn?.(activeNick);
                M.notifyOfferActiveTurn?.(activeNick);
                updated = true;
            }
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
            M.recordTimerFromWS?.(data, eventTypes);

            let changed = false;

            const isElimEvent = M.isEliminationEvent
                ? M.isEliminationEvent(eventTypes)
                : (eventTypes.includes('bankrupt') || eventTypes.includes('player_left'));

            const elimNick = typeof data.nick === 'string' && data.nick.trim()
                ? data.nick.trim()
                : (typeof data.player?.nick === 'string' ? data.player.nick.trim() : '');

            if (isElimEvent && elimNick) {
                if (M.markPlayerEliminated?.(elimNick, 'ws')) {
                    M.clearPendingTarget?.(elimNick);
                    changed = true;
                } else {
                    delete state.playerPositions[elimNick];
                    M.clearPendingTarget?.(elimNick);
                    delete state.playerColors[elimNick];
                    changed = true;
                }
                logDebug('player removed', { types: eventTypes, nick: elimNick });
            }

            if (!isNonMove && typeof data.activeNick === 'string' && data.activeNick) {
                const activeNick = data.activeNick.trim();
                if (activeNick && !M.isPlayerEliminated?.(activeNick)) {
                    if (state.currentActiveNick !== activeNick) {
                        M.commitPendingTargetsExcept?.(activeNick);
                    }
                    state.currentActiveNick = activeNick;
                    M.notifyActiveTurn?.(activeNick);
                    M.notifyOfferActiveTurn?.(activeNick);
                    changed = true;
                }
            }

            const eventNick = typeof data.nick === 'string' ? data.nick.trim() : '';
            const nickIsEliminated = eventNick && M.isPlayerEliminated?.(eventNick);

            if (!nickIsEliminated && eventTypes.includes('roll') && eventNick && M.isValidCellIndex(data.finalCell)) {
                const fromCell = data.fromCell ?? data.oldCell ?? data.prevCell;
                if (!(eventNick in state.playerPositions) && M.isValidCellIndex(fromCell)) {
                    state.playerPositions[eventNick] = fromCell;
                }
                M.setPendingTarget?.(eventNick, data.finalCell, true);
                changed = true;
                logDebug('roll target ->', { nick: eventNick, cell: data.finalCell });
            } else if (!nickIsEliminated && !isNonMove && eventNick) {
                const moveDest = isMove
                    ? (data.finalCell ?? data.toCell ?? data.newCell ?? data.cellId ?? data.pos ?? data.position ?? data.cell)
                    : (!M.hasNonMovePayload(data) ? (data.finalCell ?? data.toCell ?? data.newCell) : null);

                if (M.isValidCellIndex(moveDest)) {
                    const fromCell = data.fromCell ?? data.oldCell ?? data.prevCell;
                    if (!(eventNick in state.playerPositions) && M.isValidCellIndex(fromCell)) {
                        state.playerPositions[eventNick] = fromCell;
                    }
                    M.setPendingTarget?.(eventNick, moveDest, false);
                    changed = true;
                    logDebug('move target ->', { types: eventTypes, nick: eventNick, cell: moveDest });
                }
            } else if (isNonMove && (data.cellId !== undefined || data.toCell !== undefined)) {
                logDebug('ignored non-move', { types: eventTypes, nick: eventNick, cellId: data.cellId });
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
