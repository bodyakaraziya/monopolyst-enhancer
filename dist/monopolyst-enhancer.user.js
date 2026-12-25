// ==UserScript==
// @name         Monopolyst Enhancer
// @namespace    https://github.com/bodyakaraziya
// @version      2.2.2
// @description  Стрілки гравців, особливий вказівник, командні бейджі, пріоритет вікон, ефекти, таймер ходу, лічильники кредиту та сповіщення про заставу для monopolyst.online
// @match        *://monopolyst.online/*
// @match        *://www.monopolyst.online/*
// @run-at       document-start
// @inject-into  page
// @weight       999
// @grant        none
// ==/UserScript==

(function () {
    'use strict';
    if (window.__MONO_ENHANCER_USERSCRIPT__) return;
    window.__MONO_ENHANCER_USERSCRIPT__ = true;
    window.__MONO_ENHANCER_VERSION__ = "2.2.2";

    (function monoStorageShim() {
    if (globalThis.chrome?.storage?.sync) return;

    const KEY = 'mono_enhancer_settings_v1';
    const listeners = new Set();

    function readAll() {
        try {
            const raw = localStorage.getItem(KEY);
            const parsed = raw ? JSON.parse(raw) : {};
            return parsed && typeof parsed === 'object' ? parsed : {};
        } catch {
            return {};
        }
    }

    function writeAll(obj) {
        try {
            localStorage.setItem(KEY, JSON.stringify(obj));
        } catch {}
    }

    function emit(changes) {
        if (Object.keys(changes).length === 0) return;
        queueMicrotask(() => {
            listeners.forEach(fn => {
                try {
                    fn(changes, 'sync');
                } catch (e) {
                    console.error('[MonoMod storage listener]', e);
                }
            });
        });
    }

    const syncArea = {
        get(keys, cb) {
            const stored = readAll();
            let result = {};

            if (keys == null) {
                result = { ...stored };
            } else if (typeof keys === 'string') {
                if (Object.prototype.hasOwnProperty.call(stored, keys)) {
                    result[keys] = stored[keys];
                }
            } else if (Array.isArray(keys)) {
                keys.forEach(k => {
                    if (Object.prototype.hasOwnProperty.call(stored, k)) {
                        result[k] = stored[k];
                    }
                });
            } else if (typeof keys === 'object') {
                result = { ...keys };
                Object.keys(keys).forEach(k => {
                    if (Object.prototype.hasOwnProperty.call(stored, k)) {
                        result[k] = stored[k];
                    }
                });
            }

            if (typeof cb === 'function') queueMicrotask(() => cb(result));
            return Promise.resolve(result);
        },

        set(patch, cb) {
            const stored = readAll();
            const changes = {};
            Object.entries(patch || {}).forEach(([k, v]) => {
                const had = Object.prototype.hasOwnProperty.call(stored, k);
                const oldValue = had ? stored[k] : undefined;
                if (oldValue !== v) {
                    changes[k] = { oldValue, newValue: v };
                }
                stored[k] = v;
            });
            writeAll(stored);
            emit(changes);
            if (typeof cb === 'function') queueMicrotask(cb);
            return Promise.resolve();
        },

        remove(keys, cb) {
            const list = Array.isArray(keys) ? keys : [keys];
            const stored = readAll();
            const changes = {};
            list.forEach(k => {
                if (Object.prototype.hasOwnProperty.call(stored, k)) {
                    changes[k] = { oldValue: stored[k] };
                    delete stored[k];
                }
            });
            writeAll(stored);
            emit(changes);
            if (typeof cb === 'function') queueMicrotask(cb);
            return Promise.resolve();
        }
    };

    const chromeObj = globalThis.chrome || {};
    chromeObj.storage = {
        sync: syncArea,
        onChanged: {
            addListener(fn) {
                if (typeof fn === 'function') listeners.add(fn);
            },
            removeListener(fn) {
                listeners.delete(fn);
            }
        }
    };
    globalThis.chrome = chromeObj;
})();
    (function monoInjectStyles(cssText, styleId) {
    function mount() {
        if (document.getElementById(styleId)) return;
        const root = document.head || document.documentElement;
        if (!root) {
            document.addEventListener('DOMContentLoaded', mount, { once: true });
            return;
        }
        const style = document.createElement('style');
        style.id = styleId;
        style.textContent = cssText;
        root.appendChild(style);
    }
    mount();
})("/* === styles/00-tokens.css === */\n:root {\n    --mono-fallback-color: #ec4899;\n\n    /* Палітра градієнта активної стрілки */\n    --mono-active-grad-1: #fef9c3;\n    --mono-active-grad-2: #fde047;\n    --mono-active-grad-3: #f59e0b;\n    --mono-active-grad-4: #ec4899;\n\n    /* Єдина карта z-index для всіх модулів */\n    --z-cell-player: 40;\n    --z-cell-active: 50;\n    --z-arrows: 9999;\n    --z-auction-overlay: 99970;\n    --z-auction-box: 99971;\n    --z-dialogs: 99980;\n    --z-popup: 99990;\n    --z-board-lift: 99995;\n    --z-trade: 999999;\n    --z-mortgage-alert: 9999997;\n    --z-turn-timer: 9999998;\n    --z-screen-wave: 9999999;\n}\n\n/* === styles/10-popups-zindex.css === */\n/* 0. Піднімаємо контейнер дошки вище за фон аукціону, коли відкритий трейд або картка */\nhtml:not(.mono-opt-no-popups) div:has(> #popup:not([style*=\"display: none\"])),\nhtml:not(.mono-opt-no-popups) div:has(> .trade-box:not([style*=\"display: none\"])) {\n    z-index: var(--z-board-lift) !important;\n}\n\n/* 1. НАЙНИЖЧИЙ ПРІОРИТЕТ: Аукціон та його фон */\nhtml:not(.mono-opt-no-popups) #auctionOverlay,\nhtml:not(.mono-opt-no-popups) .auction-overlay,\nhtml:not(.mono-opt-no-popups) .ui-pop-overlay--auction {\n    z-index: var(--z-auction-overlay) !important;\n    pointer-events: none !important;\n}\n\nhtml:not(.mono-opt-no-popups) #auctionOverlay .auction-box,\nhtml:not(.mono-opt-no-popups) .auction-box,\nhtml:not(.mono-opt-no-popups) .ui-pop--auction {\n    z-index: var(--z-auction-box) !important;\n    pointer-events: auto !important;\n}\n\n/* 2. НИЗЬКИЙ ПРІОРИТЕТ: інші діалоги (оренда, купівля, шанс) */\nhtml:not(.mono-opt-no-popups) div:has(> #popup)>div:not(#popup):not(.trade-box):not(#auctionOverlay):not(.auction-box),\nhtml:not(.mono-opt-no-popups) .ui-pop:not(.ui-pop--auction):not(.ui-pop--trade),\nhtml:not(.mono-opt-no-popups) .buy-dialog-panel,\nhtml:not(.mono-opt-no-popups) [role=\"dialog\"]:not(.auction-box):not(.trade-box) {\n    z-index: var(--z-dialogs) !important;\n}\n\n/* 3. СЕРЕДНІЙ ПРІОРИТЕТ: картка компанії/клітинки */\nhtml:not(.mono-opt-no-popups) div#popup.popup.ui-pop,\nhtml:not(.mono-opt-no-popups) #popup,\nhtml:not(.mono-opt-no-popups) .ui-pop--cell,\nhtml:not(.mono-opt-no-popups) .popup--company {\n    z-index: var(--z-popup) !important;\n    pointer-events: auto !important;\n}\n\n/* 4. НАЙВИЩИЙ ПРІОРИТЕТ: торговий договір */\nhtml:not(.mono-opt-no-popups) div.trade-box.ui-pop,\nhtml:not(.mono-opt-no-popups) .trade-box,\nhtml:not(.mono-opt-no-popups) .ui-pop--trade {\n    z-index: var(--z-trade) !important;\n    pointer-events: auto !important;\n}\n\n/* === styles/20-roll-effects.css === */\n/* =========================================================\n   1. АНІМАЦІЯ КНОПКИ «КИНУТИ» (Кібер-неон)\n   ========================================================= */\n@keyframes superRollGlow {\n    0% {\n        background-position: -200% center;\n        box-shadow: 0 0 10px rgba(236, 72, 153, 0.85), 0 0 0 0 rgba(236, 72, 153, 0.7);\n        transform: scale(1);\n    }\n\n    50% {\n        box-shadow: 0 0 22px rgba(56, 189, 248, 0.95), 0 0 0 11px rgba(236, 72, 153, 0);\n        transform: scale(1.2);\n    }\n\n    100% {\n        background-position: 200% center;\n        box-shadow: 0 0 10px rgba(236, 72, 153, 0.85), 0 0 0 0 rgba(236, 72, 153, 0);\n        transform: scale(1);\n    }\n}\n\nhtml:not(.mono-opt-no-roll-btn) #rollBtn:not(:disabled) {\n    background: linear-gradient(110deg,\n            #7e22ce 20%,\n            #ec4899 42%,\n            #67e8f9 50%,\n            #ec4899 58%,\n            #7e22ce 80%) !important;\n    background-size: 200% auto !important;\n    color: #ffffff !important;\n    font-weight: 800 !important;\n    letter-spacing: 0.5px !important;\n    text-shadow: 0 1px 4px rgba(0, 0, 0, 0.9) !important;\n    border: 2px solid #f472b6 !important;\n    animation: superRollGlow 2.2s ease-in-out infinite !important;\n    cursor: pointer !important;\n    transition: transform 0.15s ease, filter 0.15s ease !important;\n}\n\nhtml:not(.mono-opt-no-roll-btn) #rollBtn:not(:disabled):hover {\n    filter: brightness(1.15) !important;\n    transform: scale(1.07) !important;\n}\n\nhtml:not(.mono-opt-no-roll-btn) #rollBtn:not(:disabled):active {\n    transform: scale(0.95) !important;\n}\n\n/* =========================================================\n   2. НЕОНОВА ХВИЛЯ ПО ВСЬОМУ ЕКРАНУ ПРИ АКТИВАЦІЇ ХОДУ\n   ========================================================= */\n@keyframes screenCyberWave {\n    0% {\n        opacity: 0;\n        box-shadow: inset 0 0 0 0 rgba(236, 72, 153, 0);\n        background: radial-gradient(circle at center, rgba(103, 232, 249, 0.35) 0%, rgba(236, 72, 153, 0.15) 30%, transparent 60%);\n        transform: scale(0.4);\n    }\n\n    30% {\n        opacity: 1;\n        box-shadow: inset 0 0 90px 25px rgba(119, 150, 231, 0.65), inset 0 0 40px 10px rgba(103, 232, 249, 0.8);\n    }\n\n    100% {\n        opacity: 0;\n        box-shadow: inset 0 0 150px 0 rgba(126, 34, 206, 0);\n        background: radial-gradient(circle at center, transparent 40%, rgba(72, 157, 236, 0.4) 85%, rgba(103, 232, 249, 0.6) 100%);\n        transform: scale(1.35);\n    }\n}\n\nhtml:not(.mono-opt-no-roll-wave) body:has(#rollBtn:not(:disabled))::after {\n    content: \"\" !important;\n    position: fixed !important;\n    inset: 0 !important;\n    z-index: var(--z-screen-wave) !important;\n    pointer-events: none !important;\n    animation: screenCyberWave 2.0s cubic-bezier(0.16, 1, 0.3, 1) forwards !important;\n}\n\n/* === styles/30-board-arrows.css === */\n@keyframes cellPulsePlayer {\n\n    0%,\n    100% {\n        box-shadow: inset 0 0 18px var(--p-color, var(--mono-fallback-color)), 0 0 12px var(--p-color, var(--mono-fallback-color)) !important;\n    }\n\n    50% {\n        box-shadow: inset 0 0 30px var(--p-color, var(--mono-fallback-color)), 0 0 22px var(--p-color, var(--mono-fallback-color)) !important;\n    }\n}\n\n@keyframes cellPulseActive {\n\n    0%,\n    100% {\n        box-shadow: inset 0 0 24px var(--p-color, #fde047), 0 0 18px var(--p-color, #fde047) !important;\n    }\n\n    50% {\n        box-shadow: inset 0 0 42px var(--p-color, #fde047), 0 0 32px var(--p-color, #fde047) !important;\n    }\n}\n\n@keyframes activeArrowAura {\n\n    0%,\n    100% {\n        transform: scale(1);\n        filter: drop-shadow(0 0 5px rgba(253, 224, 71, 0.85)) drop-shadow(0 0 10px var(--p-color, #ec4899));\n    }\n\n    50% {\n        transform: scale(1.08);\n        filter: drop-shadow(0 0 9px rgba(254, 240, 138, 1)) drop-shadow(0 0 16px var(--p-color, #ec4899));\n    }\n}\n\n@keyframes chevronPulse {\n\n    0%,\n    100% {\n        opacity: 0.35;\n        transform: translateY(1px);\n    }\n\n    50% {\n        opacity: 1;\n        transform: translateY(-2px);\n    }\n}\n\n@keyframes bounceFromTop {\n\n    0%,\n    100% {\n        transform: translate(-50%, 0);\n    }\n\n    50% {\n        transform: translate(-50%, 7px);\n    }\n}\n\n@keyframes bounceFromBottom {\n\n    0%,\n    100% {\n        transform: translate(-50%, 0);\n    }\n\n    50% {\n        transform: translate(-50%, -7px);\n    }\n}\n\n@keyframes bounceFromLeft {\n\n    0%,\n    100% {\n        transform: translate(0, -50%);\n    }\n\n    50% {\n        transform: translate(7px, -50%);\n    }\n}\n\n@keyframes bounceFromRight {\n\n    0%,\n    100% {\n        transform: translate(0, -50%);\n    }\n\n    50% {\n        transform: translate(-7px, -50%);\n    }\n}\n\n@keyframes bounceCornerTL {\n\n    0%,\n    100% {\n        transform: translate(0, 0);\n    }\n\n    50% {\n        transform: translate(7px, 7px);\n    }\n}\n\n@keyframes bounceCornerTR {\n\n    0%,\n    100% {\n        transform: translate(0, 0);\n    }\n\n    50% {\n        transform: translate(-7px, 7px);\n    }\n}\n\n@keyframes bounceCornerBR {\n\n    0%,\n    100% {\n        transform: translate(0, 0);\n    }\n\n    50% {\n        transform: translate(-7px, -7px);\n    }\n}\n\n@keyframes bounceCornerBL {\n\n    0%,\n    100% {\n        transform: translate(0, 0);\n    }\n\n    50% {\n        transform: translate(7px, -7px);\n    }\n}\n\n.cell.player-here {\n    z-index: var(--z-cell-player);\n    animation: none !important;\n}\n\n.cell.player-active-turn {\n    z-index: var(--z-cell-active);\n    animation: none !important;\n}\n\n.my-neon-arrow-wrap {\n    --arrow-dir: row;\n    --arrow-rot: 0deg;\n    --unit-rot: 0deg;\n    --svg-size: 24px;\n\n    position: absolute !important;\n    display: flex !important;\n    align-items: center !important;\n    justify-content: center !important;\n    flex-wrap: wrap !important;\n    gap: 5px !important;\n    width: max-content !important;\n    max-width: 120px !important;\n    z-index: var(--z-arrows) !important;\n    pointer-events: none !important;\n    white-space: nowrap !important;\n}\n\n.my-neon-arrow-wrap.is-crowded {\n    --svg-size: 17px;\n    gap: 3px !important;\n    max-width: 132px !important;\n}\n\n.my-neon-arrow {\n    display: inline-flex !important;\n    flex-direction: var(--arrow-dir) !important;\n    align-items: center !important;\n    gap: 3px !important;\n    line-height: 0 !important;\n    flex-shrink: 0 !important;\n    transform-origin: center center !important;\n    transform: rotate(var(--unit-rot)) !important;\n}\n\n.my-neon-arrow-wrap.is-crowded .my-neon-arrow {\n    gap: 2px !important;\n}\n\n.my-neon-arrow.is-active {\n    --svg-size: 32px;\n}\n\n.my-neon-arrow-wrap.is-crowded .my-neon-arrow.is-active {\n    --svg-size: 22px;\n}\n\n/* Контейнер відповідає за поворот самого SVG */\n.my-arrow-glyph {\n    display: inline-flex !important;\n    align-items: center !important;\n    justify-content: center !important;\n    transform-origin: center center !important;\n    transform: rotate(var(--arrow-rot)) !important;\n    line-height: 0 !important;\n    flex-shrink: 0 !important;\n}\n\n/* SVG відповідає за розмір і анімацію масштабу/світіння */\n.my-arrow-svg {\n    display: block !important;\n    width: 24px !important;\n    height: 24px !important;\n    overflow: visible !important;\n    filter: drop-shadow(0 0 4px var(--p-color, var(--mono-fallback-color))) drop-shadow(0 2px 3px rgba(0, 0, 0, 0.7)) !important;\n}\n\n.my-neon-arrow-wrap.is-crowded .my-arrow-svg {\n    width: 17px !important;\n    height: 17px !important;\n}\n\n.my-arrow-svg.is-active {\n    width: 32px !important;\n    height: 32px !important;\n    animation: activeArrowAura 1.5s infinite ease-in-out !important;\n}\n\n.my-neon-arrow-wrap.is-crowded .my-arrow-svg.is-active {\n    width: 22px !important;\n    height: 22px !important;\n}\n\n.my-arrow-chevron {\n    stroke: var(--p-color, #fde047) !important;\n    animation: chevronPulse 1.1s infinite ease-in-out !important;\n}\n\n/* Бейдж номера команди (контр-обертання тримає цифру рівною) */\n.my-arrow-num {\n    font-size: 11px !important;\n    font-weight: 900 !important;\n    color: var(--badge-text, #ffffff) !important;\n    background: var(--p-color, var(--mono-fallback-color)) !important;\n    border: 1.5px solid #0f172a !important;\n    border-radius: 50% !important;\n    width: 17px !important;\n    height: 17px !important;\n    display: inline-flex !important;\n    align-items: center !important;\n    justify-content: center !important;\n    box-shadow: 0 1px 4px rgba(0, 0, 0, 0.95) !important;\n    font-family: system-ui, -apple-system, sans-serif !important;\n    line-height: 1 !important;\n    flex-shrink: 0 !important;\n    transform-origin: center center !important;\n    transform: rotate(calc(var(--unit-rot) * -1)) !important;\n}\n\n.my-neon-arrow-wrap.is-crowded .my-arrow-num {\n    width: 14px !important;\n    height: 14px !important;\n    font-size: 9.5px !important;\n    border-width: 1px !important;\n}\n\n.my-neon-arrow.is-active .my-arrow-num {\n    background: linear-gradient(135deg,\n            var(--mono-active-grad-1) 0%,\n            var(--mono-active-grad-2) 48%,\n            var(--mono-active-grad-3) 100%) !important;\n    color: #0f172a !important;\n    border: 1.8px solid var(--p-color, #0f172a) !important;\n    box-shadow: 0 0 8px rgba(253, 224, 71, 0.75), 0 1px 4px rgba(0, 0, 0, 0.95) !important;\n    width: 20px !important;\n    height: 20px !important;\n    font-size: 12px !important;\n}\n\n.my-neon-arrow-wrap.is-crowded .my-neon-arrow.is-active .my-arrow-num {\n    width: 15px !important;\n    height: 15px !important;\n    font-size: 10px !important;\n    border-width: 1.4px !important;\n}\n\n/* ===== Сторони поля ===== */\n.my-neon-arrow-wrap.pos-side-top {\n    top: calc(100% + 4px) !important;\n    left: 50% !important;\n    align-items: flex-start !important;\n    --arrow-dir: column;\n    --arrow-rot: 0deg;\n    animation: bounceFromTop 0.9s infinite ease-in-out !important;\n}\n\n.my-neon-arrow-wrap.pos-side-bottom {\n    bottom: calc(100% + 4px) !important;\n    left: 50% !important;\n    align-items: flex-end !important;\n    --arrow-dir: column-reverse;\n    --arrow-rot: 180deg;\n    animation: bounceFromBottom 0.9s infinite ease-in-out !important;\n}\n\n.my-neon-arrow-wrap.pos-side-left {\n    left: calc(100% + 4px) !important;\n    top: 50% !important;\n    flex-direction: column !important;\n    align-items: flex-start !important;\n    max-width: none !important;\n    max-height: 132px !important;\n    --arrow-dir: row;\n    --arrow-rot: -90deg;\n    animation: bounceFromLeft 0.9s infinite ease-in-out !important;\n}\n\n.my-neon-arrow-wrap.pos-side-right {\n    right: calc(100% + 4px) !important;\n    top: 50% !important;\n    flex-direction: column !important;\n    align-items: flex-end !important;\n    max-width: none !important;\n    max-height: 132px !important;\n    --arrow-dir: row-reverse;\n    --arrow-rot: 90deg;\n    animation: bounceFromRight 0.9s infinite ease-in-out !important;\n}\n\n/* ===== 4 кути (по 45°, обертаємо весь блок стрілка + бейдж навколо центру SVG) ===== */\n.my-neon-arrow-wrap.pos-corner-tl,\n.my-neon-arrow-wrap.pos-corner-tr,\n.my-neon-arrow-wrap.pos-corner-br,\n.my-neon-arrow-wrap.pos-corner-bl {\n    flex-direction: row !important;\n    gap: 10px !important;\n}\n\n.my-neon-arrow-wrap.is-crowded.pos-corner-tl,\n.my-neon-arrow-wrap.is-crowded.pos-corner-tr,\n.my-neon-arrow-wrap.is-crowded.pos-corner-br,\n.my-neon-arrow-wrap.is-crowded.pos-corner-bl {\n    gap: 8px !important;\n}\n\n.my-neon-arrow-wrap.pos-corner-tl .my-neon-arrow,\n.my-neon-arrow-wrap.pos-corner-tr .my-neon-arrow {\n    transform-origin: 50% calc(var(--svg-size) / 2) !important;\n}\n\n.my-neon-arrow-wrap.pos-corner-br .my-neon-arrow,\n.my-neon-arrow-wrap.pos-corner-bl .my-neon-arrow {\n    transform-origin: 50% calc(100% - var(--svg-size) / 2) !important;\n}\n\n/* Верхній лівий: кінчик вгору-вліво, бейдж строго позаду (вниз-вправо) */\n.my-neon-arrow-wrap.pos-corner-tl {\n    top: calc(100% + 5px) !important;\n    left: calc(100% + 5px) !important;\n    justify-content: flex-start !important;\n    align-items: flex-start !important;\n    --arrow-dir: column;\n    --arrow-rot: 0deg;\n    --unit-rot: -45deg;\n    animation: bounceCornerTL 0.9s infinite ease-in-out !important;\n}\n\n/* Верхній правий: кінчик вгору-вправо, бейдж строго позаду (вниз-вліво) */\n.my-neon-arrow-wrap.pos-corner-tr {\n    top: calc(100% + 5px) !important;\n    right: calc(100% + 5px) !important;\n    justify-content: flex-end !important;\n    align-items: flex-start !important;\n    --arrow-dir: column;\n    --arrow-rot: 0deg;\n    --unit-rot: 45deg;\n    animation: bounceCornerTR 0.9s infinite ease-in-out !important;\n}\n\n/* Нижній правий: кінчик вниз-вправо, бейдж строго позаду (вгору-вліво) */\n.my-neon-arrow-wrap.pos-corner-br {\n    bottom: calc(100% + 5px) !important;\n    right: calc(100% + 5px) !important;\n    justify-content: flex-end !important;\n    align-items: flex-end !important;\n    --arrow-dir: column-reverse;\n    --arrow-rot: 180deg;\n    --unit-rot: -45deg;\n    animation: bounceCornerBR 0.9s infinite ease-in-out !important;\n}\n\n/* Нижній лівий: кінчик вниз-вліво, бейдж строго позаду (вгору-вправо) */\n.my-neon-arrow-wrap.pos-corner-bl {\n    bottom: calc(100% + 5px) !important;\n    left: calc(100% + 5px) !important;\n    justify-content: flex-start !important;\n    align-items: flex-end !important;\n    --arrow-dir: column-reverse;\n    --arrow-rot: 180deg;\n    --unit-rot: 45deg;\n    animation: bounceCornerBL 0.9s infinite ease-in-out !important;\n}\n\n/* === styles/40-turn-timer.css === */\n@keyframes monoTimerPulseDanger {\n\n    0%,\n    100% {\n        transform: var(--tt-transform, translateX(-50%)) scale(1);\n        box-shadow: 0 0 18px rgba(239, 68, 68, 0.7), 0 8px 24px rgba(0, 0, 0, 0.65);\n    }\n\n    50% {\n        transform: var(--tt-transform, translateX(-50%)) scale(1.06);\n        box-shadow: 0 0 30px rgba(239, 68, 68, 0.95), 0 8px 24px rgba(0, 0, 0, 0.75);\n    }\n}\n\n@keyframes monoCreditUrgent {\n\n    0%,\n    100% {\n        opacity: 1;\n    }\n\n    50% {\n        opacity: 0.68;\n    }\n}\n\n#monoTurnTimer {\n    --tt-transform: translateX(-50%);\n\n    position: fixed !important;\n    top: 12px !important;\n    left: 50% !important;\n    transform: var(--tt-transform) !important;\n    z-index: var(--z-turn-timer) !important;\n    pointer-events: auto !important;\n    cursor: grab !important;\n    touch-action: none !important;\n    user-select: none !important;\n\n    display: flex !important;\n    flex-direction: column !important;\n    gap: 6px !important;\n    min-width: 215px !important;\n    padding: 8px 14px 9px !important;\n    border-radius: 14px !important;\n\n    background: rgba(15, 23, 42, 0.9) !important;\n    backdrop-filter: blur(8px) !important;\n    border: 2px solid var(--timer-color, #3b82f6) !important;\n    box-shadow: 0 0 16px color-mix(in srgb, var(--timer-color, #3b82f6) 55%, transparent),\n        0 8px 24px rgba(0, 0, 0, 0.6) !important;\n\n    font-family: system-ui, -apple-system, sans-serif !important;\n    color: #f8fafc !important;\n    transition: border-color 0.2s ease, opacity 0.2s ease !important;\n}\n\n#monoTurnTimer.is-custom-pos {\n    --tt-transform: none;\n}\n\n#monoTurnTimer.is-dragging {\n    cursor: grabbing !important;\n    transition: none !important;\n    animation: none !important;\n    transform: none !important;\n}\n\n#monoTurnTimer.is-hidden {\n    opacity: 0 !important;\n    visibility: hidden !important;\n    pointer-events: none !important;\n}\n\n#monoTurnTimer.is-warn {\n    --timer-accent: #f59e0b !important;\n    border-color: #f59e0b !important;\n    box-shadow: 0 0 18px rgba(245, 158, 11, 0.6), 0 8px 24px rgba(0, 0, 0, 0.65) !important;\n}\n\n#monoTurnTimer.is-danger {\n    --timer-accent: #ef4444 !important;\n    border-color: #ef4444 !important;\n    animation: monoTimerPulseDanger 0.8s infinite ease-in-out !important;\n}\n\n#monoTurnTimer.is-paused {\n    border-color: #38bdf8 !important;\n    box-shadow: 0 0 16px rgba(56, 189, 248, 0.5), 0 8px 24px rgba(0, 0, 0, 0.6) !important;\n    animation: none !important;\n}\n\n.mono-tt-status {\n    font-size: 10.5px !important;\n    font-weight: 800 !important;\n    letter-spacing: 0.4px !important;\n    text-align: center !important;\n    padding: 2px 7px !important;\n    border-radius: 6px !important;\n    background: rgba(56, 189, 248, 0.16) !important;\n    border: 1px solid rgba(56, 189, 248, 0.45) !important;\n    color: #bae6fd !important;\n    line-height: 1.3 !important;\n}\n\n#monoTurnTimer.is-credit-only {\n    border-color: var(--credit-accent, #f59e0b) !important;\n    box-shadow: 0 0 14px color-mix(in srgb, var(--credit-accent, #f59e0b) 45%, transparent),\n        0 8px 24px rgba(0, 0, 0, 0.6) !important;\n}\n\n.mono-tt-top[hidden],\n.mono-tt-status[hidden],\n.mono-tt-bar[hidden],\n.mono-tt-credit[hidden],\n.mono-tt-me[hidden] {\n    display: none !important;\n}\n\n.mono-tt-top {\n    display: flex !important;\n    align-items: center !important;\n    justify-content: space-between !important;\n    gap: 12px !important;\n}\n\n.mono-tt-who {\n    display: flex !important;\n    align-items: center !important;\n    gap: 7px !important;\n    min-width: 0 !important;\n}\n\n.mono-tt-dot {\n    width: 10px !important;\n    height: 10px !important;\n    border-radius: 50% !important;\n    flex-shrink: 0 !important;\n    background: var(--timer-color, #3b82f6) !important;\n    box-shadow: 0 0 8px var(--timer-color, #3b82f6) !important;\n}\n\n.mono-tt-nick {\n    font-size: 13px !important;\n    font-weight: 700 !important;\n    color: #f1f5f9 !important;\n    white-space: nowrap !important;\n    overflow: hidden !important;\n    text-overflow: ellipsis !important;\n    max-width: 140px !important;\n}\n\n.mono-tt-me {\n    font-size: 10px !important;\n    font-weight: 800 !important;\n    letter-spacing: 0.4px !important;\n    padding: 2px 5px !important;\n    border-radius: 6px !important;\n    background: #f97316 !important;\n    color: #0f172a !important;\n    flex-shrink: 0 !important;\n}\n\n.mono-tt-sec {\n    font-size: 20px !important;\n    font-weight: 900 !important;\n    line-height: 1 !important;\n    font-variant-numeric: tabular-nums !important;\n    color: var(--timer-accent, #ffffff) !important;\n    text-shadow: 0 0 8px color-mix(in srgb, var(--timer-accent, var(--timer-color, #3b82f6)) 65%, transparent) !important;\n    flex-shrink: 0 !important;\n}\n\n.mono-tt-bar {\n    width: 100% !important;\n    height: 5px !important;\n    border-radius: 999px !important;\n    background: rgba(148, 163, 184, 0.25) !important;\n    overflow: hidden !important;\n}\n\n.mono-tt-bar-fill {\n    height: 100% !important;\n    width: 100% !important;\n    border-radius: 999px !important;\n    background: var(--timer-accent, var(--timer-color, #3b82f6)) !important;\n    transition: width 0.2s linear, background 0.2s ease !important;\n}\n\n/* ===== Секція кредиту ===== */\n.mono-tt-credit {\n    display: flex !important;\n    align-items: center !important;\n    justify-content: space-between !important;\n    gap: 10px !important;\n    padding-top: 6px !important;\n    border-top: 1px solid rgba(148, 163, 184, 0.22) !important;\n    font-size: 12px !important;\n    line-height: 1.2 !important;\n}\n\n.mono-tt-top[hidden]~.mono-tt-credit {\n    padding-top: 0 !important;\n    border-top: none !important;\n}\n\n.mono-tt-credit-left {\n    display: inline-flex !important;\n    align-items: center !important;\n    gap: 5px !important;\n    min-width: 0 !important;\n    color: #cbd5e1 !important;\n    font-weight: 600 !important;\n    white-space: nowrap !important;\n    overflow: hidden !important;\n    text-overflow: ellipsis !important;\n}\n\n.mono-tt-credit-val {\n    font-size: 12px !important;\n    font-weight: 800 !important;\n    font-variant-numeric: tabular-nums !important;\n    white-space: nowrap !important;\n    padding: 2px 7px !important;\n    border-radius: 999px !important;\n    background: rgba(56, 189, 248, 0.16) !important;\n    border: 1px solid rgba(56, 189, 248, 0.45) !important;\n    color: #bae6fd !important;\n    flex-shrink: 0 !important;\n}\n\n.mono-tt-credit.is-credit-warn .mono-tt-credit-val {\n    background: rgba(245, 158, 11, 0.2) !important;\n    border-color: rgba(245, 158, 11, 0.7) !important;\n    color: #fde68a !important;\n}\n\n.mono-tt-credit.is-credit-danger .mono-tt-credit-val {\n    background: rgba(239, 68, 68, 0.28) !important;\n    border-color: #ef4444 !important;\n    color: #fecaca !important;\n    animation: monoCreditUrgent 0.9s infinite ease-in-out !important;\n}\n\n/* Вимкнення таймера та/або секції кредиту через меню налаштувань */\nhtml.mono-opt-no-turn-timer #monoTurnTimer:not(:has(.mono-tt-credit:not([hidden]))),\nhtml.mono-opt-no-turn-timer.mono-opt-no-credit-tracker #monoTurnTimer {\n    display: none !important;\n}\n\nhtml.mono-opt-no-turn-timer #monoTurnTimer .mono-tt-top,\nhtml.mono-opt-no-turn-timer #monoTurnTimer .mono-tt-bar,\nhtml.mono-opt-no-credit-tracker #monoTurnTimer .mono-tt-credit {\n    display: none !important;\n}\n\nhtml.mono-opt-no-turn-timer #monoTurnTimer .mono-tt-credit {\n    padding-top: 0 !important;\n    border-top: none !important;\n}\n\nhtml.mono-opt-no-turn-timer #monoTurnTimer .mono-tt-top,\nhtml.mono-opt-no-turn-timer #monoTurnTimer .mono-tt-status,\nhtml.mono-opt-no-turn-timer #monoTurnTimer .mono-tt-bar,\nhtml.mono-opt-no-credit-tracker #monoTurnTimer .mono-tt-credit {\n    display: none !important;\n}\n\n/* === styles/50-my-arrow.css === */\n@keyframes monoMeIdleGlow {\n\n    0%,\n    100% {\n        filter: drop-shadow(0 0 4px rgba(56, 189, 248, 0.85)) drop-shadow(0 0 9px color-mix(in srgb, var(--p-color, #f97316) 75%, transparent));\n    }\n\n    50% {\n        filter: drop-shadow(0 0 6px rgba(254, 249, 195, 0.95)) drop-shadow(0 0 13px rgba(56, 189, 248, 0.95));\n    }\n}\n\n@keyframes monoMeActivePulse {\n\n    0%,\n    100% {\n        scale: 1.08;\n        filter: drop-shadow(0 0 5px rgba(255, 255, 255, 0.95)) drop-shadow(0 0 11px rgba(250, 204, 21, 0.95)) drop-shadow(0 0 16px rgba(34, 211, 238, 0.85));\n    }\n\n    50% {\n        scale: 1.16;\n        filter: drop-shadow(0 0 8px rgba(255, 255, 255, 1)) drop-shadow(0 0 16px color-mix(in srgb, var(--p-color, #f97316) 100%, transparent)) drop-shadow(0 0 22px rgba(34, 211, 238, 1));\n    }\n}\n\n@keyframes monoMeChevronBlink {\n\n    0%,\n    100% {\n        opacity: 0.35;\n    }\n\n    50% {\n        opacity: 1;\n    }\n}\n\n.my-neon-arrow.is-me .my-arrow-glyph,\n.my-neon-arrow.is-me .my-arrow-svg {\n    overflow: visible !important;\n}\n\n/* Спокійний стан: твоя стрілка вже помітно відрізняється від решти */\n.my-neon-arrow.is-me .my-arrow-svg {\n    scale: 1.1;\n    animation: monoMeIdleGlow 2.4s ease-in-out infinite !important;\n}\n\n/* Твій хід: подвійний сяючий контур і м'який пульс без перезапису transform */\n.my-neon-arrow.is-me.is-active .my-arrow-svg {\n    animation: monoMeActivePulse 1.05s ease-in-out infinite !important;\n}\n\n.my-neon-arrow.is-me .my-me-chevron-2 {\n    animation: monoMeChevronBlink 0.9s ease-in-out infinite !important;\n}\n\n/* Вимкнення особливого стилю твоєї стрілки */\nhtml.mono-opt-no-my-arrow .my-neon-arrow.is-me .my-arrow-svg {\n    scale: 1 !important;\n    animation: none !important;\n    filter: drop-shadow(0 0 4px var(--p-color, var(--mono-fallback-color))) drop-shadow(0 2px 3px rgba(0, 0, 0, 0.7)) !important;\n}\n\nhtml.mono-opt-no-my-arrow .my-neon-arrow.is-me .my-me-chevron-2 {\n    display: none !important;\n}\n\n/* === styles/60-mortgage-alert.css === */\n@keyframes monoMortgageAlertIn {\n    from {\n        opacity: 0;\n        transform: translateY(-10px) scale(0.97);\n    }\n\n    to {\n        opacity: 1;\n        transform: translateY(0) scale(1);\n    }\n}\n\n@keyframes monoMortgageAlertPulse {\n\n    0%,\n    100% {\n        box-shadow: 0 0 18px rgba(239, 68, 68, 0.6), 0 10px 28px rgba(0, 0, 0, 0.7);\n    }\n\n    50% {\n        box-shadow: 0 0 30px rgba(239, 68, 68, 0.95), 0 10px 28px rgba(0, 0, 0, 0.78);\n    }\n}\n\n@keyframes monoCellMortgageWarn {\n\n    0%,\n    100% {\n        box-shadow: inset 0 0 0 3px rgba(245, 158, 11, 0.85),\n            0 0 10px rgba(245, 158, 11, 0.55);\n    }\n\n    50% {\n        box-shadow: inset 0 0 0 4px rgba(250, 204, 21, 1),\n            0 0 18px rgba(245, 158, 11, 0.85);\n    }\n}\n\n@keyframes monoCellMortgageCritical {\n\n    0%,\n    100% {\n        box-shadow: inset 0 0 0 4px rgba(239, 68, 68, 0.95),\n            0 0 14px rgba(239, 68, 68, 0.75);\n    }\n\n    50% {\n        box-shadow: inset 0 0 0 5px rgba(254, 202, 202, 1),\n            0 0 26px rgba(239, 68, 68, 1);\n    }\n}\n\n@keyframes monoCellMortgagePing {\n\n    0%,\n    100% {\n        filter: brightness(1);\n    }\n\n    50% {\n        filter: brightness(1.45) contrast(1.1);\n    }\n}\n\n/* Плашка сповіщення у правому верхньому куті */\n#monoMortgageAlert {\n    position: fixed !important;\n    top: 16px !important;\n    right: 16px !important;\n    z-index: var(--z-mortgage-alert) !important;\n    width: 280px !important;\n    max-width: calc(100vw - 32px) !important;\n    padding: 10px 12px !important;\n    border-radius: 14px !important;\n\n    display: flex !important;\n    flex-direction: column !important;\n    gap: 8px !important;\n\n    background: rgba(15, 23, 42, 0.94) !important;\n    backdrop-filter: blur(10px) !important;\n    border: 2px solid #f59e0b !important;\n    box-shadow: 0 0 18px rgba(245, 158, 11, 0.45), 0 10px 26px rgba(0, 0, 0, 0.65) !important;\n\n    font-family: system-ui, -apple-system, sans-serif !important;\n    color: #f8fafc !important;\n    animation: monoMortgageAlertIn 0.22s ease-out !important;\n}\n\n#monoMortgageAlert[hidden] {\n    display: none !important;\n}\n\n#monoMortgageAlert.is-critical {\n    border-color: #ef4444 !important;\n    animation: monoMortgageAlertIn 0.22s ease-out, monoMortgageAlertPulse 1.1s ease-in-out infinite !important;\n}\n\n.mono-ma-head {\n    display: flex !important;\n    align-items: center !important;\n    justify-content: space-between !important;\n    gap: 8px !important;\n}\n\n.mono-ma-title {\n    font-size: 13px !important;\n    font-weight: 800 !important;\n    color: #fde68a !important;\n    letter-spacing: 0.2px !important;\n}\n\n#monoMortgageAlert.is-critical .mono-ma-title {\n    color: #fecaca !important;\n}\n\n.mono-ma-close {\n    appearance: none !important;\n    border: none !important;\n    background: rgba(148, 163, 184, 0.18) !important;\n    color: #cbd5e1 !important;\n    width: 24px !important;\n    height: 24px !important;\n    border-radius: 7px !important;\n    font-size: 14px !important;\n    line-height: 1 !important;\n    cursor: pointer !important;\n    display: inline-flex !important;\n    align-items: center !important;\n    justify-content: center !important;\n    flex-shrink: 0 !important;\n}\n\n.mono-ma-close:hover {\n    background: rgba(239, 68, 68, 0.35) !important;\n    color: #ffffff !important;\n}\n\n.mono-ma-list {\n    display: flex !important;\n    flex-direction: column !important;\n    gap: 5px !important;\n}\n\n.mono-ma-item {\n    display: flex !important;\n    align-items: center !important;\n    justify-content: space-between !important;\n    gap: 10px !important;\n    padding: 6px 9px !important;\n    border-radius: 9px !important;\n    background: rgba(30, 41, 59, 0.9) !important;\n    border: 1px solid rgba(245, 158, 11, 0.4) !important;\n    cursor: pointer !important;\n    transition: background 0.15s ease, border-color 0.15s ease !important;\n}\n\n.mono-ma-item:hover {\n    background: rgba(51, 65, 85, 0.95) !important;\n}\n\n.mono-ma-item.is-critical {\n    background: rgba(69, 10, 10, 0.72) !important;\n    border-color: rgba(239, 68, 68, 0.75) !important;\n}\n\n.mono-ma-name {\n    font-size: 12.5px !important;\n    font-weight: 700 !important;\n    color: #f1f5f9 !important;\n    white-space: nowrap !important;\n    overflow: hidden !important;\n    text-overflow: ellipsis !important;\n    min-width: 0 !important;\n}\n\n.mono-ma-turns {\n    font-size: 11.5px !important;\n    font-weight: 800 !important;\n    font-variant-numeric: tabular-nums !important;\n    white-space: nowrap !important;\n    padding: 2px 7px !important;\n    border-radius: 999px !important;\n    background: rgba(245, 158, 11, 0.22) !important;\n    color: #fde68a !important;\n    flex-shrink: 0 !important;\n}\n\n.mono-ma-item.is-critical .mono-ma-turns {\n    background: rgba(239, 68, 68, 0.35) !important;\n    color: #fecaca !important;\n}\n\n/* Легка внутрішня підсвітка самої клітинки (замочок .owner-mark не зачіпається) */\n.cell.mortgaged.mono-mortgage-warn {\n    animation: monoCellMortgageWarn 1.6s ease-in-out infinite !important;\n}\n\n.cell.mortgaged.mono-mortgage-critical {\n    animation: monoCellMortgageCritical 0.95s ease-in-out infinite !important;\n}\n\n.cell.mono-mortgage-ping {\n    animation: monoCellMortgagePing 0.4s ease-in-out 4 !important;\n    z-index: 60 !important;\n}\n\n/* Вимкнення сповіщень про заставу через меню налаштувань */\nhtml.mono-opt-no-mortgage-alert #monoMortgageAlert {\n    display: none !important;\n}\n\nhtml.mono-opt-no-mortgage-alert .cell.mortgaged.mono-mortgage-warn,\nhtml.mono-opt-no-mortgage-alert .cell.mortgaged.mono-mortgage-critical {\n    animation: none !important;\n    box-shadow: none !important;\n}\n\n/* === styles/70-settings-ui.css === */\n#monoCfgBtn,\n#monoCfgPanel,\n#monoCfgPanel * {\n    box-sizing: border-box;\n    font-family: system-ui, -apple-system, BlinkMacSystemFont, \"Segoe UI\", sans-serif;\n}\n\n#monoCfgBtn {\n    position: fixed;\n    right: calc(12px + env(safe-area-inset-right, 0px));\n    bottom: calc(12px + env(safe-area-inset-bottom, 0px));\n    z-index: 2147483646;\n\n    width: 40px;\n    height: 40px;\n    padding: 0;\n    margin: 0;\n    border-radius: 50%;\n    border: 1px solid rgba(56, 189, 248, 0.55);\n    background: rgba(15, 23, 42, 0.88);\n    color: #f1f5f9;\n    font-size: 18px;\n    line-height: 1;\n\n    display: flex;\n    align-items: center;\n    justify-content: center;\n    cursor: pointer;\n    touch-action: manipulation;\n    user-select: none;\n\n    box-shadow: 0 6px 20px rgba(0, 0, 0, 0.45);\n    backdrop-filter: blur(8px);\n    -webkit-backdrop-filter: blur(8px);\n    transition: transform 0.16s ease, border-color 0.16s ease, box-shadow 0.16s ease;\n}\n\n#monoCfgBtn:hover {\n    border-color: #38bdf8;\n    box-shadow: 0 0 14px rgba(56, 189, 248, 0.45), 0 6px 20px rgba(0, 0, 0, 0.5);\n    transform: scale(1.06);\n}\n\n#monoCfgBtn.is-open {\n    border-color: #ec4899;\n    box-shadow: 0 0 16px rgba(236, 72, 153, 0.5), 0 6px 20px rgba(0, 0, 0, 0.5);\n}\n\n#monoCfgPanel {\n    position: fixed;\n    right: calc(12px + env(safe-area-inset-right, 0px));\n    bottom: calc(60px + env(safe-area-inset-bottom, 0px));\n    z-index: 2147483647;\n\n    width: min(326px, calc(100vw - 24px));\n    max-height: min(74vh, 600px);\n    overflow-y: auto;\n    padding: 12px;\n    border-radius: 14px;\n    border: 1px solid rgba(148, 163, 184, 0.25);\n    background: rgba(15, 23, 42, 0.96);\n    color: #f1f5f9;\n    font-size: 13px;\n    line-height: 1.3;\n    text-align: left;\n\n    box-shadow: 0 14px 38px rgba(0, 0, 0, 0.65);\n    backdrop-filter: blur(12px);\n    -webkit-backdrop-filter: blur(12px);\n    -webkit-overflow-scrolling: touch;\n}\n\n#monoCfgPanel[hidden] {\n    display: none !important;\n}\n\n#monoCfgPanel::-webkit-scrollbar {\n    width: 6px;\n}\n\n#monoCfgPanel::-webkit-scrollbar-thumb {\n    background: rgba(148, 163, 184, 0.35);\n    border-radius: 999px;\n}\n\n.mcfg-hdr {\n    display: flex;\n    align-items: center;\n    justify-content: space-between;\n    gap: 8px;\n    margin-bottom: 10px;\n}\n\n.mcfg-brand {\n    font-size: 14px;\n    font-weight: 800;\n    background: linear-gradient(90deg, #38bdf8, #ec4899);\n    -webkit-background-clip: text;\n    background-clip: text;\n    color: transparent;\n}\n\n.mcfg-ver {\n    font-size: 11px;\n    font-weight: 700;\n    color: #94a3b8;\n    padding: 2px 7px;\n    border-radius: 999px;\n    border: 1px solid rgba(148, 163, 184, 0.25);\n    background: rgba(30, 41, 59, 0.8);\n}\n\n.mcfg-card {\n    display: flex;\n    flex-direction: column;\n    gap: 9px;\n    padding: 10px;\n    margin-bottom: 9px;\n    border-radius: 11px;\n    background: rgba(30, 41, 59, 0.72);\n    border: 1px solid rgba(148, 163, 184, 0.16);\n}\n\n.mcfg-title {\n    font-size: 10.5px;\n    font-weight: 800;\n    letter-spacing: 0.5px;\n    text-transform: uppercase;\n    color: #38bdf8;\n}\n\n.mcfg-mode-block {\n    display: flex;\n    flex-direction: column;\n    gap: 5px;\n}\n\n.mcfg-row {\n    display: flex;\n    align-items: center;\n    justify-content: space-between;\n    gap: 10px;\n    margin: 0;\n    cursor: pointer;\n}\n\n.mcfg-text {\n    display: flex;\n    flex-direction: column;\n    gap: 2px;\n    min-width: 0;\n}\n\n.mcfg-name {\n    font-size: 12.5px;\n    font-weight: 600;\n    color: #f1f5f9;\n}\n\n.mcfg-sub {\n    font-size: 10.5px;\n    color: #94a3b8;\n    line-height: 1.25;\n}\n\n.mcfg-seg {\n    display: grid;\n    grid-template-columns: repeat(3, 1fr);\n    gap: 4px;\n    padding: 3px;\n    border-radius: 9px;\n    background: rgba(15, 23, 42, 0.92);\n    border: 1px solid rgba(148, 163, 184, 0.22);\n}\n\n.mcfg-seg-btn {\n    border: none;\n    border-radius: 6px;\n    padding: 6px 4px;\n    margin: 0;\n    background: transparent;\n    color: #94a3b8;\n    font-size: 11.5px;\n    font-weight: 700;\n    line-height: 1.2;\n    text-transform: none;\n    cursor: pointer;\n    transition: background 0.16s ease, color 0.16s ease;\n}\n\n.mcfg-seg-btn:hover {\n    color: #f8fafc;\n}\n\n.mcfg-seg-btn.is-active {\n    background: linear-gradient(90deg, #0ea5e9, #ec4899);\n    color: #ffffff;\n}\n\n.mcfg-toggle {\n    appearance: none;\n    -webkit-appearance: none;\n    position: relative;\n    flex-shrink: 0;\n    width: 36px;\n    height: 20px;\n    margin: 0;\n    border-radius: 999px;\n    border: 1px solid rgba(148, 163, 184, 0.35);\n    background: rgba(15, 23, 42, 0.9);\n    cursor: pointer;\n    transition: background 0.18s ease, border-color 0.18s ease;\n}\n\n.mcfg-toggle::after {\n    content: \"\";\n    position: absolute;\n    top: 2px;\n    left: 2px;\n    width: 14px;\n    height: 14px;\n    border-radius: 50%;\n    background: #cbd5e1;\n    transition: transform 0.18s ease, background 0.18s ease;\n}\n\n.mcfg-toggle:checked {\n    background: linear-gradient(90deg, #0ea5e9, #ec4899);\n    border-color: transparent;\n}\n\n.mcfg-toggle:checked::after {\n    transform: translateX(16px);\n    background: #ffffff;\n}\n\n.mcfg-num-grid {\n    display: grid;\n    grid-template-columns: 1fr 1fr;\n    gap: 8px;\n}\n\n.mcfg-num-box {\n    display: flex;\n    flex-direction: column;\n    gap: 4px;\n    margin: 0;\n    font-size: 11px;\n    font-weight: 600;\n    color: #cbd5e1;\n}\n\n.mcfg-num-box input {\n    width: 100%;\n    padding: 5px 7px;\n    border-radius: 7px;\n    border: 1px solid rgba(148, 163, 184, 0.3);\n    background: #0f172a;\n    color: #f8fafc;\n    font-size: 12.5px;\n    font-weight: 700;\n}\n\n.mcfg-btn {\n    width: 100%;\n    padding: 7px 10px;\n    margin: 0;\n    border-radius: 8px;\n    border: 1px solid rgba(148, 163, 184, 0.28);\n    background: rgba(15, 23, 42, 0.85);\n    color: #e2e8f0;\n    font-size: 12px;\n    font-weight: 600;\n    line-height: 1.2;\n    text-transform: none;\n    cursor: pointer;\n    transition: border-color 0.16s ease, background 0.16s ease;\n}\n\n.mcfg-btn:hover {\n    border-color: rgba(56, 189, 248, 0.6);\n    background: rgba(30, 41, 59, 1);\n}\n\n.mcfg-ftr {\n    display: flex;\n    align-items: center;\n    justify-content: space-between;\n    gap: 8px;\n    padding-top: 2px;\n}\n\n.mcfg-ftr-actions {\n    display: flex;\n    gap: 6px;\n}\n\n.mcfg-ftr-actions .mcfg-btn {\n    width: auto;\n    padding: 6px 10px;\n}\n\n.mcfg-status {\n    font-size: 11px;\n    font-weight: 700;\n    color: #38bdf8;\n    opacity: 0;\n    white-space: nowrap;\n    transition: opacity 0.18s ease;\n}\n\n.mcfg-status.is-visible {\n    opacity: 1;\n}\n", 'mono-enhancer-styles');

/* === src/ws-interceptor.js === */
(function () {
  "use strict";

  if (window.__monoWsPatched) return;
  window.__monoWsPatched = true;

  window.WebSocket = new Proxy(window.WebSocket, {
    construct(target, args) {
      window.dispatchEvent(new CustomEvent("__mono_ws_reset"));
      const ws = Reflect.construct(target, args);
      ws.addEventListener("message", (e) => {
        if (typeof e.data === "string" && e.data.startsWith("{")) {
          window.dispatchEvent(
            new CustomEvent("__mono_ws_msg", { detail: e.data }),
          );
        }
      });
      return ws;
    },
  });
})();


/* === src/state.js === */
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
;
/* === src/settings.js === */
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
;
/* === src/color-utils.js === */
(function () {
  "use strict";

  const M = window.MonoMod;

  M.normalizeColor = function (c) {
    if (!c || typeof c !== "string") return null;
    const raw = c.trim().toLowerCase();
    if (!raw || raw === "transparent" || raw === "inherit" || raw === "initial")
      return null;

    if (/^#[0-9a-f]{3}$/.test(raw)) {
      const hex = "#" + raw[1] + raw[1] + raw[2] + raw[2] + raw[3] + raw[3];
      return hex === "#ffffff" || hex === "#000000" ? null : hex;
    }
    if (/^#[0-9a-f]{6}$/.test(raw)) {
      return raw === "#ffffff" || raw === "#000000" ? null : raw;
    }
    const rgb = raw.match(
      /^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})(?:\s*,\s*([0-9.]+))?\s*\)$/,
    );
    if (rgb) {
      const a = rgb[4] !== undefined ? parseFloat(rgb[4]) : 1;
      if (a < 0.2) return null;
      const r = Number(rgb[1]),
        g = Number(rgb[2]),
        b = Number(rgb[3]);
      if (r > 245 && g > 245 && b > 245) return null;
      if (r < 10 && g < 10 && b < 10) return null;
      return (
        "#" +
        [r, g, b]
          .map((v) =>
            Math.max(0, Math.min(255, v)).toString(16).padStart(2, "0"),
          )
          .join("")
      );
    }
    return null;
  };

  M.getContrastColor = function (hex) {
    const clean = (hex || M.FALLBACK_COLOR).replace("#", "");
    if (clean.length !== 6) return "#ffffff";
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    return luminance > 0.6 ? "#0f172a" : "#ffffff";
  };

  M.extractPlayerColorFromObj = function (obj) {
    if (!obj || typeof obj !== "object") return null;
    const candidates = [
      obj.color,
      obj.seatColor,
      obj.hex,
      obj.playerColor,
      obj.tokenColor,
      obj.outlineColor,
    ];
    for (const c of candidates) {
      const norm = M.normalizeColor(c);
      if (norm) return norm;
    }
    return null;
  };
})();
;
/* === src/board-geometry.js === */
(function () {
  "use strict";

  const M = window.MonoMod;

  M.getBoardBounds = function () {
    const allCells = document.querySelectorAll(".cell[data-cell-id]");
    let minLeft = Infinity,
      maxRight = -Infinity,
      minTop = Infinity,
      maxBottom = -Infinity;
    let found = 0;

    allCells.forEach((c) => {
      const r = c.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) return;
      found++;
      if (r.left < minLeft) minLeft = r.left;
      if (r.right > maxRight) maxRight = r.right;
      if (r.top < minTop) minTop = r.top;
      if (r.bottom > maxBottom) maxBottom = r.bottom;
    });

    if (found < 4 || minLeft >= maxRight || minTop >= maxBottom) return null;
    return { minLeft, maxRight, minTop, maxBottom };
  };

  M.detectCellPlacement = function (cellEl, bounds) {
    if (bounds) {
      const r = cellEl.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) {
        const tolX = Math.min(12, Math.max(4, r.width * 0.15));
        const tolY = Math.min(12, Math.max(4, r.height * 0.15));

        const isTop = Math.abs(r.top - bounds.minTop) <= tolY;
        const isBottom = Math.abs(r.bottom - bounds.maxBottom) <= tolY;
        const isLeft = Math.abs(r.left - bounds.minLeft) <= tolX;
        const isRight = Math.abs(r.right - bounds.maxRight) <= tolX;

        if (isTop && isLeft) return "corner-tl";
        if (isTop && isRight) return "corner-tr";
        if (isBottom && isRight) return "corner-br";
        if (isBottom && isLeft) return "corner-bl";
        if (isTop) return "side-top";
        if (isLeft) return "side-left";
        if (isRight) return "side-right";
        if (isBottom) return "side-bottom";
      }
    }

    if (cellEl.classList.contains("side-top")) return "side-top";
    if (cellEl.classList.contains("side-left")) return "side-left";
    if (cellEl.classList.contains("side-right")) return "side-right";
    return "side-bottom";
  };
})();
;
/* === src/team-numbering.js === */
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
;
/* === src/dom-sync.js === */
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
;
/* === src/arrow-icon.js === */
(function () {
    'use strict';

    const M = window.MonoMod;
    const SVG_NS = 'http://www.w3.org/2000/svg';
    let uidCounter = 0;

    function svgEl(tag, attrs = {}) {
        const el = document.createElementNS(SVG_NS, tag);
        for (const [k, v] of Object.entries(attrs)) {
            el.setAttribute(k, String(v));
        }
        return el;
    }

    M.resetArrowIds = function () {
        uidCounter = 0;
    };

    M.createArrowElement = function (isActive) {
        const gradId = 'mono-arrow-grad-' + (++uidCounter);

        const svg = svgEl('svg', {
            class: 'my-arrow-svg' + (isActive ? ' is-active' : ''),
            viewBox: '0 0 32 32',
            'aria-hidden': 'true'
        });

        const defs = svgEl('defs');

        if (isActive) {
            // Безшовний анімований градієнт, що переливається у напрямку вістря
            const grad = svgEl('linearGradient', {
                id: gradId,
                x1: '0%',
                y1: '100%',
                x2: '0%',
                y2: '200%',
                spreadMethod: 'reflect'
            });

            const stops = [
                { offset: '0%', color: '#fef9c3', varName: '--mono-active-grad-1' },
                { offset: '34%', color: '#fde047', varName: '--mono-active-grad-2' },
                { offset: '68%', color: '#f59e0b', varName: '--mono-active-grad-3' },
                { offset: '100%', color: '#ec4899', varName: '--mono-active-grad-4' }
            ];

            stops.forEach(s => {
                const stop = svgEl('stop', { offset: s.offset, 'stop-color': s.color });
                stop.style.stopColor = 'var(' + s.varName + ', ' + s.color + ')';
                grad.appendChild(stop);
            });

            grad.appendChild(svgEl('animate', {
                attributeName: 'y1',
                values: '100%;-100%',
                dur: '1.8s',
                repeatCount: 'indefinite'
            }));
            grad.appendChild(svgEl('animate', {
                attributeName: 'y2',
                values: '200%;0%',
                dur: '1.8s',
                repeatCount: 'indefinite'
            }));
            defs.appendChild(grad);
        } else {
            // Об'ємний градієнт у кольорі гравця
            const grad = svgEl('linearGradient', {
                id: gradId,
                x1: '0%',
                y1: '0%',
                x2: '100%',
                y2: '100%'
            });

            const s1 = svgEl('stop', { offset: '0%' });
            s1.style.stopColor = 'color-mix(in srgb, var(--p-color, #ec4899) 58%, #ffffff)';
            const s2 = svgEl('stop', { offset: '55%' });
            s2.style.stopColor = 'var(--p-color, #ec4899)';
            const s3 = svgEl('stop', { offset: '100%' });
            s3.style.stopColor = 'color-mix(in srgb, var(--p-color, #ec4899) 70%, #0f172a)';

            grad.appendChild(s1);
            grad.appendChild(s2);
            grad.appendChild(s3);
            defs.appendChild(grad);
        }

        svg.appendChild(defs);

        if (isActive) {
            // Пульсуючий шеврон позаду хвоста стрілки
            svg.appendChild(svgEl('path', {
                class: 'my-arrow-chevron',
                d: 'M8 29 L16 24.5 L24 29',
                fill: 'none',
                'stroke-width': '2.4',
                'stroke-linecap': 'round',
                'stroke-linejoin': 'round'
            }));

            // Зовнішній темний контур для чіткості на будь-якому фоні
            svg.appendChild(svgEl('path', {
                d: 'M16 2 L28 24 L16 18.8 L4 24 Z',
                fill: 'url(#' + gradId + ')',
                stroke: '#0f172a',
                'stroke-width': '3.4',
                'stroke-linejoin': 'round'
            }));

            // Тонкий внутрішній обід у кольорі гравця/команди
            const innerRim = svgEl('path', {
                d: 'M16 2 L28 24 L16 18.8 L4 24 Z',
                fill: 'url(#' + gradId + ')',
                'stroke-width': '1.25',
                'stroke-linejoin': 'round'
            });
            innerRim.style.stroke = 'var(--p-color, #fde047)';
            svg.appendChild(innerRim);

            // Скляний блік на лівій грані
            svg.appendChild(svgEl('path', {
                d: 'M16 3.5 L16 18 L6.2 22.4 Z',
                fill: 'rgba(255, 255, 255, 0.28)'
            }));

            // Центральне світле ребро
            svg.appendChild(svgEl('path', {
                d: 'M16 3.2 L16 18.2',
                stroke: 'rgba(255, 255, 255, 0.72)',
                'stroke-width': '0.9',
                'stroke-linecap': 'round'
            }));
        } else {
            svg.appendChild(svgEl('path', {
                d: 'M16 3 L27 26 L16 20.5 L5 26 Z',
                fill: 'url(#' + gradId + ')',
                stroke: '#0f172a',
                'stroke-width': '2',
                'stroke-linejoin': 'round'
            }));

            svg.appendChild(svgEl('path', {
                d: 'M16 4.5 L16 19.6 L6.8 24.4 Z',
                fill: 'rgba(255, 255, 255, 0.22)'
            }));
        }

        return svg;
    };
})();
;
/* === src/renderer.js === */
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
;
/* === src/ws-filters.js === */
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
;
/* === src/eliminated-tracker.js === */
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
;
/* === src/credit-tracker.js === */
(function () {
    'use strict';

    const M = window.MonoMod;

    // ===== НАЛАШТУВАННЯ ОПТИМІСТИЧНОГО ВІДОБРАЖЕННЯ =====
    const OPTIMISTIC_CONFIG = {
        defaultTurns: 15,         // null = "Взято…"; число = одразу показати "~15 ходів"
        rollbackMs: 0,            // 0 = не відкочувати взяття через лаг сервера (відкат лише на WS-помилку)
        repayMinBalance: 6000,    // Мінімальний баланс у К-одиницях (6 000К ₴) для погашення
        repayRollbackMs: 0        // 0 = не повертати кредит через лаг сервера (відкат лише на WS-помилку / нове число)
    };

    const GRACE_AFTER_TURN_END_MS = 900;
    const BADGE_GONE_CLEAR_MS = 1800;

    const CREDIT_OBJ_KEYS = ['credit', 'loan', 'bankLoan', 'debt'];
    const CREDIT_TURNS_KEYS = [
        'creditTurns', 'creditTurnsLeft', 'credit_turns', 'credit_turns_left',
        'creditLeft', 'creditRemaining', 'creditTurnsRemaining',
        'loanTurns', 'loanTurnsLeft', 'loan_turns', 'debtTurns',
        'turnsToRepay', 'creditDueTurns'
    ];
    const CREDIT_AMOUNT_KEYS = [
        'creditAmount', 'creditDebt', 'creditRepay', 'credit_amount',
        'loanAmount', 'debtAmount', 'repayAmount', 'toRepay'
    ];
    const NESTED_TURNS_KEYS = [
        'turnsLeft', 'remainingTurns', 'turns', 'dueTurns', 'left', 'countdown'
    ];
    const NESTED_AMOUNT_KEYS = [
        'repayAmount', 'total', 'amount', 'sum', 'debt', 'toPay', 'repay'
    ];

    const cState = {
        myNick: null,
        hasCredit: false,
        isOptimistic: false,
        isOptimisticRepay: false,
        optimisticDecrements: 0,
        effectiveTurns: null,
        amountText: '',
        lastRawDomTurns: null,
        lastRawWsTurns: null,
        lastSyncAt: 0,
        isEstimated: false,

        preRepaySnapshot: null,
        repayFromDomTurns: null,
        repayFromWsTurns: null,

        currentTurnNick: null,
        myTurnActive: false,
        turnEpoch: 0,
        lastDecrementedEpoch: -1,

        turnEndTimer: null,
        badgeMissingTimer: null,
        optimisticTimer: null,
        repayTimer: null,
        loggedCreditKeys: false
    };

    let clickListenerBound = false;

    function logDebug(label, payload) {
        if (M.state.debug) {
            console.log('[MonoMod Credit] ' + label, payload);
        }
    }

    function normalizeSpaces(str) {
        return String(str || '').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
    }

    function parseNonNegativeInt(val) {
        if (typeof val === 'number' && Number.isFinite(val) && val >= 0) {
            return Math.floor(val);
        }
        if (typeof val === 'string') {
            const clean = val.trim();
            if (/^\d{1,3}$/.test(clean)) return Number(clean);
        }
        return null;
    }

    // Повертає суму в К-одиницях гри ("4 800К ₴" -> 4800, "6М ₴" -> 6000)
    function parseMoneyToK(rawText) {
        const compact = normalizeSpaces(rawText).replace(/\u2212/g, '-').replace(/\s+/g, '');
        if (!compact) return null;

        const match = compact.match(/(-?\d+(?:[.,]\d+)?)(тис\.?|млн\.?|[КKМM])?/i);
        if (!match) return null;

        const value = Number(match[1].replace(',', '.'));
        if (!Number.isFinite(value)) return null;

        const suffix = (match[2] || '').toLowerCase();
        if (suffix === 'м' || suffix === 'm' || suffix.startsWith('млн')) {
            return value * 1000;
        }
        return value;
    }

    function getMyCard() {
        return document.querySelector('#playersPanel .pc-card.is-me[data-nick]') || null;
    }

    function getRequiredRepayK() {
        const parsedDebt = cState.amountText ? parseMoneyToK(cState.amountText) : null;
        if (parsedDebt !== null && parsedDebt > OPTIMISTIC_CONFIG.repayMinBalance) {
            return parsedDebt;
        }
        return OPTIMISTIC_CONFIG.repayMinBalance;
    }

    function formatTurnsUa(n) {
        const mod100 = n % 100;
        const mod10 = n % 10;
        if (mod100 >= 11 && mod100 <= 14) return n + ' ходів';
        if (mod10 === 1) return n + ' хід';
        if (mod10 >= 2 && mod10 <= 4) return n + ' ходи';
        return n + ' ходів';
    }

    function cancelPendingDecrement() {
        if (cState.turnEndTimer) {
            clearTimeout(cState.turnEndTimer);
            cState.turnEndTimer = null;
        }
    }

    function cancelBadgeMissingTimer() {
        if (cState.badgeMissingTimer) {
            clearTimeout(cState.badgeMissingTimer);
            cState.badgeMissingTimer = null;
        }
    }

    function cancelOptimisticTimer() {
        if (cState.optimisticTimer) {
            clearTimeout(cState.optimisticTimer);
            cState.optimisticTimer = null;
        }
    }

    function cancelRepayTimer() {
        if (cState.repayTimer) {
            clearTimeout(cState.repayTimer);
            cState.repayTimer = null;
        }
    }

    function cancelAllTimers() {
        cancelPendingDecrement();
        cancelBadgeMissingTimer();
        cancelOptimisticTimer();
        cancelRepayTimer();
    }

    function clearRepayMeta() {
        cState.isOptimisticRepay = false;
        cState.preRepaySnapshot = null;
        cState.repayFromDomTurns = null;
        cState.repayFromWsTurns = null;
    }

    function isStaleRepayTurns(turns) {
        return (
            (cState.repayFromDomTurns !== null && turns === cState.repayFromDomTurns) ||
            (cState.repayFromWsTurns !== null && turns === cState.repayFromWsTurns) ||
            (cState.preRepaySnapshot?.effectiveTurns !== null &&
             cState.preRepaySnapshot?.effectiveTurns !== undefined &&
             turns === cState.preRepaySnapshot.effectiveTurns)
        );
    }

    function emitSnapshot() {
        M.renderCreditWidget?.(M.getCreditSnapshot());
    }

    function clearCredit() {
        cancelAllTimers();
        clearRepayMeta();
        cState.hasCredit = false;
        cState.isOptimistic = false;
        cState.optimisticDecrements = 0;
        cState.effectiveTurns = null;
        cState.amountText = '';
        cState.lastRawDomTurns = null;
        cState.lastRawWsTurns = null;
        cState.isEstimated = false;
        emitSnapshot();
    }

    function restorePreRepayState() {
        const snap = cState.preRepaySnapshot;
        cancelRepayTimer();
        clearRepayMeta();

        if (snap && snap.hasCredit) {
            Object.assign(cState, snap);
        }
        emitSnapshot();
    }

    function triggerOptimisticCredit() {
        if (cState.isOptimistic) return;
        // Дозволяємо нове взяття, навіть якщо висить попередній optimisticRepay
        if (!cState.isOptimisticRepay && cState.hasCredit && cState.effectiveTurns !== null && cState.effectiveTurns > 0) {
            return;
        }

        cancelAllTimers();
        clearRepayMeta();

        cState.hasCredit = true;
        cState.isOptimistic = true;
        cState.optimisticDecrements = 0;
        cState.effectiveTurns = OPTIMISTIC_CONFIG.defaultTurns;
        cState.amountText = '';
        cState.lastRawDomTurns = null;
        cState.lastRawWsTurns = null;
        cState.lastSyncAt = 0;
        cState.isEstimated = true;

        logDebug('take clicked -> optimistic credit', {
            defaultTurns: OPTIMISTIC_CONFIG.defaultTurns,
            rollbackMs: OPTIMISTIC_CONFIG.rollbackMs
        });
        emitSnapshot();

        if (OPTIMISTIC_CONFIG.rollbackMs > 0) {
            cState.optimisticTimer = setTimeout(() => {
                cState.optimisticTimer = null;
                if (!cState.isOptimistic) return;
                logDebug('no confirmation -> rollback optimistic take');
                clearCredit();
            }, OPTIMISTIC_CONFIG.rollbackMs);
        }
    }

    function triggerOptimisticRepay() {
        if (!cState.hasCredit || cState.isOptimisticRepay) return;
        // Якщо вже 0, віджет і так схований; не стираємо lastRawDomTurns до зникнення бейджа
        if (!cState.isOptimistic && cState.effectiveTurns === 0) return;

        const myCard = getMyCard();
        const moneyEl = myCard?.querySelector('.pc-row-val.money');
        const balanceK = moneyEl ? parseMoneyToK(moneyEl.textContent) : null;
        const requiredK = getRequiredRepayK();

        if (balanceK === null || balanceK < requiredK) {
            logDebug('repay clicked, balance check skipped', { balanceK, requiredK });
            return;
        }

        cancelAllTimers();

        cState.preRepaySnapshot = {
            hasCredit: cState.hasCredit,
            isOptimistic: cState.isOptimistic,
            optimisticDecrements: cState.optimisticDecrements,
            effectiveTurns: cState.effectiveTurns,
            amountText: cState.amountText,
            lastRawDomTurns: cState.lastRawDomTurns,
            lastRawWsTurns: cState.lastRawWsTurns,
            lastSyncAt: cState.lastSyncAt,
            isEstimated: cState.isEstimated
        };
        cState.repayFromDomTurns = cState.lastRawDomTurns;
        cState.repayFromWsTurns = cState.lastRawWsTurns;
        cState.isOptimistic = false;
        cState.isOptimisticRepay = true;

        logDebug('repay clicked -> optimistic hide', {
            balanceK,
            requiredK,
            fromDom: cState.repayFromDomTurns,
            fromWs: cState.repayFromWsTurns
        });
        emitSnapshot();

        if (OPTIMISTIC_CONFIG.repayRollbackMs > 0) {
            cState.repayTimer = setTimeout(() => {
                cState.repayTimer = null;
                if (!cState.isOptimisticRepay) return;

                const card = getMyCard();
                if (!card || !parseDomCreditBadge(card)) {
                    logDebug('repay timeout & badge gone -> cleared');
                    clearCredit();
                    return;
                }

                logDebug('repay not confirmed -> rollback credit widget');
                restorePreRepayState();
            }, OPTIMISTIC_CONFIG.repayRollbackMs);
        }
    }

    function classifyCreditButton(btn) {
        const onclickAttr = (btn.getAttribute('onclick') || '').toLowerCase();
        if (onclickAttr.includes('sendcreditrepay')) return 'repay';
        if (onclickAttr.includes('sendcredittake')) return 'take';

        const text = normalizeSpaces(btn.textContent);
        if (/повернути|погасити/i.test(text)) return 'repay';
        if (/кредит|взяти/i.test(text)) return 'take';
        return null;
    }

    function onCreditButtonClick(e) {
        const target = e.target instanceof Element ? e.target : e.target?.parentElement;
        const btn = target?.closest?.(
            'button.player-menu-btn--credit, button[onclick*="sendCreditTake"], button[onclick*="sendCreditRepay"]'
        );
        if (!btn) return;
        if (btn.disabled || btn.classList.contains('is-locked') || btn.getAttribute('aria-disabled') === 'true') {
            return;
        }

        const action = classifyCreditButton(btn);
        if (action === 'repay') {
            triggerOptimisticRepay();
        } else if (action === 'take') {
            triggerOptimisticCredit();
        }
    }

    function bindCreditButtonListener() {
        if (clickListenerBound) return;
        clickListenerBound = true;
        document.addEventListener('click', onCreditButtonClick, true);
    }

    function applyAuthoritativeTurns(turns, source, amountText) {
        cancelBadgeMissingTimer();

        if (cState.isOptimisticRepay) {
            if (turns <= 0) {
                logDebug('reached 0 during optimistic repay -> cleared');
                clearCredit();
                return;
            }
            if (isStaleRepayTurns(turns)) {
                // Захист від старого "замороженого" бейджа або пакета WS під час лагу сервера
                return;
            }
            logDebug('new credit turns arrived during optimistic repay -> syncing', { turns, source });
            cancelRepayTimer();
            clearRepayMeta();
        }

        // Під час очікування нового кредиту ігноруємо запізнілий 0 від попереднього стану
        if (cState.isOptimistic && turns <= 0) {
            return;
        }

        const wasOptimistic = cState.isOptimistic;
        if (amountText) {
            cState.amountText = amountText;
        }

        if (source === 'dom') {
            if (!wasOptimistic && cState.hasCredit && cState.lastRawDomTurns === turns) {
                return;
            }
            cState.lastRawDomTurns = turns;
        } else if (source === 'ws') {
            if (!wasOptimistic && cState.hasCredit && cState.lastRawWsTurns === turns) {
                return;
            }
            cState.lastRawWsTurns = turns;
        }

        cancelPendingDecrement();
        cancelOptimisticTimer();

        // Якщо сервер із запізненням віддав стартове число (напр. 15), поки ми вже локально відрахували ходи
        const laggedInitialMatch =
            wasOptimistic &&
            cState.optimisticDecrements > 0 &&
            OPTIMISTIC_CONFIG.defaultTurns !== null &&
            turns === OPTIMISTIC_CONFIG.defaultTurns;

        cState.hasCredit = true;
        cState.isOptimistic = false;
        cState.lastSyncAt = Date.now();

        if (laggedInitialMatch) {
            cState.effectiveTurns = Math.max(0, turns - cState.optimisticDecrements);
            cState.isEstimated = true;
        } else {
            cState.effectiveTurns = turns;
            cState.optimisticDecrements = 0;
            cState.isEstimated = false;
        }

        logDebug(
            cState.effectiveTurns <= 0
                ? 'reached 0 -> hiding credit widget'
                : (wasOptimistic ? 'optimistic confirmed from ' + source : 'synced from ' + source),
            {
                rawTurns: turns,
                effectiveTurns: cState.effectiveTurns,
                amount: cState.amountText,
                laggedInitialMatch
            }
        );
        emitSnapshot();
    }

    function hasVisibleOfferBadge(card) {
        const offer = card?.querySelector('.pc-credit-badge--offer');
        if (!offer) return false;
        if (offer.hidden || offer.dataset.monoOfferHidden === '1') return false;
        return true;
    }

    function parseDomCreditBadge(card) {
        const badge = card.querySelector('.pc-credit-badge:not(.pc-credit-badge--offer)');
        if (!badge) return null;

        const text = normalizeSpaces(badge.textContent);
        const title = normalizeSpaces(badge.getAttribute('title') || '');

        if (text.includes('⏳') || /перший\s+кредит|наступний\s+кредит|до\s+першого/i.test(title)) {
            return null;
        }

        let turns = null;
        const titleTurnsMatch = title.match(/(?:залишилось|лишилось|залишилося|лишилося|ще|через)[:\s-]*(\d{1,3})/i);
        if (titleTurnsMatch) {
            turns = Number(titleTurnsMatch[1]);
        } else {
            const textMatch = text.match(/(\d{1,3})/);
            if (textMatch) turns = Number(textMatch[1]);
        }

        if (turns === null || !Number.isFinite(turns) || turns < 0) return null;

        let amountText = '';
        const amountMatch =
            title.match(/(?:повернення|повернути|борг|сума)[:\s]*([\d\s.,]+[КKМM]?\s*₴)/i) ||
            title.match(/([\d\s.,]+[КKМM]?\s*₴)/i);
        if (amountMatch) {
            amountText = normalizeSpaces(amountMatch[1]);
        }

        return { turns, amountText };
    }

    function extractCreditFromObject(obj) {
        if (!obj || typeof obj !== 'object') return null;

        for (const key of CREDIT_OBJ_KEYS) {
            if (!(key in obj)) continue;
            const val = obj[key];
            if (val === null || val === false || val === 0) {
                return { explicitNone: true };
            }
            if (val && typeof val === 'object') {
                let turns = null;
                let amountText = '';
                for (const tk of NESTED_TURNS_KEYS) {
                    const parsed = parseNonNegativeInt(val[tk]);
                    if (parsed !== null) {
                        turns = parsed;
                        break;
                    }
                }
                for (const ak of NESTED_AMOUNT_KEYS) {
                    const av = val[ak];
                    if (typeof av === 'number' && av > 0) {
                        amountText = av.toLocaleString('uk-UA') + ' ₴';
                        break;
                    }
                    if (typeof av === 'string' && av.trim()) {
                        amountText = normalizeSpaces(av);
                        break;
                    }
                }
                if (turns !== null) {
                    return { turns, amountText };
                }
            }
        }

        let flatTurns = null;
        for (const tk of CREDIT_TURNS_KEYS) {
            if (tk in obj) {
                const parsed = parseNonNegativeInt(obj[tk]);
                if (parsed !== null) {
                    flatTurns = parsed;
                    break;
                }
            }
        }

        let flatAmount = '';
        for (const ak of CREDIT_AMOUNT_KEYS) {
            const av = obj[ak];
            if (typeof av === 'number' && av > 0) {
                flatAmount = av.toLocaleString('uk-UA') + ' ₴';
                break;
            }
            if (typeof av === 'string' && av.trim()) {
                flatAmount = normalizeSpaces(av);
                break;
            }
        }

        if (flatTurns !== null) {
            return { turns: flatTurns, amountText: flatAmount };
        }

        if (obj.hasCredit === false || obj.hasLoan === false) {
            return { explicitNone: true };
        }

        return null;
    }

    M.getCreditSnapshot = function () {
        if (M.settings?.creditTracker === false) {
            return { visible: false };
        }
        if (!cState.hasCredit || cState.isOptimisticRepay) {
            return { visible: false };
        }

        if (cState.isOptimistic && cState.effectiveTurns === null) {
            return {
                visible: true,
                turns: null,
                label: 'Кредит',
                valText: 'Взято…',
                tooltip: 'Кнопку «Кредит» натиснуто — очікуємо підтвердження та точних даних від сервера',
                isEstimated: true,
                level: 'normal'
            };
        }

        if (cState.effectiveTurns === null || cState.effectiveTurns <= 0) {
            return { visible: false };
        }

        const turns = cState.effectiveTurns;
        const label = cState.amountText ? ('Кредит · ' + cState.amountText) : 'Кредит';
        const valText = (cState.isEstimated ? '~' : '') + formatTurnsUa(turns);

        let tooltip = 'До повернення кредиту: ' + formatTurnsUa(turns);
        if (cState.amountText) tooltip += ' (' + cState.amountText + ')';
        if (cState.isOptimistic) {
            tooltip += ' · Очікуємо підтвердження сервера (локальний відлік)';
        } else if (cState.isEstimated && cState.lastRawDomTurns !== null) {
            tooltip += ' · На сайті зависло ' + cState.lastRawDomTurns + ' (скориговано за твоїми ходами)';
        }

        return {
            visible: true,
            turns,
            label,
            valText,
            tooltip,
            isEstimated: cState.isEstimated,
            level: turns <= 2 ? 'danger' : turns <= 5 ? 'warn' : 'normal'
        };
    };

    M.notifyActiveTurn = function (nick) {
        if (!nick || typeof nick !== 'string') return;
        const cleanNick = nick.trim();
        if (!cleanNick || !cState.myNick) return;

        const isMeNow = cleanNick === cState.myNick;

        if (isMeNow) {
            cState.currentTurnNick = cleanNick;
            if (!cState.myTurnActive) {
                cState.myTurnActive = true;
                cState.turnEpoch++;
                cancelPendingDecrement();
                logDebug('my turn started', { epoch: cState.turnEpoch, turns: cState.effectiveTurns });
            }
            return;
        }

        const wasMyTurn = cState.myTurnActive;
        cState.currentTurnNick = cleanNick;

        if (wasMyTurn) {
            cState.myTurnActive = false;
            // Оптимістичний кредит теж рахує ходи, якщо сервер підвисає
            if (
                !cState.hasCredit ||
                cState.isOptimisticRepay ||
                cState.effectiveTurns === null ||
                cState.effectiveTurns <= 0
            ) {
                return;
            }

            const endedEpoch = cState.turnEpoch;
            const turnEndedAt = Date.now();

            cancelPendingDecrement();
            cState.turnEndTimer = setTimeout(() => {
                cState.turnEndTimer = null;

                if (cState.currentTurnNick === cState.myNick) return;
                if (cState.lastDecrementedEpoch === endedEpoch) return;
                if (
                    !cState.hasCredit ||
                    cState.isOptimisticRepay ||
                    cState.effectiveTurns === null ||
                    cState.effectiveTurns <= 0
                ) {
                    return;
                }
                if (cState.lastSyncAt >= turnEndedAt) return;

                cState.lastDecrementedEpoch = endedEpoch;
                cState.effectiveTurns = Math.max(0, cState.effectiveTurns - 1);
                if (cState.isOptimistic) {
                    cState.optimisticDecrements++;
                }
                cState.isEstimated = true;
                logDebug(
                    cState.effectiveTurns === 0
                        ? 'reached 0 -> hiding credit widget'
                        : 'DOM stayed frozen -> local decrement',
                    {
                        newTurns: cState.effectiveTurns,
                        isOptimistic: cState.isOptimistic,
                        optimisticDecrements: cState.optimisticDecrements,
                        domStillShows: cState.lastRawDomTurns
                    }
                );
                emitSnapshot();
            }, GRACE_AFTER_TURN_END_MS);
        }
    };

    M.syncCreditFromDOM = function () {
        const panel = document.getElementById('playersPanel');
        if (!panel) return;

        const myCard = panel.querySelector('.pc-card.is-me[data-nick]');
        if (!myCard) return;

        const myNick = myCard.getAttribute('data-nick')?.trim();
        if (myNick) {
            if (cState.myNick && cState.myNick !== myNick) {
                M.resetCreditTracker();
            }
            cState.myNick = myNick;
        }

        const turnCard = panel.querySelector('.pc-card.is-turn[data-nick]');
        const turnNick = turnCard?.getAttribute('data-nick')?.trim();
        if (turnNick) {
            M.notifyActiveTurn(turnNick);
        }

        const badgeData = parseDomCreditBadge(myCard);
        if (badgeData) {
            applyAuthoritativeTurns(badgeData.turns, 'dom', badgeData.amountText);
            return;
        }

        // Видимий бейдж кулдауну (⏳) без активного кредиту — підтвердження, що кредит погашено
        if (cState.hasCredit && !cState.isOptimistic && hasVisibleOfferBadge(myCard)) {
            logDebug('visible offer badge (⏳) without active credit -> cleared immediately');
            clearCredit();
            return;
        }

        if (cState.hasCredit && !cState.isOptimistic && !cState.badgeMissingTimer) {
            cState.badgeMissingTimer = setTimeout(() => {
                cState.badgeMissingTimer = null;
                const mc = getMyCard();
                if (mc && !parseDomCreditBadge(mc)) {
                    logDebug('credit badge disappeared -> cleared');
                    clearCredit();
                }
            }, BADGE_GONE_CLEAR_MS);
        }
    };

    M.recordCreditPlayersFromWS = function (validPlayers) {
        if (!Array.isArray(validPlayers) || !cState.myNick) return;
        const me = validPlayers.find(p => p.nick === cState.myNick);
        if (!me) return;

        if (M.state.debug && !cState.loggedCreditKeys) {
            const interesting = Object.keys(me).filter(k => /credit|loan|debt|repay|borrow|turn/i.test(k));
            if (interesting.length > 0) {
                cState.loggedCreditKeys = true;
                logDebug('my player credit-like keys', interesting.reduce((acc, k) => {
                    acc[k] = me[k];
                    return acc;
                }, {}));
            }
        }

        const extracted = extractCreditFromObject(me);
        if (!extracted) return;

        if (extracted.explicitNone) {
            // Під час оптимістичного взяття не стираємо стан старим знімком списку гравців
            if (!cState.isOptimistic && (cState.hasCredit || cState.isOptimisticRepay)) {
                logDebug('ws player list confirmed no credit -> cleared');
                clearCredit();
            }
            return;
        }
        applyAuthoritativeTurns(extracted.turns, 'ws', extracted.amountText);
    };

    M.recordCreditFromWS = function (data, eventTypes) {
        if (!data || typeof data !== 'object' || !cState.myNick) return;

        const eventNick = typeof data.nick === 'string' && data.nick.trim()
            ? data.nick.trim()
            : (typeof data.player?.nick === 'string' ? data.player.nick.trim() : '');
        if (eventNick && eventNick !== cState.myNick) return;

        const isCreditEvent = Array.isArray(eventTypes) &&
            eventTypes.some(t => /(credit|loan|borrow|repay|debt)/.test(t));

        if (!isCreditEvent && !(data.credit !== undefined || data.loan !== undefined)) {
            return;
        }

        logDebug('credit ws event', { eventTypes, data });

        // Помилки перевіряємо ДО перевірки repay, щоб credit_repay_error зробив відкат
        if (
            isCreditEvent &&
            Array.isArray(eventTypes) &&
            eventTypes.some(t => /(error|fail|deny|reject)/.test(t))
        ) {
            if (cState.isOptimistic) {
                logDebug('credit ws error -> rollback optimistic take', { eventTypes });
                clearCredit();
                return;
            }
            if (cState.isOptimisticRepay) {
                logDebug('credit ws error -> rollback optimistic repay', { eventTypes });
                restorePreRepayState();
                return;
            }
        }

        const extracted = extractCreditFromObject(data);
        if (extracted) {
            if (extracted.explicitNone) {
                if (!cState.isOptimistic) {
                    clearCredit();
                }
            } else {
                applyAuthoritativeTurns(extracted.turns, 'ws', extracted.amountText);
            }
            return;
        }

        if (
            !cState.isOptimistic &&
            isCreditEvent &&
            Array.isArray(eventTypes) &&
            eventTypes.some(t => /(repay|repaid|paid|payoff|close|settled)/.test(t))
        ) {
            logDebug('credit ws repay confirmed -> cleared', { eventTypes });
            clearCredit();
        }
    };

    M.resetCreditTracker = function () {
        cancelAllTimers();
        clearRepayMeta();
        cState.myNick = null;
        cState.hasCredit = false;
        cState.isOptimistic = false;
        cState.optimisticDecrements = 0;
        cState.effectiveTurns = null;
        cState.amountText = '';
        cState.lastRawDomTurns = null;
        cState.lastRawWsTurns = null;
        cState.lastSyncAt = 0;
        cState.isEstimated = false;
        cState.currentTurnNick = null;
        cState.myTurnActive = false;
        cState.turnEpoch = 0;
        cState.lastDecrementedEpoch = -1;
        cState.loggedCreditKeys = false;
        emitSnapshot();
    };

    M.initCreditTracker = function () {
        bindCreditButtonListener();
        M.syncCreditFromDOM();
    };
})();
;
/* === src/credit-offer-tracker.js === */
(function () {
    'use strict';

    const M = window.MonoMod;

    const GRACE_AFTER_TURN_END_MS = 900;
    const BADGE_GONE_CLEAR_MS = 1800;

    // Ключі можливих полів кулдауну кредиту у WebSocket-пакеті гравця
    const OFFER_TURNS_KEYS = [
        'creditCooldown', 'creditCooldownTurns', 'credit_cooldown', 'credit_cooldown_turns',
        'nextCreditTurns', 'next_credit_turns', 'creditOfferTurns', 'credit_offer_turns',
        'creditAvailableIn', 'credit_available_in', 'creditUnlockTurns', 'credit_unlock_turns',
        'loanCooldown', 'loan_cooldown', 'turnsUntilCredit', 'turnsToCredit', 'creditWaitTurns'
    ];

    const offerMap = new Map(); // nick -> OfferEntry
    let currentTurnNick = null;
    let currentTurnEpoch = 0;
    let loggedOfferKeys = false;

    function logDebug(label, payload) {
        if (M.state.debug) {
            console.log('[MonoMod CreditOffer] ' + label, payload);
        }
    }

    function normalizeSpaces(str) {
        return String(str || '').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
    }

    function parseNonNegativeInt(val) {
        if (typeof val === 'number' && Number.isFinite(val) && val >= 0) {
            return Math.floor(val);
        }
        if (typeof val === 'string') {
            const clean = val.trim();
            if (/^\d{1,3}$/.test(clean)) return Number(clean);
        }
        return null;
    }

    function formatCountdownUa(n, hasVash) {
        const mod100 = n % 100;
        const mod10 = n % 10;
        if (mod100 < 11 || mod100 > 14) {
            if (mod10 === 1) return hasVash ? (n + ' ваш хід') : (n + ' хід');
            if (mod10 >= 2 && mod10 <= 4) return hasVash ? (n + ' ваших ходи') : (n + ' ходи');
        }
        return hasVash ? (n + ' ваших ходів') : (n + ' ходів');
    }

    function buildPatchedTitle(template, turns) {
        if (!template) return '';
        let updated = template.replace(/(ще\s+)\d{1,3}/i, '$1' + turns);
        updated = updated.replace(
            /(через\s+)\d{1,3}\s+(?:(ваш(?:ого|их)?)\s+)?(?:ходів|ходи|хід|ходу)/i,
            (_, prefix, vashWord) => prefix + formatCountdownUa(turns, !!vashWord)
        );
        return updated;
    }

    function parseOfferBadge(badge) {
        const rawText = normalizeSpaces(badge.textContent);
        const rawTitle = normalizeSpaces(badge.getAttribute('title') || '');

        const textParts = rawText.match(/^(\D*?)(\d{1,3})(\D*)$/);
        const titleMatch = rawTitle.match(/(?:ще|через)\s*(\d{1,3})/i);

        let turns = null;
        if (titleMatch) {
            turns = Number(titleMatch[1]);
        } else if (textParts) {
            turns = Number(textParts[2]);
        }

        if (turns === null || !Number.isFinite(turns) || turns < 0) {
            return null;
        }

        return {
            turns,
            rawText,
            rawTitle,
            prefix: textParts ? textParts[1] : '⏳',
            suffix: textParts ? textParts[3] : ''
        };
    }

    function setBadgeHidden(badge, hidden) {
        if (!badge) return;
        if (hidden) {
            if (badge.dataset.monoOfferHidden !== '1') {
                badge.dataset.monoOfferHidden = '1';
            }
            if (!badge.hidden) {
                badge.hidden = true;
            }
            if (
                badge.style.getPropertyValue('display') !== 'none' ||
                badge.style.getPropertyPriority('display') !== 'important'
            ) {
                badge.style.setProperty('display', 'none', 'important');
            }
        } else {
            if (badge.dataset.monoOfferHidden) {
                delete badge.dataset.monoOfferHidden;
            }
            if (badge.hidden) {
                badge.hidden = false;
            }
            if (badge.style.getPropertyValue('display') === 'none') {
                badge.style.removeProperty('display');
            }
        }
    }

    function getOrCreateEntry(nick) {
        let entry = offerMap.get(nick);
        if (!entry) {
            entry = {
                nick,
                effectiveTurns: null,
                lastRawDomTurns: null,
                lastRawWsTurns: null,
                lastSyncAt: 0,
                isEstimated: false,
                prefix: '⏳',
                suffix: '',
                rawTitleTemplate: '',
                lastWrittenText: null,
                lastWrittenTitle: null,
                lastDecrementedEpoch: -1,
                turnEndTimer: null,
                missingTimer: null
            };
            offerMap.set(nick, entry);
        }
        return entry;
    }

    function cancelEntryTimers(entry) {
        if (entry.turnEndTimer) {
            clearTimeout(entry.turnEndTimer);
            entry.turnEndTimer = null;
        }
        if (entry.missingTimer) {
            clearTimeout(entry.missingTimer);
            entry.missingTimer = null;
        }
    }

    function deleteEntry(nick) {
        const entry = offerMap.get(nick);
        if (!entry) return;
        cancelEntryTimers(entry);
        offerMap.delete(nick);
    }

    function findOfferBadgeForNick(nick) {
        const panel = document.getElementById('playersPanel');
        if (!panel) return null;
        const cards = panel.querySelectorAll('.pc-card:not(.is-eliminated)[data-nick]');
        for (const card of cards) {
            if (card.getAttribute('data-nick')?.trim() === nick) {
                return card.querySelector('.pc-credit-badge--offer');
            }
        }
        return null;
    }

    function applyDomPatch(badge, entry) {
        if (!badge || entry.effectiveTurns === null) return;

        // Коли дійшло до 0 — просто приховуємо бейдж, не чіпаючи текст під ним
        if (entry.effectiveTurns <= 0) {
            entry.lastWrittenText = normalizeSpaces(badge.textContent);
            entry.lastWrittenTitle = normalizeSpaces(badge.getAttribute('title') || '');
            if (badge.dataset.monoOfferPatched) {
                delete badge.dataset.monoOfferPatched;
            }
            setBadgeHidden(badge, true);
            return;
        }

        setBadgeHidden(badge, false);

        const nextText = entry.prefix + entry.effectiveTurns + entry.suffix;
        const nextTitle = entry.rawTitleTemplate
            ? buildPatchedTitle(entry.rawTitleTemplate, entry.effectiveTurns)
            : '';

        entry.lastWrittenText = nextText;
        entry.lastWrittenTitle = nextTitle;
        badge.dataset.monoOfferPatched = '1';

        if (normalizeSpaces(badge.textContent) !== nextText) {
            badge.textContent = nextText;
        }
        if (nextTitle && normalizeSpaces(badge.getAttribute('title') || '') !== nextTitle) {
            badge.setAttribute('title', nextTitle);
        }
    }

    function applyAuthoritativeOffer(entry, turns, source, domMeta) {
        if (entry.missingTimer) {
            clearTimeout(entry.missingTimer);
            entry.missingTimer = null;
        }

        if (domMeta) {
            entry.prefix = domMeta.prefix;
            entry.suffix = domMeta.suffix;
            if (domMeta.rawTitle) entry.rawTitleTemplate = domMeta.rawTitle;
        }

        if (source === 'dom') {
            if (entry.lastRawDomTurns === turns) return false;
            entry.lastRawDomTurns = turns;
        } else if (source === 'ws') {
            if (entry.lastRawWsTurns === turns) return false;
            entry.lastRawWsTurns = turns;
        }

        if (entry.turnEndTimer) {
            clearTimeout(entry.turnEndTimer);
            entry.turnEndTimer = null;
        }

        entry.effectiveTurns = turns;
        entry.lastSyncAt = Date.now();
        entry.isEstimated = false;
        logDebug('synced ' + entry.nick + ' from ' + source, { turns });
        return true;
    }

    M.notifyOfferActiveTurn = function (nick) {
        if (!nick || typeof nick !== 'string') return;
        const cleanNick = nick.trim();
        if (!cleanNick || cleanNick === currentTurnNick) return;

        const prevNick = currentTurnNick;
        const prevEpoch = currentTurnEpoch;

        currentTurnNick = cleanNick;
        currentTurnEpoch++;

        if (!prevNick) return;
        const prevEntry = offerMap.get(prevNick);
        if (!prevEntry || prevEntry.effectiveTurns === null || prevEntry.effectiveTurns <= 0) return;

        const turnEndedAt = Date.now();
        if (prevEntry.turnEndTimer) {
            clearTimeout(prevEntry.turnEndTimer);
        }

        prevEntry.turnEndTimer = setTimeout(() => {
            prevEntry.turnEndTimer = null;

            // Захист від короткого мерехтіння .is-turn або якщо сервер уже оновив значення
            if (currentTurnNick === prevNick) return;
            if (prevEntry.lastDecrementedEpoch === prevEpoch) return;
            if (prevEntry.effectiveTurns === null || prevEntry.effectiveTurns <= 0 || prevEntry.lastSyncAt >= turnEndedAt) return;

            prevEntry.lastDecrementedEpoch = prevEpoch;
            prevEntry.effectiveTurns = Math.max(0, prevEntry.effectiveTurns - 1);
            prevEntry.isEstimated = true;

            logDebug(
                prevEntry.effectiveTurns === 0
                    ? 'reached 0 -> hiding badge for ' + prevNick
                    : 'DOM stayed frozen -> local decrement for ' + prevNick,
                {
                    newTurns: prevEntry.effectiveTurns,
                    domStillShows: prevEntry.lastRawDomTurns
                }
            );

            const liveBadge = findOfferBadgeForNick(prevNick);
            if (liveBadge) {
                applyDomPatch(liveBadge, prevEntry);
            }
        }, GRACE_AFTER_TURN_END_MS);
    };

    M.syncCreditOfferFromDOM = function () {
        const panel = document.getElementById('playersPanel');
        if (!panel) return;

        const cards = panel.querySelectorAll('.pc-card[data-nick]');
        const activeBadgesNicks = new Set();
        let turnNick = null;

        cards.forEach(card => {
            const nick = card.getAttribute('data-nick')?.trim();
            if (!nick) return;

            if (card.classList.contains('is-eliminated')) {
                deleteEntry(nick);
                return;
            }

            if (card.classList.contains('is-turn')) {
                turnNick = nick;
            }

            const badge = card.querySelector('.pc-credit-badge--offer');
            if (!badge) return;

            activeBadgesNicks.add(nick);
            const entry = offerMap.get(nick);

            const curText = normalizeSpaces(badge.textContent);
            const curTitle = normalizeSpaces(badge.getAttribute('title') || '');

            // Ігноруємо власну зміну (текст або приховування), щоб не створити цикл MutationObserver
            if (
                entry &&
                entry.effectiveTurns === 0 &&
                badge.dataset.monoOfferHidden === '1' &&
                curText === entry.lastWrittenText &&
                curTitle === entry.lastWrittenTitle
            ) {
                setBadgeHidden(badge, true);
                return;
            }

            if (
                entry &&
                badge.dataset.monoOfferPatched === '1' &&
                curText === entry.lastWrittenText &&
                curTitle === entry.lastWrittenTitle
            ) {
                return;
            }

            const parsed = parseOfferBadge(badge);
            if (!parsed) return;

            const target = entry || getOrCreateEntry(nick);
            const isSameFrozenRaw = target.lastRawDomTurns === parsed.turns;

            if (isSameFrozenRaw) {
                // Сайт повторно відрендерив те саме "заморожене" значення — тримаємо нашу поправку (або приховуємо)
                target.prefix = parsed.prefix;
                target.suffix = parsed.suffix;
                if (parsed.rawTitle) target.rawTitleTemplate = parsed.rawTitle;

                if (
                    target.effectiveTurns !== null &&
                    (target.effectiveTurns <= 0 || target.isEstimated || target.effectiveTurns !== parsed.turns)
                ) {
                    applyDomPatch(badge, target);
                }
                return;
            }

            // Гра сама оновила число: 0 -> ховаємо, > 0 -> показуємо без правок
            applyAuthoritativeOffer(target, parsed.turns, 'dom', parsed);
            if (target.effectiveTurns <= 0) {
                applyDomPatch(badge, target);
            } else {
                setBadgeHidden(badge, false);
                if (badge.dataset.monoOfferPatched) {
                    delete badge.dataset.monoOfferPatched;
                }
            }
        });

        if (turnNick) {
            M.notifyOfferActiveTurn(turnNick);
        }

        // Прибираємо запис, якщо бейдж реально зник із DOM
        offerMap.forEach((entry, nick) => {
            if (activeBadgesNicks.has(nick)) return;
            if (entry.missingTimer) return;

            entry.missingTimer = setTimeout(() => {
                entry.missingTimer = null;
                if (!findOfferBadgeForNick(nick)) {
                    logDebug('offer badge disappeared -> cleared ' + nick);
                    deleteEntry(nick);
                }
            }, BADGE_GONE_CLEAR_MS);
        });
    };

    M.recordCreditOfferPlayersFromWS = function (validPlayers) {
        if (!Array.isArray(validPlayers)) return;

        validPlayers.forEach(item => {
            const nick = typeof item?.nick === 'string' ? item.nick.trim() : '';
            if (!nick) return;

            if (M.state.debug && !loggedOfferKeys) {
                const interesting = Object.keys(item).filter(k => /credit|loan|cooldown|offer|unlock|next/i.test(k));
                if (interesting.length > 0) {
                    loggedOfferKeys = true;
                    logDebug('player offer-like keys', interesting.reduce((acc, k) => {
                        acc[k] = item[k];
                        return acc;
                    }, {}));
                }
            }

            for (const key of OFFER_TURNS_KEYS) {
                if (!(key in item)) continue;
                const val = parseNonNegativeInt(item[key]);
                if (val === null) continue;

                const entry = getOrCreateEntry(nick);
                if (applyAuthoritativeOffer(entry, val, 'ws', null)) {
                    const liveBadge = findOfferBadgeForNick(nick);
                    if (liveBadge) {
                        if (entry.effectiveTurns <= 0 || entry.lastRawDomTurns !== val) {
                            applyDomPatch(liveBadge, entry);
                        } else {
                            setBadgeHidden(liveBadge, false);
                            if (liveBadge.dataset.monoOfferPatched) {
                                delete liveBadge.dataset.monoOfferPatched;
                            }
                        }
                    }
                }
                break;
            }
        });
    };

    M.resetCreditOfferTracker = function () {
        offerMap.forEach(entry => cancelEntryTimers(entry));
        offerMap.clear();
        currentTurnNick = null;
        currentTurnEpoch = 0;
        loggedOfferKeys = false;
    };

    M.initCreditOfferTracker = function () {
        M.syncCreditOfferFromDOM();
    };
})();
;
/* === src/ws-handler.js === */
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
;
/* === src/turn-timer.js === */
(function () {
    'use strict';

    const M = window.MonoMod;
    const POS_STORAGE_KEY = 'mono_turn_timer_pos_v1';
    const EDGE_MARGIN = 8;

    // Локальні 60s після прибуття фішки, якщо сервер після roll лишає turn.paused: true
    // (ставити false, якщо потрібно тримати суто серверний стан)
    const ENABLE_LOCAL_DECISION_TIMER = true;
    const ROLL_LAND_DELAY_MS = 4200;       // за логами анімація ходу ~3.2–3.9 с
    const ROLL_CONFIRM_MS = 2500;          // страховка, якщо після кліку не прийшов WS roll
    const TRADE_FALLBACK_MS = 30500;
    const TURN_NULL_GRACE_MS = 500;
    const AUCTION_END_GRACE_MS = 800;

    const TRADE_END_RE = /^trade_(complet|reject|declin|cancel|expir|timeout|fail|clos)/i;
    const MATCH_END_RE = /^(game_over|game_end|match_end|match_over|game_finished|winner)$/i;

    let hudEl = null;
    let topRowEl = null;
    let nickEl = null;
    let meBadgeEl = null;
    let secEl = null;
    let statusEl = null;
    let barEl = null;
    let barFillEl = null;
    let creditRowEl = null;
    let creditLeftEl = null;
    let creditValEl = null;

    let tickInterval = null;
    let panelObserver = null;
    let observedPanel = null;
    let dragSession = null;
    let lastCreditKey = '';
    let lastStatusKey = '';
    let rollClickBound = false;

    const pauseReasons = new Set(); // 'roll' | 'server_pause' | 'auction' | 'trade'
    let rollConfirmTimer = null;
    let rollLandTimer = null;
    let tradeFallbackTimer = null;
    let turnNullGraceUntil = 0;
    let auctionEndGraceUntil = 0;
    let hasServerTimerState = false;
    let localDecisionActive = false;

    const tradeState = {
        recipient: '',
        deadlineMs: null
    };

    const timerState = {
        activeNick: null,
        isMe: false,
        color: M.FALLBACK_COLOR,
        lastDomSeconds: null,
        lastTurnSeq: null,
        deadlineMs: null,
        frozenMs: null,
        totalSeconds: 60,
        maxSeconds: 60,
        visible: false
    };

    function getRemainingMs(obj, serverNow) {
        if (!obj || typeof obj !== 'object') return null;
        if (typeof obj.remainingMs === 'number' && Number.isFinite(obj.remainingMs)) {
            return Math.max(0, obj.remainingMs);
        }
        if (
            typeof obj.deadlineMs === 'number' && Number.isFinite(obj.deadlineMs) &&
            typeof serverNow === 'number' && Number.isFinite(serverNow)
        ) {
            return Math.max(0, obj.deadlineMs - serverNow);
        }
        return null;
    }

    function clearRollConfirmTimer() {
        if (rollConfirmTimer) {
            clearTimeout(rollConfirmTimer);
            rollConfirmTimer = null;
        }
    }

    function clearRollLandTimer() {
        if (rollLandTimer) {
            clearTimeout(rollLandTimer);
            rollLandTimer = null;
        }
    }

    function clearTradeFallbackTimer() {
        if (tradeFallbackTimer) {
            clearTimeout(tradeFallbackTimer);
            tradeFallbackTimer = null;
        }
    }

    function findPlayerCard(nick) {
        if (!nick) return null;
        const panel = document.getElementById('playersPanel');
        if (!panel) return null;
        const cards = panel.querySelectorAll('.pc-card[data-nick]');
        for (const card of cards) {
            if ((card.getAttribute('data-nick') || '').trim() === nick) {
                return card;
            }
        }
        return null;
    }

    function resolvePlayerMeta(nick) {
        const card = findPlayerCard(nick);
        const isMe = card
            ? card.classList.contains('is-me')
            : Boolean(nick && M.state?.myNick && nick === M.state.myNick);
        const rawColor = card?.style.getPropertyValue('--pc-color') ||
                         card?.querySelector('.pc-token-dot')?.style.backgroundColor ||
                         M.state?.playerColors?.[nick] ||
                         M.FALLBACK_COLOR;
        const color = M.normalizeColor(rawColor) || M.FALLBACK_COLOR;
        return { isMe, color };
    }

    function applyPlayerMeta(nick) {
        if (!nick) return;
        const meta = resolvePlayerMeta(nick);
        timerState.isMe = meta.isMe;
        timerState.color = meta.color;
    }

    function captureFrozenMs() {
        if (timerState.deadlineMs !== null) {
            timerState.frozenMs = Math.max(0, timerState.deadlineMs - Date.now());
        } else if (timerState.frozenMs === null && timerState.lastDomSeconds !== null) {
            timerState.frozenMs = timerState.lastDomSeconds * 1000;
        }
        timerState.deadlineMs = null;
    }

    function scheduleRollLandTimer(expectedSeq) {
        if (!ENABLE_LOCAL_DECISION_TIMER) return;
        clearRollLandTimer();

        rollLandTimer = setTimeout(() => {
            rollLandTimer = null;
            if (expectedSeq !== null && timerState.lastTurnSeq !== expectedSeq) return;
            if (pauseReasons.has('auction') || pauseReasons.has('trade')) return;

            pauseReasons.delete('roll');
            pauseReasons.delete('server_pause');

            if (pauseReasons.size === 0 && timerState.visible) {
                localDecisionActive = true;
                const sec = timerState.totalSeconds || 60;
                timerState.maxSeconds = sec;
                timerState.frozenMs = null;
                timerState.deadlineMs = Date.now() + sec * 1000;
                renderHud();
            }
        }, ROLL_LAND_DELAY_MS);
    }

    function addPause(reason, opts) {
        const wasPaused = pauseReasons.size > 0;
        pauseReasons.add(reason);

        if (!wasPaused) {
            captureFrozenMs();
        }

        if (reason === 'roll') {
            clearRollConfirmTimer();
            if (opts?.optimistic) {
                rollConfirmTimer = setTimeout(() => {
                    rollConfirmTimer = null;
                    if (pauseReasons.has('roll')) {
                        removePause('roll');
                        syncTimerFromDOM();
                    }
                }, ROLL_CONFIRM_MS);
            }
        } else if (reason === 'trade') {
            // Не розморожуємо кидок посеред трейду
            clearRollLandTimer();
            clearTradeFallbackTimer();
            const ms = typeof opts?.tradeMs === 'number' && opts.tradeMs > 0
                ? opts.tradeMs + 500
                : TRADE_FALLBACK_MS;
            tradeFallbackTimer = setTimeout(() => {
                tradeFallbackTimer = null;
                if (pauseReasons.has('trade')) {
                    tradeState.recipient = '';
                    tradeState.deadlineMs = null;
                    removePause('trade');
                    syncTimerFromDOM();
                }
            }, ms);
        } else if (reason === 'auction') {
            clearRollConfirmTimer();
            clearRollLandTimer();
            auctionEndGraceUntil = 0;
        }
    }

    function removePause(reason) {
        if (reason === 'roll') {
            clearRollConfirmTimer();
        } else if (reason === 'trade') {
            clearTradeFallbackTimer();
        }

        if (!pauseReasons.delete(reason)) return;

        if (pauseReasons.size === 0 && !localDecisionActive) {
            const resumeMs = timerState.frozenMs !== null
                ? timerState.frozenMs
                : (timerState.lastDomSeconds !== null ? timerState.lastDomSeconds * 1000 : null);
            if (resumeMs !== null) {
                timerState.deadlineMs = Date.now() + resumeMs;
            }
            timerState.frozenMs = null;
        }
    }

    function clearAllPauses() {
        clearRollConfirmTimer();
        clearRollLandTimer();
        clearTradeFallbackTimer();
        pauseReasons.clear();
        tradeState.recipient = '';
        tradeState.deadlineMs = null;
        turnNullGraceUntil = 0;
        auctionEndGraceUntil = 0;
        localDecisionActive = false;
        timerState.frozenMs = null;
    }

    function loadSavedPos() {
        try {
            const raw = localStorage.getItem(POS_STORAGE_KEY);
            if (!raw) return null;
            const parsed = JSON.parse(raw);
            if (typeof parsed?.x === 'number' && typeof parsed?.y === 'number') {
                return { x: parsed.x, y: parsed.y };
            }
        } catch (e) {}
        return null;
    }

    function savePos(x, y) {
        try {
            localStorage.setItem(POS_STORAGE_KEY, JSON.stringify({ x: Math.round(x), y: Math.round(y) }));
        } catch (e) {}
    }

    function clearSavedPos() {
        try {
            localStorage.removeItem(POS_STORAGE_KEY);
        } catch (e) {}
    }

    function clampToViewport(x, y) {
        if (!hudEl) return { x, y };
        const rect = hudEl.getBoundingClientRect();
        const w = rect.width || hudEl.offsetWidth || 215;
        const h = rect.height || hudEl.offsetHeight || 60;
        const maxX = Math.max(EDGE_MARGIN, window.innerWidth - w - EDGE_MARGIN);
        const maxY = Math.max(EDGE_MARGIN, window.innerHeight - h - EDGE_MARGIN);
        return {
            x: Math.min(Math.max(EDGE_MARGIN, x), maxX),
            y: Math.min(Math.max(EDGE_MARGIN, y), maxY)
        };
    }

    function applyPos(x, y) {
        if (!hudEl) return;
        const clamped = clampToViewport(x, y);
        hudEl.classList.add('is-custom-pos');
        hudEl.style.setProperty('left', clamped.x + 'px', 'important');
        hudEl.style.setProperty('top', clamped.y + 'px', 'important');
        return clamped;
    }

    function resetPosToDefault() {
        clearSavedPos();
        if (!hudEl) return;
        hudEl.classList.remove('is-custom-pos');
        hudEl.style.removeProperty('left');
        hudEl.style.removeProperty('top');
    }

    function bindDragEvents() {
        if (!hudEl || hudEl.dataset.dragBound === '1') return;
        hudEl.dataset.dragBound = '1';

        hudEl.addEventListener('pointerdown', (e) => {
            if (e.button !== 0) return;
            if (e.altKey) {
                resetPosToDefault();
                return;
            }

            const rect = hudEl.getBoundingClientRect();
            dragSession = {
                pointerId: e.pointerId,
                startX: e.clientX,
                startY: e.clientY,
                offsetX: e.clientX - rect.left,
                offsetY: e.clientY - rect.top,
                moved: false
            };

            hudEl.setPointerCapture(e.pointerId);
            hudEl.classList.add('is-custom-pos', 'is-dragging');
            hudEl.style.setProperty('left', rect.left + 'px', 'important');
            hudEl.style.setProperty('top', rect.top + 'px', 'important');
        });

        hudEl.addEventListener('pointermove', (e) => {
            if (!dragSession || e.pointerId !== dragSession.pointerId) return;
            if (Math.hypot(e.clientX - dragSession.startX, e.clientY - dragSession.startY) > 3) {
                dragSession.moved = true;
            }
            applyPos(e.clientX - dragSession.offsetX, e.clientY - dragSession.offsetY);
        });

        const finishDrag = (e) => {
            if (!dragSession || e.pointerId !== dragSession.pointerId) return;
            if (hudEl.hasPointerCapture(e.pointerId)) {
                hudEl.releasePointerCapture(e.pointerId);
            }
            hudEl.classList.remove('is-dragging');

            if (dragSession.moved) {
                const rect = hudEl.getBoundingClientRect();
                const clamped = applyPos(rect.left, rect.top);
                savePos(clamped.x, clamped.y);
            }
            dragSession = null;
        };

        hudEl.addEventListener('pointerup', finishDrag);
        hudEl.addEventListener('pointercancel', finishDrag);

        hudEl.addEventListener('dblclick', () => {
            resetPosToDefault();
        });
    }

    function bindRollClick() {
        if (rollClickBound) return;
        rollClickBound = true;

        // Capture-фаза: встигаємо до того, як rollDice() зробить кнопку disabled
        document.addEventListener('click', (e) => {
            const btn = e.target?.closest?.('#rollBtn');
            if (!btn || btn.disabled) return;
            if (!timerState.visible || !timerState.activeNick) return;
            localDecisionActive = false;
            addPause('roll', { optimistic: true });
            renderHud();
        }, true);
    }

    function ensureHud() {
        if (hudEl && document.body?.contains(hudEl)) return true;
        if (!document.body) return false;

        hudEl = document.createElement('div');
        hudEl.id = 'monoTurnTimer';
        hudEl.className = 'is-hidden';
        hudEl.title = 'Перетягни для зміни позиції · Подвійний клік — скинути';

        hudEl.innerHTML = `
            <div class="mono-tt-top">
                <div class="mono-tt-who">
                    <span class="mono-tt-dot"></span>
                    <span class="mono-tt-nick"></span>
                    <span class="mono-tt-me" hidden>ТВІЙ ХІД</span>
                </div>
                <span class="mono-tt-sec">0</span>
            </div>
            <div class="mono-tt-status" hidden></div>
            <div class="mono-tt-bar">
                <div class="mono-tt-bar-fill"></div>
            </div>
            <div class="mono-tt-credit" hidden>
                <span class="mono-tt-credit-left"></span>
                <span class="mono-tt-credit-val"></span>
            </div>
        `;

        topRowEl = hudEl.querySelector('.mono-tt-top');
        nickEl = hudEl.querySelector('.mono-tt-nick');
        meBadgeEl = hudEl.querySelector('.mono-tt-me');
        secEl = hudEl.querySelector('.mono-tt-sec');
        statusEl = hudEl.querySelector('.mono-tt-status');
        barEl = hudEl.querySelector('.mono-tt-bar');
        barFillEl = hudEl.querySelector('.mono-tt-bar-fill');
        creditRowEl = hudEl.querySelector('.mono-tt-credit');
        creditLeftEl = hudEl.querySelector('.mono-tt-credit-left');
        creditValEl = hudEl.querySelector('.mono-tt-credit-val');

        document.body.appendChild(hudEl);
        bindDragEvents();

        const saved = loadSavedPos();
        if (saved) {
            applyPos(saved.x, saved.y);
        }
        return true;
    }

    function parseTimerText(text) {
        if (!text || typeof text !== 'string') return null;
        const clean = text.trim();
        if (!clean) return null;

        const mmss = clean.match(/^(\d{1,2}):(\d{2})$/);
        if (mmss) return Number(mmss[1]) * 60 + Number(mmss[2]);

        const sec = clean.match(/(\d{1,3})/);
        return sec ? Number(sec[1]) : null;
    }

    function readActiveTimerFromDOM() {
        const panel = document.getElementById('playersPanel');
        if (!panel) return null;

        let timerEl = panel.querySelector('.pc-card.is-turn .pc-turn-timer:not([hidden])');
        if (!timerEl && !pauseReasons.has('trade') && !pauseReasons.has('auction')) {
            timerEl = panel.querySelector('.pc-turn-timer:not([hidden])');
        }
        if (!timerEl) return null;

        const seconds = parseTimerText(timerEl.textContent);
        if (seconds === null) return null;

        const card = timerEl.closest('.pc-card');
        const nick = (timerEl.getAttribute('data-nick') || card?.getAttribute('data-nick') || '').trim();
        const meta = resolvePlayerMeta(nick);

        return { nick, isMe: meta.isMe, color: meta.color, seconds };
    }

    function readTradeResponderFromDOM() {
        const panel = document.getElementById('playersPanel');
        if (!panel) return null;
        const el = panel.querySelector('.pc-card:not(.is-turn) .pc-turn-timer:not([hidden])');
        if (!el) return null;
        const seconds = parseTimerText(el.textContent);
        if (seconds === null) return null;
        const nick = (el.getAttribute('data-nick') || el.closest('.pc-card')?.getAttribute('data-nick') || '').trim();
        return { nick, seconds };
    }

    function getPauseStatusText() {
        if (pauseReasons.has('auction')) {
            return '⏸ ПАУЗА · АУКЦІОН';
        }
        if (pauseReasons.has('trade')) {
            if (tradeState.deadlineMs !== null) {
                const sec = Math.max(0, Math.ceil((tradeState.deadlineMs - Date.now()) / 1000));
                return `⏸ ТРЕЙД · ${tradeState.recipient || 'Відповідь'} · ${sec}s`;
            }
            const resp = readTradeResponderFromDOM();
            if (resp) {
                return `⏸ ТРЕЙД · ${resp.nick || 'Відповідь'} · ${resp.seconds}s`;
            }
            return '⏸ ПАУЗА · ТРЕЙД';
        }
        return '';
    }

    function applyCreditSection(snapshot) {
        if (!creditRowEl) return false;
        const credit = snapshot || M.getCreditSnapshot?.() || { visible: false };

        if (!credit.visible) {
            if (lastCreditKey !== 'hidden') {
                lastCreditKey = 'hidden';
                creditRowEl.hidden = true;
                creditRowEl.classList.remove('is-credit-warn', 'is-credit-danger');
                hudEl?.style.removeProperty('--credit-accent');
            }
            return false;
        }

        const key = credit.label + '|' + credit.valText + '|' + credit.level + '|' + credit.tooltip;
        if (key !== lastCreditKey) {
            lastCreditKey = key;
            creditRowEl.hidden = false;
            creditRowEl.title = credit.tooltip;
            creditRowEl.classList.toggle('is-credit-warn', credit.level === 'warn');
            creditRowEl.classList.toggle('is-credit-danger', credit.level === 'danger');

            creditLeftEl.textContent = '🏦 ' + credit.label;
            creditValEl.textContent = credit.valText;

            const accent = credit.level === 'danger' ? '#ef4444' :
                           credit.level === 'warn' ? '#f59e0b' : '#38bdf8';
            hudEl?.style.setProperty('--credit-accent', accent);
        }
        return true;
    }

    function renderHud(creditSnapshot) {
        if (!ensureHud()) return;

        const isPaused = pauseReasons.size > 0;
        const showPausedBadge = pauseReasons.has('auction') || pauseReasons.has('trade');
        const rawRemainingMs = isPaused
            ? timerState.frozenMs
            : (timerState.deadlineMs !== null ? timerState.deadlineMs - Date.now() : null);

        const hasTimer = timerState.visible && rawRemainingMs !== null;
        const hasCredit = applyCreditSection(creditSnapshot);

        if (!hasTimer && !hasCredit) {
            hudEl.classList.add('is-hidden');
            hudEl.classList.remove('is-credit-only', 'is-warn', 'is-danger', 'is-paused');
            return;
        }

        hudEl.classList.remove('is-hidden');
        hudEl.classList.toggle('is-credit-only', !hasTimer && hasCredit);

        topRowEl.hidden = !hasTimer;
        barEl.hidden = !hasTimer;

        if (!hasTimer) {
            if (statusEl) {
                statusEl.hidden = true;
                lastStatusKey = '';
            }
            hudEl.classList.remove('is-warn', 'is-danger', 'is-paused');
            return;
        }

        const remainingMs = Math.max(0, rawRemainingMs);
        const remainingSec = Math.ceil(remainingMs / 1000);
        const pct = timerState.maxSeconds > 0
            ? Math.max(0, Math.min(100, (remainingMs / (timerState.maxSeconds * 1000)) * 100))
            : 0;

        hudEl.style.setProperty('--timer-color', timerState.color);
        hudEl.classList.toggle('is-paused', showPausedBadge);
        hudEl.classList.toggle('is-warn', !showPausedBadge && remainingSec <= 15 && remainingSec > 7);
        hudEl.classList.toggle('is-danger', !showPausedBadge && remainingSec <= 7);

        nickEl.textContent = timerState.activeNick || 'Хід';
        meBadgeEl.hidden = !timerState.isMe;
        secEl.textContent = remainingSec + 's';
        barFillEl.style.width = pct.toFixed(1) + '%';

        if (statusEl) {
            const statusText = showPausedBadge ? getPauseStatusText() : '';
            if (statusText !== lastStatusKey) {
                lastStatusKey = statusText;
                statusEl.hidden = !statusText;
                statusEl.textContent = statusText;
            }
        }
    }

    function applyServerTimerState(data) {
        const now = Date.now();
        const serverNow = data.serverNow;

        const hasTradeObj = Boolean(data.trade && typeof data.trade === 'object');
        if ('trade' in data) {
            if (hasTradeObj) {
                const tradeMs = getRemainingMs(data.trade, serverNow);
                if (Array.isArray(data.trade.recipients) && data.trade.recipients.length > 0) {
                    tradeState.recipient = data.trade.recipients.join(', ');
                }
                tradeState.deadlineMs = tradeMs !== null ? now + tradeMs : null;
                addPause('trade', { tradeMs });
            } else {
                tradeState.recipient = '';
                tradeState.deadlineMs = null;
                removePause('trade');
            }
        }

        if (!('turn' in data)) {
            renderHud();
            return;
        }

        if (data.turn === null) {
            turnNullGraceUntil = now + TURN_NULL_GRACE_MS;
            renderHud();
            return;
        }

        if (typeof data.turn !== 'object') {
            renderHud();
            return;
        }

        hasServerTimerState = true;
        turnNullGraceUntil = 0;
        auctionEndGraceUntil = 0;

        const turn = data.turn;
        const nick = typeof turn.nick === 'string' ? turn.nick.trim() : '';
        const seq = typeof turn.turnSeq === 'number' ? turn.turnSeq : null;
        const isNewSeq = seq !== null && seq !== timerState.lastTurnSeq;
        const isDiffNick = Boolean(nick && nick !== timerState.activeNick);

        if (isNewSeq || isDiffNick) {
            clearRollConfirmTimer();
            clearRollLandTimer();
            pauseReasons.delete('roll');
            pauseReasons.delete('server_pause');
            pauseReasons.delete('auction');
            localDecisionActive = false;
            if (nick) timerState.activeNick = nick;
            if (seq !== null) timerState.lastTurnSeq = seq;
            timerState.lastDomSeconds = null;
        } else if (nick && !timerState.activeNick) {
            timerState.activeNick = nick;
        }

        if (typeof turn.totalMs === 'number' && turn.totalMs > 0) {
            const totalSec = Math.round(turn.totalMs / 1000);
            timerState.totalSeconds = totalSec;
            timerState.maxSeconds = Math.max(15, totalSec);
        }

        const remMs = getRemainingMs(turn, serverNow);
        if (remMs !== null) {
            timerState.lastDomSeconds = Math.ceil(remMs / 1000);
        }

        applyPlayerMeta(timerState.activeNick);
        timerState.visible = true;

        if (turn.paused === true) {
            localDecisionActive = false;
            if (remMs !== null) {
                timerState.frozenMs = remMs;
                timerState.deadlineMs = null;
            } else {
                captureFrozenMs();
            }

            if (hasTradeObj) {
                // Пауза через трейд вже активна
            } else if (!pauseReasons.has('roll') && !pauseReasons.has('auction')) {
                pauseReasons.add('server_pause');
            }
        } else {
            // Сервер дав активний відлік — оновлюємо до точного серверного часу
            clearRollConfirmTimer();
            clearRollLandTimer();
            pauseReasons.delete('roll');
            pauseReasons.delete('server_pause');
            pauseReasons.delete('auction');
            localDecisionActive = false;

            if (!hasTradeObj && !pauseReasons.has('trade')) {
                timerState.frozenMs = null;
                if (remMs !== null) {
                    timerState.deadlineMs = now + remMs;
                    if (remMs / 1000 > timerState.maxSeconds) {
                        timerState.maxSeconds = Math.ceil(remMs / 1000);
                    }
                }
            } else if (remMs !== null) {
                timerState.frozenMs = remMs;
                timerState.deadlineMs = null;
            }
        }

        renderHud();
    }

    function syncTimerFromDOM() {
        const panel = document.getElementById('playersPanel');
        if (panel && panel !== observedPanel) {
            if (panelObserver) panelObserver.disconnect();
            observedPanel = panel;
            panelObserver = new MutationObserver(syncTimerFromDOM);
            panelObserver.observe(panel, {
                childList: true,
                subtree: true,
                characterData: true,
                attributes: true,
                attributeFilter: ['hidden', 'class', 'style', 'title']
            });
        }

        M.syncEliminatedFromDOM?.();
        M.syncCreditFromDOM?.();
        M.syncCreditOfferFromDOM?.();

        if (!panel) {
            clearAllPauses();
            hasServerTimerState = false;
            timerState.visible = false;
            timerState.deadlineMs = null;
            timerState.lastDomSeconds = null;
            renderHud();
            return;
        }

        // Якщо партія вже шле точні WS timer_state, DOM не повинен перебивати таймер
        if (hasServerTimerState) {
            if (timerState.activeNick) {
                applyPlayerMeta(timerState.activeNick);
            }
            renderHud();
            return;
        }

        const now = Date.now();
        const info = readActiveTimerFromDOM();

        if (!info) {
            if (
                pauseReasons.has('auction') ||
                now < turnNullGraceUntil ||
                now < auctionEndGraceUntil
            ) {
                renderHud();
                return;
            }

            clearAllPauses();
            timerState.visible = false;
            timerState.deadlineMs = null;
            timerState.lastDomSeconds = null;
            renderHud();
            return;
        }

        turnNullGraceUntil = 0;
        auctionEndGraceUntil = 0;

        if (info.nick !== timerState.activeNick) {
            clearAllPauses();
            timerState.activeNick = info.nick;
            timerState.lastDomSeconds = info.seconds;
            timerState.totalSeconds = Math.max(15, info.seconds);
            timerState.maxSeconds = timerState.totalSeconds;
            timerState.deadlineMs = now + info.seconds * 1000;
        } else if (info.seconds !== timerState.lastDomSeconds) {
            timerState.lastDomSeconds = info.seconds;
            if (info.seconds > timerState.maxSeconds) {
                timerState.maxSeconds = info.seconds;
            }
            if (pauseReasons.size > 0) {
                timerState.frozenMs = info.seconds * 1000;
            } else if (!localDecisionActive) {
                timerState.deadlineMs = now + info.seconds * 1000;
            }
        }

        timerState.isMe = info.isMe;
        timerState.color = info.color;
        timerState.visible = true;
        renderHud();
    }

    M.recordTimerFromWS = function (data, eventTypes) {
        if (!data || !Array.isArray(eventTypes) || eventTypes.length === 0) return;

        if (eventTypes.some(t => MATCH_END_RE.test(t))) {
            M.resetTurnTimer();
            return;
        }

        if (eventTypes.includes('timer_state')) {
            applyServerTimerState(data);
        }

        if (eventTypes.includes('roll')) {
            const rollNick = typeof data.nick === 'string' ? data.nick.trim() : '';
            if (!rollNick || !timerState.activeNick || rollNick === timerState.activeNick) {
                localDecisionActive = false;
                pauseReasons.delete('server_pause');
                addPause('roll', { optimistic: false });
                scheduleRollLandTimer(timerState.lastTurnSeq);
                renderHud();
            }
            return;
        }

        if ((eventTypes.includes('rent_paid') && data.paid === true) || eventTypes.includes('jail_move')) {
            clearRollLandTimer();
            return;
        }

        if (eventTypes.includes('auction_start')) {
            if (typeof data.nick === 'string' && data.nick.trim() && !timerState.activeNick) {
                timerState.activeNick = data.nick.trim();
                applyPlayerMeta(timerState.activeNick);
            }
            localDecisionActive = false;
            addPause('auction');
            renderHud();
            return;
        }

        if (eventTypes.includes('auction_end')) {
            auctionEndGraceUntil = Date.now() + AUCTION_END_GRACE_MS;
            removePause('auction');
            renderHud();
            return;
        }

        if (eventTypes.includes('trade_sent')) {
            if (typeof data.toNick === 'string' && data.toNick.trim()) {
                tradeState.recipient = data.toNick.trim();
            }
            if (tradeState.deadlineMs === null) {
                tradeState.deadlineMs = Date.now() + 30000;
            }
            addPause('trade');
            renderHud();
            return;
        }

        if (eventTypes.some(t => TRADE_END_RE.test(t))) {
            tradeState.recipient = '';
            tradeState.deadlineMs = null;
            removePause('trade');
            renderHud();
            return;
        }

        if (eventTypes.includes('turn')) {
            const nextNick = (typeof data.activeNick === 'string' && data.activeNick.trim()) ||
                             (typeof data.nick === 'string' && data.nick.trim()) || '';
            const nextSeq = typeof data.turnSeq === 'number' ? data.turnSeq : null;
            const isNewSeq = nextSeq !== null && nextSeq !== timerState.lastTurnSeq;
            const isDiffNick = Boolean(nextNick && nextNick !== timerState.activeNick);

            if (isNewSeq || isDiffNick) {
                clearAllPauses();
                if (nextNick) timerState.activeNick = nextNick;
                if (nextSeq !== null) timerState.lastTurnSeq = nextSeq;
                applyPlayerMeta(timerState.activeNick);
                if (!hasServerTimerState) {
                    timerState.lastDomSeconds = null;
                    timerState.deadlineMs = null;
                    syncTimerFromDOM();
                } else {
                    renderHud();
                }
            } else if (data.phase === 'await_roll') {
                clearRollLandTimer();
                removePause('roll');
                removePause('server_pause');
                removePause('auction');
                renderHud();
            }
        }
    };

    M.renderCreditWidget = function (snapshot) {
        renderHud(snapshot);
    };

    M.resetTurnTimer = function () {
        clearAllPauses();
        hasServerTimerState = false;
        timerState.activeNick = null;
        timerState.lastDomSeconds = null;
        timerState.lastTurnSeq = null;
        timerState.deadlineMs = null;
        timerState.totalSeconds = 60;
        timerState.maxSeconds = 60;
        timerState.visible = false;
        lastCreditKey = '';
        lastStatusKey = '';
        renderHud({ visible: false });
    };

    M.initTurnTimer = function () {
        ensureHud();
        bindRollClick();
        syncTimerFromDOM();

        window.addEventListener('resize', () => {
            if (hudEl?.classList.contains('is-custom-pos')) {
                const rect = hudEl.getBoundingClientRect();
                const clamped = applyPos(rect.left, rect.top);
                savePos(clamped.x, clamped.y);
            }
        });

        if (!tickInterval) {
            tickInterval = setInterval(() => {
                if (!observedPanel || !document.body?.contains(observedPanel)) {
                    syncTimerFromDOM();
                } else {
                    renderHud();
                }
            }, 200);
        }
    };
})();
;
/* === src/my-arrow.js === */
(function () {
    'use strict';

    const M = window.MonoMod;
    const SAFE_COLOR_RE = /^(#[0-9a-f]{3,8}|rgba?\([\d\s.,%]+\))$/i;

    const originalSvgs = new WeakMap(); // arrowEl -> cloned original <svg>
    let gradSeq = 0;
    let bodyObserver = null;
    let syncRafId = null;

    function logDebug(label, payload) {
        if (M.state.debug) {
            console.log('[MonoMod MyArrow] ' + label, payload);
        }
    }

    function normColor(raw) {
        if (!raw || typeof raw !== 'string') return '';
        const trimmed = raw.trim();
        if (!trimmed) return '';
        if (typeof M.normalizeColor === 'function') {
            const normalized = M.normalizeColor(trimmed);
            if (normalized) return String(normalized).trim().toLowerCase();
        }
        return trimmed.toLowerCase();
    }

    function sanitizeColor(raw) {
        const cleaned = String(raw || '').trim();
        if (SAFE_COLOR_RE.test(cleaned)) return cleaned;
        return SAFE_COLOR_RE.test(M.FALLBACK_COLOR) ? M.FALLBACK_COLOR : '#f97316';
    }

    function getMyInfo() {
        const panel = document.getElementById('playersPanel');
        const myCard = panel?.querySelector('.pc-card.is-me[data-nick]');
        if (!myCard) return null;

        const nick = myCard.getAttribute('data-nick')?.trim() || '';
        const rawColor =
            myCard.style.getPropertyValue('--pc-color') ||
            myCard.querySelector('.pc-token-dot')?.style.backgroundColor ||
            (nick && M.state.playerColors?.[nick]) ||
            '';

        const colorNorm = normColor(rawColor);
        const cssColor = sanitizeColor(rawColor || M.FALLBACK_COLOR);

        return { nick, colorNorm, cssColor };
    }

    function isArrowMine(arrow, myInfo, hasNickAttrs) {
        if (!myInfo) return false;

        if (hasNickAttrs) {
            return (arrow.dataset.nick || '').trim() === myInfo.nick;
        }

        if (!myInfo.colorNorm) return false;
        const rawArrowColor =
            arrow.style.getPropertyValue('--p-color') ||
            getComputedStyle(arrow).getPropertyValue('--p-color');

        return normColor(rawArrowColor) === myInfo.colorNorm;
    }

    function buildMeArrowSvg(isActive, cssColor, baseClassName) {
        const classSet = new Set(String(baseClassName || 'my-arrow-svg').split(/\s+/).filter(Boolean));
        classSet.add('my-arrow-svg');
        classSet.add('is-me');
        if (isActive) {
            classSet.add('is-active');
        } else {
            classSet.delete('is-active');
        }

        const gradId = 'mono-me-grad-' + (++gradSeq);
        const dur = isActive ? '1.15s' : '2.6s';
        const safeColor = sanitizeColor(cssColor);

        const stops = isActive
            ? `
                <stop offset="0%" stop-color="#ffffff"></stop>
                <stop offset="28%" stop-color="#fef08a"></stop>
                <stop offset="56%" stop-color="${safeColor}"></stop>
                <stop offset="82%" stop-color="#22d3ee"></stop>
                <stop offset="100%" stop-color="#ffffff"></stop>
            `
            : `
                <stop offset="0%" stop-color="#fef9c3"></stop>
                <stop offset="38%" stop-color="${safeColor}"></stop>
                <stop offset="76%" stop-color="#38bdf8"></stop>
                <stop offset="100%" stop-color="#fef9c3"></stop>
            `;

        const secondChevron = isActive
            ? '<path class="my-me-chevron-2" d="M11 30.8 L16 28 L21 30.8" fill="none" stroke="#fef08a" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"></path>'
            : '';

        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svg.setAttribute('class', Array.from(classSet).join(' '));
        svg.setAttribute('viewBox', '0 0 32 32');
        svg.setAttribute('aria-hidden', 'true');
        svg.dataset.monoMeSvg = '1';
        svg.dataset.monoMeActive = isActive ? '1' : '0';
        svg.dataset.monoMeColor = safeColor;

        svg.innerHTML = `
            <defs>
                <linearGradient id="${gradId}" x1="0%" y1="100%" x2="0%" y2="200%" spreadMethod="reflect">
                    ${stops}
                    <animate attributeName="y1" values="100%;-100%" dur="${dur}" repeatCount="indefinite"></animate>
                    <animate attributeName="y2" values="200%;0%" dur="${dur}" repeatCount="indefinite"></animate>
                </linearGradient>
            </defs>
            ${secondChevron}
            <path class="my-arrow-chevron" d="M9 27 L16 23.6 L23 27" fill="none" stroke="${isActive ? '#22d3ee' : '#fef08a'}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"></path>
            <path d="M16 1.5 L21.8 10.8 L29 20 L20.5 17.5 L16 21.8 L11.5 17.5 L3 20 L10.2 10.8 Z" fill="url(#${gradId})" stroke="#0f172a" stroke-width="3.2" stroke-linejoin="round"></path>
            <path d="M16 1.5 L21.8 10.8 L29 20 L20.5 17.5 L16 21.8 L11.5 17.5 L3 20 L10.2 10.8 Z" fill="url(#${gradId})" stroke="${isActive ? '#fef08a' : '#e0f2fe'}" stroke-width="1.2" stroke-linejoin="round"></path>
            <path d="M16 2.8 L16 20.6 L12 16.6 L5.2 18.8 L11 11.1 Z" fill="rgba(255, 255, 255, 0.25)"></path>
            <path d="M16 8 L18.8 12.6 L16 17 L13.2 12.6 Z" fill="#fef9c3" fill-opacity="${isActive ? '0.95' : '0.82'}" stroke="#0f172a" stroke-width="0.9"></path>
            <circle cx="16" cy="1.8" r="${isActive ? '1.8' : '1.3'}" fill="#ffffff"></circle>
        `;

        return svg;
    }

    function applyMeArrow(arrow, cssColor) {
        const glyph = arrow.querySelector('.my-arrow-glyph');
        const currentSvg = glyph?.querySelector('.my-arrow-svg');
        if (!currentSvg) return;

        const isActive =
            arrow.classList.contains('is-active') ||
            currentSvg.classList.contains('is-active');
        const safeColor = sanitizeColor(cssColor);

        if (!originalSvgs.has(arrow) && currentSvg.dataset.monoMeSvg !== '1') {
            originalSvgs.set(arrow, currentSvg.cloneNode(true));
        }

        arrow.classList.add('is-me');

        if (
            currentSvg.dataset.monoMeSvg === '1' &&
            currentSvg.dataset.monoMeActive === (isActive ? '1' : '0') &&
            currentSvg.dataset.monoMeColor === safeColor
        ) {
            return;
        }

        const baseClass = originalSvgs.get(arrow)?.getAttribute('class') || currentSvg.getAttribute('class');
        const customSvg = buildMeArrowSvg(isActive, safeColor, baseClass);
        currentSvg.replaceWith(customSvg);

        logDebug('applied custom pointer', { isActive, color: safeColor });
    }

    function restoreArrow(arrow) {
        arrow.classList.remove('is-me');
        const currentSvg = arrow.querySelector('.my-arrow-svg[data-mono-me-svg="1"]');
        const saved = originalSvgs.get(arrow);
        if (currentSvg && saved) {
            currentSvg.replaceWith(saved.cloneNode(true));
            logDebug('restored default pointer');
        }
    }

    M.syncMyArrow = function () {
        if (M.settings && M.settings.myArrow === false) {
            M.resetMyArrow();
            return;
        }

        const arrows = Array.from(document.querySelectorAll('.my-neon-arrow'));
        if (arrows.length === 0) return;

        const myInfo = getMyInfo();
        const hasNickAttrs = arrows.some(a => Boolean(a.dataset.nick?.trim()));

        arrows.forEach(arrow => {
            if (isArrowMine(arrow, myInfo, hasNickAttrs)) {
                applyMeArrow(arrow, myInfo.cssColor);
            } else if (arrow.classList.contains('is-me') || arrow.querySelector('.my-arrow-svg[data-mono-me-svg="1"]')) {
                restoreArrow(arrow);
            }
        });
    };

    function scheduleSync() {
        if (syncRafId !== null) return;
        syncRafId = requestAnimationFrame(() => {
            syncRafId = null;
            M.syncMyArrow();
        });
    }

    function isRelevantMutation(m) {
        const t = m.target;
        if (!t || t.nodeType !== 1) return false;
        if (t.id === 'monoTurnTimer' || t.closest?.('#monoTurnTimer')) return false;
        if (t.dataset?.monoMeSvg === '1') return false;

        if (m.type === 'attributes') {
            return (
                t.classList?.contains('my-neon-arrow') ||
                t.classList?.contains('my-arrow-svg') ||
                t.classList?.contains('pc-card') ||
                t.id === 'playersPanel'
            );
        }

        if (m.type === 'childList') {
            for (const node of m.addedNodes) {
                if (node.nodeType !== 1 || node.dataset?.monoMeSvg === '1') continue;
                if (
                    node.classList?.contains('my-neon-arrow') ||
                    node.classList?.contains('my-neon-arrow-wrap') ||
                    node.classList?.contains('pc-card') ||
                    node.id === 'playersPanel' ||
                    node.querySelector?.('.my-neon-arrow, #playersPanel')
                ) {
                    return true;
                }
            }
            for (const node of m.removedNodes) {
                if (node.nodeType === 1 && node.dataset?.monoMeSvg !== '1' && node.classList?.contains('my-neon-arrow')) {
                    return true;
                }
            }
        }
        return false;
    }

    M.resetMyArrow = function () {
        document.querySelectorAll('.my-neon-arrow.is-me').forEach(restoreArrow);
    };

    M.initMyArrow = function () {
        M.syncMyArrow();

        if (!bodyObserver && document.body) {
            bodyObserver = new MutationObserver(mutations => {
                if (mutations.some(isRelevantMutation)) {
                    scheduleSync();
                }
            });
            bodyObserver.observe(document.body, {
                childList: true,
                subtree: true,
                attributes: true,
                attributeFilter: ['class', 'style']
            });
        }
    };
})();
;
/* === src/mortgage-alert.js === */
(function () {
    'use strict';

    const M = window.MonoMod;

    // ===== НАЛАШТУВАННЯ (міняй значення прямо тут) =====
    const CONFIG = {
        warnTurns: 3,          // Зі скількох ходів попереджати (1, 2, 3...)
        criticalTurns: 2,      // Зі скількох ходів вважати критичним (червоний + подвійний звук)
        onlyMyCells: true,     // true = тільки твої закладені філії, false = усі на полі
        soundEnabled: true,    // Звуковий сигнал при переході через поріг
        highlightCells: true   // Пульсуюча внутрішня рамка на самій клітинці
    };

    const CLASS_WARN = 'mono-mortgage-warn';
    const CLASS_CRITICAL = 'mono-mortgage-critical';
    const CLASS_PING = 'mono-mortgage-ping';

    let alertEl = null;
    let titleEl = null;
    let listEl = null;
    let audioCtx = null;
    let audioUnlockBound = false;


    let observer = null;
    let rafId = null;
    let pollInterval = null;
    let testTimeout = null;

    // cellId -> останнє значення turns, для якого вже подали сигнал / закрили плашку
    const notifiedTurns = new Map();
    const dismissedTurns = new Map();
    let lastRenderKey = '';

    function logDebug(label, payload) {
        if (M.state.debug) {
            console.log('[MonoMod MortgageAlert] ' + label, payload);
        }
    }

    function formatTurnsUa(n) {
        const mod100 = n % 100;
        const mod10 = n % 10;
        if (mod100 < 11 || mod100 > 14) {
            if (mod10 === 1) return n + ' хід';
            if (mod10 >= 2 && mod10 <= 4) return n + ' ходи';
        }
        return n + ' ходів';
    }

    // Приводить #f97316, #fff та rgb(249, 115, 22) до єдиного "#rrggbb"
    function canonicalColor(raw) {
        if (!raw || typeof raw !== 'string') return '';
        let s = raw.trim().toLowerCase();
        if (!s) return '';

        const rgb = s.match(/^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})/);
        if (rgb) {
            const toHex = (n) => Math.min(255, Number(n)).toString(16).padStart(2, '0');
            return '#' + toHex(rgb[1]) + toHex(rgb[2]) + toHex(rgb[3]);
        }

        const shortHex = s.match(/^#([0-9a-f]{3})$/);
        if (shortHex) {
            const [r, g, b] = shortHex[1].split('');
            return '#' + r + r + g + g + b + b;
        }

        const fullHex = s.match(/^#[0-9a-f]{6}/);
        if (fullHex) return fullHex[0];

        if (typeof M.normalizeColor === 'function') {
            const n = String(M.normalizeColor(s) || '').trim().toLowerCase();
            if (n && n !== s) return canonicalColor(n);
        }
        return s;
    }

    function getMyIdentity() {
        const panel = document.getElementById('playersPanel');
        const myCard = panel?.querySelector('.pc-card.is-me[data-nick]');
        if (!myCard) return null;

        const nick = myCard.getAttribute('data-nick')?.trim() || '';
        const rawColor =
            myCard.style.getPropertyValue('--pc-color') ||
            myCard.querySelector('.pc-token-dot')?.style.backgroundColor ||
            (nick && M.state.playerColors?.[nick]) ||
            '';

        return {
            nick,
            color: canonicalColor(rawColor)
        };
    }

    function isMyCell(cell, myInfo) {
        if (!CONFIG.onlyMyCells) return true;
        if (!myInfo) return false;

        const ownerAttr = (cell.getAttribute('data-owner') || cell.getAttribute('data-owner-nick') || '').trim();
        if (ownerAttr && myInfo.nick) {
            return ownerAttr === myInfo.nick;
        }

        if (!myInfo.color) return false;
        const rawOwnerColor =
            cell.style.getPropertyValue('--owner-color') ||
            getComputedStyle(cell).getPropertyValue('--owner-color') ||
            cell.style.outlineColor;

        return canonicalColor(rawOwnerColor) === myInfo.color;
    }

    function readMortgageTurns(cell) {
        const raw =
            cell.getAttribute('data-mortgage-turns') ??
            cell.querySelector('.owner-mark[data-mortgage-turns]')?.getAttribute('data-mortgage-turns');

        if (raw !== null && raw !== undefined && /^\d{1,3}$/.test(raw.trim())) {
            return Number(raw.trim());
        }

        const labelText = cell.querySelector('.owner-mark-label[data-label-type="mortgage"]')?.textContent || '';
        const match = labelText.match(/(\d{1,3})/);
        return match ? Number(match[1]) : null;
    }

    function formatSlug(slug) {
        return slug
            .replace(/[-_]+/g, ' ')
            .replace(/\s+/g, ' ')
            .trim()
            .replace(/\b\w/g, (ch) => ch.toUpperCase());
    }

    function getCellDisplayName(cell, cellId) {
        const explicitName =
            cell.querySelector('.cell-name, .company-name')?.textContent?.trim() ||
            cell.getAttribute('data-name')?.trim();
        if (explicitName) return explicitName;

        for (const cls of cell.classList) {
            if (cls.startsWith('logo-') && cls.length > 5) {
                return formatSlug(cls.slice(5));
            }
        }

        const img = cell.querySelector('.cell-icon img');
        const imgAlt = img?.getAttribute('alt')?.trim();
        if (imgAlt) return imgAlt;

        const imgSrc = img?.getAttribute('src') || '';
        const fileMatch = imgSrc.match(/\/([^/?#]+)\.[a-z0-9]+(?:[?#]|$)/i);
        if (fileMatch) return formatSlug(fileMatch[1]);

        return 'Клітинка #' + cellId;
    }

        const UNLOCK_EVENTS = ['click', 'pointerup', 'keydown'];

    function canUseAudio() {
        return Boolean(navigator.userActivation?.hasBeenActive);
    }

    function playNotes(ctx, isCritical) {
        const notes = isCritical ? [880, 660, 990] : [660, 880];
        const start = ctx.currentTime;

        notes.forEach((freq, idx) => {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            const t0 = start + idx * 0.14;

            osc.type = isCritical ? 'triangle' : 'sine';
            osc.frequency.setValueAtTime(freq, t0);

            gain.gain.setValueAtTime(0.001, t0);
            gain.gain.exponentialRampToValueAtTime(isCritical ? 0.11 : 0.08, t0 + 0.02);
            gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.12);

            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start(t0);
            osc.stop(t0 + 0.13);
        });
    }

    function removeAudioUnlockListeners() {
        UNLOCK_EVENTS.forEach((evt) => {
            window.removeEventListener(evt, unlockAudio, true);
        });
    }

    function unlockAudio() {
        if (!CONFIG.soundEnabled) return;
        try {
            const Ctx = window.AudioContext || window.webkitAudioContext;
            if (!Ctx) return;

            if (!audioCtx) {
                audioCtx = new Ctx();
            }
            if (audioCtx.state === 'suspended') {
                audioCtx.resume().then(() => {
                    if (audioCtx.state === 'running') {
                        removeAudioUnlockListeners();
                    }
                }).catch(() => {});
            } else if (audioCtx.state === 'running') {
                removeAudioUnlockListeners();
            }
        } catch (e) {}
    }

    function bindAudioUnlock() {
        if (audioUnlockBound || audioCtx?.state === 'running') return;
        audioUnlockBound = true;
        UNLOCK_EVENTS.forEach((evt) => {
            window.addEventListener(evt, unlockAudio, { capture: true, passive: true });
        });
    }

    function playAlertSound(isCritical) {
        if (!CONFIG.soundEnabled || M.settings?.mortgageSound === false) return;
        try {
            if (!audioCtx) {
                if (!canUseAudio()) return;
                const Ctx = window.AudioContext || window.webkitAudioContext;
                if (!Ctx) return;
                audioCtx = new Ctx();
            }

            if (audioCtx.state === 'running') {
                playNotes(audioCtx, isCritical);
                return;
            }

            if (audioCtx.state === 'suspended' && canUseAudio()) {
                audioCtx.resume().then(() => {
                    if (audioCtx.state === 'running') {
                        playNotes(audioCtx, isCritical);
                    }
                }).catch(() => {});
            }
        } catch (e) {
            // Браузер може обмежити звук до першої взаємодії зі сторінкою
        }
    }

    function pingCell(cellId) {
        const cell = document.querySelector(`.cell[data-cell-id="${CSS.escape(String(cellId))}"]`);
        if (!cell) return;
        cell.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'center' });
        cell.classList.remove(CLASS_PING);
        void cell.offsetWidth; // перезапуск CSS-анімації
        cell.classList.add(CLASS_PING);
        setTimeout(() => cell.classList.remove(CLASS_PING), 1700);
    }

    function ensureAlertHud() {
        if (alertEl && document.body?.contains(alertEl)) return true;
        if (!document.body) return false;

        alertEl = document.createElement('div');
        alertEl.id = 'monoMortgageAlert';
        alertEl.hidden = true;
        alertEl.setAttribute('role', 'alert');

        const head = document.createElement('div');
        head.className = 'mono-ma-head';

        titleEl = document.createElement('span');
        titleEl.className = 'mono-ma-title';

        const closeBtn = document.createElement('button');
        closeBtn.type = 'button';
        closeBtn.className = 'mono-ma-close';
        closeBtn.title = 'Сховати до наступного зменшення';
        closeBtn.textContent = '×';
        closeBtn.addEventListener('click', () => {
            listEl.querySelectorAll('[data-cell-id]').forEach((row) => {
                const id = row.dataset.cellId;
                const t = Number(row.dataset.turns);
                if (id && Number.isFinite(t)) dismissedTurns.set(id, t);
            });
            alertEl.hidden = true;
            lastRenderKey = '';
        });

        listEl = document.createElement('div');
        listEl.className = 'mono-ma-list';

        head.appendChild(titleEl);
        head.appendChild(closeBtn);
        alertEl.appendChild(head);
        alertEl.appendChild(listEl);
        document.body.appendChild(alertEl);
        return true;
    }

    function renderAlertHud(items) {
        if (!ensureAlertHud()) return;

        if (!items.length) {
            if (!alertEl.hidden) {
                alertEl.hidden = true;
                alertEl.classList.remove('is-critical');
                lastRenderKey = '';
            }
            return;
        }

        const key = items.map((i) => `${i.cellId}:${i.turns}:${i.name}`).join('|');
        if (key === lastRenderKey && !alertEl.hidden) return;
        lastRenderKey = key;

        const hasCritical = items.some((i) => i.turns <= CONFIG.criticalTurns);
        alertEl.classList.toggle('is-critical', hasCritical);
        titleEl.textContent = hasCritical
            ? '🔥 Терміново викупи заставу!'
            : '⚠️ Скоро згорить застава';

        listEl.textContent = '';
        items.forEach((item) => {
            const row = document.createElement('div');
            row.className = 'mono-ma-item' + (item.turns <= CONFIG.criticalTurns ? ' is-critical' : '');
            row.dataset.cellId = item.cellId;
            row.dataset.turns = String(item.turns);
            row.title = 'Клікни, щоб підсвітити клітинку на полі';
            row.addEventListener('click', () => {
                if (!item.isTest) pingCell(item.cellId);
            });

            const nameSpan = document.createElement('span');
            nameSpan.className = 'mono-ma-name';
            nameSpan.textContent = item.name;

            const turnsSpan = document.createElement('span');
            turnsSpan.className = 'mono-ma-turns';
            turnsSpan.textContent = item.turns === 0 ? 'Останній хід!' : formatTurnsUa(item.turns);

            row.appendChild(nameSpan);
            row.appendChild(turnsSpan);
            listEl.appendChild(row);
        });

        alertEl.hidden = false;
    }

    function setCellHighlight(cell, level) {
        const wantWarn = CONFIG.highlightCells && level === 'warn';
        const wantCrit = CONFIG.highlightCells && level === 'critical';

        if (cell.classList.contains(CLASS_WARN) !== wantWarn) {
            cell.classList.toggle(CLASS_WARN, wantWarn);
        }
        if (cell.classList.contains(CLASS_CRITICAL) !== wantCrit) {
            cell.classList.toggle(CLASS_CRITICAL, wantCrit);
        }
    }

    M.syncMortgageAlerts = function () {
        if (testTimeout) return; // не перебиваємо ручний тест із консолі

        if (M.settings?.mortgageAlerts === false) {
            M.resetMortgageAlerts();
            return;
        }

        const myInfo = getMyIdentity();
        const allCells = document.querySelectorAll('.cell');
        const activeCellIds = new Set();
        const visibleAlerts = [];

        let shouldBeep = false;
        let beepCritical = false;

        allCells.forEach((cell) => {
            const isMortgaged = cell.classList.contains('mortgaged');
            if (!isMortgaged) {
                setCellHighlight(cell, 'none');
                return;
            }

            if (!isMyCell(cell, myInfo)) {
                setCellHighlight(cell, 'none');
                return;
            }

            const turns = readMortgageTurns(cell);
            if (turns === null) {
                setCellHighlight(cell, 'none');
                return;
            }

            const cellId = String(cell.getAttribute('data-cell-id') || '').trim();
            if (!cellId) return;

            if (turns > CONFIG.warnTurns) {
                setCellHighlight(cell, 'none');
                return;
            }

            activeCellIds.add(cellId);
            const isCritical = turns <= CONFIG.criticalTurns;
            setCellHighlight(cell, isCritical ? 'critical' : 'warn');

            // Одноразовий звук при першому входженні в кожне число (2, потім 1, потім 0)
            const prevNotified = notifiedTurns.get(cellId);
            if (prevNotified === undefined || turns < prevNotified) {
                notifiedTurns.set(cellId, turns);
                shouldBeep = true;
                if (isCritical) beepCritical = true;
                logDebug('threshold reached', { cellId, turns, isCritical });
            }

            // Якщо користувач уже закрив сповіщення саме для цього числа ходів — не дістаємо
            const dismissedAt = dismissedTurns.get(cellId);
            if (dismissedAt === undefined || turns < dismissedAt) {
                visibleAlerts.push({
                    cellId,
                    name: getCellDisplayName(cell, cellId),
                    turns
                });
            }
        });

        // Прибираємо старі записи, щоб при новій заставі сповіщення спрацювало знову
        for (const id of Array.from(notifiedTurns.keys())) {
            if (!activeCellIds.has(id)) notifiedTurns.delete(id);
        }
        for (const id of Array.from(dismissedTurns.keys())) {
            if (!activeCellIds.has(id)) dismissedTurns.delete(id);
        }

        visibleAlerts.sort((a, b) => a.turns - b.turns);
        renderAlertHud(visibleAlerts);

        if (shouldBeep) {
            playAlertSound(beepCritical);
        }
    };

    function scheduleSync() {
        if (rafId !== null) return;
        rafId = requestAnimationFrame(() => {
            rafId = null;
            M.syncMortgageAlerts();
        });
    }

    // Зміна порогу на льоту з консолі без перезавантаження (на одну сесію)
    M.setMortgageAlertTurns = function (warnTurns, criticalTurns) {
        if (typeof warnTurns === 'number' && warnTurns >= 0) {
            CONFIG.warnTurns = Math.floor(warnTurns);
        }
        if (typeof criticalTurns === 'number' && criticalTurns >= 0) {
            CONFIG.criticalTurns = Math.floor(criticalTurns);
        }
        notifiedTurns.clear();
        dismissedTurns.clear();
        M.syncMortgageAlerts();
        return { warnTurns: CONFIG.warnTurns, criticalTurns: CONFIG.criticalTurns };
    };

    // Швидкий тест вигляду й звуку прямо в консолі
    M.testMortgageAlert = function (turns = 1) {
        if (testTimeout) clearTimeout(testTimeout);
        const t = Math.max(0, Math.floor(Number(turns) || 0));
        renderAlertHud([{ cellId: 'test', name: 'Monobank (тест)', turns: t, isTest: true }]);
        playAlertSound(t <= CONFIG.criticalTurns);
        testTimeout = setTimeout(() => {
            testTimeout = null;
            lastRenderKey = '';
            M.syncMortgageAlerts();
        }, 4500);
    };

    M.resetMortgageAlerts = function () {
        if (testTimeout) {
            clearTimeout(testTimeout);
            testTimeout = null;
        }
        notifiedTurns.clear();
        dismissedTurns.clear();
        lastRenderKey = '';
        document.querySelectorAll('.' + CLASS_WARN + ', .' + CLASS_CRITICAL + ', .' + CLASS_PING)
            .forEach((cell) => cell.classList.remove(CLASS_WARN, CLASS_CRITICAL, CLASS_PING));
        if (alertEl) {
            alertEl.hidden = true;
            alertEl.classList.remove('is-critical');
        }
    };

    M.initMortgageAlerts = function () {
        ensureAlertHud();
        bindAudioUnlock();
        M.syncMortgageAlerts();

        if (!observer && document.body) {
            observer = new MutationObserver((mutations) => {
                for (const m of mutations) {
                    const t = m.target;
                    if (!t || t.nodeType !== 1) continue;
                    if (t.id === 'monoMortgageAlert' || t.closest?.('#monoMortgageAlert')) continue;
                    if (t.id === 'monoTurnTimer' || t.closest?.('#monoTurnTimer')) continue;

                    if (
                        m.type === 'attributes' &&
                        (m.attributeName === 'data-mortgage-turns' ||
                         m.attributeName === 'style' ||
                         m.attributeName === 'class')
                    ) {
                        if (t.classList?.contains('cell') || t.classList?.contains('owner-mark') || t.classList?.contains('pc-card')) {
                            scheduleSync();
                            return;
                        }
                    } else if (m.type === 'childList') {
                        scheduleSync();
                        return;
                    }
                }
            });

            observer.observe(document.body, {
                childList: true,
                subtree: true,
                attributes: true,
                attributeFilter: ['data-mortgage-turns', 'style', 'class']
            });
        }

        if (!pollInterval) {
            pollInterval = setInterval(M.syncMortgageAlerts, 1200);
        }
    };
})();
;
/* === src/settings-ui.js === */
(function () {
    'use strict';

    const M = (window.MonoMod = window.MonoMod || {});
    const ARROW_MODES = new Set(['all', 'me', 'none']);

    let btnEl = null;
    let panelEl = null;
    let statusEl = null;
    let statusTimer = null;

    function getVersion() {
        return (
            globalThis.__MONO_ENHANCER_VERSION__ ||
            globalThis.chrome?.runtime?.getManifest?.()?.version ||
            ''
        );
    }

    function showStatus(text) {
        if (!statusEl) return;
        statusEl.textContent = text;
        statusEl.classList.add('is-visible');
        if (statusTimer) clearTimeout(statusTimer);
        statusTimer = setTimeout(() => statusEl?.classList.remove('is-visible'), 1200);
    }

    function savePatch(patch, message = 'Збережено') {
        if (!globalThis.chrome?.storage?.sync) return;
        chrome.storage.sync.set(patch, () => showStatus(message));
    }

    function applyControls(settings) {
        if (!panelEl || !settings) return;

        panelEl.querySelectorAll('.mcfg-seg[data-mode-key]').forEach((group) => {
            const key = group.dataset.modeKey;
            const val = ARROW_MODES.has(settings[key]) ? settings[key] : 'all';
            group.querySelectorAll('.mcfg-seg-btn[data-val]').forEach((btn) => {
                const active = btn.dataset.val === val;
                btn.classList.toggle('is-active', active);
                btn.setAttribute('aria-pressed', String(active));
            });
        });

        panelEl.querySelectorAll('input.mcfg-toggle[data-key]').forEach((el) => {
            el.checked = Boolean(settings[el.dataset.key]);
        });

        panelEl.querySelectorAll('input[data-num]').forEach((el) => {
            const val = settings[el.dataset.num];
            if (val !== undefined && val !== null) {
                el.value = String(val);
            }
        });
    }

    function setOpen(open) {
        if (!panelEl || !btnEl) return;
        panelEl.hidden = !open;
        btnEl.classList.toggle('is-open', open);
        btnEl.setAttribute('aria-expanded', String(open));
        if (open) {
            applyControls(M.settings || M.DEFAULT_SETTINGS);
        }
    }

    function mountUi() {
        if (!document.body || document.getElementById('monoCfgBtn')) return;

        const ver = getVersion();

        btnEl = document.createElement('button');
        btnEl.id = 'monoCfgBtn';
        btnEl.type = 'button';
        btnEl.title = 'Налаштування Monopolyst Enhancer';
        btnEl.setAttribute('aria-label', 'Налаштування Monopolyst Enhancer');
        btnEl.setAttribute('aria-expanded', 'false');
        btnEl.setAttribute('aria-controls', 'monoCfgPanel');
        btnEl.textContent = '⚙️';

        panelEl = document.createElement('div');
        panelEl.id = 'monoCfgPanel';
        panelEl.setAttribute('role', 'dialog');
        panelEl.setAttribute('aria-label', 'Налаштування Monopolyst Enhancer');
        panelEl.hidden = true;

        panelEl.innerHTML = `
            <div class="mcfg-hdr">
                <span class="mcfg-brand">Monopolyst Enhancer</span>
                ${ver ? `<span class="mcfg-ver">v${ver}</span>` : ''}
            </div>

            <div class="mcfg-card">
                <div class="mcfg-title">Ігрове поле</div>

                <div class="mcfg-mode-block">
                    <span class="mcfg-text">
                        <span class="mcfg-name">Де зараз гравці</span>
                        <span class="mcfg-sub">Поточна позиція фішок на полі</span>
                    </span>
                    <div class="mcfg-seg" role="group" aria-label="Де зараз гравці" data-mode-key="currentPosMode">
                        <button type="button" class="mcfg-seg-btn" data-val="all">Всі</button>
                        <button type="button" class="mcfg-seg-btn" data-val="me">Лише я</button>
                        <button type="button" class="mcfg-seg-btn" data-val="none">Вимк</button>
                    </div>
                </div>

                <div class="mcfg-mode-block">
                    <span class="mcfg-text">
                        <span class="mcfg-name">Куди попадеш</span>
                        <span class="mcfg-sub">Цільова клітинка після кидка або руху</span>
                    </span>
                    <div class="mcfg-seg" role="group" aria-label="Куди попадеш" data-mode-key="targetCellMode">
                        <button type="button" class="mcfg-seg-btn" data-val="all">Всі</button>
                        <button type="button" class="mcfg-seg-btn" data-val="me">Лише я</button>
                        <button type="button" class="mcfg-seg-btn" data-val="none">Вимк</button>
                    </div>
                </div>

                <label class="mcfg-row">
                    <span class="mcfg-text">
                        <span class="mcfg-name">Мій особливий вказівник</span>
                        <span class="mcfg-sub">Підсвітка й шеврони твоєї стрілки</span>
                    </span>
                    <input type="checkbox" class="mcfg-toggle" data-key="myArrow" />
                </label>

                <label class="mcfg-row">
                    <span class="mcfg-text">
                        <span class="mcfg-name">Пріоритет вікон</span>
                        <span class="mcfg-sub">Трейд &gt; картка &gt; діалоги &gt; аукціон</span>
                    </span>
                    <input type="checkbox" class="mcfg-toggle" data-key="popupsZindex" />
                </label>
            </div>

            <div class="mcfg-card">
                <div class="mcfg-title">Кнопка кидка</div>

                <label class="mcfg-row">
                    <span class="mcfg-text">
                        <span class="mcfg-name">Неонова кнопка «Кинути»</span>
                        <span class="mcfg-sub">Градієнт і пульсація кнопки</span>
                    </span>
                    <input type="checkbox" class="mcfg-toggle" data-key="rollButton" />
                </label>

                <label class="mcfg-row">
                    <span class="mcfg-text">
                        <span class="mcfg-name">Неонова хвиля по екрану</span>
                        <span class="mcfg-sub">Спалах на початку твого ходу</span>
                    </span>
                    <input type="checkbox" class="mcfg-toggle" data-key="rollWave" />
                </label>
            </div>

            <div class="mcfg-card">
                <div class="mcfg-title">Таймери та кредит</div>

                <label class="mcfg-row">
                    <span class="mcfg-text">
                        <span class="mcfg-name">Плаваючий таймер ходу</span>
                        <span class="mcfg-sub">Кольоровий HUD зверху екрана</span>
                    </span>
                    <input type="checkbox" class="mcfg-toggle" data-key="turnTimer" />
                </label>

                <label class="mcfg-row">
                    <span class="mcfg-text">
                        <span class="mcfg-name">Трекер активного кредиту 🏦</span>
                        <span class="mcfg-sub">Залишок ходів і миттєвий старт</span>
                    </span>
                    <input type="checkbox" class="mcfg-toggle" data-key="creditTracker" />
                </label>

                <label class="mcfg-row">
                    <span class="mcfg-text">
                        <span class="mcfg-name">Фікс кулдауну кредиту ⏳</span>
                        <span class="mcfg-sub">Локальний відлік до першого кредиту</span>
                    </span>
                    <input type="checkbox" class="mcfg-toggle" data-key="creditOfferTracker" />
                </label>

                <button type="button" class="mcfg-btn" data-action="resetTimer">
                    Скинути позицію таймера
                </button>
            </div>

            <div class="mcfg-card">
                <div class="mcfg-title">Сповіщення про заставу</div>

                <label class="mcfg-row">
                    <span class="mcfg-text">
                        <span class="mcfg-name">Показувати сповіщення</span>
                        <span class="mcfg-sub">Плашка та підсвітка твоїх філій</span>
                    </span>
                    <input type="checkbox" class="mcfg-toggle" data-key="mortgageAlerts" />
                </label>

                <label class="mcfg-row">
                    <span class="mcfg-text">
                        <span class="mcfg-name">Звуковий сигнал</span>
                        <span class="mcfg-sub">Короткий сигнал при порозі</span>
                    </span>
                    <input type="checkbox" class="mcfg-toggle" data-key="mortgageSound" />
                </label>

                <div class="mcfg-num-grid">
                    <label class="mcfg-num-box">
                        <span>Попереджати за</span>
                        <input type="number" min="0" max="20" step="1" data-num="mortgageWarnTurns" />
                    </label>
                    <label class="mcfg-num-box">
                        <span>Критично за</span>
                        <input type="number" min="0" max="20" step="1" data-num="mortgageCriticalTurns" />
                    </label>
                </div>
            </div>

            <div class="mcfg-ftr">
                <div class="mcfg-ftr-actions">
                    <button type="button" class="mcfg-btn" data-action="resetAll">За замовчуванням</button>
                    <button type="button" class="mcfg-btn" data-action="close">Закрити</button>
                </div>
                <span class="mcfg-status">Збережено</span>
            </div>
        `;

        statusEl = panelEl.querySelector('.mcfg-status');

        const stop = (e) => e.stopPropagation();
        ['click', 'pointerdown', 'keydown', 'keyup', 'wheel', 'touchstart'].forEach((evt) => {
            panelEl.addEventListener(evt, stop);
        });

        btnEl.addEventListener('click', (e) => {
            e.stopPropagation();
            setOpen(panelEl.hidden);
        });

        panelEl.addEventListener('click', (e) => {
            const segBtn = e.target.closest('.mcfg-seg-btn[data-val]');
            if (segBtn) {
                const group = segBtn.closest('.mcfg-seg[data-mode-key]');
                const key = group?.dataset.modeKey;
                const val = segBtn.dataset.val;
                if (!key || !ARROW_MODES.has(val)) return;

                group.querySelectorAll('.mcfg-seg-btn[data-val]').forEach((b) => {
                    const active = b.dataset.val === val;
                    b.classList.toggle('is-active', active);
                    b.setAttribute('aria-pressed', String(active));
                });

                savePatch({ [key]: val });
                chrome.storage?.sync?.remove?.('arrows');
                return;
            }

            const action = e.target.closest('button[data-action]')?.dataset.action;
            if (action === 'close') {
                setOpen(false);
            } else if (action === 'resetTimer') {
                savePatch({ timerPosResetAt: Date.now() }, 'Позицію скинуто');
            } else if (action === 'resetAll') {
                const clean = { ...(M.DEFAULT_SETTINGS || {}), timerPosResetAt: Date.now() };
                applyControls(clean);
                savePatch(clean, 'Скинуто');
                chrome.storage?.sync?.remove?.('arrows');
            }
        });

        panelEl.addEventListener('change', (e) => {
            const target = e.target;
            if (target.dataset.key) {
                savePatch({ [target.dataset.key]: target.checked });
                return;
            }

            if (target.dataset.num) {
                const key = target.dataset.num;
                const defaults = M.DEFAULT_SETTINGS || {};
                let val = Math.floor(Number(target.value));
                if (!Number.isFinite(val)) val = defaults[key] ?? 0;
                val = Math.max(0, Math.min(20, val));
                target.value = String(val);

                const warnEl = panelEl.querySelector('input[data-num="mortgageWarnTurns"]');
                const critEl = panelEl.querySelector('input[data-num="mortgageCriticalTurns"]');
                const patch = { [key]: val };

                if (key === 'mortgageCriticalTurns' && warnEl && val > Number(warnEl.value)) {
                    patch.mortgageWarnTurns = val;
                    warnEl.value = String(val);
                } else if (key === 'mortgageWarnTurns' && critEl && val < Number(critEl.value)) {
                    patch.mortgageCriticalTurns = val;
                    critEl.value = String(val);
                }

                savePatch(patch);
            }
        });

        document.addEventListener('click', (e) => {
            if (!panelEl.hidden && !panelEl.contains(e.target) && !btnEl.contains(e.target)) {
                setOpen(false);
            }
        });

        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && !panelEl.hidden) {
                setOpen(false);
            }
        });

        globalThis.chrome?.storage?.onChanged?.addListener((changes, area) => {
            if (area !== 'sync' || panelEl.hidden) return;
            queueMicrotask(() => applyControls(M.settings || M.DEFAULT_SETTINGS));
        });

        document.body.appendChild(btnEl);
        document.body.appendChild(panelEl);
    }

    if (document.body) {
        mountUi();
    } else {
        document.addEventListener('DOMContentLoaded', mountUi, { once: true });
    }
})();
;
/* === src/main.js === */
(function () {
    'use strict';

    const M = window.MonoMod;

    M.onSettingsChanged = function (settings, prev) {
        if (
            prev &&
            (settings.currentPosMode !== prev.currentPosMode ||
             settings.targetCellMode !== prev.targetCellMode)
        ) {
            M.scheduleRender?.();
        }

        if (prev && settings.myArrow !== prev.myArrow) {
            M.syncMyArrow?.();
        }


        if (
            prev &&
            (settings.mortgageWarnTurns !== prev.mortgageWarnTurns ||
             settings.mortgageCriticalTurns !== prev.mortgageCriticalTurns)
        ) {
            M.setMortgageAlertTurns?.(settings.mortgageWarnTurns, settings.mortgageCriticalTurns);
        } else if (prev && settings.mortgageAlerts !== prev.mortgageAlerts) {
            M.syncMortgageAlerts?.();
        }
        if (prev && settings.timerPosResetAt && settings.timerPosResetAt !== prev.timerPosResetAt) {
            const el = document.getElementById('monoTurnTimer');
            if (el) {
                el.classList.remove('is-custom-pos');
                el.style.removeProperty('left');
                el.style.removeProperty('top');
            }
        }
    };

    window.addEventListener('__mono_ws_reset', () => {
        M.resetAllMarkers();
        M.resetEliminatedTracker?.();
        M.resetCreditTracker?.();
        M.resetCreditOfferTracker?.();
        M.resetTurnTimer?.();
        M.resetMyArrow?.();
        M.resetMortgageAlerts?.();
    });

    window.addEventListener('__mono_ws_msg', (e) => {
        M.processServerMessage(e.detail);
    });

    function onDomReady() {
        M.initSettings?.();
        M.initObserver();
        M.initEliminatedTracker?.();
        M.initCreditTracker?.();
        M.initCreditOfferTracker?.();
        M.initTurnTimer?.();
        M.initMyArrow?.();
        M.initMortgageAlerts?.();
        M.scheduleRender();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', onDomReady);
    } else {
        onDomReady();
    }

    window.addEventListener('pageshow', (e) => {
        if (e.persisted) {
            M.resetAllMarkers();
            M.resetEliminatedTracker?.();
            M.resetCreditTracker?.();
            M.resetCreditOfferTracker?.();
            M.resetTurnTimer?.();
            M.resetMyArrow?.();
            M.resetMortgageAlerts?.();
            M.scheduleRender();
        }
    });

    window.addEventListener('resize', M.scheduleRender);

    setInterval(() => {
        if (location.href !== M.state.lastUrl) {
            M.state.lastUrl = location.href;
            M.resetAllMarkers();
            M.resetEliminatedTracker?.();
            M.resetCreditTracker?.();
            M.resetCreditOfferTracker?.();
            M.resetTurnTimer?.();
            M.resetMyArrow?.();
            M.resetMortgageAlerts?.();
        }
    }, 500);
})();

})();
