(function () {
    'use strict';

    const M = window.MonoMod;

    function allowsNick(mode, nick, myNick) {
        if (mode === 'none') return false;
        if (mode === 'me') return Boolean(myNick) && nick === myNick;
        return true;
    }

    M.renderBoardHighlights = function () {
        const currentMode = M.settings?.currentPosMode || 'all';
        const targetMode = M.settings?.targetCellMode || 'all';

        if (currentMode === 'none' && targetMode === 'none') {
            M.clearBoardMarkers();
            return;
        }

        const state = M.state;
        const { teamNumbers, validNicks, myNick } = M.syncFromDOM();
        const effectiveMyNick = myNick || state.myNick || null;

        M.clearBoardMarkers();
        M.resetArrowIds();

        const cellOccupants = {};
        const allNicks = new Set([
            ...Object.keys(state.playerPositions),
            ...Object.keys(state.pendingTargets)
        ]);

        allNicks.forEach(nick => {
            if (validNicks && !validNicks.has(nick)) return;

            const target = state.pendingTargets[nick];
            const hasTarget = target && typeof target.cellId === 'number';
            const currentCell = state.playerPositions[nick];
            const hasCurrent = typeof currentCell === 'number';

            let chosenCell = null;
            if (hasTarget && allowsNick(targetMode, nick, effectiveMyNick)) {
                chosenCell = target.cellId;
            } else if (hasCurrent && allowsNick(currentMode, nick, effectiveMyNick)) {
                chosenCell = currentCell;
            }

            if (chosenCell === null) return;
            if (!cellOccupants[chosenCell]) cellOccupants[chosenCell] = [];
            cellOccupants[chosenCell].push(nick);
        });

        const bounds = Object.keys(cellOccupants).length > 0 ? M.getBoardBounds() : null;

        Object.entries(cellOccupants).forEach(([cellId, nicks]) => {
            const cellEl = document.querySelector('.cell[data-cell-id="' + cellId + '"]');
            if (!cellEl) return;

            nicks.sort((a, b) => {
                if (a === state.currentActiveNick) return -1;
                if (b === state.currentActiveNick) return 1;
                return (state.playerColors[a] || '').localeCompare(state.playerColors[b] || '') ||
                       (teamNumbers[a] || 0) - (teamNumbers[b] || 0);
            });

            const primaryNick = nicks[0];
            const isCellActive = primaryNick === state.currentActiveNick;
            const primaryColor = state.playerColors[primaryNick] || M.FALLBACK_COLOR;

            cellEl.style.setProperty('--p-color', primaryColor);
            cellEl.classList.add(isCellActive ? 'player-active-turn' : 'player-here');

            const placement = M.detectCellPlacement(cellEl, bounds);
            const wrap = document.createElement('div');
            wrap.className = 'my-neon-arrow-wrap pos-' + placement + (nicks.length >= 3 ? ' is-crowded' : '');

            nicks.forEach(nick => {
                const isActive = nick === state.currentActiveNick;
                const pColor = state.playerColors[nick] || M.FALLBACK_COLOR;
                const teamNum = teamNumbers[nick];

                const arrow = document.createElement('div');
                arrow.className = 'my-neon-arrow' + (isActive ? ' is-active' : '');
                arrow.dataset.nick = nick;
                arrow.style.setProperty('--p-color', pColor);

                const glyph = document.createElement('span');
                glyph.className = 'my-arrow-glyph';
                glyph.appendChild(M.createArrowElement(isActive));
                arrow.appendChild(glyph);

                if (teamNum) {
                    const numBadge = document.createElement('span');
                    numBadge.className = 'my-arrow-num';
                    numBadge.style.setProperty('--p-color', pColor);
                    numBadge.style.setProperty('--badge-text', M.getContrastColor(pColor));
                    numBadge.textContent = String(teamNum);
                    arrow.appendChild(numBadge);
                }

                wrap.appendChild(arrow);
            });

            cellEl.appendChild(wrap);
        });
    };

    M.scheduleRender = function () {
        if (M.state.renderScheduled) return;
        M.state.renderScheduled = true;
        requestAnimationFrame(() => {
            M.state.renderScheduled = false;
            M.renderBoardHighlights();
        });
    };
})();
