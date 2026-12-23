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
