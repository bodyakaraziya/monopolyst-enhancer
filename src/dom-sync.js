(function () {
    'use strict';

    const M = window.MonoMod;

    function buildTeamGroups(panel, domNicks, cardHints) {
        const state = M.state;
        const teamRows = Array.from(panel.querySelectorAll('.pc-team-row'));

        if (teamRows.length > 0) {
            const rowGroups = [];
            teamRows.forEach(row => {
                const rowNicks = Array.from(row.querySelectorAll('.pc-card[data-nick]'))
                    .map(c => c.getAttribute('data-nick')?.trim())
                    .filter(Boolean);
                if (rowNicks.length > 0) rowGroups.push(rowNicks);
            });

            if (rowGroups.some(g => g.length > 1)) {
                return rowGroups;
            }
        }

        // Резервне групування, якщо немає .pc-team-row або в ньому по 1 картці
        const buckets = new Map();
        domNicks.forEach(nick => {
            const meta = state.playerMeta[nick];
            const hint = cardHints[nick];
            const key = (meta && meta.teamKey) ||
                        (hint && hint.dataTeamKey) ||
                        state.playerColors[nick] ||
                        ('single:' + nick);
            if (!buckets.has(key)) buckets.set(key, []);
            buckets.get(key).push(nick);
        });
        return Array.from(buckets.values());
    }

    M.syncFromDOM = function () {
        const panel = document.getElementById('playersPanel');
        if (!panel) return { teamNumbers: {}, validNicks: null, myNick: M.state.myNick || null };

        const cards = Array.from(panel.querySelectorAll('.pc-card[data-nick]'));
        if (cards.length === 0) return { teamNumbers: {}, validNicks: null, myNick: M.state.myNick || null };

        const isTeams = panel.classList.contains('players-panel--teams') ||
                        panel.querySelector('.pc-team-row') !== null;

        const domNicks = [];
        const domColors = {};
        const cardHints = {};
        let domActiveNick = null;
        let domMyNick = null;

        cards.forEach(card => {
            const nick = card.getAttribute('data-nick')?.trim();
            if (!nick) return;
            domNicks.push(nick);

            cardHints[nick] = M.readCardDomHints(card);

            if (card.classList.contains('is-turn')) {
                domActiveNick = nick;
            }
            if (card.classList.contains('is-me')) {
                domMyNick = nick;
            }

            const tokenDot = card.querySelector('.pc-token-dot');
            const av = card.querySelector('.pc-av');
            const candidates = [
                card.style.getPropertyValue('--pc-color'),
                tokenDot ? tokenDot.style.backgroundColor : '',
                av ? av.style.backgroundColor : ''
            ];

            for (const c of candidates) {
                const norm = M.normalizeColor(c);
                if (norm) {
                    domColors[nick] = norm;
                    break;
                }
            }
        });

        const state = M.state;
        const rosterKey = (isTeams ? 'T:' : 'S:') + domNicks.slice().sort().join('|');

        if (state.lastRosterKey && state.lastRosterKey !== rosterKey) {
            const sameMode = state.lastRosterKey.startsWith(isTeams ? 'T:' : 'S:');
            const prevNicks = state.lastRosterKey.slice(2).split('|').filter(Boolean);
            const hasOverlap = domNicks.some(n => prevNicks.includes(n));

            // Скидаємо все при зміні режиму (Соло <-> Команди) або повністю новому складі столу
            if (!sameMode || (prevNicks.length > 0 && !hasOverlap)) {
                M.clearAllPendingTargets?.();
                state.playerPositions = {};
                state.playerColors = {};
                state.currentActiveNick = null;
                M.resetTeamState();
            }
        }
        state.lastRosterKey = rosterKey;

        // Прибираємо з дошки тих, хто вибув, але НЕ скидаємо lockedTeamNumbers,
        // щоб напарник зберіг свій оригінальний номер у команді
        const nickSet = new Set(domNicks);
        Object.keys(state.playerPositions).forEach(n => {
            if (!nickSet.has(n)) delete state.playerPositions[n];
        });
        Object.keys(state.pendingTargets).forEach(n => {
            if (!nickSet.has(n)) M.clearPendingTarget?.(n);
        });
        Object.keys(state.playerColors).forEach(n => {
            if (!nickSet.has(n)) delete state.playerColors[n];
        });

        Object.assign(state.playerColors, domColors);
        state.myNick = domMyNick;

        if (domActiveNick) {
            if (state.currentActiveNick !== domActiveNick) {
                M.commitPendingTargetsExcept?.(domActiveNick);
            }
            state.currentActiveNick = domActiveNick;
        }

        const domGroups = isTeams ? buildTeamGroups(panel, domNicks, cardHints) : [];
        const teamNumbers = M.resolveTeamNumbers(domGroups, isTeams, cardHints);

        return { teamNumbers, validNicks: nickSet, myNick: domMyNick };
    };

    M.initObserver = function () {
        if (!document.body) return;
        const observer = new MutationObserver(mutations => {
            for (const m of mutations) {
                const target = m.target;
                if (target && target.nodeType === 1) {
                    if (target.id === 'playersPanel' || target.closest?.('#playersPanel')) {
                        M.scheduleRender();
                        return;
                    }
                    if (target.classList.contains('my-neon-arrow-wrap') || target.classList.contains('cell')) {
                        continue;
                    }
                }
                for (const node of m.addedNodes) {
                    if (node.nodeType === 1 && (node.id === 'playersPanel' || node.querySelector?.('#playersPanel'))) {
                        M.scheduleRender();
                        return;
                    }
                }
                for (const node of m.removedNodes) {
                    if (node.nodeType === 1 && (node.id === 'playersPanel' || node.querySelector?.('#playersPanel'))) {
                        M.scheduleRender();
                        return;
                    }
                }
            }
        });
        observer.observe(document.body, {
            childList: true,
            subtree: true,
            attributes: true,
            attributeFilter: ['class', 'style']
        });
    };
})();
