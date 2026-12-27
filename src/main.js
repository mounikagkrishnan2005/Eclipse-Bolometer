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
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bootstrap);
  } else {
    bootstrap();
  }
})(window);
