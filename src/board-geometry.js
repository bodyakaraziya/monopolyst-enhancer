(function () {
  "use strict";

  const M = window.MonoMod;

  M.getBoardBounds = function () {
    const allCells = document.querySelectorAll(".cell[data-cell-id]");
    let minLeft = Infinity,
      maxRight = -Infinity,
      minTop = Infinity,
      maxBottom = -Infinity;
    let found = 0;

    allCells.forEach((c) => {
      const r = c.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) return;
      found++;
      if (r.left < minLeft) minLeft = r.left;
      if (r.right > maxRight) maxRight = r.right;
      if (r.top < minTop) minTop = r.top;
      if (r.bottom > maxBottom) maxBottom = r.bottom;
    });

    if (found < 4 || minLeft >= maxRight || minTop >= maxBottom) return null;
    return { minLeft, maxRight, minTop, maxBottom };
  };

  M.detectCellPlacement = function (cellEl, bounds) {
    if (bounds) {
      const r = cellEl.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) {
        const tolX = Math.min(12, Math.max(4, r.width * 0.15));
        const tolY = Math.min(12, Math.max(4, r.height * 0.15));

        const isTop = Math.abs(r.top - bounds.minTop) <= tolY;
        const isBottom = Math.abs(r.bottom - bounds.maxBottom) <= tolY;
        const isLeft = Math.abs(r.left - bounds.minLeft) <= tolX;
        const isRight = Math.abs(r.right - bounds.maxRight) <= tolX;

        if (isTop && isLeft) return "corner-tl";
        if (isTop && isRight) return "corner-tr";
        if (isBottom && isRight) return "corner-br";
        if (isBottom && isLeft) return "corner-bl";
        if (isTop) return "side-top";
        if (isLeft) return "side-left";
        if (isRight) return "side-right";
        if (isBottom) return "side-bottom";
      }
    }

    if (cellEl.classList.contains("side-top")) return "side-top";
    if (cellEl.classList.contains("side-left")) return "side-left";
    if (cellEl.classList.contains("side-right")) return "side-right";
    return "side-bottom";
  };
})();
