(function (global) {
  "use strict";

  const Eclipsr = (global.Eclipsr = global.Eclipsr || {});

  function bootstrap() {
    const canvas = document.getElementById("game-canvas");
    if (!canvas) {
      return;
    }

    Eclipsr.input.init(canvas);
    const engine = Eclipsr.createEngine(canvas);
    engine.start();

    const menuMain = document.getElementById("menu-main");
    const menuLevels = document.getElementById("menu-levels");
    const menuHowto = document.getElementById("menu-howto");
    const btnLvl2 = document.getElementById("btn-lvl-2");

    function showPanel(panel) {
      menuMain.classList.add("hidden");
      menuLevels.classList.add("hidden");
      menuHowto.classList.add("hidden");
      panel.classList.remove("hidden");
    }

    document.getElementById("btn-play").addEventListener("click", () => {
      engine.startLevel(1);
    });

    document.getElementById("btn-levels").addEventListener("click", () => {
      const unlocked = Eclipsr.levels.getUnlockedLevel();
      btnLvl2.disabled = unlocked < 2;
      btnLvl2.textContent =
        unlocked >= 2
          ? "Level 2: Moving Penumbra Chamber"
          : "Level 2: Moving Penumbra Chamber (Locked)";
      showPanel(menuLevels);
    });

    document.getElementById("btn-howto").addEventListener("click", () => {
      showPanel(menuHowto);
    });

    document.getElementById("btn-levels-back").addEventListener("click", () => {
      showPanel(menuMain);
    });

    document.getElementById("btn-howto-back").addEventListener("click", () => {
      showPanel(menuMain);
    });

    document.getElementById("btn-lvl-1").addEventListener("click", () => {
      engine.startLevel(1);
    });

    btnLvl2.addEventListener("click", () => {
      if (Eclipsr.levels.getUnlockedLevel() >= 2) {
        engine.startLevel(2);
      }
    });

    document.getElementById("btn-next-level").addEventListener("click", () => {
      engine.startLevel(2);
    });

    document.getElementById("btn-restart-level").addEventListener("click", () => {
      engine.startLevel(engine.getCurrentLevel());
    });

    document.getElementById("btn-main-menu").addEventListener("click", () => {
      showPanel(menuMain);
      engine.showMainMenu();
    });

    const btnMute = document.getElementById("btn-mute");
    const syncMuteIcon = () => {
      btnMute.textContent = Eclipsr.audio.isMuted() ? "🔇" : "🔊";
    };
    btnMute.addEventListener("click", () => {
      Eclipsr.audio.ensureContext();
      Eclipsr.audio.toggleMute();
      syncMuteIcon();
    });
    window.addEventListener("keydown", (e) => {
      if (e.code === "KeyM") {
        Eclipsr.audio.ensureContext();
        Eclipsr.audio.toggleMute();
        syncMuteIcon();
      }
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bootstrap);
  } else {
    bootstrap();
  }
})(window);
