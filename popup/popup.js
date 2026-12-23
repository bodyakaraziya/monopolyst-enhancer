(function () {
  'use strict';

  const ARROW_MODES = new Set(['all', 'me', 'none']);

  const DEFAULTS = {
    currentPosMode: 'all',
    targetCellMode: 'all',
    myArrow: true,
    popupsZindex: true,
    rollButton: true,
    rollWave: true,
    turnTimer: true,
    creditTracker: true,
    creditOfferTracker: true,
    mortgageAlerts: true,
    mortgageSound: true,
    mortgageWarnTurns: 3,
    mortgageCriticalTurns: 2,
    timerPosResetAt: 0
  };

  const toggles = Array.from(document.querySelectorAll('input.toggle[data-key]'));
  const numInputs = Array.from(document.querySelectorAll('input[data-num]'));
  const modeGroups = Array.from(document.querySelectorAll('.seg[data-mode-key]'));
  const statusEl = document.getElementById('status');
  const resetTimerBtn = document.getElementById('resetTimerPos');
  const resetAllBtn = document.getElementById('resetAll');

  const currentModes = {
    currentPosMode: DEFAULTS.currentPosMode,
    targetCellMode: DEFAULTS.targetCellMode
  };

  let statusTimer = null;

  function resolveMode(val, fallback) {
    return ARROW_MODES.has(val) ? val : fallback;
  }

  function showStatus(text) {
    statusEl.textContent = text;
    statusEl.classList.add('is-visible');
    if (statusTimer) clearTimeout(statusTimer);
    statusTimer = setTimeout(() => statusEl.classList.remove('is-visible'), 1100);
  }

  function renderModes() {
    modeGroups.forEach((group) => {
      const key = group.dataset.modeKey;
      const val = currentModes[key];
      group.querySelectorAll('.seg-btn').forEach((btn) => {
        const active = btn.dataset.val === val;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-pressed', String(active));
      });
    });
  }

  function renderUI(settings) {
    currentModes.currentPosMode = settings.currentPosMode;
    currentModes.targetCellMode = settings.targetCellMode;
    renderModes();

    toggles.forEach((el) => {
      el.checked = Boolean(settings[el.dataset.key]);
    });
    numInputs.forEach((el) => {
      el.value = String(settings[el.dataset.num]);
    });
  }

  function savePatch(patch, message = 'Збережено') {
    chrome.storage.sync.set(patch, () => showStatus(message));
  }

  const query = {
    ...DEFAULTS,
    currentPosMode: null,
    targetCellMode: null,
    arrows: null
  };

  chrome.storage.sync.get(query, (data) => {
    const legacyOff = data.arrows === false;
    const fallback = legacyOff ? 'none' : 'all';
    renderUI({
      ...DEFAULTS,
      ...data,
      currentPosMode: resolveMode(data.currentPosMode, fallback),
      targetCellMode: resolveMode(data.targetCellMode, fallback)
    });
  });

  modeGroups.forEach((group) => {
    const key = group.dataset.modeKey;
    group.addEventListener('click', (e) => {
      const btn = e.target.closest('.seg-btn[data-val]');
      if (!btn) return;
      const val = btn.dataset.val;
      if (!ARROW_MODES.has(val) || currentModes[key] === val) return;

      currentModes[key] = val;
      renderModes();
      savePatch({
        currentPosMode: currentModes.currentPosMode,
        targetCellMode: currentModes.targetCellMode
      });
      chrome.storage.sync.remove('arrows');
    });
  });

  toggles.forEach((el) => {
    el.addEventListener('change', () => {
      savePatch({ [el.dataset.key]: el.checked });
    });
  });

  numInputs.forEach((el) => {
    el.addEventListener('change', () => {
      const key = el.dataset.num;
      let val = Math.floor(Number(el.value));
      if (!Number.isFinite(val)) val = DEFAULTS[key];
      val = Math.max(0, Math.min(20, val));
      el.value = String(val);

      const warnEl = document.querySelector('input[data-num="mortgageWarnTurns"]');
      const critEl = document.querySelector('input[data-num="mortgageCriticalTurns"]');
      const patch = { [key]: val };

      if (key === 'mortgageCriticalTurns' && warnEl && val > Number(warnEl.value)) {
        patch.mortgageWarnTurns = val;
        warnEl.value = String(val);
      } else if (key === 'mortgageWarnTurns' && critEl && val < Number(critEl.value)) {
        patch.mortgageCriticalTurns = val;
        critEl.value = String(val);
      }

      savePatch(patch);
    });
  });

  resetTimerBtn.addEventListener('click', () => {
    savePatch({ timerPosResetAt: Date.now() }, 'Позицію скинуто');
  });

  resetAllBtn.addEventListener('click', () => {
    const clean = { ...DEFAULTS, timerPosResetAt: Date.now() };
    renderUI(clean);
    savePatch(clean, 'Скинуто');
    chrome.storage.sync.remove('arrows');
  });
})();
