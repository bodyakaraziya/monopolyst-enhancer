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
