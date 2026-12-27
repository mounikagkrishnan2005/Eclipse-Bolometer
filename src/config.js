(function (global) {
  "use strict";

  const Eclipsr = (global.Eclipsr = global.Eclipsr || {});

  Eclipsr.CONFIG = Object.freeze({
    TITLE: "ECLIPSR BOLOMETER",
    VIRTUAL_WIDTH: 960,
    VIRTUAL_HEIGHT: 540,
    ASPECT_RATIO: 16 / 9,
    MAX_DELTA_SEC: 0.05,
    GRAVITY: 1650,
    PLAYER: {
      WIDTH: 28,
      HEIGHT: 42,
      MOVE_SPEED: 300,
      JUMP_VELOCITY: -620,
      MAX_FALL_SPEED: 900,
    },
    COLORS: {
      SKY_TOP: "#090d1e",
      SKY_BOTTOM: "#181f3d",
      ECLIPSE_CORONA: "#ffb347",
      ECLIPSE_CORE: "#05070f",
      PLATFORM_FILL: "#242c4d",
      PLATFORM_TOP: "#5f72b8",
      PLAYER_FILL: "#7ce8ff",
      PLAYER_ACCENT: "#ffb347",
      HUD_TEXT: "#e6ecff",
      HUD_MUTED: "#94a3d6",
    },
  });
})(window);
