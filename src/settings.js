(function () {
    'use strict';

    const M = (window.MonoMod = window.MonoMod || {});

    M.DEFAULT_SETTINGS = {
        arrows: true,               // Стрілки гравців на полі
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
        ['arrows', 'mono-opt-no-arrows'],
        ['myArrow', 'mono-opt-no-my-arrow'],
        ['popupsZindex', 'mono-opt-no-popups'],
        ['rollButton', 'mono-opt-no-roll-btn'],
        ['rollWave', 'mono-opt-no-roll-wave'],
        ['turnTimer', 'mono-opt-no-turn-timer'],
        ['creditTracker', 'mono-opt-no-credit-tracker'],
        ['creditOfferTracker', 'mono-opt-no-credit-offer'],
        ['mortgageAlerts', 'mono-opt-no-mortgage-alert']
    ];

    function clampTurns(val, fallback) {
        const n = Math.floor(Number(val));
        if (!Number.isFinite(n)) return fallback;
        return Math.max(0, Math.min(20, n));
    }

    function normalizeSettings(raw) {
        const s = { ...M.DEFAULT_SETTINGS, ...(raw || {}) };
        s.mortgageWarnTurns = clampTurns(s.mortgageWarnTurns, M.DEFAULT_SETTINGS.mortgageWarnTurns);
        s.mortgageCriticalTurns = clampTurns(s.mortgageCriticalTurns, M.DEFAULT_SETTINGS.mortgageCriticalTurns);
        if (s.mortgageCriticalTurns > s.mortgageWarnTurns) {
            s.mortgageCriticalTurns = s.mortgageWarnTurns;
        }
        return s;
    }

    M.applySettingsClasses = function () {
        const root = document.documentElement;
        if (!root) return;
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

        chrome.storage.sync.get(M.DEFAULT_SETTINGS, (data) => {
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
