(function (global) {
  "use strict";

  const Eclipsr = (global.Eclipsr = global.Eclipsr || {});

  function createInitialState() {
    return {
      level: 1,
      status: "TITLE", // "TITLE" | "PLAYING" | "PAUSED" | "LEVEL_COMPLETE"
      elapsedTime: 0,
      score: 0,
      tutorialStep: 0,
      eclipsePhase: 0.35, // 0..1 solar occlusion
      bolometer: {
        reading: 0,
        maxReading: 100.0,
        aimAngle: 0,
        scanning: false,
        range: 240,
        minRange: 120,
        maxRange: 380,
      },
      player: {
        x: 90,
        y: 430,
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
        // Stable observatory floor with a small 2-tile unstable bridge
        { x: 0, y: 492, width: 460, height: 48, kind: "floor" },
        { x: 460, y: 492, width: 80, height: 20, kind: "unstable", triggered: false, timer: 2.0, removed: false },
        { x: 540, y: 492, width: 80, height: 20, kind: "unstable", triggered: false, timer: 2.0, removed: false },
        { x: 620, y: 492, width: 340, height: 48, kind: "floor" },
        // Solid observatory side walls
        { x: 0, y: 255, width: 24, height: 237, kind: "wall" },
        { x: 936, y: 255, width: 24, height: 237, kind: "wall" },
        // Simple tutorial balconies
        { x: 180, y: 392, width: 200, height: 16, kind: "balcony" },
        { x: 430, y: 318, width: 220, height: 16, kind: "walkway" },
        { x: 690, y: 245, width: 190, height: 14, kind: "balcony" },
      ],
      stars: Array.from({ length: 65 }, (_, i) => ({
        x: (i * 173 + 29) % Eclipsr.CONFIG.VIRTUAL_WIDTH,
        y: (i * 71 + 13) % 280,
        radius: (i % 3) * 0.55 + 0.7,
        twinkleOffset: i * 0.65,
      })),
      // Three hidden heat sources for Level 1 tutorial
      heatSources: [
        { id: "hs-1", x: 145, y: 445, radius: 14, intensity: 24.5, reveal: 0, detected: false },
        { id: "hs-2", x: 540, y: 280, radius: 14, intensity: 28.0, reveal: 0, detected: false },
        { id: "hs-3", x: 785, y: 210, radius: 15, intensity: 31.4, reveal: 0, detected: false },
      ],
      // Moving solar penumbras inactive in Level 1 tutorial
      shadowZones: [],
      exit: {
        x: 868,
        y: 422,
        width: 44,
        height: 70,
        unlocked: false,
      },
    };
  }

  Eclipsr.createInitialState = createInitialState;
})(window);
