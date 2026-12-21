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
