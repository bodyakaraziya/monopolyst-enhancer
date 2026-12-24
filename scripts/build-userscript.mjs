import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const outDir = path.join(rootDir, 'dist');
const outFile = path.join(outDir, 'monopolyst-enhancer.user.js');

const manifest = JSON.parse(fs.readFileSync(path.join(rootDir, 'manifest.json'), 'utf8'));
const contentScripts = Array.isArray(manifest.content_scripts) ? manifest.content_scripts : [];

const mainEntry = contentScripts.find(c => c.world === 'MAIN');
const isoEntry = contentScripts.find(c => c.world !== 'MAIN');

if (!isoEntry) {
    throw new Error('Не знайдено ISOLATED content_script у manifest.json');
}

const matches = Array.from(new Set([...(mainEntry?.matches || []), ...(isoEntry.matches || [])]));
const cssFiles = isoEntry.css || [];
const mainJsFiles = mainEntry?.js || [];
const isoJsFiles = isoEntry.js || [];

function readFiles(relPaths, sep = '\n') {
    return relPaths.map(rel => {
        const full = path.join(rootDir, rel);
        if (!fs.existsSync(full)) {
            throw new Error(`Файл не знайдено: ${rel}`);
        }
        return `/* === ${rel} === */\n${fs.readFileSync(full, 'utf8').trim()}\n`;
    }).join(sep);
}

function monoStorageShim() {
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
}

function monoInjectStyles(cssText, styleId) {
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
}

const cssBundle = readFiles(cssFiles, '\n');
const mainBundle = readFiles(mainJsFiles, ';\n');
const isoBundle = readFiles(isoJsFiles, ';\n');

const header = [
    '// ==UserScript==',
    `// @name         ${manifest.name || 'Monopolyst Enhancer'}`,
    '// @namespace    https://github.com/bodyakaraziya',
    `// @version      ${manifest.version}`,
    `// @description  ${manifest.description || ''}`,
    ...matches.map(m => `// @match        ${m}`),
    '// @run-at       document-start',
    '// @inject-into  page',
    '// @weight       999',
    '// @grant        none',
    '// ==/UserScript==',
    ''
].join('\n');

const output = `${header}
(function () {
    'use strict';
    if (window.__MONO_ENHANCER_USERSCRIPT__) return;
    window.__MONO_ENHANCER_USERSCRIPT__ = true;
    window.__MONO_ENHANCER_VERSION__ = ${JSON.stringify(manifest.version)};

    (${monoStorageShim.toString()})();
    (${monoInjectStyles.toString()})(${JSON.stringify(cssBundle)}, 'mono-enhancer-styles');

${mainBundle}

${isoBundle}
})();
`;

fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(outFile, output, 'utf8');
console.log(`OK: ${path.relative(rootDir, outFile)} (${(output.length / 1024).toFixed(1)} KB, v${manifest.version})`);
