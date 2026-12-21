(function () {
    'use strict';

    const M = window.MonoMod;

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
