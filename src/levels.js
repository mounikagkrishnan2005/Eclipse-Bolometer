(function (global) {
  "use strict";

  const Eclipsr = (global.Eclipsr = global.Eclipsr || {});

  let unlockedLevel = 1;

  const LEVELS = {
    1: {
      name: "Tutorial Chamber",
      objective: "Map all 3 hidden heat sources to unlock the Exit",
      playerSpawn: { x: 90, y: 430 },
      exit: { x: 868, y: 422, width: 44, height: 70 },
      createPlatforms: () => [
        { x: 0, y: 492, width: 460, height: 48, kind: "floor" },
        { x: 460, y: 492, width: 80, height: 20, kind: "unstable", triggered: false, timer: 2.0, removed: false },
        { x: 540, y: 492, width: 80, height: 20, kind: "unstable", triggered: false, timer: 2.0, removed: false },
        { x: 620, y: 492, width: 340, height: 48, kind: "floor" },
        { x: 0, y: 255, width: 24, height: 237, kind: "wall" },
        { x: 936, y: 255, width: 24, height: 237, kind: "wall" },
        { x: 180, y: 392, width: 200, height: 16, kind: "balcony" },
        { x: 430, y: 318, width: 220, height: 16, kind: "walkway" },
        { x: 690, y: 245, width: 190, height: 14, kind: "balcony" },
      ],
      createHeatSources: () => [
        { id: "hs-1", x: 145, y: 445, radius: 14, intensity: 24.5, reveal: 0, detected: false },
        { id: "hs-2", x: 540, y: 280, radius: 14, intensity: 28.0, reveal: 0, detected: false },
        { id: "hs-3", x: 785, y: 210, radius: 15, intensity: 31.4, reveal: 0, detected: false },
      ],
      createHazards: () => [],
    },
    2: {
      name: "Moving Penumbra Chamber",
      objective: "Map all 5 hidden heat sources while navigating moving shadows",
      playerSpawn: { x: 90, y: 430 },
      exit: { x: 868, y: 422, width: 44, height: 70 },
      createPlatforms: () => [
        { x: 0, y: 492, width: 220, height: 48, kind: "floor" },
        { x: 220, y: 492, width: 75, height: 20, kind: "unstable", triggered: false, timer: 2.0, removed: false },
        { x: 295, y: 492, width: 75, height: 20, kind: "unstable", triggered: false, timer: 2.0, removed: false },
        { x: 370, y: 492, width: 210, height: 48, kind: "floor" },
        { x: 580, y: 492, width: 75, height: 20, kind: "unstable", triggered: false, timer: 2.0, removed: false },
        { x: 655, y: 492, width: 75, height: 20, kind: "unstable", triggered: false, timer: 2.0, removed: false },
        { x: 730, y: 492, width: 230, height: 48, kind: "floor" },
        { x: 0, y: 255, width: 24, height: 237, kind: "wall" },
        { x: 936, y: 255, width: 24, height: 237, kind: "wall" },
        { x: 55, y: 392, width: 175, height: 16, kind: "balcony" },
        { x: 730, y: 392, width: 175, height: 16, kind: "balcony" },
        { x: 310, y: 332, width: 120, height: 16, kind: "walkway" },
        { x: 430, y: 332, width: 100, height: 16, kind: "unstable", triggered: false, timer: 2.0, removed: false },
        { x: 530, y: 332, width: 120, height: 16, kind: "walkway" },
        { x: 110, y: 245, width: 170, height: 14, kind: "balcony" },
        { x: 680, y: 245, width: 170, height: 14, kind: "balcony" },
        { x: 385, y: 176, width: 190, height: 14, kind: "walkway" },
      ],
      createHeatSources: () => [
        { id: "hs-1", x: 140, y: 445, radius: 14, intensity: 24.5, reveal: 0, detected: false },
        { id: "hs-2", x: 475, y: 445, radius: 14, intensity: 27.0, reveal: 0, detected: false },
        { id: "hs-3", x: 195, y: 210, radius: 14, intensity: 29.5, reveal: 0, detected: false },
        { id: "hs-4", x: 765, y: 210, radius: 15, intensity: 31.4, reveal: 0, detected: false },
        { id: "hs-5", x: 480, y: 140, radius: 16, intensity: 36.8, reveal: 0, detected: false },
      ],
      createHazards: () => [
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
    },
  };

  function getLevelConfig(level) {
    return LEVELS[level] || LEVELS[1];
  }

  function unlockNextLevel(completedLevel) {
    if (completedLevel >= unlockedLevel && LEVELS[completedLevel + 1]) {
      unlockedLevel = completedLevel + 1;
    }
    return unlockedLevel;
  }

  function getUnlockedLevel() {
    return unlockedLevel;
  }

  Eclipsr.levels = {
    getLevelConfig,
    unlockNextLevel,
    getUnlockedLevel,
  };
})(window);
