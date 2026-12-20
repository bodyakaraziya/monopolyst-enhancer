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
