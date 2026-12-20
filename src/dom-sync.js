(function () {
  "use strict";

  const M = window.MonoMod;

  M.syncFromDOM = function () {
    const panel = document.getElementById("playersPanel");
    if (!panel) return { teamNumbers: {}, validNicks: null };

    const cards = Array.from(panel.querySelectorAll(".pc-card[data-nick]"));
    if (cards.length === 0) return { teamNumbers: {}, validNicks: null };

    const isTeams =
      panel.classList.contains("players-panel--teams") ||
      panel.querySelector(".pc-team-row") !== null;

    const domNicks = [];
    const domColors = {};
    let domActiveNick = null;

    cards.forEach((card) => {
      const nick = card.getAttribute("data-nick")?.trim();
      if (!nick) return;
      domNicks.push(nick);

      if (card.classList.contains("is-turn")) {
        domActiveNick = nick;
      }

      const tokenDot = card.querySelector(".pc-token-dot");
      const av = card.querySelector(".pc-av");
      const candidates = [
        card.style.getPropertyValue("--pc-color"),
        tokenDot ? tokenDot.style.backgroundColor : "",
        av ? av.style.backgroundColor : "",
      ];

      for (const c of candidates) {
        const norm = M.normalizeColor(c);
        if (norm) {
          domColors[nick] = norm;
          break;
        }
      }
    });

    const state = M.state;
    const rosterKey =
      (isTeams ? "T:" : "S:") + domNicks.slice().sort().join("|");
    if (state.lastRosterKey && state.lastRosterKey !== rosterKey) {
      const sameMode = state.lastRosterKey.startsWith(isTeams ? "T:" : "S:");
      if (!sameMode) {
        state.playerPositions = {};
        state.playerColors = {};
        state.currentActiveNick = null;
      }
    }
    state.lastRosterKey = rosterKey;

    const nickSet = new Set(domNicks);
    Object.keys(state.playerPositions).forEach((n) => {
      if (!nickSet.has(n)) delete state.playerPositions[n];
    });
    Object.keys(state.playerColors).forEach((n) => {
      if (!nickSet.has(n)) delete state.playerColors[n];
    });

    Object.assign(state.playerColors, domColors);

    if (domActiveNick) {
      state.currentActiveNick = domActiveNick;
    }

    const teamNumbers = {};
    if (isTeams) {
      panel.querySelectorAll(".pc-team-row").forEach((row) => {
        const rowCards = Array.from(
          row.querySelectorAll(".pc-card[data-nick]"),
        );
        if (rowCards.length > 1) {
          rowCards.forEach((c, idx) => {
            const n = c.getAttribute("data-nick")?.trim();
            if (n) teamNumbers[n] = idx + 1;
          });
        }
      });
    }

    return { teamNumbers, validNicks: nickSet };
  };

  M.initObserver = function () {
    if (!document.body) return;
    const observer = new MutationObserver((mutations) => {
      for (const m of mutations) {
        const target = m.target;
        if (target && target.nodeType === 1) {
          if (
            target.id === "playersPanel" ||
            target.closest?.("#playersPanel")
          ) {
            M.scheduleRender();
            return;
          }
          if (
            target.classList.contains("my-neon-arrow-wrap") ||
            target.classList.contains("cell")
          ) {
            continue;
          }
        }
        for (const node of m.addedNodes) {
          if (
            node.nodeType === 1 &&
            (node.id === "playersPanel" ||
              node.querySelector?.("#playersPanel"))
          ) {
            M.scheduleRender();
            return;
          }
        }
        for (const node of m.removedNodes) {
          if (
            node.nodeType === 1 &&
            (node.id === "playersPanel" ||
              node.querySelector?.("#playersPanel"))
          ) {
            M.scheduleRender();
            return;
          }
        }
      }
    });
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["class", "style"],
    });
  };
})();
