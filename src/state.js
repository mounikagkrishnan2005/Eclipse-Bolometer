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
        aimAngle: 0,
        scanning: false,
        range: 220,
        minRange: 120,
        maxRange: 380,
      },
      player: {
        x: 120,
        y: 360,
        vx: 0,
        vy: 0,
        width: Eclipsr.CONFIG.PLAYER.WIDTH,
        height: Eclipsr.CONFIG.PLAYER.HEIGHT,
        onGround: false,
        coyoteTimer: 0,
        jumpBufferTimer: 0,
        facing: 1,
        animState: "idle", // "idle" | "walk" | "jump"
        animTimer: 0,
      },
      platforms: [
        // Main observatory floor
        { x: 0, y: 492, width: 960, height: 48, kind: "floor" },
        // Solid observatory side walls
        { x: 0, y: 255, width: 24, height: 237, kind: "wall" },
        { x: 936, y: 255, width: 24, height: 237, kind: "wall" },
        // Left & right lower metallic balconies
        { x: 40, y: 392, width: 210, height: 16, kind: "balcony" },
        { x: 710, y: 392, width: 210, height: 16, kind: "balcony" },
        // Central elevated walkway
        { x: 350, y: 328, width: 260, height: 16, kind: "walkway" },
        // Upper dome observation balconies
        { x: 110, y: 245, width: 175, height: 14, kind: "balcony" },
        { x: 675, y: 245, width: 175, height: 14, kind: "balcony" },
        // High zenith walkway
        { x: 395, y: 178, width: 170, height: 14, kind: "walkway" },
      ],
      stars: Array.from({ length: 65 }, (_, i) => ({
        x: (i * 173 + 29) % Eclipsr.CONFIG.VIRTUAL_WIDTH,
        y: (i * 71 + 13) % 280,
        radius: (i % 3) * 0.55 + 0.7,
        twinkleOffset: i * 0.65,
      })),
    };
  }

  Eclipsr.createInitialState = createInitialState;
})(window);
