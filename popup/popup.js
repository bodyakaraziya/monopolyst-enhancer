(function () {
  'use strict';

  const DEFAULTS = {
    arrows: true,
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
  const statusEl = document.getElementById('status');
  const resetTimerBtn = document.getElementById('resetTimerPos');
  const resetAllBtn = document.getElementById('resetAll');

  let statusTimer = null;

  function showStatus(text) {
    statusEl.textContent = text;
    statusEl.classList.add('is-visible');
    if (statusTimer) clearTimeout(statusTimer);
    statusTimer = setTimeout(() => statusEl.classList.remove('is-visible'), 1100);
  }

  function renderUI(settings) {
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

  chrome.storage.sync.get(DEFAULTS, (data) => {
    renderUI({ ...DEFAULTS, ...data });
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
  });
})();
