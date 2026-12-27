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
      const cfg = CONFIG.PLAYER;
      const moveLeft = input.isDown("ArrowLeft") || input.isDown("KeyA");
      const moveRight = input.isDown("ArrowRight") || input.isDown("KeyD");
      const jumpHeld =
        input.isDown("Space") ||
        input.isDown("ArrowUp") ||
        input.isDown("KeyW");
      const jumpPressed =
        input.consumePress("Space") ||
        input.consumePress("ArrowUp") ||
        input.consumePress("KeyW");

      // Horizontal acceleration & friction
      const dir = (moveRight ? 1 : 0) - (moveLeft ? 1 : 0);
      if (dir !== 0) {
        p.facing = dir;
        const accel = p.onGround ? cfg.ACCEL : cfg.AIR_ACCEL;
        p.vx += dir * accel * dt;
        if (Math.abs(p.vx) > cfg.MOVE_SPEED) {
          p.vx = dir * cfg.MOVE_SPEED;
        }
      } else {
        const decel = (p.onGround ? cfg.FRICTION : cfg.AIR_DRAG) * dt;
        if (Math.abs(p.vx) <= decel) {
          p.vx = 0;
        } else {
          p.vx -= Math.sign(p.vx) * decel;
        }
      }

      // Coyote time & jump buffer for beginner-friendly responsiveness
      p.coyoteTimer = p.onGround ? cfg.COYOTE_TIME : Math.max(0, p.coyoteTimer - dt);
      p.jumpBufferTimer = jumpPressed
        ? cfg.JUMP_BUFFER
        : Math.max(0, p.jumpBufferTimer - dt);

      if (p.jumpBufferTimer > 0 && p.coyoteTimer > 0) {
        p.vy = cfg.JUMP_VELOCITY;
        p.onGround = false;
        p.coyoteTimer = 0;
        p.jumpBufferTimer = 0;
        Eclipsr.audio.playJump();
      }

      // Variable jump height when releasing jump early
      if (!jumpHeld && p.vy < -180) {
        p.vy *= 0.55;
      }

      // Gravity
      p.vy = Math.min(p.vy + CONFIG.GRAVITY * dt, cfg.MAX_FALL_SPEED);

      // Horizontal movement & solid wall/platform collision
      p.x += p.vx * dt;
      if (p.x < 0) {
        p.x = 0;
        p.vx = 0;
      } else if (p.x + p.width > CONFIG.VIRTUAL_WIDTH) {
        p.x = CONFIG.VIRTUAL_WIDTH - p.width;
        p.vx = 0;
      }

      for (const plat of state.platforms) {
        if (plat.removed) {
          continue;
        }
        const overlapX = p.x < plat.x + plat.width && p.x + p.width > plat.x;
        const overlapY = p.y < plat.y + plat.height && p.y + p.height > plat.y;
        if (overlapX && overlapY) {
          if (p.vx > 0) {
            p.x = plat.x - p.width;
          } else if (p.vx < 0) {
            p.x = plat.x + plat.width;
          }
          p.vx = 0;
        }
      }

      // Vertical movement, landing detection & ceiling collision
      const wasOnGround = p.onGround;
      p.y += p.vy * dt;
      p.onGround = false;

      for (const plat of state.platforms) {
        if (plat.removed) {
          continue;
        }
        const overlapX = p.x < plat.x + plat.width && p.x + p.width > plat.x;
        const overlapY = p.y < plat.y + plat.height && p.y + p.height > plat.y;
        if (overlapX && overlapY) {
          if (p.vy >= 0) {
            p.y = plat.y - p.height;
            p.vy = 0;
            p.onGround = true;
            if (!wasOnGround) {
              Eclipsr.audio.playLand();
            }
            if (plat.kind === "unstable" && !plat.triggered) {
              plat.triggered = true;
              Eclipsr.audio.playUnstableWarn();
            }
          } else if (p.vy < 0) {
            p.y = plat.y + plat.height;
            p.vy = 0;
          }
        }
      }

      // Update animation state & timer
      if (!p.onGround) {
        p.animState = "jump";
      } else if (Math.abs(p.vx) > 12) {
        p.animState = "walk";
      } else {
        p.animState = "idle";
      }
      p.animTimer += dt;
    }

    function updateBolometer(dt) {
      const p = state.player;
      const b = state.bolometer;
      const originX = p.x + p.width / 2;
      const originY = p.y + p.height - 22;

      b.aimAngle = Math.atan2(input.mouse.y - originY, input.mouse.x - originX);
      b.scanning = input.mouse.down;
      Eclipsr.audio.setScanning(b.scanning && state.status === "PLAYING");

      // Face toward the mouse cursor when aiming/scanning
      if (Math.abs(input.mouse.x - originX) > 4) {
        p.facing = input.mouse.x >= originX ? 1 : -1;
      }

      // Adjust scanning range via mouse wheel or Q/E keys
      const wheel = input.consumeWheelDelta();
      if (wheel !== 0) {
        b.range -= Math.sign(wheel) * 20;
      }
      if (input.isDown("KeyE")) {
        b.range += 140 * dt;
      }
      if (input.isDown("KeyQ")) {
        b.range -= 140 * dt;
      }
      b.range = Math.max(b.minRange, Math.min(b.maxRange, b.range));
    }

    function normalizeAngle(angle) {
      while (angle > Math.PI) angle -= Math.PI * 2;
      while (angle < -Math.PI) angle += Math.PI * 2;
      return angle;
    }

    function spawnParticles(x, y, color, count, speed = 70, gravity = 180) {
      if (state.particles.length > 120) return;
      for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const mag = speed * (0.4 + Math.random() * 0.6);
        state.particles.push({
          x,
          y,
          vx: Math.cos(angle) * mag,
          vy: Math.sin(angle) * mag - 25,
          life: 0.45 + Math.random() * 0.35,
          maxLife: 0.8,
          size: 1.8 + Math.random() * 2,
          color,
          gravity,
        });
      }
    }

    function updateParticles(dt) {
      for (let i = state.particles.length - 1; i >= 0; i--) {
        const pt = state.particles[i];
        pt.life -= dt;
        if (pt.life <= 0) {
          state.particles.splice(i, 1);
          continue;
        }
        pt.vy += pt.gravity * dt;
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
      }

      for (let i = state.shockwaves.length - 1; i >= 0; i--) {
        const sw = state.shockwaves[i];
        sw.life -= dt;
        sw.radius += 95 * dt;
        if (sw.life <= 0) {
          state.shockwaves.splice(i, 1);
        }
      }
    }
    function getShadowZoneAt(x, y) {
        if (
          x >= zone.x &&
          x <= zone.x + zone.width &&
          y >= zone.y &&
          y <= zone.y + zone.height
        ) {
          return zone;
        }
      }
      return { kind: "penumbra", scanSpeed: 1.0, sensitivity: 1.0 };
    }

    function updateHeatSources(dt) {
      const p = state.player;
      const b = state.bolometer;
      const originX = p.x + p.width / 2;
      const originY = p.y + p.height - 22;
      const spread = 0.22;
      let liveReading = 0;

      for (const hs of state.heatSources) {
        const dx = hs.x - originX;
        const dy = hs.y - originY;
        const dist = Math.hypot(dx, dy);
        const angleDiff = Math.abs(normalizeAngle(Math.atan2(dy, dx) - b.aimAngle));
        const inBeam = b.scanning && dist <= b.range && angleDiff <= spread;
        const zone = getShadowZoneAt(hs.x, hs.y);

        if (inBeam) {
          hs.reveal = Math.min(1, hs.reveal + 0.85 * zone.scanSpeed * dt);
          liveReading +=
            hs.intensity * zone.sensitivity * (1 - dist / (b.range * 1.2));
          if (Math.random() < 0.25) {
            spawnParticles(hs.x, hs.y, "#ff9c38", 1, 28, -30);
          }
          if (hs.reveal >= 1 && !hs.detected) {
            hs.detected = true;
            state.score += 100;
            state.feedbackText = `✓ THERMAL SOURCE MAPPED (+100)`;
            state.feedbackTimer = 2.0;
            spawnParticles(hs.x, hs.y, "#4ff6ff", 14, 110, 60);
            state.shockwaves.push({ x: hs.x, y: hs.y, radius: hs.radius, life: 0.45, maxLife: 0.45 });
            Eclipsr.audio.playDetect();
          }
        } else if (!hs.detected) {
          hs.reveal = Math.max(0, hs.reveal - 0.25 * dt);
        }
      }

      b.reading = b.scanning ? Math.min(b.maxReading, liveReading) : 0;
    }

    function updateShadowZones(dt) {
    function getShadowZoneAt(x, y) {
        if (!zone.vx) {
          continue;
        }
        zone.x += zone.vx * dt;
        if (zone.x <= zone.minX) {
          zone.x = zone.minX;
          zone.vx = Math.abs(zone.vx);
        } else if (zone.x >= zone.maxX) {
          zone.x = zone.maxX;
          zone.vx = -Math.abs(zone.vx);
        }
      }
    }

    function updateUnstableTiles(dt) {
      for (const plat of state.platforms) {
        if (plat.kind !== "unstable" || !plat.triggered || plat.removed) {
          continue;
        }
        plat.timer -= dt;
        if (plat.timer <= 0) {
          plat.timer = 0;
          plat.removed = true;
          spawnParticles(plat.x + plat.width / 2, plat.y + 8, "#ff9c38", 12, 95, 320);
          Eclipsr.audio.playCollapse();
        }
      }
    }

    function updateTutorialAndExit() {
      const p = state.player;
      const allMapped = state.heatSources.every((hs) => hs.detected);

      if (allMapped) {
        state.exit.unlocked = true;
        state.tutorialStep = 4;
      } else if (state.tutorialStep === 0 && Math.abs(p.vx) > 20) {
        state.tutorialStep = 1;
      } else if (state.tutorialStep === 1 && !p.onGround) {
        state.tutorialStep = 2;
      } else if (state.tutorialStep === 2 && state.bolometer.scanning) {
        state.tutorialStep = 3;
      }

      if (state.exit.unlocked) {
        const e = state.exit;
        const overlap =
          p.x < e.x + e.width &&
          p.x + p.width > e.x &&
          p.y < e.y + e.height &&
          p.y + p.height > e.y;
        if (overlap) {
          Eclipsr.levels.unlockNextLevel(state.level);
          Eclipsr.audio.setScanning(false);
          Eclipsr.audio.playLevelComplete();
          if (state.level === 1) {
            state.status = "LEVEL_COMPLETE";
            showStatusOverlay(
              "CHAMBER 1 CLEARED",
              "LEVEL COMPLETE",
              "All 3 thermal sources mapped!",
              true
            );
          } else {
            state.status = "FINAL_VICTORY";
            showStatusOverlay(
              "OBSERVATORY SURVEY COMPLETE",
              "FINAL VICTORY",
              `All chambers mapped! Final Score: ${state.score}`,
              false
            );
          }
        }
      }
    }

    function showStatusOverlay(subtitle, title, message, showNext) {
      const overlay = document.getElementById("status-overlay");
      if (!overlay) return;
      document.getElementById("status-subtitle").textContent = subtitle;
      document.getElementById("status-title").textContent = title;
      document.getElementById("status-message").textContent = message;
      document.getElementById("btn-next-level").style.display = showNext
        ? "block"
        : "none";
      overlay.classList.remove("hidden");
    }

    function hideOverlays() {
      const menu = document.getElementById("menu-overlay");
      const status = document.getElementById("status-overlay");
      if (menu) menu.classList.add("hidden");
      if (status) status.classList.add("hidden");
    }

    function showMainMenu() {
      state = Eclipsr.createInitialState(1);
      state.status = "TITLE";
      const menu = document.getElementById("menu-overlay");
      const status = document.getElementById("status-overlay");
      if (status) status.classList.add("hidden");
      if (menu) menu.classList.remove("hidden");
    }

    function resetLevel(targetLevel = state.level) {
      state = Eclipsr.createInitialState(targetLevel);
      state.status = "PLAYING";
      hideOverlays();
    }

    function update(dt) {
      state.elapsedTime += dt;

      if (state.status === "TITLE") {
        input.clearFramePresses();
        return;
      }

      if (input.consumePress("KeyR")) {
        resetLevel(state.level);
        input.clearFramePresses();
        return;
      }

      if (
        state.status === "LEVEL_COMPLETE" ||
        state.status === "GAME_OVER" ||
        state.status === "FINAL_VICTORY"
      ) {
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

      if (state.player.y > CONFIG.VIRTUAL_HEIGHT + 40) {
        state.status = "GAME_OVER";
        Eclipsr.audio.setScanning(false);
        Eclipsr.audio.playGameOver();
        showStatusOverlay(
          "SIGNAL LOST",
          "GAME OVER",
          "You fell outside the observatory chamber.",
          false
        );
        input.clearFramePresses();
        return;
      }

      updatePlayer(dt);
      updateBolometer(dt);
      updateShadowZones(dt);
      updateHeatSources(dt);
      updateUnstableTiles(dt);
      updateParticles(dt);
      updateTutorialAndExit();
      if (state.feedbackTimer > 0) {
        state.feedbackTimer = Math.max(0, state.feedbackTimer - dt);
      }
      input.clearFramePresses();
    }

    function renderSky() {
      const w = CONFIG.VIRTUAL_WIDTH;
      const h = CONFIG.VIRTUAL_HEIGHT;

      // Deep night sky visible through the observatory dome slit
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, CONFIG.COLORS.SKY_TOP);
      grad.addColorStop(0.55, CONFIG.COLORS.SKY_MID);
      grad.addColorStop(1, CONFIG.COLORS.SKY_BOTTOM);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // Distant stars
      for (const star of state.stars) {
        const alpha =
          0.35 + 0.5 * Math.sin(state.elapsedTime * 2 + star.twinkleOffset);
        ctx.fillStyle = `rgba(215, 232, 255, ${alpha.toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(star.x, star.y, star.radius, 0, Math.PI * 2);
        ctx.fill();
      }

      // Eclipse sun & corona
      const cx = w * 0.66;
      const cy = 108;
      const r = 38;
      const corona = ctx.createRadialGradient(cx, cy, r * 0.85, cx, cy, r * 2.4);
      corona.addColorStop(0, "rgba(255, 156, 56, 0.65)");
      corona.addColorStop(0.45, "rgba(138, 79, 255, 0.22)");
      corona.addColorStop(1, "rgba(255, 156, 56, 0)");
      ctx.fillStyle = corona;
      ctx.beginPath();
      ctx.arc(cx, cy, r * 2.4, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = CONFIG.COLORS.ECLIPSE_CORE;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = "rgba(255, 156, 56, 0.7)";
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    function renderObservatoryBackground() {
      const w = CONFIG.VIRTUAL_WIDTH;
      const h = CONFIG.VIRTUAL_HEIGHT;

      // Dome-shaped ceiling framing the night sky
      ctx.fillStyle = CONFIG.COLORS.DOME_OUTER;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(w, 0);
      ctx.lineTo(w, 255);
      ctx.quadraticCurveTo(w * 0.5, 40, 0, 255);
      ctx.closePath();
      ctx.fill();

      // Inner dome arch ribs
      ctx.strokeStyle = CONFIG.COLORS.DOME_RIB;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, 255);
      ctx.quadraticCurveTo(w * 0.5, 40, w, 255);
      ctx.stroke();

      // Lower chamber walls
      ctx.fillStyle = CONFIG.COLORS.CHAMBER_WALL;
      ctx.fillRect(0, 255, 76, h - 255);
      ctx.fillRect(w - 76, 255, 76, h - 255);

      // Mysterious arched chambers / alcoves in the background
      const alcoves = [
        { x: 115, y: 382, w: 64, h: 110, glow: "rgba(79, 246, 255, 0.14)" },
        { x: 781, y: 382, w: 64, h: 110, glow: "rgba(255, 156, 56, 0.14)" },
        { x: 448, y: 374, w: 64, h: 118, glow: "rgba(138, 79, 255, 0.18)" },
      ];
      for (const a of alcoves) {
        ctx.fillStyle = CONFIG.COLORS.CHAMBER_ALCOVE;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y + a.h);
        ctx.lineTo(a.x, a.y + 28);
        ctx.arc(a.x + a.w / 2, a.y + 28, a.w / 2, Math.PI, 0);
        ctx.lineTo(a.x + a.w, a.y + a.h);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = a.glow;
        ctx.fillRect(a.x + 12, a.y + 26, a.w - 24, a.h - 26);
      }

      // Scientific equipment: main observatory telescope
      ctx.save();
      ctx.translate(480, 492);
      ctx.fillStyle = "#181e36";
      ctx.fillRect(-28, -56, 56, 56);
      ctx.rotate(-0.55);
      ctx.fillStyle = "#2b355c";
      ctx.fillRect(-14, -145, 28, 120);
      ctx.fillStyle = CONFIG.COLORS.PLATFORM_TRIM;
      ctx.fillRect(-16, -148, 32, 8);
      ctx.fillStyle = CONFIG.COLORS.PLATFORM_TOP;
      ctx.fillRect(-10, -140, 20, 4);
      ctx.restore();

      // Scientific equipment: glowing bolometer console on left floor
      ctx.fillStyle = "#171d36";
      ctx.fillRect(265, 448, 54, 44);
      ctx.fillStyle = CONFIG.COLORS.PLATFORM_TOP;
      ctx.fillRect(273, 456, 22, 10);
      ctx.fillStyle = CONFIG.COLORS.PLATFORM_TRIM;
      ctx.fillRect(301, 456, 10, 10);
    }

    function renderPlatforms() {
      for (const plat of state.platforms) {
        if (plat.removed) {
          continue;
        }

        let drawX = plat.x;
        let drawY = plat.y;
        if (plat.kind === "unstable" && plat.triggered) {
          const intensity = 1 + (2 - plat.timer) * 1.5;
          drawX += (Math.random() - 0.5) * intensity * 2;
          drawY += (Math.random() - 0.5) * intensity * 1.5;
        }

        ctx.fillStyle = CONFIG.COLORS.PLATFORM_FILL;
        ctx.fillRect(drawX, drawY, plat.width, plat.height);

        if (plat.kind === "unstable") {
          const flash =
            plat.triggered && Math.floor(state.elapsedTime * 14) % 2 === 0;
          ctx.fillStyle = flash ? "#ff4d4d" : CONFIG.COLORS.PLATFORM_TRIM;
          ctx.fillRect(drawX, drawY, plat.width, 3);

          // Warning cracks
          ctx.strokeStyle = plat.triggered ? "#ff9c38" : "rgba(255, 156, 56, 0.45)";
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(drawX + plat.width * 0.25, drawY + 2);
          ctx.lineTo(drawX + plat.width * 0.32, drawY + plat.height * 0.6);
          ctx.lineTo(drawX + plat.width * 0.28, drawY + plat.height);
          ctx.moveTo(drawX + plat.width * 0.68, drawY + 2);
          ctx.lineTo(drawX + plat.width * 0.62, drawY + plat.height * 0.55);
          ctx.lineTo(drawX + plat.width * 0.72, drawY + plat.height);
          ctx.stroke();
        } else if (plat.kind === "floor") {
          // Tiled observatory floor
          ctx.fillStyle = CONFIG.COLORS.PLATFORM_TOP;
          ctx.fillRect(plat.x, plat.y, plat.width, 3);
          ctx.strokeStyle = "rgba(79, 246, 255, 0.12)";
          ctx.lineWidth = 1;
          for (let tx = 48; tx < plat.width; tx += 48) {
            ctx.beginPath();
            ctx.moveTo(plat.x + tx, plat.y + 3);
            ctx.lineTo(plat.x + tx, plat.y + plat.height);
            ctx.stroke();
          }
        } else if (plat.kind === "wall") {
          // Solid side pillar
          ctx.fillStyle = "#252c4a";
          ctx.fillRect(plat.x, plat.y, plat.width, plat.height);
          ctx.fillStyle = CONFIG.COLORS.PLATFORM_TRIM;
          ctx.fillRect(plat.x, plat.y, plat.width, 4);
        } else if (plat.kind === "walkway") {
          // Elevated walkway with cyan rail & posts
          ctx.fillStyle = CONFIG.COLORS.PLATFORM_TOP;
          ctx.fillRect(plat.x, plat.y, plat.width, 3);
          ctx.fillStyle = "rgba(79, 246, 255, 0.35)";
          for (let px = 16; px < plat.width; px += 44) {
            ctx.fillRect(plat.x + px, plat.y - 8, 2, 8);
          }
          ctx.fillRect(plat.x + 16, plat.y - 8, plat.width - 32, 1.5);
        } else if (plat.kind === "balcony") {
          // Metallic balcony with underside beam & orange corner accents
          ctx.fillStyle = CONFIG.COLORS.PLATFORM_TOP;
          ctx.fillRect(plat.x, plat.y, plat.width, 3);
          ctx.fillStyle = "#2e375c";
          ctx.fillRect(plat.x, plat.y + plat.height - 3, plat.width, 3);
          ctx.fillStyle = CONFIG.COLORS.PLATFORM_TRIM;
          ctx.fillRect(plat.x + 4, plat.y + 5, 6, 4);
          ctx.fillRect(plat.x + plat.width - 10, plat.y + 5, 6, 4);
        }
      }
    }

    function renderPlayer() {
      const p = state.player;
      const t = p.animTimer;
      const isWalking = p.animState === "walk";
      const isJumping = p.animState === "jump";

      // Subtle vertical bob for idle/walk
      const bodyBob = isWalking
        ? Math.abs(Math.sin(t * 14)) * -2.5
        : p.animState === "idle"
          ? Math.sin(t * 3) * 1.2
          : 0;

      const stride = isWalking ? Math.sin(t * 14) * 5 : 0;

      ctx.save();
      // Anchor at player center-bottom for clean directional mirroring
      ctx.translate(p.x + p.width / 2, p.y + p.height);
      ctx.scale(p.facing, 1);

      // Legs / boots
      ctx.fillStyle = "#161b30";
      if (isJumping) {
        ctx.fillRect(-8, -11, 6, 9);
        ctx.fillRect(2, -13, 6, 8);
      } else {
        ctx.fillRect(-7 + stride * 0.6, -10, 6, 10);
        ctx.fillRect(1 - stride * 0.6, -10, 6, 10);
      }

      // Scientist lab coat & torso
      ctx.save();
      ctx.translate(0, bodyBob);

      ctx.fillStyle = "#dce6ff";
      ctx.fillRect(-10, -30, 20, 21);

      // Coat lapel / inner suit
      ctx.fillStyle = "#263052";
      ctx.fillRect(-3, -29, 7, 16);

      // Head
      ctx.fillStyle = "#ffd7b5";
      ctx.fillRect(-7, -41, 14, 11);

      // Hair / cap
      ctx.fillStyle = "#1d2238";
      ctx.fillRect(-8, -43, 16, 4);

      // Glowing cyan observatory goggles
      ctx.fillStyle = CONFIG.COLORS.PLAYER_FILL;
      ctx.fillRect(1, -38, 7, 4);

      // Arm + Handheld Umbra-Penumbra Bolometer (aimed toward mouse cursor)
      const localAim =
        p.facing === 1 ? state.bolometer.aimAngle : Math.PI - state.bolometer.aimAngle;
      ctx.save();
      ctx.translate(3, -22);
      ctx.rotate(localAim);

      // Forearm
      ctx.fillStyle = "#dce6ff";
      ctx.fillRect(0, -2, 10, 5);

      // Bolometer body
      ctx.fillStyle = "#2b355c";
      ctx.fillRect(8, -5, 9, 10);

      // Parabolic sensor dish (facing forward)
      ctx.strokeStyle = CONFIG.COLORS.PLAYER_ACCENT;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(19, 0, 6, -Math.PI * 0.45, Math.PI * 0.45);
      ctx.stroke();

      // Umbra-Penumbra glowing core indicator
      const pulse = 0.65 + 0.35 * Math.sin(t * 6);
      ctx.fillStyle = `rgba(79, 246, 255, ${pulse.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(18, 0, 2.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
      ctx.restore();
      ctx.restore();
    }

    function renderShadowRegions() {
    function getShadowZoneAt(x, y) {
        const grad = ctx.createLinearGradient(
          zone.x,
          0,
          zone.x + zone.width,
          0
        );
        if (zone.kind === "umbra") {
          grad.addColorStop(0, "rgba(3, 4, 12, 0)");
          grad.addColorStop(0.18, "rgba(3, 4, 12, 0.58)");
          grad.addColorStop(0.82, "rgba(3, 4, 12, 0.58)");
          grad.addColorStop(1, "rgba(3, 4, 12, 0)");
        } else {
          grad.addColorStop(0, "rgba(42, 32, 82, 0)");
          grad.addColorStop(0.15, "rgba(42, 32, 82, 0.28)");
          grad.addColorStop(0.85, "rgba(42, 32, 82, 0.28)");
          grad.addColorStop(1, "rgba(42, 32, 82, 0)");
        }
        ctx.fillStyle = grad;
        ctx.fillRect(zone.x, zone.y, zone.width, zone.height);
      }
    }

    function renderExit() {
      const e = state.exit;
      ctx.fillStyle = e.unlocked ? "rgba(79, 246, 255, 0.2)" : "rgba(255, 156, 56, 0.08)";
      ctx.fillRect(e.x, e.y, e.width, e.height);

      ctx.strokeStyle = e.unlocked ? CONFIG.COLORS.PLAYER_FILL : "#4b557a";
      ctx.lineWidth = 2;
      ctx.strokeRect(e.x, e.y, e.width, e.height);

      ctx.fillStyle = e.unlocked ? CONFIG.COLORS.PLAYER_FILL : CONFIG.COLORS.HUD_MUTED;
      ctx.font = "600 10px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(e.unlocked ? "EXIT" : "LOCKED", e.x + e.width / 2, e.y - 6);
    }

    function renderHeatSources() {
      for (const hs of state.heatSources) {
        if (hs.reveal <= 0.01) {
          continue;
        }

        const alpha = hs.reveal;
        const pulse = 1 + 0.12 * Math.sin(state.elapsedTime * 5 + hs.x);
        const outerR = hs.radius * 1.9 * pulse;

        const glow = ctx.createRadialGradient(hs.x, hs.y, 2, hs.x, hs.y, outerR);
        glow.addColorStop(0, `rgba(255, 156, 56, ${(0.9 * alpha).toFixed(2)})`);
        glow.addColorStop(0.5, `rgba(255, 94, 56, ${(0.45 * alpha).toFixed(2)})`);
        glow.addColorStop(1, "rgba(255, 156, 56, 0)");

        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(hs.x, hs.y, outerR, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = `rgba(255, 220, 140, ${alpha.toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(hs.x, hs.y, 4.5, 0, Math.PI * 2);
        ctx.fill();

        if (hs.detected) {
          ctx.strokeStyle = "rgba(79, 246, 255, 0.9)";
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(hs.x, hs.y, hs.radius + 4, 0, Math.PI * 2);
          ctx.stroke();

          // Permanent mapped diamond reticle & label
          ctx.fillStyle = CONFIG.COLORS.PLAYER_FILL;
          ctx.font = "600 10px system-ui, sans-serif";
          ctx.textAlign = "center";
          ctx.fillText(`MAPPED ${hs.intensity.toFixed(1)}W`, hs.x, hs.y - hs.radius - 8);
        } else {
          // Circular scanning progress indicator
          const startAngle = -Math.PI / 2;
          const endAngle = startAngle + Math.PI * 2 * hs.reveal;
          ctx.strokeStyle = "rgba(255, 156, 56, 0.25)";
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc(hs.x, hs.y, hs.radius + 5, 0, Math.PI * 2);
          ctx.stroke();

          ctx.strokeStyle = CONFIG.COLORS.PLAYER_FILL;
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc(hs.x, hs.y, hs.radius + 5, startAngle, endAngle);
          ctx.stroke();
        }
      }
    }

    function renderParticles() {
      for (const pt of state.particles) {
        const alpha = Math.max(0, pt.life / pt.maxLife);
        ctx.globalAlpha = alpha;
        ctx.fillStyle = pt.color;
        ctx.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size);
      }
      ctx.globalAlpha = 1;

      for (const sw of state.shockwaves) {
        const alpha = Math.max(0, sw.life / sw.maxLife);
        ctx.strokeStyle = `rgba(79, 246, 255, ${alpha.toFixed(2)})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(sw.x, sw.y, sw.radius, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    function renderScanningBeam() {
      const b = state.bolometer;
      if (!b.scanning || state.status !== "PLAYING") {
        return;
      }

      const p = state.player;
      const originX = p.x + p.width / 2;
      const originY = p.y + p.height - 22;
      const spread = 0.22; // ~25 deg cone

      ctx.save();
      ctx.translate(originX, originY);
      ctx.rotate(b.aimAngle);

      const grad = ctx.createRadialGradient(0, 0, 12, 0, 0, b.range);
      grad.addColorStop(0, "rgba(79, 246, 255, 0.48)");
      grad.addColorStop(0.65, "rgba(79, 246, 255, 0.16)");
      grad.addColorStop(1, "rgba(255, 156, 56, 0)");

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(16, 0);
      ctx.arc(0, 0, b.range, -spread, spread);
      ctx.closePath();
      ctx.fill();

      // Center guide ray
      ctx.strokeStyle = "rgba(79, 246, 255, 0.65)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(16, 0);
      ctx.lineTo(b.range, 0);
      ctx.stroke();

      ctx.restore();
    }

    function renderCrosshair() {
      if (state.status !== "PLAYING") {
        return;
      }
      const mx = input.mouse.x;
      const my = input.mouse.y;
      const active = state.bolometer.scanning;

      ctx.save();
      ctx.translate(mx, my);
      ctx.strokeStyle = active ? CONFIG.COLORS.PLAYER_ACCENT : CONFIG.COLORS.PLAYER_FILL;
      ctx.lineWidth = 1.5;

      ctx.beginPath();
      ctx.arc(0, 0, active ? 11 : 8, 0, Math.PI * 2);
      ctx.stroke();

      // Crosshair ticks
      ctx.beginPath();
      ctx.moveTo(-14, 0);
      ctx.lineTo(-5, 0);
      ctx.moveTo(5, 0);
      ctx.lineTo(14, 0);
      ctx.moveTo(0, -14);
      ctx.lineTo(0, -5);
      ctx.moveTo(0, 5);
      ctx.lineTo(0, 14);
      ctx.stroke();
      ctx.restore();
    }

    function renderHUD() {
      const w = CONFIG.VIRTUAL_WIDTH;
      const h = CONFIG.VIRTUAL_HEIGHT;
      const mappedCount = state.heatSources.filter((hs) => hs.detected).length;
      const totalCount = state.heatSources.length;
      const pZone = getShadowZoneAt(
        state.player.x + state.player.width / 2,
        state.player.y + state.player.height / 2
      );
      const zoneLabel =
        state.shadowZones.length === 0
          ? "ILLUMINATED"
          : pZone.kind.toUpperCase();

      // Top-left compact astronomical status panel
      ctx.fillStyle = "rgba(7, 9, 19, 0.72)";
      ctx.fillRect(14, 12, 248, 62);
      ctx.strokeStyle = "rgba(79, 246, 255, 0.35)";
      ctx.lineWidth = 1;
      ctx.strokeRect(14, 12, 248, 62);

      ctx.fillStyle = CONFIG.COLORS.PLAYER_FILL;
      ctx.font = "700 12px system-ui, sans-serif";
      ctx.textAlign = "left";
      ctx.fillText(`LVL ${state.level}: ${state.levelName.toUpperCase()}`, 24, 30);

      ctx.fillStyle = CONFIG.COLORS.HUD_TEXT;
      ctx.font = "600 12px system-ui, sans-serif";
      ctx.fillText(`MAPPED: ${mappedCount} / ${totalCount}`, 24, 48);

      ctx.fillStyle =
        zoneLabel === "UMBRA"
          ? "#98a2d6"
          : zoneLabel === "PENUMBRA"
            ? "#b48cff"
            : CONFIG.COLORS.ECLIPSE_CORONA;
      ctx.fillText(`SHADOW: ${zoneLabel}`, 24, 65);

      // Top-right bolometer telemetry & scan progress panel
      ctx.fillStyle = "rgba(7, 9, 19, 0.72)";
      ctx.fillRect(w - 252, 12, 238, 62);
      ctx.strokeStyle = "rgba(79, 246, 255, 0.35)";
      ctx.strokeRect(w - 252, 12, 238, 62);

      ctx.fillStyle = CONFIG.COLORS.HUD_TEXT;
      ctx.font = "600 12px system-ui, sans-serif";
      ctx.fillText(
        `BOLOMETER: ${state.bolometer.reading.toFixed(1)} W/m²`,
        w - 242,
        30
      );
      ctx.fillStyle = CONFIG.COLORS.HUD_MUTED;
      ctx.fillText(`RANGE: ${Math.round(state.bolometer.range)}px`, w - 242, 47);

      // Active scan progress bar
      const activeScan = state.heatSources.reduce(
        (max, hs) => (!hs.detected && hs.reveal > max ? hs.reveal : max),
        0
      );
      ctx.fillStyle = "rgba(255, 255, 255, 0.12)";
      ctx.fillRect(w - 242, 56, 218, 8);
      ctx.fillStyle =
        activeScan > 0 ? CONFIG.COLORS.ECLIPSE_CORONA : CONFIG.COLORS.PLAYER_FILL;
      ctx.fillRect(w - 242, 56, 218 * activeScan, 8);

      // Tutorial prompt (Level 1)
      if (state.status === "PLAYING" && state.level === 1) {
        const prompts = [
          "STEP 1: Move Left / Right using A / D or Arrow Keys",
          "STEP 2: Press SPACE, W, or Up Arrow to Jump",
          "STEP 3: Aim with Mouse & hold LEFT CLICK to scan",
          "STEP 4: Map all 3 hidden heat sources to unlock the Exit",
          "EXIT UNLOCKED! Walk into the glowing cyan Exit Door",
        ];
        ctx.fillStyle = CONFIG.COLORS.ECLIPSE_CORONA;
        ctx.font = "600 13px system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(prompts[state.tutorialStep] || "", w / 2, 28);
      }

      // Unstable platform warning feedback
      const unstable = state.platforms.find(
        (p) => p.kind === "unstable" && p.triggered && !p.removed
      );
      if (unstable && state.status === "PLAYING") {
        ctx.fillStyle = "rgba(255, 77, 77, 0.88)";
        ctx.font = "700 13px system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(
          `⚠ UNSTABLE TILE: ${unstable.timer.toFixed(1)}s`,
          w / 2,
          52
        );
      } else if (state.feedbackTimer > 0 && state.status === "PLAYING") {
        ctx.fillStyle = CONFIG.COLORS.PLAYER_FILL;
        ctx.font = "700 13px system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(state.feedbackText, w / 2, 52);
      }

      // Bottom-center unobtrusive control strip
      if (state.status === "PLAYING") {
        ctx.fillStyle = "rgba(7, 9, 19, 0.65)";
        ctx.fillRect(w / 2 - 260, h - 24, 520, 18);
        ctx.fillStyle = CONFIG.COLORS.HUD_MUTED;
        ctx.font = "500 11px system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(
          "A/D Move  •  SPACE Jump  •  Mouse+LMB Scan  •  Wheel/Q-E Range  •  R Restart  •  P Pause",
          w / 2,
          h - 11
        );
      }

      if (state.status === "TITLE") {
        return;
      } else if (state.status === "PAUSED") {
        ctx.fillStyle = "rgba(7, 9, 19, 0.55)";
        ctx.fillRect(0, 0, CONFIG.VIRTUAL_WIDTH, CONFIG.VIRTUAL_HEIGHT);
        ctx.fillStyle = CONFIG.COLORS.HUD_TEXT;
        ctx.font = "700 32px system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("PAUSED", CONFIG.VIRTUAL_WIDTH / 2, CONFIG.VIRTUAL_HEIGHT / 2);
      } else if (state.status === "LEVEL_COMPLETE") {
        ctx.fillStyle = "rgba(7, 9, 19, 0.7)";
        ctx.fillRect(0, 0, CONFIG.VIRTUAL_WIDTH, CONFIG.VIRTUAL_HEIGHT);
        ctx.fillStyle = CONFIG.COLORS.PLAYER_FILL;
        ctx.font = "700 36px system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(
          `LEVEL ${state.level} COMPLETE`,
          CONFIG.VIRTUAL_WIDTH / 2,
          CONFIG.VIRTUAL_HEIGHT / 2 - 14
        );
        ctx.fillStyle = CONFIG.COLORS.HUD_TEXT;
        ctx.font = "500 16px system-ui, sans-serif";
        ctx.fillText(
          state.level === 1
            ? "All thermal sources mapped! Press ENTER or SPACE for Level 2"
            : "Observatory mapped! Press ENTER or SPACE to Play Again",
          CONFIG.VIRTUAL_WIDTH / 2,
          CONFIG.VIRTUAL_HEIGHT / 2 + 22
        );
      }
    }

    function render() {
      renderSky();
      renderObservatoryBackground();
      renderShadowRegions();
      renderPlatforms();
      renderExit();
      renderHeatSources();
      renderParticles();
      renderScanningBeam();
      renderPlayer();
      renderCrosshair();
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

    return {
      start,
      stop,
      startLevel: resetLevel,
      showMainMenu,
      getCurrentLevel: () => state.level,
    };
  }

  Eclipsr.createEngine = createEngine;
})(window);
