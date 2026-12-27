(() => {
  'use strict';

  const canvas = document.getElementById('game-canvas');
  const ctx = canvas.getContext('2d');

  const ui = {
    area: document.getElementById('stat-area'),
    target: document.getElementById('stat-target'),
    ink: document.getElementById('stat-ink'),
    turn: document.getElementById('stat-turn'),
    toast: document.getElementById('status-toast'),
    btnClose: document.getElementById('btn-close-loop'),
    btnCancel: document.getElementById('btn-cancel'),
    btnReset: document.getElementById('btn-reset'),
    btnMute: document.getElementById('btn-mute'),
  };

  // Zero-dependency Web Audio API synthesizer & subtle nautical ambient music
  const SoundEngine = (() => {
    let actx = null;
    let muted = false;
    let musicStarted = false;
    let masterGain = null;

    function ensureCtx() {
      if (!actx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return null;
        actx = new AudioCtx();
        masterGain = actx.createGain();
        masterGain.gain.value = muted ? 0 : 0.25;
        masterGain.connect(actx.destination);
      }
      if (actx.state === 'suspended') actx.resume();
      return actx;
    }

    function tone(freq, dur, type = 'sine', vol = 0.2, slideTo = null) {
      if (muted) return;
      const c = ensureCtx();
      if (!c) return;
      const osc = c.createOscillator();
      const g = c.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, c.currentTime);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, c.currentTime + dur);
      g.gain.setValueAtTime(vol, c.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + dur);
      osc.connect(g);
      g.connect(masterGain);
      osc.start();
      osc.stop(c.currentTime + dur);
    }

    function startMusic() {
      if (musicStarted || muted) return;
      const c = ensureCtx();
      if (!c) return;
      musicStarted = true;
      [110, 164.81, 220].forEach((f) => {
        const osc = c.createOscillator();
        const g = c.createGain();
        osc.type = 'sine';
        osc.frequency.value = f;
        g.gain.value = 0.035;
        osc.connect(g);
        g.connect(masterGain);
        osc.start();
      });
    }

    return {
      startMusic,
      toggleMute() {
        muted = !muted;
        if (masterGain) masterGain.gain.value = muted ? 0 : 0.25;
        if (!muted) startMusic();
        return muted;
      },
      playTick: () => tone(620, 0.04, 'triangle', 0.08, 480),
      playSuccess: () => {
        tone(523.25, 0.16, 'sine', 0.22);
        setTimeout(() => tone(659.25, 0.22, 'sine', 0.22), 90);
      },
      playError: () => tone(160, 0.22, 'sawtooth', 0.16, 110),
      playPhaseShift: () => tone(330, 0.35, 'sine', 0.15, 440),
      playStormWarning: () => tone(130, 0.28, 'triangle', 0.18, 95),
      playLevelComplete: () => {
        [523.25, 659.25, 783.99, 1046.5].forEach((f, i) =>
          setTimeout(() => tone(f, 0.25, 'sine', 0.22), i * 110)
        );
      },
      playGameOver: () => {
        [330, 261.63, 196].forEach((f, i) =>
          setTimeout(() => tone(f, 0.28, 'triangle', 0.2), i * 140)
        );
      },
    };
  })();

  const GRID_SIZE = 32;
  const CELL_SIZE = 48;
  const SNAP_RADIUS = 16;
  const AREA_SCALE = 0.05; // Converts pixel^2 to survey units

  const LEVEL_CONFIGS = {
    1: {
      objectives: [3.0, 5.0, 4.0],
      tolerance: 1.0,
      nodeCount: 6,
      stormCount: 0,
      climateDuration: 15,
      expScale: 1.12,
      conScale: 0.88,
    },
    2: {
      objectives: [4.5, 6.5, 8.0, 5.5],
      tolerance: 1.0,
      nodeCount: 10,
      stormCount: 2,
      climateDuration: 9,
      expScale: 1.22,
      conScale: 0.80,
    },
  };

  const state = {
    width: 0,
    height: 0,
    dpr: 1,
    area: 0,
    targetArea: 1200,
    level: 1,
    completedObjectivesByLevel: {},
    levelObjectives: [3.0, 5.0, 4.0],
    objectiveIndex: 0,
    levelTargetCells: 3.0,
    toleranceCells: 1.0,
    exitUnlocked: false,
    maxInk: 1400,
    ink: 1400,
    turn: 1,
    maxTurns: 8,
    status: 'playing', // 'playing' | 'won' | 'lost'
    polygons: [],
    currentPath: [],
    nodes: [],
    hazards: [],
    storms: [],
    islands: [],
    gridCols: 0,
    gridRows: 0,
    gridCells: [],
    hoveredCell: null,
    planimeter: {
      x: 160,
      y: 160,
      vx: 0,
      vy: 0,
      angle: 0,
      azimuthDeg: 0,
      armLength: 64,
      wheelRadius: 8,
      wheelSpin: 0,
      active: false,
      colliding: false,
    },
    keys: {},
    climate: {
      phase: 'expansion',
      timer: 15,
      duration: 15,
      temperature: 26.0,
      scale: 1.0,
    },
    particles: [],
    pointer: { x: 0, y: 0, active: false },
    toastTimer: 0,
    time: 0,
  };

  function showToast(message, duration = 2.2) {
    ui.toast.textContent = message;
    ui.toast.classList.add('visible');
    state.toastTimer = duration;
  }

  function resizeCanvas() {
    const rect = canvas.parentElement.getBoundingClientRect();
    state.dpr = Math.min(window.devicePixelRatio || 1, 2);
    state.width = Math.max(320, Math.floor(rect.width));
    state.height = Math.max(240, Math.floor(rect.height));

    canvas.width = Math.floor(state.width * state.dpr);
    canvas.height = Math.floor(state.height * state.dpr);
    ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
  }

  function distance(a, b) {
    return Math.hypot(b.x - a.x, b.y - a.y);
  }

  function polygonArea(points) {
    let sum = 0;
    for (let i = 0; i < points.length; i++) {
      const p1 = points[i];
      const p2 = points[(i + 1) % points.length];
      sum += p1.x * p2.y - p2.x * p1.y;
    }
    return Math.abs(sum) * 0.5;
  }

  function segmentsIntersect(a, b, c, d) {
    const ccw = (p1, p2, p3) =>
      (p3.y - p1.y) * (p2.x - p1.x) > (p2.y - p1.y) * (p3.x - p1.x);
    return ccw(a, c, d) !== ccw(b, c, d) && ccw(a, b, c) !== ccw(a, b, d);
  }

  function isSelfIntersecting(points) {
    const n = points.length;
    if (n < 4) return false;
    for (let i = 0; i < n; i++) {
      const a = points[i];
      const b = points[(i + 1) % n];
      for (let j = i + 2; j < n; j++) {
        if (i === 0 && j === n - 1) continue; // adjacent closing edge
        const c = points[j];
        const d = points[(j + 1) % n];
        if (segmentsIntersect(a, b, c, d)) return true;
      }
    }
    return false;
  }

  function polygonCentroid(points) {
    let x = 0;
    let y = 0;
    for (const p of points) {
      x += p.x;
      y += p.y;
    }
    return { x: x / points.length, y: y / points.length };
  }

  function pointInPolygon(pt, points) {
    let inside = false;
    for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
      const xi = points[i].x;
      const yi = points[i].y;
      const xj = points[j].x;
      const yj = points[j].y;
      const intersect =
        yi > pt.y !== yj > pt.y &&
        pt.x < ((xj - xi) * (pt.y - yi)) / (yj - yi + 1e-9) + xi;
      if (intersect) inside = !inside;
    }
    return inside;
  }

  function spawnParticles(x, y, color, count = 14) {
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const speed = 40 + Math.random() * 90;
      state.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 0.6 + Math.random() * 0.4,
        maxLife: 1,
        color,
      });
    }
  }

  function generateMap() {
    state.nodes = [];
    state.hazards = [];
    state.islands = [];
    const pad = 64;
    const w = Math.max(200, state.width - pad * 2);
    const h = Math.max(160, state.height - pad * 2);

    const islandNames = [
      'Isle of Astrolabe',
      'Cape Sextant',
      'Meridian Atoll',
      'Sunken Shoals',
    ];
    for (let i = 0; i < 4; i++) {
      const cx = pad + (0.15 + Math.random() * 0.7) * w;
      const cy = pad + (0.15 + Math.random() * 0.7) * h;
      const baseR = 26 + Math.random() * 26;
      const pts = [];
      const verts = 11;
      for (let v = 0; v < verts; v++) {
        const ang = (Math.PI * 2 * v) / verts;
        const r = baseR * (0.72 + Math.random() * 0.52);
        pts.push({ x: cx + Math.cos(ang) * r, y: cy + Math.sin(ang) * r });
      }
      state.islands.push({
        cx,
        cy,
        points: pts,
        name: islandNames[i % islandNames.length],
      });
    }

    const nodeCount = state.level > 1 ? 10 : 6;
    for (let i = 0; i < nodeCount; i++) {
      state.nodes.push({
        x: pad + Math.random() * w,
        y: pad + Math.random() * h,
        radius: 10,
        bonus: 150,
        captured: false,
      });
    }

    for (let i = 0; i < 3; i++) {
      state.hazards.push({
        x: pad + Math.random() * w,
        y: pad + Math.random() * h,
        radius: 26 + Math.random() * 14,
      });
    }

    state.storms = [];
    if (state.level > 1) {
      for (let i = 0; i < 2; i++) {
        state.storms.push({
          baseX: pad + (0.25 + i * 0.5) * w,
          baseY: pad + 0.5 * h,
          x: pad + (0.25 + i * 0.5) * w,
          y: pad + 0.5 * h,
          ampX: 70 + i * 20,
          ampY: 55 + i * 15,
          freq: 0.45 + i * 0.15,
          phase: i * Math.PI,
          radius: 42,
          spin: 0,
        });
      }
    }

    buildTerritoryGrid();
    state.planimeter.x = Math.round(state.width * 0.5);
    state.planimeter.y = Math.round(state.height * 0.5);
    state.planimeter.angle = -Math.PI * 0.25;
    state.planimeter.colliding = false;
  }

  function buildTerritoryGrid() {
    state.gridCols = Math.max(1, Math.floor(state.width / CELL_SIZE));
    state.gridRows = Math.max(1, Math.floor(state.height / CELL_SIZE));
    state.gridCells = [];

    for (let row = 0; row < state.gridRows; row++) {
      const latFactor = 1 - row / Math.max(1, state.gridRows - 1);
      for (let col = 0; col < state.gridCols; col++) {
        const x = col * CELL_SIZE;
        const y = row * CELL_SIZE;
        const cx = x + CELL_SIZE * 0.5;
        const cy = y + CELL_SIZE * 0.5;

        const nearHazard = state.hazards.some(
          (hz) => distance({ x: cx, y: cy }, hz) <= hz.radius + CELL_SIZE * 0.25
        );
        const temperature = Math.round((4 + latFactor * 24 + (Math.random() * 6 - 3)) * 10) / 10;
        const expansionValue = Math.round((1.0 + latFactor * 0.5 + Math.random() * 0.3) * 100) / 100;
        const contractionValue = Math.round((0.1 + (nearHazard ? 0.35 : Math.random() * 0.2)) * 100) / 100;

        state.gridCells.push({
          col,
          row,
          x,
          y,
          size: CELL_SIZE,
          ownership: nearHazard ? 'hazard' : 'neutral',
          temperature,
          expansionValue,
          contractionValue,
          stormAccessible: !nearHazard,
        });
      }
    }
  }

  function resetGame() {
    state.area = 0;
    state.ink = state.maxInk;
    state.turn = 1;
    state.status = 'playing';
    state.polygons = [];
    state.currentPath = [];
    state.particles = [];
    generateMap();
    syncHUD();
    showToast('New survey started. Plot a closed loop!');
  }

  function syncHUD() {
    ui.area.textContent = Math.round(state.area).toLocaleString();
    ui.target.textContent = state.targetArea.toLocaleString();
    const inkPct = Math.max(0, Math.round((state.ink / state.maxInk) * 100));
    ui.ink.textContent = `${inkPct}%`;
    ui.turn.textContent = String(state.turn);
  }

  function advanceToNextLevel() {
    state.level += 1;
    const cfg = LEVEL_CONFIGS[state.level] || LEVEL_CONFIGS[2];
    state.exitUnlocked = false;
    state.objectiveIndex = state.completedObjectivesByLevel[state.level] || 0;
    state.levelObjectives = [...cfg.objectives];
    state.toleranceCells = cfg.tolerance;
    state.levelTargetCells =
      state.levelObjectives[Math.min(state.objectiveIndex, state.levelObjectives.length - 1)];
    state.climate.duration = cfg.climateDuration;
    state.climate.timer = cfg.climateDuration;
    state.climate.phase = 'expansion';
    state.climate.scale = 1.0;
    state.ink = state.maxInk;
    state.polygons = [];
    state.currentPath = [];
    state.particles = [];
    state.planimeter.active = false;
    generateMap();
    syncHUD();
    showToast(`Level ${state.level}: Shifting Declination Storms & Rapid Thermal Cycles!`, 3.5);
  }

  function closeCurrentLoop() {
    if (state.exitUnlocked) {
      advanceToNextLevel();
      return;
    }
    if (state.status !== 'playing') return;
    if (state.currentPath.length < 3) {
      showToast('Plot at least 3 vertices to close a loop.');
      return;
    }

    const first = state.currentPath[0];
    const last = state.currentPath[state.currentPath.length - 1];
    const closingCost = distance(last, first);

    if (closingCost > state.ink) {
      showToast('Not enough ink to close this loop!');
      return;
    }

    state.ink -= closingCost;
    const pts = [...state.currentPath];
    if (isSelfIntersecting(pts)) {
      state.currentPath = [];
      showToast('Invalid overlapping boundary! Trace cancelled.');
      return;
    }

    const rawArea = polygonArea(pts);
    if (rawArea < CELL_SIZE * CELL_SIZE * 0.25) {
      state.currentPath = [];
      showToast('Enclosed area too small to chart.');
      return;
    }

    state.ink -= closingCost;
    const gridUnits =
      Math.round(((rawArea * state.climate.scale) / (CELL_SIZE * CELL_SIZE)) * 100) / 100;
    const diff = Math.abs(gridUnits - state.levelTargetCells);
    if (diff > state.toleranceCells) {
      state.currentPath = [];
      state.turn += 1;
      syncHUD();
      SoundEngine.playError();
      showToast(
        `Off target: ${gridUnits} cells (Need ${state.levelTargetCells.toFixed(1)} ±${state.toleranceCells}). 0 pts.`
      );
      return;
    }

    let surveyArea = Math.round(rawArea * AREA_SCALE);

    // Check hazard overlap
    const hitsHazard = state.hazards.some((hz) => pointInPolygon(hz, pts));
    if (hitsHazard) {
      surveyArea = Math.round(surveyArea * 0.5);
      showToast('Rival interference! Area halved.');
    }

    // Check captured resource nodes
    let bonus = 0;
    for (const node of state.nodes) {
      if (!node.captured && pointInPolygon(node, pts)) {
        node.captured = true;
        bonus += node.bonus;
        spawnParticles(node.x, node.y, '#f59e0b', 18);
      }
    }

    // Claim territory grid cells inside polygon
    for (const cell of state.gridCells) {
      const center = { x: cell.x + cell.size * 0.5, y: cell.y + cell.size * 0.5 };
      if (cell.stormAccessible && pointInPolygon(center, pts)) {
        cell.ownership = 'player';
      }
    }

    const totalGain = surveyArea + bonus;
    state.area += totalGain;
    state.polygons.push({
      points: pts,
      area: totalGain,
      gridUnits,
      centroid: polygonCentroid(pts),
      hazard: hitsHazard,
    });
    state.currentPath = [];
    state.turn += 1;
    state.objectiveIndex += 1;
    state.completedObjectivesByLevel[state.level] = Math.max(
      state.completedObjectivesByLevel[state.level] || 0,
      state.objectiveIndex
    );
    if (state.objectiveIndex >= state.levelObjectives.length) {
      state.exitUnlocked = true;
      const cen = polygonCentroid(pts);
      spawnParticles(cen.x, cen.y, '#f0c869', 26);
      SoundEngine.playLevelComplete();
      showOutcomeScreen(state.level >= 2 ? 'final_victory' : 'level_complete');
    } else if (state.turn > state.maxTurns || state.ink < 20) {
      SoundEngine.playGameOver();
      showOutcomeScreen('gameover');
    } else {
      SoundEngine.playSuccess();
      state.levelTargetCells = state.levelObjectives[state.objectiveIndex];
      showToast(
        `Objective ${state.objectiveIndex}/${state.levelObjectives.length} complete (+${totalGain} pts)! Next target: ${state.levelTargetCells.toFixed(1)} cells.`
      );
    }

    if (state.area >= state.targetArea) {
      state.status = 'won';
      showToast(`Survey complete! Target reached in ${state.turn - 1} turns.`, 4);
    } else if (state.ink < 40) {
      state.status = 'lost';
      showToast('Out of ink! Press Reset to try again.', 4);
    } else if (bonus > 0) {
      showToast(`+${totalGain} area (+${bonus} node bonus)!`);
    } else if (!hitsHazard) {
      showToast(`+${totalGain} area surveyed.`);
    }

    syncHUD();
  }

  function cancelCurrentPath() {
    if (state.currentPath.length === 0) return;
    // Refund ink for unclosed segments
    for (let i = 1; i < state.currentPath.length; i++) {
      state.ink = Math.min(
        state.maxInk,
        state.ink + distance(state.currentPath[i - 1], state.currentPath[i])
      );
    }
    state.currentPath = [];
    syncHUD();
    showToast('Path cancelled.');
  }

  function getCanvasPoint(evt) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: evt.clientX - rect.left,
      y: evt.clientY - rect.top,
    };
  }

  function handlePointerDown(evt) {
    if (evt.button === 2) {
      cancelCurrentPath();
      return;
    }
    if (state.status !== 'playing') return;

    const pt = getCanvasPoint(evt);

    // Snap to start vertex to close loop
    if (state.currentPath.length >= 3 && distance(pt, state.currentPath[0]) <= SNAP_RADIUS) {
      closeCurrentLoop();
      return;
    }

    if (state.currentPath.length > 0) {
      const prev = state.currentPath[state.currentPath.length - 1];
      const segLen = distance(prev, pt);
      if (segLen < 8) return;
      if (segLen > state.ink) {
        showToast('Not enough ink for that segment!');
        return;
      }
      state.ink -= segLen;
    }

    state.currentPath.push(pt);
    spawnParticles(pt.x, pt.y, '#38bdf8', 6);
    syncHUD();
  }

  function handlePointerMove(evt) {
    const pt = getCanvasPoint(evt);
    state.pointer.x = pt.x;
    state.pointer.y = pt.y;
    state.pointer.active = true;
    const col = Math.floor(pt.x / CELL_SIZE);
    const row = Math.floor(pt.y / CELL_SIZE);
    state.hoveredCell =
      state.gridCells.find((c) => c.col === col && c.row === row) || null;

    // Boundary wheel tracing: capture mouse movement into coordinate points
    if (state.planimeter.active && state.status === 'playing') {
      if (state.planimeter.stormBlocked) {
        showToast('Declination Storm! Tracing blocked.');
        return;
      }
      if (state.currentPath.length === 0) {
        state.currentPath.push(pt);
      } else {
        const first = state.currentPath[0];
        if (state.currentPath.length >= 4 && distance(pt, first) <= SNAP_RADIUS) {
          state.planimeter.active = false;
          closeCurrentLoop();
          return;
        }
        const last = state.currentPath[state.currentPath.length - 1];
        const segLen = distance(last, pt);
        if (segLen >= 18 && segLen <= state.ink) {
          state.currentPath.push(pt);
          state.ink -= segLen;
          syncHUD();
        }
      }
    }
  }

  function update(dt) {
    state.time += dt;

    // Ambient temperature cycle: alternating expansion and contraction phases
    const cl = state.climate;
    cl.timer -= dt;
    if (cl.timer <= 0) {
      cl.phase = cl.phase === 'expansion' ? 'contraction' : 'expansion';
      cl.timer = cl.duration;
      SoundEngine.playPhaseShift();
      showToast(
        cl.phase === 'expansion'
          ? 'Thermal Expansion — Territory boundaries expanding'
          : 'Thermal Contraction — Territory boundaries shrinking'
      );
    }
    const targetScale =
      cl.phase === 'expansion'
        ? state.level === 1 ? 1.12 : 1.22
        : state.level === 1 ? 0.88 : 0.80;
    const targetTemp = cl.phase === 'expansion' ? 31.5 : 11.5;
    cl.scale += (targetScale - cl.scale) * Math.min(1, dt * 0.45);
    cl.temperature += (targetTemp - cl.temperature) * Math.min(1, dt * 0.6);

    // Update dynamic declination storms (predictable sinusoidal orbits)
    for (const st of state.storms) {
      st.x = st.baseX + Math.sin(state.time * st.freq + st.phase) * st.ampX;
      st.y = st.baseY + Math.cos(state.time * st.freq * 0.8 + st.phase) * st.ampY;
      st.spin += dt * 2.2;
      if (Math.random() < 0.35) {
        const ang = Math.random() * Math.PI * 2;
        const r = Math.random() * st.radius * 0.85;
        state.particles.push({
          x: st.x + Math.cos(ang) * r,
          y: st.y + Math.sin(ang) * r,
          vx: Math.cos(ang + 1.4) * 28,
          vy: Math.sin(ang + 1.4) * 28,
          life: 0.45,
          maxLife: 0.45,
          color: Math.random() < 0.5 ? '#d9534f' : '#f0c869',
        });
      }
    }

    // Update azimuth-needle planimeter position (WASD/Arrows), rotation, wheel spin, and collision
    const pm = state.planimeter;
    let ix = 0;
    let iy = 0;
    if (state.keys['ArrowLeft'] || state.keys['KeyA']) ix -= 1;
    if (state.keys['ArrowRight'] || state.keys['KeyD']) ix += 1;
    if (state.keys['ArrowUp'] || state.keys['KeyW']) iy -= 1;
    if (state.keys['ArrowDown'] || state.keys['KeyS']) iy += 1;
    if (ix !== 0 || iy !== 0) {
      const len = Math.hypot(ix, iy);
      ix /= len;
      iy /= len;
    }
    const speed = 220;
    const accel = Math.min(1, dt * 12);
    pm.vx += (ix * speed - pm.vx) * accel;
    pm.vy += (iy * speed - pm.vy) * accel;
    pm.x = Math.max(28, Math.min(state.width - 28, pm.x + pm.vx * dt));
    pm.y = Math.max(28, Math.min(state.height - 28, pm.y + pm.vy * dt));
    pm.wheelSpin += Math.hypot(pm.vx, pm.vy) * dt * 0.08;

    // Keyboard-based angle adjustments (Q/E) or mouse-driven aiming
    let manualRot = 0;
    if (state.keys['KeyQ'] || state.keys['BracketLeft']) manualRot -= 1;
    if (state.keys['KeyE'] || state.keys['BracketRight']) manualRot += 1;

    if (manualRot !== 0 && state.status === 'playing') {
      const delta = manualRot * 1.8 * dt;
      pm.angle += delta;
      pm.wheelSpin += Math.abs(delta) * 2.5;
    } else if (state.pointer.active && state.status === 'playing') {
      const targetAngle = Math.atan2(state.pointer.y - pm.y, state.pointer.x - pm.x);
      let diff = targetAngle - pm.angle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      pm.angle += diff * Math.min(1, dt * 10);
      pm.wheelSpin += Math.abs(diff) * 2.5;
    }
    pm.azimuthDeg = Math.round((((pm.angle * 180) / Math.PI + 90) % 360 + 360) % 360);
    const tipX = pm.x + Math.cos(pm.angle) * pm.armLength;
    const tipY = pm.y + Math.sin(pm.angle) * pm.armLength;
    const margin = 19;
    const outOfBounds =
      tipX < margin || tipX > state.width - margin || tipY < margin || tipY > state.height - margin;
    const hitsHazard = state.hazards.some(
      (hz) => distance({ x: tipX, y: tipY }, hz) <= hz.radius || distance(pm, hz) <= hz.radius
    );
    const hitsStorm = state.storms.some(
      (st) => distance({ x: tipX, y: tipY }, st) <= st.radius || distance(pm, st) <= st.radius
    );
    pm.stormBlocked = hitsStorm;
    if (hitsStorm) {
      pm.vx *= 0.25;
      pm.vy *= 0.25;
      pm.angle += Math.sin(state.time * 14) * 0.12;
    }
    pm.colliding = outOfBounds || hitsHazard || hitsStorm;

    if (state.toastTimer > 0) {
      state.toastTimer -= dt;
      if (state.toastTimer <= 0) {
        ui.toast.classList.remove('visible');
      }
    }

    for (let i = state.particles.length - 1; i >= 0; i--) {
      const p = state.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.94;
      p.vy *= 0.94;
      p.life -= dt;
      if (p.life <= 0) {
        state.particles.splice(i, 1);
      }
    }
  }

  function drawSeaChartBackground() {
    const grad = ctx.createRadialGradient(
      state.width * 0.5,
      state.height * 0.45,
      40,
      state.width * 0.5,
      state.height * 0.5,
      Math.max(state.width, state.height) * 0.75
    );
    grad.addColorStop(0, '#163848');
    grad.addColorStop(0.6, '#10293b');
    grad.addColorStop(1, '#091724');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, state.width, state.height);

    // Subtle animated ocean wave crests
    ctx.strokeStyle = 'rgba(61, 156, 168, 0.14)';
    ctx.lineWidth = 1;
    for (let wy = 48; wy < state.height - 32; wy += 72) {
      ctx.beginPath();
      for (let wx = 24; wx < state.width - 24; wx += 28) {
        const offset = Math.sin(wx * 0.03 + state.time * 1.4 + wy * 0.05) * 3;
        if (wx === 24) ctx.moveTo(wx, wy + offset);
        else ctx.lineTo(wx, wy + offset);
      }
      ctx.stroke();
    }

    // Antique double-ruled neatline border with alternating gold/navy ticks
    const m = 14;
    ctx.strokeStyle = 'rgba(212, 166, 74, 0.55)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(m, m, state.width - m * 2, state.height - m * 2);
    ctx.strokeStyle = 'rgba(242, 229, 198, 0.25)';
    ctx.lineWidth = 1;
    ctx.strokeRect(m + 5, m + 5, state.width - (m + 5) * 2, state.height - (m + 5) * 2);
  }

  function drawGrid() {
    // Fine coordinate grid
    ctx.strokeStyle = 'rgba(61, 156, 168, 0.12)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 0; x <= state.width; x += GRID_SIZE) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, state.height);
    }
    for (let y = 0; y <= state.height; y += GRID_SIZE) {
      ctx.moveTo(0, y);
      ctx.lineTo(state.width, y);
    }
    ctx.stroke();

    // Major Latitude & Longitude graticule lines with degree labels
    const latStep = GRID_SIZE * 4;
    const lonStep = GRID_SIZE * 4;
    ctx.strokeStyle = 'rgba(212, 166, 74, 0.22)';
    ctx.lineWidth = 1;
    ctx.fillStyle = 'rgba(242, 229, 198, 0.55)';
    ctx.font = '10px Georgia, serif';

    let lonDeg = 60;
    for (let x = lonStep; x < state.width - 24; x += lonStep) {
      ctx.beginPath();
      ctx.moveTo(x, 19);
      ctx.lineTo(x, state.height - 19);
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.fillText(`${lonDeg}°W`, x, 30);
      lonDeg -= 15;
    }

    let latDeg = 45;
    for (let y = latStep; y < state.height - 24; y += latStep) {
      ctx.beginPath();
      ctx.moveTo(19, y);
      ctx.lineTo(state.width - 19, y);
      ctx.stroke();
      ctx.textAlign = 'left';
      ctx.fillText(`${latDeg}°N`, 24, y - 4);
      latDeg -= 15;
    }
  }

  function drawIslands() {
    for (const isl of state.islands) {
      // Bathymetric shallow-water halo (ocean teal)
      ctx.beginPath();
      isl.points.forEach((p, idx) => {
        const sx = isl.cx + (p.x - isl.cx) * 1.28;
        const sy = isl.cy + (p.y - isl.cy) * 1.28;
        if (idx === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      });
      ctx.closePath();
      ctx.fillStyle = 'rgba(42, 123, 136, 0.24)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(74, 163, 168, 0.35)';
      ctx.setLineDash([3, 4]);
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.setLineDash([]);

      // Parchment-beige landmass
      ctx.beginPath();
      isl.points.forEach((p, idx) => {
        if (idx === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      });
      ctx.closePath();
      ctx.fillStyle = 'rgba(229, 210, 167, 0.85)';
      ctx.fill();
      ctx.strokeStyle = '#8b6938';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      // Cartographic island label
      ctx.fillStyle = 'rgba(242, 229, 198, 0.78)';
      ctx.font = 'italic 11px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillText(isl.name, isl.cx, isl.cy + 4);
    }
  }

  function drawCompassRose(cx, cy, r) {
    ctx.save();
    ctx.translate(cx, cy);

    // Outer brass degree ring
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(212, 166, 74, 0.55)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, 0, r * 0.82, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(242, 229, 198, 0.25)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // 8-point star (4 cardinal + 4 intercardinal)
    for (let i = 0; i < 8; i++) {
      const ang = (i * Math.PI) / 4;
      const isCardinal = i % 2 === 0;
      const len = isCardinal ? r * 0.92 : r * 0.62;
      const wid = isCardinal ? r * 0.16 : r * 0.11;

      ctx.save();
      ctx.rotate(ang);

      // Left half (parchment)
      ctx.beginPath();
      ctx.moveTo(0, -len);
      ctx.lineTo(-wid, 0);
      ctx.lineTo(0, 0);
      ctx.closePath();
      ctx.fillStyle = isCardinal ? '#f2e5c6' : 'rgba(61, 156, 168, 0.75)';
      ctx.fill();

      // Right half (golden brass)
      ctx.beginPath();
      ctx.moveTo(0, -len);
      ctx.lineTo(wid, 0);
      ctx.lineTo(0, 0);
      ctx.closePath();
      ctx.fillStyle = isCardinal ? '#d4a64a' : '#1b4d5c';
      ctx.fill();

      ctx.restore();
    }

    // Center brass pin
    ctx.beginPath();
    ctx.arc(0, 0, 4, 0, Math.PI * 2);
    ctx.fillStyle = '#f0c869';
    ctx.fill();

    // Cardinal labels
    ctx.fillStyle = '#f0c869';
    ctx.font = 'bold 11px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('N', 0, -r - 10);
    ctx.fillText('S', 0, r + 10);
    ctx.fillText('E', r + 10, 0);
    ctx.fillText('W', -r - 10, 0);

    ctx.restore();

    // Upright azimuth degree readout (0-360°)
    const degText = `${String(pm.azimuthDeg).padStart(3, '0')}°`;
    ctx.fillStyle = 'rgba(12, 27, 42, 0.85)';
    ctx.fillRect(pm.x - 19, pm.y + 30, 38, 16);
    ctx.strokeStyle = 'rgba(212, 166, 74, 0.65)';
    ctx.lineWidth = 1;
    ctx.strokeRect(pm.x - 19, pm.y + 30, 38, 16);
    ctx.fillStyle = '#f0c869';
    ctx.font = 'bold 10px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(degText, pm.x, pm.y + 42);
  }

  function drawPolygons() {
    const s = state.climate.scale;
    for (const poly of state.polygons) {
      ctx.beginPath();
      poly.points.forEach((p, idx) => {
        const sx = poly.centroid.x + (p.x - poly.centroid.x) * s;
        const sy = poly.centroid.y + (p.y - poly.centroid.y) * s;
        if (idx === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      });
      ctx.closePath();

      ctx.fillStyle = poly.hazard
        ? 'rgba(244, 63, 94, 0.16)'
        : 'rgba(16, 185, 129, 0.18)';
      ctx.fill();

      ctx.save();
      ctx.shadowColor = poly.hazard ? '#d9534f' : '#2a9d8f';
      ctx.shadowBlur = 10;
      ctx.strokeStyle = poly.hazard ? '#f43f5e' : '#10b981';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();

      ctx.fillStyle = '#e6eef8';
      ctx.font = '600 12px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`+${poly.area} (${poly.gridUnits} cells)`, poly.centroid.x, poly.centroid.y);
    }
  }

  function drawHazards() {
    for (const hz of state.hazards) {
      const pulse = 1 + Math.sin(state.time * 2.5) * 0.06;
      ctx.beginPath();
      ctx.arc(hz.x, hz.y, hz.radius * pulse, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(244, 63, 94, 0.14)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(244, 63, 94, 0.65)';
      ctx.setLineDash([5, 5]);
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  function drawNodes() {
    for (const node of state.nodes) {
      ctx.beginPath();
      ctx.arc(node.x, node.y, node.radius, 0, Math.PI * 2);
      ctx.fillStyle = node.captured ? '#10b981' : '#f59e0b';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#0b1320';
      ctx.stroke();

      if (!node.captured) {
        ctx.fillStyle = '#f59e0b';
        ctx.font = '600 11px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`+${node.bonus}`, node.x, node.y - 15);
      }
    }
  }

  function drawCurrentPath() {
    if (state.currentPath.length === 0) return;

    ctx.save();
    ctx.beginPath();
    state.currentPath.forEach((p, idx) => {
      if (idx === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    });
    ctx.shadowColor = '#f0c869';
    ctx.shadowBlur = 12;
    ctx.strokeStyle = '#f0c869';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.restore();

    // Preview segment to pointer
    if (state.pointer.active && state.status === 'playing') {
      const last = state.currentPath[state.currentPath.length - 1];
      ctx.beginPath();
      ctx.moveTo(last.x, last.y);
      ctx.lineTo(state.pointer.x, state.pointer.y);
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
      ctx.setLineDash([6, 6]);
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Draw vertices
    state.currentPath.forEach((p, idx) => {
      ctx.beginPath();
      ctx.arc(p.x, p.y, idx === 0 ? 6 : 4, 0, Math.PI * 2);
      ctx.fillStyle = idx === 0 ? '#f59e0b' : '#38bdf8';
      ctx.fill();
    });
  }

  function drawParticles() {
    for (const p of state.particles) {
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawTerritoryGrid() {
    ctx.lineWidth = 1;
    for (const cell of state.gridCells) {
      if (cell.ownership === 'player') {
        ctx.fillStyle = 'rgba(42, 157, 143, 0.16)';
        ctx.fillRect(cell.x, cell.y, cell.size, cell.size);
      } else if (!cell.stormAccessible) {
        ctx.fillStyle = 'rgba(217, 83, 79, 0.10)';
        ctx.fillRect(cell.x, cell.y, cell.size, cell.size);
      }

      ctx.strokeStyle =
        cell === state.hoveredCell
          ? 'rgba(240, 200, 105, 0.75)'
          : 'rgba(212, 166, 74, 0.14)';
      ctx.strokeRect(cell.x, cell.y, cell.size, cell.size);
    }

    if (state.hoveredCell) {
      const c = state.hoveredCell;
      const label = `[${c.col},${c.row}] ${c.ownership.toUpperCase()} | ${c.temperature}°C | Exp:${c.expansionValue} Con:${c.contractionValue} | ${c.stormAccessible ? 'Clear' : 'Storm-Blocked'}`;
      ctx.fillStyle = 'rgba(12, 27, 42, 0.86)';
      ctx.fillRect(20, state.height - 44, Math.min(state.width - 40, 410), 24);
      ctx.strokeStyle = 'rgba(212, 166, 74, 0.6)';
      ctx.strokeRect(20, state.height - 44, Math.min(state.width - 40, 410), 24);
      ctx.fillStyle = '#f2e5c6';
      ctx.font = '11px monospace';
      ctx.textAlign = 'left';
      ctx.fillText(label, 28, state.height - 28);
    }
  }

  function drawPlanimeter() {
    const pm = state.planimeter;
    ctx.save();
    ctx.translate(pm.x, pm.y);

    // Compass reference ring around central pivot
    ctx.beginPath();
    ctx.arc(0, 0, 26, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(212, 166, 74, 0.35)';
    ctx.lineWidth = 1;
    ctx.stroke();
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6;
      const r1 = i % 3 === 0 ? 21 : 23;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r1, Math.sin(a) * r1);
      ctx.lineTo(Math.cos(a) * 26, Math.sin(a) * 26);
      ctx.strokeStyle = i % 3 === 0 ? 'rgba(240, 200, 105, 0.7)' : 'rgba(212, 166, 74, 0.35)';
      ctx.stroke();
    }

    ctx.rotate(pm.angle);

    // Directional sightline indicator
    ctx.beginPath();
    ctx.moveTo(pm.armLength + 6, 0);
    ctx.lineTo(pm.armLength + 34, 0);
    ctx.strokeStyle = pm.colliding ? 'rgba(217, 83, 79, 0.75)' : 'rgba(240, 200, 105, 0.55)';
    ctx.setLineDash([4, 4]);
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.setLineDash([]);

    // Tracing arm (tapered brass bar)
    ctx.beginPath();
    ctx.moveTo(0, -3.5);
    ctx.lineTo(pm.armLength, -1.5);
    ctx.lineTo(pm.armLength, 1.5);
    ctx.lineTo(0, 3.5);
    ctx.closePath();
    ctx.fillStyle = '#d4a64a';
    ctx.fill();
    ctx.strokeStyle = '#6e4e18';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Boundary / integrating wheels (perpendicular to arm)
    for (const side of [-1, 1]) {
      const wy = side * 14;
      ctx.save();
      ctx.translate(18, wy);
      ctx.beginPath();
      ctx.arc(0, 0, pm.wheelRadius, 0, Math.PI * 2);
      ctx.fillStyle = '#9c7429';
      ctx.fill();
      ctx.strokeStyle = '#f0c869';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Rotating spoke
      ctx.rotate(pm.wheelSpin * side);
      ctx.beginPath();
      ctx.moveTo(-pm.wheelRadius + 2, 0);
      ctx.lineTo(pm.wheelRadius - 2, 0);
      ctx.strokeStyle = '#0c1b2a';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.restore();
    }

    // Tracing stylus tip
    if (pm.active) {
      const pulse = 8 + Math.sin(state.time * 6) * 2;
      ctx.beginPath();
      ctx.arc(pm.armLength, 0, pulse, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(61, 156, 168, 0.75)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(pm.armLength, 0, 5, 0, Math.PI * 2);
    ctx.fillStyle = pm.colliding ? '#d9534f' : '#f0c869';
    ctx.fill();
    ctx.strokeStyle = '#0c1b2a';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Azimuth needle (forward gold, tail navy/crimson)
    ctx.beginPath();
    ctx.moveTo(28, 0);
    ctx.lineTo(0, -4);
    ctx.lineTo(0, 4);
    ctx.closePath();
    ctx.fillStyle = pm.colliding ? '#d9534f' : '#f0c869';
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(-20, 0);
    ctx.lineTo(0, -3);
    ctx.lineTo(0, 3);
    ctx.closePath();
    ctx.fillStyle = '#1b4d5c';
    ctx.fill();

    // Central brass pivot hub
    ctx.beginPath();
    ctx.arc(0, 0, 9, 0, Math.PI * 2);
    ctx.fillStyle = '#d4a64a';
    ctx.fill();
    ctx.strokeStyle = '#6e4e18';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, 0, 3.5, 0, Math.PI * 2);
    ctx.fillStyle = '#0c1b2a';
    ctx.fill();

    ctx.restore();

    // Upright azimuth degree readout (0-360°)
    const degText = `${String(pm.azimuthDeg).padStart(3, '0')}°`;
    ctx.fillStyle = 'rgba(12, 27, 42, 0.85)';
    ctx.fillRect(pm.x - 19, pm.y + 30, 38, 16);
    ctx.strokeStyle = 'rgba(212, 166, 74, 0.65)';
    ctx.lineWidth = 1;
    ctx.strokeRect(pm.x - 19, pm.y + 30, 38, 16);
    ctx.fillStyle = '#f0c869';
    ctx.font = 'bold 10px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(degText, pm.x, pm.y + 42);
  }

  function drawNavigationHUD() {
    const cl = state.climate;
    const isExp = cl.phase === 'expansion';
    const pm = state.planimeter;
    const capturedNodes = state.nodes.filter((n) => n.captured).length;

    let liveCells = 0;
    if (state.currentPath.length >= 3) {
      liveCells =
        Math.round(
          ((polygonArea(state.currentPath) * cl.scale) / (CELL_SIZE * CELL_SIZE)) * 100
        ) / 100;
    }
    const accuracyDiff = Math.abs(liveCells - state.levelTargetCells);
    const onTarget = state.currentPath.length >= 3 && accuracyDiff <= state.toleranceCells;

    const boxW = 310;
    const boxH = 88;
    const boxX = state.width - boxW - 20;
    const boxY = 20;

    ctx.fillStyle = 'rgba(10, 23, 36, 0.90)';
    ctx.fillRect(boxX, boxY, boxW, boxH);
    ctx.strokeStyle = pm.stormBlocked ? '#d9534f' : 'rgba(212, 166, 74, 0.75)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(boxX, boxY, boxW, boxH);

    ctx.fillStyle = '#f0c869';
    ctx.font = 'bold 11px monospace';
    ctx.textAlign = 'left';
    ctx.fillText(`LVL ${state.level}`, boxX + 10, boxY + 18);

    for (let i = 0; i < state.levelObjectives.length; i++) {
      const px = boxX + 64 + i * 16;
      const py = boxY + 14;
      ctx.beginPath();
      ctx.arc(px, py, 5, 0, Math.PI * 2);
      ctx.fillStyle =
        i < state.objectiveIndex ? '#2a9d8f' : i === state.objectiveIndex ? '#f0c869' : '#1b3850';
      ctx.fill();
      ctx.strokeStyle = '#d4a64a';
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    ctx.textAlign = 'right';
    ctx.fillStyle = pm.stormBlocked ? '#ff6b6b' : '#4aa3a8';
    ctx.fillText(
      pm.stormBlocked ? '⚠ STORM BLOCK' : '☀ CLEAR',
      boxX + boxW - 10,
      boxY + 18
    );

    ctx.textAlign = 'left';
    ctx.fillStyle = '#f2e5c6';
    ctx.font = '11px monospace';
    const calcText = state.currentPath.length >= 3 ? `${liveCells.toFixed(1)}c` : '--';
    ctx.fillText(
      `TGT:${state.levelTargetCells.toFixed(1)}c  CALC:${calcText}`,
      boxX + 10,
      boxY + 38
    );
    ctx.textAlign = 'right';
    ctx.fillStyle = onTarget ? '#2a9d8f' : '#b8a98a';
    ctx.fillText(
      `NODES:${capturedNodes}/${state.nodes.length}  AZ:${String(pm.azimuthDeg).padStart(3, '0')}°`,
      boxX + boxW - 10,
      boxY + 38
    );

    ctx.textAlign = 'left';
    ctx.fillStyle = isExp ? '#f0c869' : '#4aa3a8';
    ctx.fillText(
      `${isExp ? 'EXPANSION' : 'CONTRACTION'}  ${cl.temperature.toFixed(1)}°C  ${Math.ceil(cl.timer)}s`,
      boxX + 10,
      boxY + 58
    );

    const barW = boxW - 20;
    const pct = Math.max(0, Math.min(1, cl.timer / cl.duration));
    ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
    ctx.fillRect(boxX + 10, boxY + 66, barW, 6);
    ctx.fillStyle = isExp ? '#f0c869' : '#4aa3a8';
    ctx.fillRect(boxX + 10, boxY + 66, barW * pct, 6);

    if (state.currentPath.length >= 3) {
      ctx.fillStyle = onTarget ? '#2a9d8f' : '#f0c869';
      ctx.font = 'bold 10px monospace';
      ctx.textAlign = 'right';
      ctx.fillText(onTarget ? '✓ IN TARGET RANGE' : 'ADJUST BOUNDARY', boxX + boxW - 10, boxY + 82);
    }
  }

  function drawStorms() {
    for (const st of state.storms) {
      // Predictable orbital path hint
      ctx.beginPath();
      ctx.ellipse(st.baseX, st.baseY, st.ampX, st.ampY, 0, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(217, 83, 79, 0.18)';
      ctx.setLineDash([4, 6]);
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.setLineDash([]);

      // Swirling atmospheric zone
      ctx.save();
      ctx.translate(st.x, st.y);
      ctx.rotate(st.spin);

      const grad = ctx.createRadialGradient(0, 0, 4, 0, 0, st.radius);
      grad.addColorStop(0, 'rgba(217, 83, 79, 0.32)');
      grad.addColorStop(0.7, 'rgba(27, 77, 92, 0.25)');
      grad.addColorStop(1, 'rgba(217, 83, 79, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, st.radius, 0, Math.PI * 2);
      ctx.fill();

      // Rotating spiral arms
      ctx.strokeStyle = 'rgba(240, 200, 105, 0.55)';
      ctx.lineWidth = 1.5;
      for (let a = 0; a < 3; a++) {
        ctx.rotate((Math.PI * 2) / 3);
        ctx.beginPath();
        ctx.arc(st.radius * 0.35, 0, st.radius * 0.45, 0, Math.PI * 0.85);
        ctx.stroke();
      }
      ctx.restore();

      // Visual warning indicator
      ctx.fillStyle = '#f0c869';
      ctx.font = 'bold 10px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('⚠ STORM', st.x, st.y - st.radius - 6);
    }
  }

  function render() {
    ctx.clearRect(0, 0, state.width, state.height);
    drawSeaChartBackground();
    drawGrid();
    drawTerritoryGrid();
    drawIslands();
    drawHazards();
    drawStorms();
    drawPolygons();
    drawNodes();
    drawCurrentPath();
    drawParticles();
    drawPlanimeter();
    drawCompassRose(state.width - 72, state.height - 72, 36);
    drawNavigationHUD();
  }

  let lastTime = performance.now();
  function loop(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    update(dt);
    render();
    requestAnimationFrame(loop);
  }

  // Event bindings
  window.addEventListener('resize', resizeCanvas);
  canvas.addEventListener('pointerdown', handlePointerDown);
  canvas.addEventListener('pointermove', handlePointerMove);
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  window.addEventListener('keydown', (e) => {
    state.keys[e.code] = true;
    if (e.code === 'Space' || e.code === 'Enter') {
      e.preventDefault();
      closeCurrentLoop();
    } else if (e.code === 'Escape') {
      state.planimeter.active = false;
      cancelCurrentPath();
    } else if (e.key === 'r' || e.key === 'R') {
      outcomeModalEl.classList.add('hidden');
      resetGame();
    }
  });

  window.addEventListener('keyup', (e) => {
    state.keys[e.code] = false;
  });

  ui.btnClose.addEventListener('click', closeCurrentLoop);
  ui.btnCancel.addEventListener('click', cancelCurrentPath);
  ui.btnReset.addEventListener('click', resetGame);
  ui.btnMute.addEventListener('click', () => {
    const isMuted = SoundEngine.toggleMute();
    ui.btnMute.textContent = isMuted ? '🔇' : '🔊';
  });

  const TUTORIAL_STEPS = [
    {
      title: '1. Planimeter Controls',
      body: 'Use WASD or Arrow keys to reposition the brass planimeter pivot. Move your mouse (or press Q / E) to aim the 0–360° azimuth needle. Left-click to engage or pause tracing.',
    },
    {
      title: '2. Boundary Tracing',
      body: 'With tracing engaged, guide the stylus around territory grid cells. A glowing golden line marks your path. Return to the starting node or press Space/Enter to close the loop.',
    },
    {
      title: '3. Exact Area Calculation',
      body: 'The shoelace formula converts your enclosed polygon into grid cells. Points and territory are awarded only when your enclosed area matches the level target within tolerance.',
    },
    {
      title: '4. Temperature Cycles',
      body: 'Ambient temperature alternates between Expansion (boundaries grow) and Contraction (boundaries shrink). Watch the top-right Navigation HUD timer and adjust your trace.',
    },
    {
      title: '5. Declination Storms',
      body: 'In advanced charts, swirling Declination Storms orbit along dashed paths. Overlapping a storm distorts your compass needle and temporarily blocks tracing.',
    },
  ];
  let tutorialStep = 0;

  const mainMenuEl = document.getElementById('main-menu');
  const tutorialModalEl = document.getElementById('tutorial-modal');
  const tutStepLabel = document.getElementById('tut-step-label');
  const tutTitle = document.getElementById('tut-title');
  const tutBody = document.getElementById('tut-body');

  const outcomeModalEl = document.getElementById('outcome-modal');
  const outcomeKicker = document.getElementById('outcome-kicker');
  const outcomeTitle = document.getElementById('outcome-title');
  const outcomeBody = document.getElementById('outcome-body');
  const btnOutcomeNext = document.getElementById('btn-outcome-next');

  function showOutcomeScreen(type) {
    state.status = type === 'gameover' ? 'lost' : 'won';
    if (type === 'level_complete') {
      outcomeKicker.textContent = `Level ${state.level} Cleared`;
      outcomeTitle.textContent = 'LEVEL COMPLETE';
      outcomeBody.textContent = `All ${state.levelObjectives.length} territory objectives enclosed! Total Score: ${state.area}.`;
      btnOutcomeNext.style.display = 'inline-block';
    } else if (type === 'final_victory') {
      outcomeKicker.textContent = 'Master Cartographer';
      outcomeTitle.textContent = 'FINAL VICTORY';
      outcomeBody.textContent = `You conquered all sea charts and braved the declination storms! Final Score: ${state.area}.`;
      btnOutcomeNext.style.display = 'none';
    } else {
      outcomeKicker.textContent = 'Expedition Failed';
      outcomeTitle.textContent = 'GAME OVER';
      outcomeBody.textContent = `You ran out of ${state.turn > state.maxTurns ? 'survey attempts' : 'cartography ink'}. Press R or Restart to try again.`;
      btnOutcomeNext.style.display = 'none';
    }
    outcomeModalEl.classList.remove('hidden');
  }

  btnOutcomeNext.addEventListener('click', () => {
    outcomeModalEl.classList.add('hidden');
    advanceToNextLevel();
  });
  document.getElementById('btn-outcome-restart').addEventListener('click', () => {
    outcomeModalEl.classList.add('hidden');
    resetGame();
  });
  document.getElementById('btn-outcome-menu').addEventListener('click', () => {
    outcomeModalEl.classList.add('hidden');
    mainMenuEl.classList.remove('hidden');
  });
    const step = TUTORIAL_STEPS[tutorialStep];
    tutStepLabel.textContent = `Step ${tutorialStep + 1} of ${TUTORIAL_STEPS.length}`;
    tutTitle.textContent = step.title;
    tutBody.textContent = step.body;
  }

  function startLevelFromMenu(lvl) {
    SoundEngine.startMusic();
    mainMenuEl.classList.add('hidden');
    state.level = lvl;
    resetGame();
  }

  document.getElementById('btn-play').addEventListener('click', () => startLevelFromMenu(1));
  document.getElementById('btn-lvl-1').addEventListener('click', () => startLevelFromMenu(1));
  document.getElementById('btn-lvl-2').addEventListener('click', () => startLevelFromMenu(2));
  document.getElementById('btn-how-to-play').addEventListener('click', () => {
    tutorialStep = 0;
    renderTutorialStep();
    tutorialModalEl.classList.remove('hidden');
  });
  document.getElementById('btn-tut-prev').addEventListener('click', () => {
    tutorialStep = (tutorialStep - 1 + TUTORIAL_STEPS.length) % TUTORIAL_STEPS.length;
    renderTutorialStep();
  });
  document.getElementById('btn-tut-next').addEventListener('click', () => {
    tutorialStep = (tutorialStep + 1) % TUTORIAL_STEPS.length;
    renderTutorialStep();
  });
  document.getElementById('btn-tut-close').addEventListener('click', () => {
    tutorialModalEl.classList.add('hidden');
  });

  // Initialize
  resizeCanvas();
  resetGame();
  requestAnimationFrame(loop);
})();
