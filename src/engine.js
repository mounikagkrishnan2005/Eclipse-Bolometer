(function (global) {
  "use strict";

  const Eclipsr = (global.Eclipsr = global.Eclipsr || {});

  function createEngine(canvas) {
    const ctx = canvas.getContext("2d");
    const { CONFIG, input } = Eclipsr;
    let state = Eclipsr.createInitialState();
    let lastTimestamp = 0;
    let rafId = null;

    function resizeCanvas() {
      const parent = canvas.parentElement;
      const maxWidth = parent ? parent.clientWidth : global.innerWidth;
      const maxHeight = parent ? parent.clientHeight : global.innerHeight;

      let displayWidth = maxWidth;
      let displayHeight = displayWidth / CONFIG.ASPECT_RATIO;

      if (displayHeight > maxHeight) {
        displayHeight = maxHeight;
        displayWidth = displayHeight * CONFIG.ASPECT_RATIO;
      }

      const dpr = Math.min(global.devicePixelRatio || 1, 2);
      canvas.style.width = `${Math.floor(displayWidth)}px`;
      canvas.style.height = `${Math.floor(displayHeight)}px`;
      canvas.width = Math.floor(CONFIG.VIRTUAL_WIDTH * dpr);
      canvas.height = Math.floor(CONFIG.VIRTUAL_HEIGHT * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function updatePlayer(dt) {
      const p = state.player;
      const moveLeft = input.isDown("ArrowLeft") || input.isDown("KeyA");
      const moveRight = input.isDown("ArrowRight") || input.isDown("KeyD");
      const jumpPressed =
        input.consumePress("Space") ||
        input.consumePress("ArrowUp") ||
        input.consumePress("KeyW");

      p.vx = 0;
      if (moveLeft) {
        p.vx -= CONFIG.PLAYER.MOVE_SPEED;
        p.facing = -1;
      }
      if (moveRight) {
        p.vx += CONFIG.PLAYER.MOVE_SPEED;
        p.facing = 1;
      }

      if (jumpPressed && p.onGround) {
        p.vy = CONFIG.PLAYER.JUMP_VELOCITY;
        p.onGround = false;
      }

      p.vy = Math.min(
        p.vy + CONFIG.GRAVITY * dt,
        CONFIG.PLAYER.MAX_FALL_SPEED
      );

      // Horizontal movement & world bounds
      p.x += p.vx * dt;
      p.x = Math.max(0, Math.min(CONFIG.VIRTUAL_WIDTH - p.width, p.x));

      // Vertical movement & platform collisions
      const prevBottom = p.y + p.height;
      p.y += p.vy * dt;
      p.onGround = false;

      for (const plat of state.platforms) {
        const withinX = p.x + p.width > plat.x && p.x < plat.x + plat.width;
        const crossedTop =
          p.vy >= 0 && prevBottom <= plat.y && p.y + p.height >= plat.y;

        if (withinX && crossedTop) {
          p.y = plat.y - p.height;
          p.vy = 0;
          p.onGround = true;
        }
      }
    }

    function update(dt) {
      state.elapsedTime += dt;

      if (state.status === "TITLE") {
        if (input.consumePress("Enter") || input.consumePress("Space")) {
          state.status = "PLAYING";
        }
        input.clearFramePresses();
        return;
      }

      if (input.consumePress("KeyP") || input.consumePress("Escape")) {
        state.status = state.status === "PLAYING" ? "PAUSED" : "PLAYING";
      }

      if (state.status === "PAUSED") {
        input.clearFramePresses();
        return;
      }

      updatePlayer(dt);
      input.clearFramePresses();
    }

    function renderSky() {
      const grad = ctx.createLinearGradient(0, 0, 0, CONFIG.VIRTUAL_HEIGHT);
      grad.addColorStop(0, CONFIG.COLORS.SKY_TOP);
      grad.addColorStop(1, CONFIG.COLORS.SKY_BOTTOM);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, CONFIG.VIRTUAL_WIDTH, CONFIG.VIRTUAL_HEIGHT);

      // Stars
      for (const star of state.stars) {
        const alpha =
          0.35 + 0.45 * Math.sin(state.elapsedTime * 2 + star.twinkleOffset);
        ctx.fillStyle = `rgba(230, 236, 255, ${alpha.toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(star.x, star.y, star.radius, 0, Math.PI * 2);
        ctx.fill();
      }

      // Eclipse sun & moon
      const cx = CONFIG.VIRTUAL_WIDTH * 0.78;
      const cy = 115;
      const r = 42;
      const corona = ctx.createRadialGradient(cx, cy, r * 0.85, cx, cy, r * 2.1);
      corona.addColorStop(0, "rgba(255, 179, 71, 0.55)");
      corona.addColorStop(1, "rgba(255, 179, 71, 0)");
      ctx.fillStyle = corona;
      ctx.beginPath();
      ctx.arc(cx, cy, r * 2.1, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = CONFIG.COLORS.ECLIPSE_CORE;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    }

    function renderPlatforms() {
      for (const plat of state.platforms) {
        ctx.fillStyle = CONFIG.COLORS.PLATFORM_FILL;
        ctx.fillRect(plat.x, plat.y, plat.width, plat.height);
        ctx.fillStyle = CONFIG.COLORS.PLATFORM_TOP;
        ctx.fillRect(plat.x, plat.y, plat.width, 4);
      }
    }

    function renderPlayer() {
      const p = state.player;
      ctx.fillStyle = CONFIG.COLORS.PLAYER_FILL;
      ctx.fillRect(p.x, p.y, p.width, p.height);

      // Visor / facing indicator
      ctx.fillStyle = CONFIG.COLORS.PLAYER_ACCENT;
      const visorX = p.facing > 0 ? p.x + p.width - 10 : p.x + 2;
      ctx.fillRect(visorX, p.y + 8, 8, 6);
    }

    function renderHUD() {
      ctx.fillStyle = CONFIG.COLORS.HUD_TEXT;
      ctx.font = "600 14px system-ui, sans-serif";
      ctx.textAlign = "left";
      ctx.fillText(
        `BOLOMETER: ${state.bolometer.reading.toFixed(1)} W/m²`,
        20,
        28
      );
      ctx.fillStyle = CONFIG.COLORS.HUD_MUTED;
      ctx.fillText(`SCORE: ${state.score}`, 20, 48);

      if (state.status === "TITLE") {
        ctx.fillStyle = "rgba(7, 9, 19, 0.65)";
        ctx.fillRect(0, 0, CONFIG.VIRTUAL_WIDTH, CONFIG.VIRTUAL_HEIGHT);
        ctx.fillStyle = CONFIG.COLORS.HUD_TEXT;
        ctx.font = "700 40px system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(
          CONFIG.TITLE,
          CONFIG.VIRTUAL_WIDTH / 2,
          CONFIG.VIRTUAL_HEIGHT / 2 - 16
        );
        ctx.fillStyle = CONFIG.COLORS.ECLIPSE_CORONA;
        ctx.font = "500 16px system-ui, sans-serif";
        ctx.fillText(
          "Press ENTER or SPACE to Start  •  WASD / Arrows to Move & Jump",
          CONFIG.VIRTUAL_WIDTH / 2,
          CONFIG.VIRTUAL_HEIGHT / 2 + 24
        );
      } else if (state.status === "PAUSED") {
        ctx.fillStyle = "rgba(7, 9, 19, 0.55)";
        ctx.fillRect(0, 0, CONFIG.VIRTUAL_WIDTH, CONFIG.VIRTUAL_HEIGHT);
        ctx.fillStyle = CONFIG.COLORS.HUD_TEXT;
        ctx.font = "700 32px system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("PAUSED", CONFIG.VIRTUAL_WIDTH / 2, CONFIG.VIRTUAL_HEIGHT / 2);
      }
    }

    function render() {
      renderSky();
      renderPlatforms();
      renderPlayer();
      renderHUD();
    }

    function loop(timestamp) {
      if (!lastTimestamp) {
        lastTimestamp = timestamp;
      }
      const rawDt = (timestamp - lastTimestamp) / 1000;
      const dt = Math.min(rawDt, CONFIG.MAX_DELTA_SEC);
      lastTimestamp = timestamp;

      update(dt);
      render();

      rafId = global.requestAnimationFrame(loop);
    }

    function start() {
      resizeCanvas();
      global.addEventListener("resize", resizeCanvas);
      rafId = global.requestAnimationFrame(loop);
    }

    function stop() {
      if (rafId !== null) {
        global.cancelAnimationFrame(rafId);
        rafId = null;
      }
      global.removeEventListener("resize", resizeCanvas);
    }

    return { start, stop };
  }

  Eclipsr.createEngine = createEngine;
})(window);
