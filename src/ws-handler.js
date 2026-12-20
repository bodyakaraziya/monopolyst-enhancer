(function () {
  "use strict";

  const M = window.MonoMod;

  M.scanAnyPlayers = function (obj, depth = 0) {
    if (!obj || typeof obj !== "object" || depth > 5) return;
    const state = M.state;

    if (obj.activeNick) {
      state.currentActiveNick = obj.activeNick;
    }
    if (Array.isArray(obj)) {
      obj.forEach((item) => {
        if (item && typeof item === "object" && item.nick) {
          const pos = item.cell ?? item.cellId ?? item.pos ?? item.position;
          if (typeof pos === "number" && !item.bankrupt) {
            state.playerPositions[item.nick] = pos;
          } else if (item.bankrupt) {
            delete state.playerPositions[item.nick];
          }
          const foundColor = M.extractPlayerColorFromObj(item);
          if (foundColor && !state.playerColors[item.nick]) {
            state.playerColors[item.nick] = foundColor;
          }
        }
      });
    } else {
      Object.values(obj).forEach((val) => M.scanAnyPlayers(val, depth + 1));
    }
  };

  M.processServerMessage = function (rawData) {
    try {
      if (typeof rawData !== "string" || !rawData.startsWith("{")) return;
      const data = JSON.parse(rawData);
      const state = M.state;

      if (data.nick) {
        const foundColor = M.extractPlayerColorFromObj(data);
        if (foundColor && !state.playerColors[data.nick]) {
          state.playerColors[data.nick] = foundColor;
        }
      }
      if (data.activeNick) {
        state.currentActiveNick = data.activeNick;
        M.scheduleRender();
      }

      if (
        data.type === "roll" &&
        data.nick &&
        typeof data.finalCell === "number"
      ) {
        state.playerPositions[data.nick] = data.finalCell;
        M.scheduleRender();
      } else if (
        data.nick &&
        (typeof data.toCell === "number" ||
          typeof data.cellId === "number" ||
          typeof data.newCell === "number")
      ) {
        state.playerPositions[data.nick] =
          data.toCell ?? data.cellId ?? data.newCell;
        M.scheduleRender();
      } else if (
        (data.type === "bankrupt" || data.type === "player_left") &&
        data.nick
      ) {
        delete state.playerPositions[data.nick];
        delete state.playerColors[data.nick];
        M.scheduleRender();
      } else if (rawData.length > 1000) {
        M.scanAnyPlayers(data);
        M.scheduleRender();
      }
    } catch (e) {}
  };
})();
