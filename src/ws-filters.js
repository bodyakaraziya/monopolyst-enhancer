(function () {
    'use strict';

    const M = window.MonoMod;

    // Події, де cellId/nick описують лот, покупку, будівництво або чат, а не рух фішки
    const NON_MOVE_SUBSTR_RE = /(auction|bought|purchas|mortgag|redeem|build|house|hotel|upgrade|downgrade|branch|filial|property|owner|trade|offer|credit|loan|debt|history|notice|toast|error|timer|emoji|react)/;
    const NON_MOVE_TOKEN_RE = /(?:^|[^a-z])(win|won|winner|lot|buy|bid|rent|tax|fee|pay|sell|sold|deal|msg|log|chat|ping|pong)(?:$|[^a-z])/;

    // Події гарантованого переміщення фішки
    const MOVE_TYPE_RE = /^(roll|move|moved|player_move|player_moved|step|teleport|warp|jail|go_to_jail|goto_jail|to_jail|send_to_jail|chance_move|card_move|jump|advance|relocate|set_position|position)$/;

    // Ключі контейнерів, у які не можна лізти при резервному скануванні стану
    const SKIP_SCAN_KEYS_RE = /^(auction|auctions|bid|bids|history|log|logs|event|events|chat|messages|msg|trade|trades|deal|deals|offer|offers|cell|cells|board|map|property|properties|estate|cards|chance|chest|community|transactions|payments|stats|ranking|leaderboard)$/i;
    const PLAYER_LIST_KEYS = new Set(['players', 'participants', 'roster', 'seats']);

    function normalizeEventName(name) {
        return name.replace(/([a-z])([A-Z])/g, '$1_$2').trim().toLowerCase();
    }

    M.isValidCellIndex = function (v) {
        return typeof v === 'number' && Number.isFinite(v) && v >= 0;
    };

    M.getEventTypes = function (data) {
        return [data.type, data.event, data.action, data.cmd]
            .filter(v => typeof v === 'string' && v.trim())
            .map(normalizeEventName);
    };

    M.isNonMoveEvent = function (eventTypes) {
        return eventTypes.some(t => NON_MOVE_SUBSTR_RE.test(t) || NON_MOVE_TOKEN_RE.test(t));
    };

    M.isMoveEvent = function (eventTypes) {
        return eventTypes.some(t => MOVE_TYPE_RE.test(t));
    };

    M.hasNonMovePayload = function (data) {
        return 'price' in data ||
               'bid' in data ||
               'auction' in data ||
               'winner' in data ||
               'buyer' in data ||
               'seller' in data ||
               'owner' in data ||
               'houseCount' in data ||
               'level' in data ||
               'mortgaged' in data;
    };

    M.shouldSkipScanKey = function (key) {
        return SKIP_SCAN_KEYS_RE.test(key);
    };

    M.looksLikePlayerItem = function (item, strict) {
        if (!item || typeof item !== 'object' || typeof item.nick !== 'string') return false;
        if ('bid' in item || 'winner' in item || 'price' in item || 'buyer' in item || 'seller' in item) {
            return false;
        }
        if (!strict) {
            return 'cell' in item || 'pos' in item || 'position' in item || 'cellId' in item || 'money' in item || 'balance' in item;
        }
        if ('type' in item) return false;
        return 'bankrupt' in item || 'money' in item || 'balance' in item || 'inJail' in item || 'jail' in item || 'color' in item;
    };

    M.extractPlayerPosition = function (item, fromNamedPlayerList) {
        if (!item || typeof item !== 'object') return null;

        const candidates = fromNamedPlayerList
            ? [item.cell, item.pos, item.position, item.cellId]
            : [item.cell, item.pos, item.position];

        for (const c of candidates) {
            if (M.isValidCellIndex(c)) return c;
        }
        if (!fromNamedPlayerList && M.looksLikePlayerItem(item, true) && M.isValidCellIndex(item.cellId)) {
            return item.cellId;
        }
        return null;
    };

    M.findPlayerArray = function (obj, depth = 0) {
        if (!obj || typeof obj !== 'object' || depth > 4) return null;

        for (const [key, val] of Object.entries(obj)) {
            if (PLAYER_LIST_KEYS.has(key.toLowerCase()) && Array.isArray(val) && val.length > 0) {
                if (val.some(item => M.looksLikePlayerItem(item, false))) {
                    return val;
                }
            }
        }
        for (const [key, val] of Object.entries(obj)) {
            if (!M.shouldSkipScanKey(key) && val && typeof val === 'object' && !Array.isArray(val)) {
                const nested = M.findPlayerArray(val, depth + 1);
                if (nested) return nested;
            }
        }
        return null;
    };
})();
