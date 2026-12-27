(function (global) {
  "use strict";

  const Eclipsr = (global.Eclipsr = global.Eclipsr || {});

  let ctx = null;
  let masterGain = null;
  let muted = false;
  let ambientStarted = false;
  let scanOsc = null;
  let scanGain = null;

  function ensureContext() {
    if (!ctx) {
      const AudioCtx = global.AudioContext || global.webkitAudioContext;
      if (!AudioCtx) return null;
      ctx = new AudioCtx();
      masterGain = ctx.createGain();
      masterGain.gain.value = muted ? 0 : 0.35;
      masterGain.connect(ctx.destination);
    }
    if (ctx.state === "suspended") {
      ctx.resume();
    }
    if (!ambientStarted) {
      startAmbient();
    }
    return ctx;
  }

  function startAmbient() {
    if (!ctx || ambientStarted) return;
    ambientStarted = true;

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 260;

    const ambGain = ctx.createGain();
    ambGain.gain.value = 0.08;

    const osc1 = ctx.createOscillator();
    osc1.type = "sine";
    osc1.frequency.value = 55;

    const osc2 = ctx.createOscillator();
    osc2.type = "triangle";
    osc2.frequency.value = 82.5;

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(ambGain);
    ambGain.connect(masterGain);

    osc1.start();
    osc2.start();
  }

  function playTone(freq, endFreq, duration, type = "sine", volume = 0.2) {
    const c = ensureContext();
    if (!c || muted) return;

    const now = c.currentTime;
    const osc = c.createOscillator();
    const gain = c.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }

    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(masterGain);
    osc.start(now);
    osc.stop(now + duration);
  }

  function playJump() {
    playTone(220, 480, 0.14, "triangle", 0.18);
  }

  function playLand() {
    playTone(130, 65, 0.08, "sine", 0.16);
  }

  function playDetect() {
    playTone(523.25, 783.99, 0.16, "sine", 0.22);
    setTimeout(() => playTone(783.99, 1046.5, 0.22, "sine", 0.2), 90);
  }

  function playUnstableWarn() {
    playTone(340, 280, 0.1, "square", 0.09);
  }

  function playCollapse() {
    playTone(140, 42, 0.28, "sawtooth", 0.18);
  }

  function playLevelComplete() {
    [440, 554.37, 659.25, 880].forEach((f, i) => {
      setTimeout(() => playTone(f, f, 0.22, "triangle", 0.2), i * 85);
    });
  }

  function playGameOver() {
    [330, 277.18, 220].forEach((f, i) => {
      setTimeout(() => playTone(f, f * 0.9, 0.24, "sawtooth", 0.14), i * 110);
    });
  }

  function setScanning(active) {
    const c = ensureContext();
    if (!c) return;

    if (active && !muted) {
      if (!scanOsc) {
        scanOsc = c.createOscillator();
        scanGain = c.createGain();
        scanOsc.type = "sine";
        scanOsc.frequency.value = 185;
        scanGain.gain.value = 0.05;
        scanOsc.connect(scanGain);
        scanGain.connect(masterGain);
        scanOsc.start();
      }
    } else if (scanOsc) {
      scanOsc.stop();
      scanOsc.disconnect();
      scanGain.disconnect();
      scanOsc = null;
      scanGain = null;
    }
  }

  function toggleMute() {
    muted = !muted;
    if (masterGain && ctx) {
      masterGain.gain.setValueAtTime(muted ? 0 : 0.35, ctx.currentTime);
    }
    if (muted) {
      setScanning(false);
    }
    return muted;
  }

  function isMuted() {
    return muted;
  }

  Eclipsr.audio = {
    ensureContext,
    playJump,
    playLand,
    playDetect,
    playUnstableWarn,
    playCollapse,
    playLevelComplete,
    playGameOver,
    setScanning,
    toggleMute,
    isMuted,
  };
})(window);
