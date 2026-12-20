(function () {
  "use strict";

  if (window.__monoWsPatched) return;
  window.__monoWsPatched = true;

  window.WebSocket = new Proxy(window.WebSocket, {
    construct(target, args) {
      window.dispatchEvent(new CustomEvent("__mono_ws_reset"));
      const ws = Reflect.construct(target, args);
      ws.addEventListener("message", (e) => {
        if (typeof e.data === "string" && e.data.startsWith("{")) {
          window.dispatchEvent(
            new CustomEvent("__mono_ws_msg", { detail: e.data }),
          );
        }
      });
      return ws;
    },
  });
})();
