(function (global) {
  "use strict";

  const Eclipsr = (global.Eclipsr = global.Eclipsr || {});

  function createInitialState(level = 1) {
    const cfg = Eclipsr.levels.getLevelConfig(level);
    return {
      level,
      levelName: cfg.name,
      objective: cfg.objective,
      status: "TITLE", // "TITLE" | "PLAYING" | "PAUSED" | "LEVEL_COMPLETE"
      elapsedTime: 0,
      score: 0,
      tutorialStep: 0,
      feedbackText: "",
      feedbackTimer: 0,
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
        x: cfg.playerSpawn.x,
        y: cfg.playerSpawn.y,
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
      platforms: cfg.createPlatforms(),
      stars: Array.from({ length: 65 }, (_, i) => ({
        x: (i * 173 + 29) % Eclipsr.CONFIG.VIRTUAL_WIDTH,
        y: (i * 71 + 13) % 280,
        radius: (i % 3) * 0.55 + 0.7,
        twinkleOffset: i * 0.65,
      })),
      heatSources: cfg.createHeatSources(),
      shadowZones: cfg.createHazards(),
      particles: [],
      shockwaves: [],
      exit: {
        x: cfg.exit.x,
        y: cfg.exit.y,
        width: cfg.exit.width,
        height: cfg.exit.height,
        unlocked: false,
      },
    };
  }

  Eclipsr.createInitialState = createInitialState;
})(window);
