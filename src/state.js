(function (global) {
  "use strict";

  const Eclipsr = (global.Eclipsr = global.Eclipsr || {});

  function getLevelData(level) {
    if (level === 2) {
      return {
        platforms: [
          // Main observatory floor with two platform gaps bridged by unstable tiles
          { x: 0, y: 492, width: 220, height: 48, kind: "floor" },
          { x: 220, y: 492, width: 75, height: 20, kind: "unstable", triggered: false, timer: 2.0, removed: false },
          { x: 295, y: 492, width: 75, height: 20, kind: "unstable", triggered: false, timer: 2.0, removed: false },
          { x: 370, y: 492, width: 210, height: 48, kind: "floor" },
          { x: 580, y: 492, width: 75, height: 20, kind: "unstable", triggered: false, timer: 2.0, removed: false },
          { x: 655, y: 492, width: 75, height: 20, kind: "unstable", triggered: false, timer: 2.0, removed: false },
          { x: 730, y: 492, width: 230, height: 48, kind: "floor" },
          // Solid observatory side walls
          { x: 0, y: 255, width: 24, height: 237, kind: "wall" },
          { x: 936, y: 255, width: 24, height: 237, kind: "wall" },
          // Elevated balconies & mid-air unstable bridge
          { x: 55, y: 392, width: 175, height: 16, kind: "balcony" },
          { x: 730, y: 392, width: 175, height: 16, kind: "balcony" },
          { x: 310, y: 332, width: 120, height: 16, kind: "walkway" },
          { x: 430, y: 332, width: 100, height: 16, kind: "unstable", triggered: false, timer: 2.0, removed: false },
          { x: 530, y: 332, width: 120, height: 16, kind: "walkway" },
          // Upper dome observation balconies
          { x: 110, y: 245, width: 170, height: 14, kind: "balcony" },
          { x: 680, y: 245, width: 170, height: 14, kind: "balcony" },
          // High zenith walkway
          { x: 385, y: 176, width: 190, height: 14, kind: "walkway" },
        ],
        heatSources: [
          { id: "hs-1", x: 140, y: 445, radius: 14, intensity: 24.5, reveal: 0, detected: false },
          { id: "hs-2", x: 475, y: 445, radius: 14, intensity: 27.0, reveal: 0, detected: false },
          { id: "hs-3", x: 195, y: 210, radius: 14, intensity: 29.5, reveal: 0, detected: false },
          { id: "hs-4", x: 765, y: 210, radius: 15, intensity: 31.4, reveal: 0, detected: false },
          { id: "hs-5", x: 480, y: 140, radius: 16, intensity: 36.8, reveal: 0, detected: false },
        ],
        shadowZones: [
          {
            kind: "umbra",
            x: 40,
            y: 255,
            width: 240,
            height: 237,
            vx: 38,
            minX: 0,
            maxX: 720,
            scanSpeed: 0.45,
            sensitivity: 0.5,
          },
          {
            kind: "penumbra",
            x: 320,
            y: 120,
            width: 300,
            height: 372,
            vx: -50,
            minX: 0,
            maxX: 660,
            scanSpeed: 1.35,
            sensitivity: 1.25,
          },
        ],
      };
    }

    // Level 1: Controlled Observatory Tutorial Chamber
    return {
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
      heatSources: [
        { id: "hs-1", x: 145, y: 445, radius: 14, intensity: 24.5, reveal: 0, detected: false },
        { id: "hs-2", x: 540, y: 280, radius: 14, intensity: 28.0, reveal: 0, detected: false },
        { id: "hs-3", x: 785, y: 210, radius: 15, intensity: 31.4, reveal: 0, detected: false },
      ],
      shadowZones: [],
    };
  }

  function createInitialState(level = 1) {
    const data = getLevelData(level);
    return {
      level,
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
      platforms: data.platforms,
      stars: Array.from({ length: 65 }, (_, i) => ({
        x: (i * 173 + 29) % Eclipsr.CONFIG.VIRTUAL_WIDTH,
        y: (i * 71 + 13) % 280,
        radius: (i % 3) * 0.55 + 0.7,
        twinkleOffset: i * 0.65,
      })),
      heatSources: data.heatSources,
      shadowZones: data.shadowZones,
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
