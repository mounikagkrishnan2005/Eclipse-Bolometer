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
      MOVE_SPEED: 310,
      ACCEL: 2200,
      AIR_ACCEL: 1500,
      FRICTION: 2400,
      AIR_DRAG: 900,
      JUMP_VELOCITY: -620,
      MAX_FALL_SPEED: 900,
      COYOTE_TIME: 0.1,
      JUMP_BUFFER: 0.1,
    },
    COLORS: {
      SKY_TOP: "#04050c",
      SKY_MID: "#0d0b21",
      SKY_BOTTOM: "#1b1438",
      DOME_OUTER: "#0b0e1d",
      DOME_INNER: "#141830",
      DOME_RIB: "#252b4d",
      CHAMBER_WALL: "#0e1024",
      CHAMBER_ALCOVE: "#070814",
      ECLIPSE_CORONA: "#ff9c38",
      ECLIPSE_CORE: "#04050c",
      PLATFORM_FILL: "#1a2038",
      PLATFORM_TOP: "#4ff6ff",
      PLATFORM_TRIM: "#ff9c38",
      PLAYER_FILL: "#4ff6ff",
      PLAYER_ACCENT: "#ff9c38",
      HUD_TEXT: "#e6ecff",
      HUD_MUTED: "#98a2d6",
    },
  });
})(window);
