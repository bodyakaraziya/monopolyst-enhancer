(function () {
  "use strict";

  const M = window.MonoMod;

  M.normalizeColor = function (c) {
    if (!c || typeof c !== "string") return null;
    const raw = c.trim().toLowerCase();
    if (!raw || raw === "transparent" || raw === "inherit" || raw === "initial")
      return null;

    if (/^#[0-9a-f]{3}$/.test(raw)) {
      const hex = "#" + raw[1] + raw[1] + raw[2] + raw[2] + raw[3] + raw[3];
      return hex === "#ffffff" || hex === "#000000" ? null : hex;
    }
    if (/^#[0-9a-f]{6}$/.test(raw)) {
      return raw === "#ffffff" || raw === "#000000" ? null : raw;
    }
    const rgb = raw.match(
      /^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})(?:\s*,\s*([0-9.]+))?\s*\)$/,
    );
    if (rgb) {
      const a = rgb[4] !== undefined ? parseFloat(rgb[4]) : 1;
      if (a < 0.2) return null;
      const r = Number(rgb[1]),
        g = Number(rgb[2]),
        b = Number(rgb[3]);
      if (r > 245 && g > 245 && b > 245) return null;
      if (r < 10 && g < 10 && b < 10) return null;
      return (
        "#" +
        [r, g, b]
          .map((v) =>
            Math.max(0, Math.min(255, v)).toString(16).padStart(2, "0"),
          )
          .join("")
      );
    }
    return null;
  };

  M.getContrastColor = function (hex) {
    const clean = (hex || M.FALLBACK_COLOR).replace("#", "");
    if (clean.length !== 6) return "#ffffff";
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    return luminance > 0.6 ? "#0f172a" : "#ffffff";
  };

  M.extractPlayerColorFromObj = function (obj) {
    if (!obj || typeof obj !== "object") return null;
    const candidates = [
      obj.color,
      obj.seatColor,
      obj.hex,
      obj.playerColor,
      obj.tokenColor,
      obj.outlineColor,
    ];
    for (const c of candidates) {
      const norm = M.normalizeColor(c);
      if (norm) return norm;
    }
    return null;
  };
})();
