(function (global) {
  "use strict";

  const Eclipsr = (global.Eclipsr = global.Eclipsr || {});

  function createInitialState() {
    return {
      status: "TITLE", // "TITLE" | "PLAYING" | "PAUSED"
      elapsedTime: 0,
      score: 0,
      eclipsePhase: 0.35, // 0..1 solar occlusion
      bolometer: {
        reading: 42.0,
        maxReading: 100.0,
      },
      player: {
        x: 120,
        y: 360,
        vx: 0,
        vy: 0,
        width: Eclipsr.CONFIG.PLAYER.WIDTH,
        height: Eclipsr.CONFIG.PLAYER.HEIGHT,
        onGround: false,
        facing: 1,
      },
      platforms: [
        { x: 0, y: 480, width: 960, height: 60 },
        { x: 180, y: 380, width: 170, height: 18 },
        { x: 430, y: 310, width: 180, height: 18 },
        { x: 690, y: 245, width: 160, height: 18 },
      ],
      stars: Array.from({ length: 40 }, (_, i) => ({
        x: (i * 197) % Eclipsr.CONFIG.VIRTUAL_WIDTH,
        y: (i * 89) % 320,
        radius: (i % 3) * 0.6 + 0.8,
        twinkleOffset: i * 0.7,
      })),
    };
  }

  Eclipsr.createInitialState = createInitialState;
})(window);
