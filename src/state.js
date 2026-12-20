(function () {
  "use strict";

  const M = (window.MonoMod = window.MonoMod || {});

  M.FALLBACK_COLOR = "#ec4899";

  M.state = {
    playerPositions: {},
    playerColors: {},
    currentActiveNick: null,
    lastUrl: location.href,
    lastRosterKey: "",
    renderScheduled: false,
  };

  M.clearBoardMarkers = function () {
    document
      .querySelectorAll(".cell.player-here, .cell.player-active-turn")
      .forEach((el) => {
        el.classList.remove("player-here", "player-active-turn");
        el.style.removeProperty("--p-color");
      });
    document
      .querySelectorAll(".my-neon-arrow-wrap")
      .forEach((el) => el.remove());
  };

  M.resetAllMarkers = function () {
    M.state.playerPositions = {};
    M.state.playerColors = {};
    M.state.currentActiveNick = null;
    M.state.lastRosterKey = "";
    M.clearBoardMarkers();
  };
})();
