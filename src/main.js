(function () {
  "use strict";

  const M = window.MonoMod;

  // Підписуємось на WebSocket-події одразу на document_start, щоб не втратити перші пакети
  window.addEventListener("__mono_ws_reset", () => {
    M.resetAllMarkers();
  });

  window.addEventListener("__mono_ws_msg", (e) => {
    M.processServerMessage(e.detail);
  });

  function onDomReady() {
    M.initObserver();
    M.scheduleRender();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", onDomReady);
  } else {
    onDomReady();
  }

  // Очищуємо тільки при поверненні з bfcache (щоб не затирати ранні WS-пакети при звичайному завантаженні)
  window.addEventListener("pageshow", (e) => {
    if (e.persisted) {
      M.resetAllMarkers();
      M.scheduleRender();
    }
  });

  window.addEventListener("resize", M.scheduleRender);

  setInterval(() => {
    if (location.href !== M.state.lastUrl) {
      M.state.lastUrl = location.href;
      M.resetAllMarkers();
    }
  }, 500);
})();
