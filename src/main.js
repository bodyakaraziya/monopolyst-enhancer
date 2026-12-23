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
