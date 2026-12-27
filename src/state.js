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
        // Main observatory floor with a central chasm bridged by unstable tiles
        { x: 0, y: 492, width: 340, height: 48, kind: "floor" },
        { x: 340, y: 492, width: 90, height: 20, kind: "unstable", triggered: false, timer: 2.0, removed: false },
        { x: 430, y: 492, width: 100, height: 20, kind: "unstable", triggered: false, timer: 2.0, removed: false },
        { x: 530, y: 492, width: 90, height: 20, kind: "unstable", triggered: false, timer: 2.0, removed: false },
        { x: 620, y: 492, width: 340, height: 48, kind: "floor" },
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
      heatSources: [
        { id: "hs-1", x: 147, y: 445, radius: 14, intensity: 24.5, reveal: 0, detected: false },
        { id: "hs-2", x: 813, y: 445, radius: 14, intensity: 28.0, reveal: 0, detected: false },
        { id: "hs-3", x: 145, y: 356, radius: 13, intensity: 19.2, reveal: 0, detected: false },
        { id: "hs-4", x: 790, y: 215, radius: 15, intensity: 31.4, reveal: 0, detected: false },
        { id: "hs-5", x: 480, y: 142, radius: 16, intensity: 36.8, reveal: 0, detected: false },
        { id: "hs-6", x: 480, y: 294, radius: 13, intensity: 22.0, reveal: 0, detected: false },
      ],
      shadowZones: [
        {
          kind: "umbra",
          x: 40,
          y: 255,
          width: 260,
          height: 237,
          vx: 36,
          minX: 0,
          maxX: 700,
          scanSpeed: 0.45,
          sensitivity: 0.5,
        },
        {
          kind: "penumbra",
          x: 300,
          y: 120,
          width: 300,
          height: 372,
          vx: -48,
          minX: 0,
          maxX: 660,
          scanSpeed: 1.35,
          sensitivity: 1.25,
        },
      ],
    };
  }

  Eclipsr.createInitialState = createInitialState;
})(window);
