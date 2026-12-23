(function () {
    'use strict';

    const M = (window.MonoMod = window.MonoMod || {});
    const ARROW_MODES = new Set(['all', 'me', 'none']);

    M.DEFAULT_SETTINGS = {
        currentPosMode: 'all',      // 'all' | 'me' | 'none' — де зараз знаходяться гравці
        targetCellMode: 'all',      // 'all' | 'me' | 'none' — куди попаде гравець після кидка/руху
        myArrow: true,              // Особливий вигляд твоєї стрілки
        popupsZindex: true,         // Пріоритет вікон (трейд > картка > діалоги > аукціон)
        rollButton: true,           // Кібер-неон на кнопці «Кинути»
        rollWave: true,             // Неонова хвиля по всьому екрану при старті ходу
        turnTimer: true,            // Плаваючий таймер ходу
        creditTracker: true,        // Секція активного кредиту 🏦 у таймері
        creditOfferTracker: true,   // Корекція лічильника до першого кредиту ⏳
        mortgageAlerts: true,       // Плашка + підсвітка для твоєї застави
        mortgageSound: true,        // Звуковий сигнал для застави
        mortgageWarnTurns: 3,       // За скільки ходів попереджати
        mortgageCriticalTurns: 2,   // За скільки ходів вважати критичним
        timerPosResetAt: 0          // Мітка часу для скидання позиції таймера
    };

    M.settings = { ...M.DEFAULT_SETTINGS };

    const CLASS_MAP = [
        ['myArrow', 'mono-opt-no-my-arrow'],
        ['popupsZindex', 'mono-opt-no-popups'],
        ['rollButton', 'mono-opt-no-roll-btn'],
        ['rollWave', 'mono-opt-no-roll-wave'],
        ['turnTimer', 'mono-opt-no-turn-timer'],
        ['creditTracker', 'mono-opt-no-credit-tracker'],
        ['creditOfferTracker', 'mono-opt-no-credit-offer'],
        ['mortgageAlerts', 'mono-opt-no-mortgage-alert']
    ];

    function normalizeMode(val, fallback) {
        return ARROW_MODES.has(val) ? val : fallback;
    }

    function clampTurns(val, fallback) {
        const n = Math.floor(Number(val));
        if (!Number.isFinite(n)) return fallback;
        return Math.max(0, Math.min(20, n));
    }

    function normalizeSettings(raw) {
        const legacyOff = raw && raw.arrows === false;
        const fallbackMode = legacyOff ? 'none' : 'all';

        const s = { ...M.DEFAULT_SETTINGS, ...(raw || {}) };
        s.currentPosMode = normalizeMode(raw?.currentPosMode, fallbackMode);
        s.targetCellMode = normalizeMode(raw?.targetCellMode, fallbackMode);
        s.mortgageWarnTurns = clampTurns(s.mortgageWarnTurns, M.DEFAULT_SETTINGS.mortgageWarnTurns);
        s.mortgageCriticalTurns = clampTurns(s.mortgageCriticalTurns, M.DEFAULT_SETTINGS.mortgageCriticalTurns);
        if (s.mortgageCriticalTurns > s.mortgageWarnTurns) {
            s.mortgageCriticalTurns = s.mortgageWarnTurns;
        }
        delete s.arrows;
        return s;
    }

    M.applySettingsClasses = function () {
        const root = document.documentElement;
        if (!root) return;
        const bothArrowsOff =
            M.settings.currentPosMode === 'none' && M.settings.targetCellMode === 'none';
        root.classList.toggle('mono-opt-no-arrows', bothArrowsOff);

        CLASS_MAP.forEach(([key, cls]) => {
            root.classList.toggle(cls, !M.settings[key]);
        });
    };

    function notifyChange(prev) {
        M.applySettingsClasses();
        M.onSettingsChanged?.(M.settings, prev);
    }

    let initialized = false;

    M.initSettings = function () {
        M.applySettingsClasses();
        if (initialized) return;
        initialized = true;

        if (!globalThis.chrome?.storage?.sync) return;

        const query = {
            ...M.DEFAULT_SETTINGS,
            currentPosMode: null,
            targetCellMode: null,
            arrows: null
        };

        chrome.storage.sync.get(query, (data) => {
            const prev = { ...M.settings };
            M.settings = normalizeSettings(data);
            notifyChange(prev);
        });

        chrome.storage.onChanged.addListener((changes, area) => {
            if (area !== 'sync') return;
            const prev = { ...M.settings };
            const next = { ...M.settings };
            Object.keys(changes).forEach((key) => {
                if (key in M.DEFAULT_SETTINGS) {
                    next[key] = changes[key].newValue;
                }
            });
            M.settings = normalizeSettings(next);
            notifyChange(prev);
        });
    };
})();
