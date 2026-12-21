(function () {
    'use strict';

    const M = window.MonoMod;

    // Пріоритет джерел нумерації в межах однієї команди (вище = точніше)
    const SRC = {
        NONE: 0,
        DOM_ROW: 1,
        WS_ROSTER: 2,
        DOM_AV: 3,
        WS_SEAT: 4,
        WS_TEAM_SLOT: 5
    };

    const TEAM_KEY_FIELDS = [
        'teamId', 'team_id', 'teamIndex', 'team_index',
        'team', 'teamNum', 'teamNumber', 'team_num',
        'groupId', 'group'
    ];

    const TEAM_SLOT_FIELDS = [
        'teamSlot', 'team_slot', 'slotInTeam', 'slot_in_team',
        'memberIndex', 'member_index', 'memberNum', 'member_num',
        'teamMemberIndex', 'teamMemberNumber', 'memberNumber',
        'teamPos', 'team_pos', 'teamOrder', 'team_order',
        'inTeamIndex', 'subIndex'
    ];

    const GAME_SEAT_FIELDS = [
        'seat', 'seatIndex', 'seat_index', 'slot',
        'playerIndex', 'player_index', 'playerNum', 'playerNumber',
        'order', 'index', 'idx', 'number', 'num'
    ];

    function parseNonNegativeInt(val) {
        if (typeof val === 'number' && Number.isFinite(val) && val >= 0) {
            return val;
        }
        if (typeof val === 'string') {
            const trimmed = val.trim();
            if (/^\d{1,3}$/.test(trimmed)) {
                return Number(trimmed);
            }
        }
        return null;
    }

    function normalizeTeamKey(val) {
        if (typeof val === 'number' && Number.isFinite(val)) return 'num:' + val;
        if (typeof val === 'string' && val.trim()) return 'str:' + val.trim().toLowerCase();
        if (val && typeof val === 'object') {
            const nested = val.id ?? val.index ?? val.num ?? val.number ?? val.name;
            if (typeof nested === 'number' && Number.isFinite(nested)) return 'num:' + nested;
            if (typeof nested === 'string' && nested.trim()) return 'str:' + nested.trim().toLowerCase();
        }
        return null;
    }

    function firstTeamKey(obj) {
        for (const field of TEAM_KEY_FIELDS) {
            const key = normalizeTeamKey(obj[field]);
            if (key !== null) return key;
        }
        return null;
    }

    function firstNumber(obj, fields) {
        for (const field of fields) {
            const num = parseNonNegativeInt(obj[field]);
            if (num !== null) return num;
        }
        return null;
    }

    M.readCardDomHints = function (card) {
        const hints = {
            avNum: null,
            dataTeamKey: null,
            dataSlot: null,
            dataSeat: null
        };

        // Беремо тільки чисті цифри з .pc-av, пропускаючи емодзі ботів
        const av = card.querySelector('.pc-av:not(.pc-av--emoji)');
        if (av) {
            const txt = (av.textContent || '').trim();
            if (/^\d{1,2}$/.test(txt)) {
                hints.avNum = Number(txt);
            }
        }

        const ds = card.dataset || {};
        hints.dataTeamKey = normalizeTeamKey(
            ds.teamId ?? ds.teamIndex ?? ds.team ?? ds.teamNum ?? ds.group
        );
        hints.dataSlot = parseNonNegativeInt(
            ds.teamSlot ?? ds.slotInTeam ?? ds.memberIndex ?? ds.memberNum ?? ds.teamPos ?? ds.teamOrder
        );
        hints.dataSeat = parseNonNegativeInt(
            ds.seat ?? ds.seatIndex ?? ds.slot ?? ds.playerIndex ?? ds.playerNum ?? ds.order ?? ds.index
        );

        return hints;
    };

    M.recordPlayerMetaFromWS = function (validPlayers, fromNamedPlayerList) {
        if (!Array.isArray(validPlayers) || validPlayers.length === 0) return;
        const state = M.state;

        // Початковий порядок гравців із сервера фіксуємо один раз (не перезаписуємо на ходах)
        if (fromNamedPlayerList && validPlayers.length >= 2 && validPlayers.length > state.wsRosterOrder.length) {
            state.wsRosterOrder = validPlayers.map(p => p.nick.trim());
        }

        validPlayers.forEach(item => {
            const nick = item.nick.trim();
            if (!nick) return;

            const existing = state.playerMeta[nick] || {
                teamKey: null,
                teamSlot: null,
                seatIndex: null
            };

            const teamKey = firstTeamKey(item);
            const teamSlot = firstNumber(item, TEAM_SLOT_FIELDS);
            const seatIndex = firstNumber(item, GAME_SEAT_FIELDS);

            if (existing.teamKey === null && teamKey !== null) existing.teamKey = teamKey;
            if (existing.teamSlot === null && teamSlot !== null) existing.teamSlot = teamSlot;
            if (existing.seatIndex === null && seatIndex !== null) existing.seatIndex = seatIndex;

            state.playerMeta[nick] = existing;
        });
    };

    // Повертає відсортований список ніків, якщо ВСІ гравці команди мають РІЗНІ значення.
    // Це гарантує, що однаковий номер команди (1, 1) ніколи не буде прийнятий за номер усередині команди.
    function rankIfAllDistinct(group, valueGetter) {
        const pairs = [];
        const seen = new Set();

        for (const nick of group) {
            const val = valueGetter(nick);
            if (typeof val !== 'number' || !Number.isFinite(val)) return null;
            if (seen.has(val)) return null;
            seen.add(val);
            pairs.push({ nick, val });
        }

        pairs.sort((a, b) => a.val - b.val);
        return pairs.map(p => p.nick);
    }

    function pickBestOrdering(group, cardHints) {
        const meta = M.state.playerMeta;
        const roster = M.state.wsRosterOrder;

        const candidates = [
            {
                source: SRC.WS_TEAM_SLOT,
                order: rankIfAllDistinct(group, n => meta[n]?.teamSlot ?? cardHints[n]?.dataSlot ?? null)
            },
            {
                source: SRC.WS_SEAT,
                order: rankIfAllDistinct(group, n => meta[n]?.seatIndex ?? cardHints[n]?.dataSeat ?? null)
            },
            {
                source: SRC.DOM_AV,
                order: rankIfAllDistinct(group, n => cardHints[n]?.avNum ?? null)
            },
            {
                source: SRC.WS_ROSTER,
                order: rankIfAllDistinct(group, n => {
                    const idx = roster.indexOf(n);
                    return idx >= 0 ? idx : null;
                })
            },
            {
                source: SRC.DOM_ROW,
                order: group.slice()
            }
        ];

        return candidates.find(c => Array.isArray(c.order) && c.order.length === group.length);
    }

    M.resolveTeamNumbers = function (groups, isTeams, cardHints) {
        if (!isTeams || !Array.isArray(groups) || groups.length === 0) {
            return {};
        }

        const state = M.state;
        const result = {};

        groups.forEach(group => {
            if (!Array.isArray(group) || group.length === 0) return;

            // Якщо залишився 1 живий учасник у команді — зберігаємо його вже зафіксований номер
            if (group.length === 1) {
                const onlyNick = group[0];
                if (state.lockedTeamNumbers[onlyNick]) {
                    result[onlyNick] = state.lockedTeamNumbers[onlyNick];
                }
                return;
            }

            let minSource = Infinity;
            let minLockedSize = Infinity;
            let allLocked = true;

            group.forEach(nick => {
                if (state.lockedTeamNumbers[nick]) {
                    minSource = Math.min(minSource, state.lockedTeamSources[nick] || SRC.NONE);
                    minLockedSize = Math.min(minLockedSize, state.lockedTeamSizes[nick] || 0);
                } else {
                    allLocked = false;
                }
            });

            if (!allLocked) {
                minSource = SRC.NONE;
                minLockedSize = 0;
            }

            const best = pickBestOrdering(group, cardHints || {});
            const teamGrew = group.length > minLockedSize;

            if (best && (teamGrew || best.source > minSource)) {
                best.order.forEach((nick, idx) => {
                    state.lockedTeamNumbers[nick] = idx + 1;
                    state.lockedTeamSources[nick] = best.source;
                    state.lockedTeamSizes[nick] = group.length;
                });
            }

            group.forEach(nick => {
                if (state.lockedTeamNumbers[nick]) {
                    result[nick] = state.lockedTeamNumbers[nick];
                }
            });
        });

        return result;
    };

    // Консольний помічник для перевірки реальних полів команди з WebSocket
    M.dumpTeamDebug = function () {
        console.group('[MonoMod] Діагностика нумерації команд');
        console.log('wsRosterOrder:', M.state.wsRosterOrder);
        console.log('playerMeta:', M.state.playerMeta);
        console.log('lockedTeamNumbers:', M.state.lockedTeamNumbers);
        console.log('lockedTeamSources (1=DOM, 2=WS_ROSTER, 3=AV, 4=SEAT, 5=SLOT):', M.state.lockedTeamSources);
        console.groupEnd();
    };
})();
