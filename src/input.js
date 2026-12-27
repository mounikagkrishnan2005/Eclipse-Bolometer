(function (global) {
  "use strict";

  const Eclipsr = (global.Eclipsr = global.Eclipsr || {});

  const keys = Object.create(null);
  const justPressed = Object.create(null);

  function initInput() {
    global.addEventListener("keydown", (event) => {
      const code = event.code;
      if (
        code === "Space" ||
        code === "ArrowUp" ||
        code === "ArrowDown" ||
        code === "ArrowLeft" ||
        code === "ArrowRight"
      ) {
        event.preventDefault();
      }
      if (!keys[code]) {
        justPressed[code] = true;
      }
      keys[code] = true;
    });

    global.addEventListener("keyup", (event) => {
      keys[event.code] = false;
    });

    global.addEventListener("blur", () => {
      for (const code of Object.keys(keys)) {
        keys[code] = false;
      }
    });
  }

  function isDown(code) {
    return Boolean(keys[code]);
  }

  function consumePress(code) {
    if (justPressed[code]) {
      justPressed[code] = false;
      return true;
    }
    return false;
  }

  function clearFramePresses() {
    for (const code of Object.keys(justPressed)) {
      justPressed[code] = false;
    }
  }

  Eclipsr.input = {
    init: initInput,
    isDown,
    consumePress,
    clearFramePresses,
  };
})(window);
