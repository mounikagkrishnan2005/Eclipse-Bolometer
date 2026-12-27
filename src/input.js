(function (global) {
  "use strict";

  const Eclipsr = (global.Eclipsr = global.Eclipsr || {});

  const keys = Object.create(null);
  const justPressed = Object.create(null);
  const mouse = {
    x: 480,
    y: 270,
    down: false,
    wheelDelta: 0,
  };

  function initInput(canvas) {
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
      mouse.down = false;
    });

    if (canvas) {
      const updateMousePos = (event) => {
        const rect = canvas.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) {
          return;
        }
        mouse.x =
          ((event.clientX - rect.left) / rect.width) *
          Eclipsr.CONFIG.VIRTUAL_WIDTH;
        mouse.y =
          ((event.clientY - rect.top) / rect.height) *
          Eclipsr.CONFIG.VIRTUAL_HEIGHT;
      };

      canvas.addEventListener("mousemove", updateMousePos);
      canvas.addEventListener("mousedown", (event) => {
        if (event.button === 0) {
          updateMousePos(event);
          mouse.down = true;
        }
      });
      global.addEventListener("mouseup", (event) => {
        if (event.button === 0) {
          mouse.down = false;
        }
      });
      canvas.addEventListener(
        "wheel",
        (event) => {
          event.preventDefault();
          mouse.wheelDelta += event.deltaY;
        },
        { passive: false }
      );
    }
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

  function consumeWheelDelta() {
    const delta = mouse.wheelDelta;
    mouse.wheelDelta = 0;
    return delta;
  }

  Eclipsr.input = {
    init: initInput,
    isDown,
    consumePress,
    clearFramePresses,
    mouse,
    consumeWheelDelta,
  };
})(window);
