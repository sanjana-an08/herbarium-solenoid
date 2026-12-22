(() => {
  "use strict";

  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingEnabled = false;

  const scoreEl = document.getElementById("scoreValue");
  const levelEl = document.getElementById("levelValue");
  const pulseEl = document.getElementById("pulseValue");
  const solenoidStatusEl = document.getElementById("solenoidStatus");
  const progressFillEl = document.getElementById("progressFill");
  const progressTextEl = document.getElementById("progressText");
  const vitalityEl = document.getElementById("vitalityValue");
  const pauseBtn = document.getElementById("pauseBtn");
  const restartBtn = document.getElementById("restartBtn");
  const muteBtn = document.getElementById("muteBtn");
  const overlay = document.getElementById("overlay");
  const overlayTitle = document.getElementById("overlayTitle");
  const overlayDesc = document.getElementById("overlayDesc");
  const levelSelectEl = document.getElementById("levelSelect");
  const startBtn = document.getElementById("startBtn");
  const nextLevelBtn = document.getElementById("nextLevelBtn");

  const W = canvas.width;
  const H = canvas.height;

  // Web Audio API synthesizer for gentle botanical chimes
  let audioCtx = null;
  let isMuted = false;

  function playTone(freq, duration = 0.12, type = "sine", gainVal = 0.08) {
    if (isMuted) return;
    try {
      if (!audioCtx) {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        if (!AudioContext) return;
        audioCtx = new AudioContext();
      }
      if (audioCtx.state === "suspended") {
        audioCtx.resume();
      }
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
      gain.gain.setValueAtTime(gainVal, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + duration);
    } catch {
      // Ignore audio errors if blocked by browser policy
    }
  }

  // Ambient conservatory background music (procedural pentatonic chimes)
  let musicTimer = null;
  const musicNotes = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25];
  let musicStep = 0;

  function startMusic() {
    if (musicTimer || isMuted) return;
    musicTimer = setInterval(() => {
      if (!isMuted && state.running && !state.paused) {
        const freq = musicNotes[musicStep % musicNotes.length];
        playTone(freq, 0.45, "sine", 0.025);
        musicStep += 1;
      }
    }, 650);
  }

  function stopMusic() {
    if (musicTimer) {
      clearInterval(musicTimer);
      musicTimer = null;
    }
  }

  muteBtn.addEventListener("click", () => {
    isMuted = !isMuted;
    muteBtn.textContent = isMuted ? "Sound: Off" : "Sound: On";
    if (isMuted) stopMusic();
    else if (state.running) startMusic();
  });

  // Game state
  const state = {
    running: false,
    paused: false,
    victory: false,
    score: 0,
    combo: 1,
    comboTimer: 0,
    level: 1,
    pulseCount: 0,
    vitality: 5,
    time: 0,
    spawnTimer: 0,
    blightTimer: 0,
    pulseCooldown: 0,
    shake: 0
  };

  // Central Glass Terrarium
  const terrarium = {
    x: W / 2,
    y: H / 2 + 12,
    radius: 56,
    bloomGlow: 0
  };

  // Wooden conservatory platforms (used for both rendering and collision)
  const platforms = [
    { x: 28, y: 224, w: 180, h: 16 },
    { x: W - 208, y: 224, w: 180, h: 16 },
    { x: 24, y: H - 56, w: 260, h: 16 },
    { x: W - 284, y: H - 56, w: 260, h: 16 },
    { x: 280, y: 425, w: 96, h: 16, unstable: true, triggered: false, timer: 2.0, collapsed: false, respawnTimer: 0 },
    { x: W - 376, y: 425, w: 96, h: 16, unstable: true, triggered: false, timer: 2.0, collapsed: false, respawnTimer: 0 },
    { x: 220, y: 325, w: 96, h: 16, unstable: true, triggered: false, timer: 2.0, collapsed: false, respawnTimer: 0 },
    { x: W - 316, y: 325, w: 96, h: 16, unstable: true, triggered: false, timer: 2.0, collapsed: false, respawnTimer: 0 },
    { x: 380, y: 170, w: 110, h: 16, moving: true, baseX: 380, rangeX: 90, speed: 1.2, phase: 0, activeFromLevel: 4 },
    { x: 0, y: H - 16, w: W, h: 16, isFloor: true }
  ];

  // Controllable pixel-art player character
  const player = {
    x: W / 2 - 120,
    y: H - 64,
    w: 24,
    h: 36,
    vx: 0,
    vy: 0,
    speed: 290,
    jumpForce: 600,
    gravity: 1350,
    grounded: false,
    facing: 1,
    walkCycle: 0,
    hurtTimer: 0
  };

  // Player-controlled Brass Solenoid (held/guided near player)
  const solenoid = {
    x: W / 2,
    y: H / 2 + 130,
    vx: 0,
    vy: 0,
    radius: 20,
    attracting: false,
    coilAngle: 0
  };

  const keys = new Set();
  const pointer = {
    x: solenoid.x,
    y: solenoid.y,
    active: false,
    down: false
  };

  let spores = [];
  let blights = [];
  let particles = [];
  let pulses = [];
  let floatingTexts = [];
  let switches = [];
  let pinLocks = [];
  let contaminationZones = [];

  // Rhythmic pulse timing & sequence state
  const rhythm = {
    beatInterval: 1.2,
    beatTimer: 0,
    sequence: [0, 1, 2, 3],
    step: 0,
    gateUnlocked: false
  };

  // Decorative conservatory fern fronds (precomputed)
  const fronds = Array.from({ length: 10 }, (_, i) => ({
    x: (i / 9) * W,
    len: 70 + (i % 3) * 28,
    phase: i * 0.8
  }));

  const exitGate = {
    x: W - 84,
    y: H - 96,
    w: 36,
    h: 80,
    open: false
  };

  function setupLevel(lvl) {
    state.level = lvl;
    rhythm.beatTimer = 0;
    rhythm.beatInterval = lvl >= 5 ? 0.78 : lvl >= 4 ? 0.85 : 1.2;
    rhythm.step = 0;
    rhythm.gateUnlocked = false;
    exitGate.open = false;

    player.x = 64;
    player.y = H - 64;
    player.vx = 0;
    player.vy = 0;

    for (const plat of platforms) {
      if (plat.unstable) {
        plat.triggered = false;
        plat.timer = 2.0;
        plat.collapsed = lvl === 1; // Safe room in Level 1 tutorial
      }
    }

    if (lvl === 1) {
      // Beginner Tutorial: 1 switch, 1 pin-lock gate, no contamination
      switches = [{ x: 220, y: H - 68, radius: 16, cooldown: 0, activeGlow: 0 }];
      pinLocks = [{ x: W - 180, y: H - 96, unlocked: false, anim: 0 }];
      rhythm.sequence = [0];
      contaminationZones = [];
    } else if (lvl === 2) {
      // Level 2: Two separate platform lanes, 2 switches, 2 pin-locks, unstable platforms active
      switches = [
        { x: 118, y: 212, radius: 16, cooldown: 0, activeGlow: 0 },
        { x: W - 118, y: 212, radius: 16, cooldown: 0, activeGlow: 0 }
      ];
      pinLocks = [
        { x: 200, y: 150, unlocked: false, anim: 0 },
        { x: W - 200, y: 150, unlocked: false, anim: 0 }
      ];
      rhythm.sequence = [0, 1];
      contaminationZones = [
        { baseX: W / 2, baseY: H - 48, x: W / 2, y: H - 48, radius: 38, rangeX: 110, speed: 0.8, phase: 0 }
      ];
    } else if (lvl === 3) {
      // Level 3: Challenging greenhouse layout, 3 switches in sequence, 3 contamination zones, collapsing platforms
      switches = [
        { x: 118, y: 212, radius: 16, cooldown: 0, activeGlow: 0 },
        { x: W - 118, y: 212, radius: 16, cooldown: 0, activeGlow: 0 },
        { x: W - 154, y: H - 68, radius: 16, cooldown: 0, activeGlow: 0 }
      ];
      pinLocks = [
        { x: 200, y: 150, unlocked: false, anim: 0 },
        { x: W - 200, y: 150, unlocked: false, anim: 0 },
        { x: W - 250, y: H - 120, unlocked: false, anim: 0 }
      ];
      rhythm.sequence = [0, 1, 2];
      contaminationZones = [
        { baseX: 260, baseY: H - 86, x: 260, y: H - 86, radius: 42, rangeX: 90, speed: 0.95, phase: 0 },
        { baseX: W - 260, baseY: 185, x: W - 260, y: 185, radius: 40, rangeX: 85, speed: 1.1, phase: 2.1 },
        { baseX: W / 2, baseY: H - 48, x: W / 2, y: H - 48, radius: 38, rangeX: 115, speed: 0.85, phase: 4.2 }
      ];
    } else {
      switches = [
        { x: 118, y: 212, radius: 16, cooldown: 0, activeGlow: 0 },
        { x: W - 118, y: 212, radius: 16, cooldown: 0, activeGlow: 0 },
        { x: 154, y: H - 68, radius: 16, cooldown: 0, activeGlow: 0 },
        { x: W - 154, y: H - 68, radius: 16, cooldown: 0, activeGlow: 0 }
      ];
      pinLocks = [
        { x: 200, y: 150, unlocked: false, anim: 0 },
        { x: W - 200, y: 150, unlocked: false, anim: 0 },
        { x: 250, y: H - 120, unlocked: false, anim: 0 },
        { x: W - 250, y: H - 120, unlocked: false, anim: 0 }
      ];
      rhythm.sequence = [0, 1, 2, 3];
      contaminationZones = [
        { baseX: 240, baseY: H - 86, x: 240, y: H - 86, radius: 42, rangeX: 95, speed: 1.05, phase: 0 },
        { baseX: W - 240, baseY: 185, x: W - 240, y: 185, radius: 40, rangeX: 90, speed: 1.2, phase: 1.8 },
        { baseX: W / 2, baseY: H - 48, x: W / 2, y: H - 48, radius: 38, rangeX: 120, speed: 0.95, phase: 3.4 },
        { baseX: W / 2, baseY: 260, x: W / 2, y: 260, radius: 36, rangeX: 100, speed: 1.15, phase: 5.0 }
      ];
    }
    updateHud();
  }

  // Session-scoped 5-level progression
  let unlockedLevel = Number(sessionStorage.getItem("hs_unlockedLevel") || "1");
  let selectedLevel = 1;

  function renderLevelSelect() {
    if (!levelSelectEl) return;
    levelSelectEl.innerHTML = "";
    for (let lvl = 1; lvl <= 5; lvl++) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `level-chip${lvl === selectedLevel ? " active" : ""}`;
      btn.textContent = lvl <= unlockedLevel ? `Lvl ${lvl}` : `🔒 ${lvl}`;
      btn.disabled = lvl > unlockedLevel;
      btn.addEventListener("click", () => {
        selectedLevel = lvl;
        renderLevelSelect();
      });
      levelSelectEl.appendChild(btn);
    }
  }
  renderLevelSelect();

  function resetGame(startLevel = selectedLevel) {
    state.running = true;
    state.paused = false;
    state.victory = false;
    state.score = 0;
    state.combo = 1;
    state.comboTimer = 0;
    state.level = startLevel;
    state.pulseCount = 0;
    state.vitality = 5;
    state.time = 0;
    state.spawnTimer = 0.4;
    state.blightTimer = 2.2;
    state.pulseCooldown = 0;
    state.shake = 0;
    pauseBtn.textContent = "Pause";
    nextLevelBtn.classList.add("hidden");
    startBtn.classList.remove("hidden");

    player.x = W / 2 - 120;
    player.y = H - 64;
    player.vx = 0;
    player.vy = 0;
    player.grounded = false;
    player.facing = 1;
    player.walkCycle = 0;
    player.hurtTimer = 0;

    solenoid.x = player.x + 28;
    solenoid.y = player.y - 10;
    solenoid.vx = 0;
    solenoid.vy = 0;
    solenoid.attracting = false;

    spores = [];
    blights = [];
    particles = [];
    pulses = [];
    floatingTexts = [];

    setupLevel(startLevel);

    for (let i = 0; i < 4; i++) {
      spawnSpore();
    }
    updateHud();
  }

  function updateHud() {
    scoreEl.textContent = String(state.score);
    levelEl.textContent = String(state.level);
    pulseEl.textContent = String(state.pulseCount);
    vitalityEl.textContent = "♥".repeat(Math.max(0, state.vitality)) + "♡".repeat(Math.max(0, 5 - state.vitality));

    const levelProgress = Math.min(100, Math.floor(((state.score % 180) / 180) * 100));
    progressFillEl.style.width = `${levelProgress}%`;
    progressTextEl.textContent = `${levelProgress}%`;

    if (state.pulseCooldown > 0) {
      solenoidStatusEl.textContent = "Cooling";
      solenoidStatusEl.className = "stat-value status-pulse";
    } else if (solenoid.attracting) {
      solenoidStatusEl.textContent = "Attracting";
      solenoidStatusEl.className = "stat-value status-attract";
    } else {
      solenoidStatusEl.textContent = "Idle";
      solenoidStatusEl.className = "stat-value status-idle";
    }
  }

  function spawnSpore() {
    const edge = Math.floor(Math.random() * 4);
    let x = 0;
    let y = 0;
    if (edge === 0) {
      x = Math.random() * W;
      y = -18;
    } else if (edge === 1) {
      x = W + 18;
      y = Math.random() * H;
    } else if (edge === 2) {
      x = Math.random() * W;
      y = H + 18;
    } else {
      x = -18;
      y = Math.random() * H;
    }

    const angleToCenter = Math.atan2(terrarium.y - y, terrarium.x - x);
    const speed = 38 + Math.random() * 28 + state.level * 4;
    const isGolden = Math.random() < 0.22;

    spores.push({
      x,
      y,
      vx: Math.cos(angleToCenter + (Math.random() - 0.5) * 0.7) * speed,
      vy: Math.sin(angleToCenter + (Math.random() - 0.5) * 0.7) * speed,
      radius: isGolden ? 10 : 8,
      golden: isGolden,
      phase: Math.random() * Math.PI * 2
    });
  }

  function spawnBlight() {
    const angle = Math.random() * Math.PI * 2;
    const dist = Math.max(W, H) * 0.58;
    const x = terrarium.x + Math.cos(angle) * dist;
    const y = terrarium.y + Math.sin(angle) * dist;
    const dir = Math.atan2(terrarium.y - y, terrarium.x - x);
    const speed = 44 + state.level * 6 + Math.random() * 18;

    blights.push({
      x,
      y,
      vx: Math.cos(dir) * speed,
      vy: Math.sin(dir) * speed,
      radius: 12,
      rot: Math.random() * Math.PI * 2
    });
  }

  function emitParticles(x, y, color, count = 10) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 40 + Math.random() * 110;
      particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        life: 0.45 + Math.random() * 0.35,
        maxLife: 0.8,
        color,
        size: 2 + Math.random() * 3
      });
    }
  }

  function triggerRepelPulse() {
    if (!state.running || state.paused || state.pulseCooldown > 0) return;
    state.pulseCooldown = 0.55;
    state.pulseCount += 1;
    updateHud();

    pulses.push({
      x: solenoid.x,
      y: solenoid.y,
      radius: 18,
      maxRadius: 175,
      alpha: 0.9
    });

    playTone(320, 0.16, "triangle", 0.09);

    // Push blights away & clear nearby ones
    for (let i = blights.length - 1; i >= 0; i--) {
      const b = blights[i];
      const dx = b.x - solenoid.x;
      const dy = b.y - solenoid.y;
      const dist = Math.hypot(dx, dy) || 1;
      if (dist < 175) {
        const force = (1 - dist / 175) * 320 + 120;
        b.vx += (dx / dist) * force;
        b.vy += (dy / dist) * force;
        if (dist < 95) {
          emitParticles(b.x, b.y, "#9d7bff", 10);
          blights.splice(i, 1);
          state.score += 5;
          updateHud();
        }
      }
    }

    // Gently nudge spores outward
    for (const s of spores) {
      const dx = s.x - solenoid.x;
      const dy = s.y - solenoid.y;
      const dist = Math.hypot(dx, dy) || 1;
      if (dist < 160) {
        const force = (1 - dist / 160) * 160;
        s.vx += (dx / dist) * force;
        s.vy += (dy / dist) * force;
      }
    }
  }

  function activateSwitch(sw) {
    if (sw.cooldown > 0) return false;
    sw.cooldown = 0.6;
    sw.activeGlow = 1;
    state.pulseCount += 1;

    pulses.push({
      x: sw.x,
      y: sw.y,
      radius: 14,
      maxRadius: 190,
      alpha: 0.95
    });

    const swIndex = switches.indexOf(sw);
    const expectedIndex = rhythm.sequence[rhythm.step];
    const beatPhase = rhythm.beatTimer / rhythm.beatInterval;
    const onBeat = beatPhase < 0.32 || beatPhase > 0.68;

    if (swIndex === expectedIndex && onBeat) {
      rhythm.step += 1;
      state.score += 40;
      state.level = 1 + Math.floor(state.score / 180);
      emitParticles(sw.x, sw.y, "#8be0b8", 14);
      floatingTexts.push({
        x: sw.x,
        y: sw.y - 22,
        text: `ON BEAT! (${rhythm.step}/${rhythm.sequence.length})`,
        life: 1.0,
        color: "#8be0b8"
      });
      playTone(680 + rhythm.step * 60, 0.16, "triangle", 0.09);

      if (rhythm.step >= rhythm.sequence.length) {
        rhythm.gateUnlocked = true;
        exitGate.open = true;
        rhythm.step = 0;
        state.score += 100;
        for (const lock of pinLocks) lock.unlocked = true;
        floatingTexts.push({
          x: W / 2,
          y: 110,
          text: "GATE UNLOCKED! +100",
          life: 1.6,
          color: "#f6d56f"
        });
        playTone(880, 0.28, "sine", 0.1);
      }
    } else {
      rhythm.step = 0;
      const reason = swIndex !== expectedIndex ? "WRONG ORDER!" : "OFF BEAT!";
      emitParticles(sw.x, sw.y, "#e06c75", 10);
      floatingTexts.push({
        x: sw.x,
        y: sw.y - 22,
        text: reason,
        life: 1.0,
        color: "#e06c75"
      });
      playTone(220, 0.18, "sawtooth", 0.07);
    }

    updateHud();
    return true;
  }

  // Collision helpers
  function circleIntersectsRect(cx, cy, cr, rx, ry, rw, rh) {
    const closestX = Math.max(rx, Math.min(cx, rx + rw));
    const closestY = Math.max(ry, Math.min(cy, ry + rh));
    const dx = cx - closestX;
    const dy = cy - closestY;
    return dx * dx + dy * dy <= cr * cr;
  }

  function tryActivateNearbySwitch(cx, cy, maxDist) {
    for (const sw of switches) {
      if (sw.cooldown <= 0 && Math.hypot(sw.x - cx, sw.y - cy) <= maxDist) {
        if (activateSwitch(sw)) return true;
      }
    }
    return false;
  }

  function endGame() {
    state.running = false;
    overlayTitle.textContent = "Conservatory Wilted";
    overlayDesc.textContent = `You nurtured ${state.score} blooms across Tier ${state.level}. Ready to tend the glasshouse again?`;
    startBtn.textContent = "Tend Again";
    overlay.classList.remove("hidden");
    playTone(170, 0.35, "sawtooth", 0.07);
  }

  // Input listeners
  window.addEventListener("keydown", (e) => {
    const key = e.key.toLowerCase();
    keys.add(key);
    if (key === " " && state.running) {
      e.preventDefault();
      if (player.grounded) {
        player.vy = -player.jumpForce;
        player.grounded = false;
        playTone(420, 0.09, "sine", 0.06);
      }
    }
    if (key === "e" && state.running && !state.paused) {
      const pxCenter = player.x + player.w / 2;
      const pyCenter = player.y + player.h / 2;
      tryActivateNearbySwitch(pxCenter, pyCenter, 56);
    } else if (key === "shift" && state.running && !state.paused) {
      triggerRepelPulse();
    }
  });

  window.addEventListener("keyup", (e) => {
    keys.delete(e.key.toLowerCase());
  });

  canvas.addEventListener("mousemove", (e) => {
    const rect = canvas.getBoundingClientRect();
    pointer.x = ((e.clientX - rect.left) / rect.width) * W;
    pointer.y = ((e.clientY - rect.top) / rect.height) * H;
    pointer.active = true;
  });

  canvas.addEventListener("mousedown", (e) => {
    if (!state.running || state.paused) return;
    const rect = canvas.getBoundingClientRect();
    const clickX = ((e.clientX - rect.left) / rect.width) * W;
    const clickY = ((e.clientY - rect.top) / rect.height) * H;
    if (e.button === 0) {
      if (!tryActivateNearbySwitch(clickX, clickY, 34)) {
        pointer.down = true;
      }
    } else if (e.button === 2) {
      triggerRepelPulse();
    }
  });

  window.addEventListener("mouseup", (e) => {
    if (e.button === 0) {
      pointer.down = false;
    }
  });

  canvas.addEventListener("contextmenu", (e) => e.preventDefault());

  pauseBtn.addEventListener("click", () => {
    if (state.victory) {
      if (Math.random() < 0.35) {
        emitParticles(
          Math.random() * W,
          H * 0.25 + Math.random() * 120,
          Math.random() < 0.5 ? "#f6d56f" : "#8be0b8",
          2
        );
      }
      for (let i = particles.length - 1; i >= 0; i--) {
        const pt = particles[i];
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.life -= dt;
        if (pt.life <= 0) particles.splice(i, 1);
      }
      return;
    }
    if (!state.running) return;
    state.paused = !state.paused;
    pauseBtn.textContent = state.paused ? "Resume" : "Pause";
  });

  restartBtn.addEventListener("click", () => {
    overlay.classList.add("hidden");
    resetGame();
    playTone(520, 0.14, "sine", 0.08);
  });

  startBtn.addEventListener("click", () => {
    overlay.classList.add("hidden");
    resetGame(selectedLevel);
    startMusic();
    playTone(520, 0.14, "sine", 0.08);
  });

  nextLevelBtn.addEventListener("click", () => {
    overlay.classList.add("hidden");
    nextLevelBtn.classList.add("hidden");
    startBtn.classList.remove("hidden");
    state.running = true;
    setupLevel(selectedLevel);
    playTone(620, 0.16, "sine", 0.08);
  });

  function update(dt) {
    if (state.paused) return;
    state.time += dt;
    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 20);
    if (state.pulseCooldown > 0) state.pulseCooldown = Math.max(0, state.pulseCooldown - dt);
    if (terrarium.bloomGlow > 0) terrarium.bloomGlow = Math.max(0, terrarium.bloomGlow - dt * 2);

    if (state.victory) {
      if (Math.random() < 0.35) {
        emitParticles(
          Math.random() * W,
          H * 0.25 + Math.random() * 120,
          Math.random() < 0.5 ? "#f6d56f" : "#8be0b8",
          2
        );
      }
      for (let i = particles.length - 1; i >= 0; i--) {
        const pt = particles[i];
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.life -= dt;
        if (pt.life <= 0) particles.splice(i, 1);
      }
      return;
    }
    if (!state.running) return;

    // Combo decay
    if (state.combo > 1) {
      state.comboTimer -= dt;
      if (state.comboTimer <= 0) {
        state.combo = 1;
        updateHud();
      }
    }

    // Player horizontal movement (A/D or Left/Right)
    let moveX = 0;
    if (keys.has("a") || keys.has("arrowleft")) moveX -= 1;
    if (keys.has("d") || keys.has("arrowright")) moveX += 1;

    const targetVx = moveX * player.speed;
    const accel = player.grounded ? 18 : 11;
    player.vx += (targetVx - player.vx) * Math.min(1, accel * dt);
    if (Math.abs(player.vx) < 2 && moveX === 0) player.vx = 0;
    if (moveX !== 0) {
      player.facing = moveX;
      player.walkCycle += dt * 12;
    } else {
      player.walkCycle = 0;
    }

    // Apply gravity
    player.vy += player.gravity * dt;

    // Horizontal step & solid bounds
    player.x += player.vx * dt;
    player.x = Math.max(12, Math.min(W - player.w - 12, player.x));

    // Prevent passing through locked exit gate horizontally
    if (!exitGate.open) {
      if (
        player.x + player.w > exitGate.x &&
        player.x < exitGate.x + exitGate.w &&
        player.y + player.h > exitGate.y &&
        player.y < exitGate.y + exitGate.h
      ) {
        if (player.vx > 0) player.x = exitGate.x - player.w;
        else if (player.vx < 0) player.x = exitGate.x + exitGate.w;
        player.vx = 0;
      }
    }

    // Vertical step & solid platform collision detection
    const prevBottom = player.y + player.h;
    const prevTop = player.y;
    player.y += player.vy * dt;
    player.grounded = false;

    for (const plat of platforms) {
      if (plat.collapsed) continue;
      if (plat.activeFromLevel && state.level < plat.activeFromLevel) continue;
      if (plat.moving) {
        plat.x = plat.baseX + Math.sin(state.time * plat.speed + plat.phase) * plat.rangeX;
      }
      const withinX = player.x + player.w > plat.x + 2 && player.x < plat.x + plat.w - 2;
      const newBottom = player.y + player.h;
      if (withinX && player.vy >= 0 && prevBottom <= plat.y + 8 && newBottom >= plat.y) {
        player.y = plat.y - player.h;
        player.vy = 0;
        player.grounded = true;
        if (plat.unstable && !plat.triggered) {
          plat.triggered = true;
        }
        break;
      } else if (!plat.isFloor && withinX && player.vy < 0 && prevTop >= plat.y + plat.h - 8 && player.y <= plat.y + plat.h) {
        player.y = plat.y + plat.h;
        player.vy = 0;
      }
    }

    // Update unstable platform countdowns & regeneration
    for (const plat of platforms) {
      if (!plat.unstable) continue;
      if (plat.triggered && !plat.collapsed) {
        plat.timer -= dt;
        if (plat.timer <= 0) {
          plat.collapsed = true;
          plat.respawnTimer = 4.0;
          emitParticles(plat.x + plat.w / 2, plat.y + 8, "#a67c52", 14);
          playTone(150, 0.2, "sawtooth", 0.07);
        }
      } else if (plat.collapsed && state.level > 1) {
        plat.respawnTimer -= dt;
        if (plat.respawnTimer <= 0) {
          plat.collapsed = false;
          plat.triggered = false;
          plat.timer = 2.0;
        }
      }
    }

    // Falling penalty check (if player falls below conservatory floor)
    if (player.y > H + 20) {
      state.vitality = Math.max(0, state.vitality - 1);
      state.shake = 8;
      player.x = 64;
      player.y = H - 64;
      player.vx = 0;
      player.vy = 0;
      player.hurtTimer = 1.0;
      floatingTexts.push({
        x: player.x + 12,
        y: player.y - 14,
        text: "FELL! -1",
        life: 1.0,
        color: "#e06c75"
      });
      playTone(170, 0.22, "sawtooth", 0.08);
      updateHud();
      if (state.vitality <= 0) {
        endGame();
        return;
      }
    }

    // Solenoid smoothly follows player (or mouse when aiming)
    const anchorX = player.x + player.w / 2 + player.facing * 26;
    const anchorY = player.y + 14;
    solenoid.x += (anchorX - solenoid.x) * Math.min(1, 14 * dt);
    solenoid.y += (anchorY - solenoid.y) * Math.min(1, 14 * dt);
    solenoid.attracting = pointer.down;
    solenoid.coilAngle += dt * (solenoid.attracting ? 8 : 2);
    updateHud();

    // Spawning
    state.spawnTimer -= dt;
    if (state.spawnTimer <= 0) {
      spawnSpore();
      state.spawnTimer = Math.max(0.55, 1.5 - state.level * 0.09);
    }

    state.blightTimer -= dt;
    if (state.blightTimer <= 0) {
      spawnBlight();
      state.blightTimer = Math.max(1.2, 3.2 - state.level * 0.2);
    }

    // Update spores
    for (let i = spores.length - 1; i >= 0; i--) {
      const s = spores[i];
      s.phase += dt * 3;

      if (solenoid.attracting) {
        const dx = solenoid.x - s.x;
        const dy = solenoid.y - s.y;
        const dist = Math.hypot(dx, dy) || 1;
        if (dist < 240) {
          const pull = (1 - dist / 240) * 520 + 90;
          s.vx += (dx / dist) * pull * dt;
          s.vy += (dy / dist) * pull * dt;
        }
      }

      // Gentle damping
      s.vx *= 0.992;
      s.vy *= 0.992;
      s.x += s.vx * dt;
      s.y += s.vy * dt;

      // Check terrarium collection
      const distT = Math.hypot(s.x - terrarium.x, s.y - terrarium.y);
      if (distT < terrarium.radius + s.radius) {
        const pts = (s.golden ? 25 : 10) * state.combo;
        state.score += pts;
        state.combo = Math.min(8, state.combo + 1);
        state.comboTimer = 3.2;
        state.level = 1 + Math.floor(state.score / 180);
        terrarium.bloomGlow = 1;

        emitParticles(s.x, s.y, s.golden ? "#f6d56f" : "#8be0b8", 12);
        floatingTexts.push({
          x: s.x,
          y: s.y - 10,
          text: `+${pts}`,
          life: 0.9,
          color: s.golden ? "#f6d56f" : "#8be0b8"
        });
        playTone(s.golden ? 740 : 580, 0.14, "sine", 0.08);
        spores.splice(i, 1);
        updateHud();
        continue;
      }

      // Remove if far off-screen
      if (s.x < -80 || s.x > W + 80 || s.y < -80 || s.y > H + 80) {
        spores.splice(i, 1);
      }
    }

    // Update blights
    for (let i = blights.length - 1; i >= 0; i--) {
      const b = blights[i];
      b.rot += dt * 3.5;
      b.x += b.vx * dt;
      b.y += b.vy * dt;

      const distT = Math.hypot(b.x - terrarium.x, b.y - terrarium.y);
      if (distT < terrarium.radius + b.radius) {
        state.vitality -= 1;
        state.combo = 1;
        state.shake = 10;
        emitParticles(b.x, b.y, "#e06c75", 16);
        playTone(190, 0.22, "sawtooth", 0.09);
        blights.splice(i, 1);
        updateHud();

        if (state.vitality <= 0) {
          endGame();
          return;
        }
        continue;
      }

      if (b.x < -120 || b.x > W + 120 || b.y < -120 || b.y > H + 120) {
        blights.splice(i, 1);
      }
    }

    // Check exit gate transition
    if (
      exitGate.open &&
      player.x + player.w > exitGate.x &&
      player.x < exitGate.x + exitGate.w &&
      player.y + player.h > exitGate.y &&
      player.y < exitGate.y + exitGate.h
    ) {
      if (state.level >= 5) {
        state.victory = true;
        state.running = false;
        overlayTitle.textContent = "Conservatory Restored!";
        overlayDesc.textContent = `You mastered all 5 tiers and nurtured ${state.score} blooms across the Glass Conservatory!`;
        startBtn.textContent = "Play Again";
        overlay.classList.remove("hidden");
        emitParticles(W / 2, H / 2, "#f6d56f", 36);
        playTone(880, 0.35, "sine", 0.1);
        return;
      }
      unlockedLevel = Math.min(5, Math.max(unlockedLevel, state.level + 1));
      sessionStorage.setItem("hs_unlockedLevel", String(unlockedLevel));
      selectedLevel = state.level + 1;
      renderLevelSelect();

      state.running = false;
      overlayTitle.textContent = `Level ${state.level} Complete!`;
      overlayDesc.textContent = `You unlocked the conservatory gate with ${state.score} blooms. Ready for Level ${selectedLevel}?`;
      startBtn.classList.add("hidden");
      nextLevelBtn.classList.remove("hidden");
      overlay.classList.remove("hidden");
      playTone(960, 0.22, "sine", 0.09);
      return;
    }

    // Update rhythmic beat timer
    rhythm.beatTimer = (rhythm.beatTimer + dt) % rhythm.beatInterval;

    // Update moving spore-drift contamination zones (predictable sine-wave patrol)
    if (player.hurtTimer > 0) player.hurtTimer = Math.max(0, player.hurtTimer - dt);
    const playerCx = player.x + player.w / 2;
    const playerCy = player.y + player.h / 2;

    for (const cz of contaminationZones) {
      cz.x = cz.baseX + Math.sin(state.time * cz.speed + cz.phase) * cz.rangeX;
      cz.y = cz.baseY + Math.cos(state.time * cz.speed * 0.7 + cz.phase) * 12;

      if (
        player.hurtTimer <= 0 &&
        circleIntersectsRect(cz.x, cz.y, cz.radius - 4, player.x, player.y, player.w, player.h)
      ) {
        player.hurtTimer = 1.25;
        state.vitality = Math.max(0, state.vitality - 1);
        state.shake = 8;
        emitParticles(playerCx, playerCy, "#9d7bff", 14);
        floatingTexts.push({
          x: playerCx,
          y: player.y - 12,
          text: "CONTAMINATED! -1",
          life: 1.0,
          color: "#c792ea"
        });
        playTone(180, 0.22, "sawtooth", 0.08);
        updateHud();

        if (state.vitality <= 0) {
          endGame();
          return;
        }
      }
    }

    // Update switches & pin-locks
    for (const sw of switches) {
      if (sw.cooldown > 0) sw.cooldown = Math.max(0, sw.cooldown - dt);
      if (sw.activeGlow > 0) sw.activeGlow = Math.max(0, sw.activeGlow - dt * 1.6);
    }

    for (const lock of pinLocks) {
      if (lock.unlocked && lock.anim < 1) {
        lock.anim = Math.min(1, lock.anim + dt * 4);
      }
    }

    // Update pulses & check pin-lock activation
    for (let i = pulses.length - 1; i >= 0; i--) {
      const p = pulses[i];
      p.radius += dt * 420;
      p.alpha = Math.max(0, 1 - p.radius / p.maxRadius);

      for (const lock of pinLocks) {
        if (!lock.unlocked && Math.hypot(lock.x - p.x, lock.y - p.y) <= p.radius + 12) {
          lock.unlocked = true;
          state.score += 30;
          state.level = 1 + Math.floor(state.score / 180);
          emitParticles(lock.x, lock.y, "#f6d56f", 14);
          floatingTexts.push({
            x: lock.x,
            y: lock.y - 14,
            text: "PIN UNLOCKED +30",
            life: 1.0,
            color: "#f6d56f"
          });
          playTone(840, 0.18, "sine", 0.09);
          updateHud();
        }
      }

      if (p.radius >= p.maxRadius) pulses.splice(i, 1);
    }

    // Update particles
    for (let i = particles.length - 1; i >= 0; i--) {
      const pt = particles[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vx *= 0.95;
      pt.vy *= 0.95;
      pt.life -= dt;
      if (pt.life <= 0) particles.splice(i, 1);
    }

    // Update floating texts
    for (let i = floatingTexts.length - 1; i >= 0; i--) {
      const ft = floatingTexts[i];
      ft.y -= dt * 36;
      ft.life -= dt;
      if (ft.life <= 0) floatingTexts.splice(i, 1);
    }
  }

  // Pixel-art helper (snaps to 4px pixel grid for crisp retro look)
  const P = 4;
  function px(x, y, w, h, color) {
    ctx.fillStyle = color;
    ctx.fillRect(
      Math.round(x / P) * P,
      Math.round(y / P) * P,
      Math.round(w / P) * P,
      Math.round(h / P) * P
    );
  }

  function drawPixelPot(x, y, flowerColor, centerColor) {
    // Terracotta pot
    px(x - 12, y - 16, 24, 16, "#b85d3b");
    px(x - 16, y - 20, 32, 6, "#d4734a");
    px(x - 12, y - 14, 6, 12, "#8f4226");
    // Leaves
    px(x - 16, y - 32, 12, 12, "#2e8b57");
    px(x + 4, y - 32, 12, 12, "#3cb371");
    px(x - 6, y - 38, 12, 18, "#226b43");
    // Flower head
    px(x - 10, y - 48, 20, 14, flowerColor);
    px(x - 6, y - 52, 12, 6, flowerColor);
    px(x - 4, y - 44, 8, 6, centerColor);
  }

  function drawHangingBasket(x, y, sway) {
    const bx = x + sway;
    // Brass chain
    px(bx - 2, 0, 4, y - 16, "#c9a252");
    // Basket
    px(bx - 16, y - 16, 32, 12, "#9c5633");
    px(bx - 12, y - 4, 24, 6, "#783f22");
    // Cascading pixel vines
    const vineColors = ["#2e8b57", "#48c774", "#7be495"];
    for (let i = -2; i <= 2; i++) {
      const vx = bx + i * 8;
      const vLen = 28 + ((Math.abs(i) * 13) % 24);
      px(vx - 2, y - 12, 6, vLen, vineColors[Math.abs(i) % vineColors.length]);
      px(vx - 4, y + vLen - 16, 10, 6, "#7be495");
    }
  }

  function drawWoodenPlatform(x, y, w) {
    // Main cedar plank
    px(x, y, w, 16, "#7a4b2a");
    px(x, y, w, 4, "#9e663b");
    px(x, y + 12, w, 4, "#543119");
    // Plank seams
    for (let sx = x + 48; sx < x + w - 16; sx += 56) {
      px(sx, y + 4, 4, 8, "#543119");
    }
    // Iron brackets
    px(x + 12, y + 16, 8, 16, "#364f44");
    px(x + w - 20, y + 16, 8, 16, "#364f44");
    // Mossy accents
    px(x + 16, y - 4, 20, 4, "#48c774");
    px(x + w - 44, y - 4, 16, 4, "#2e8b57");
  }

  function drawConservatoryBackdrop() {
    // Warm sunlit greenhouse sky
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, "#1c4d3e");
    grad.addColorStop(0.45, "#153a30");
    grad.addColorStop(1, "#0d241d");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Distant greenhouse foliage silhouettes (pixel blocks)
    for (let x = 0; x < W; x += 32) {
      const h = 80 + ((x * 7) % 64);
      px(x, H - h - 40, 32, h, "#113328");
      px(x + 4, H - h - 52, 24, 16, "#184738");
    }

    // Sunbeams through glass roof
    ctx.save();
    for (let i = 0; i < 4; i++) {
      const beamX = 120 + i * 240;
      const beamGrad = ctx.createLinearGradient(beamX, 0, beamX + 100, H);
      beamGrad.addColorStop(0, "rgba(255, 232, 163, 0.12)");
      beamGrad.addColorStop(1, "rgba(139, 224, 184, 0)");
      ctx.fillStyle = beamGrad;
      ctx.beginPath();
      ctx.moveTo(beamX - 36, 0);
      ctx.lineTo(beamX + 64, 0);
      ctx.lineTo(beamX + 184, H);
      ctx.lineTo(beamX + 36, H);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Glass wall mullions & arched frames
    const archCount = 6;
    const archW = W / archCount;
    for (let i = 0; i <= archCount; i++) {
      const x = i * archW;
      px(x - 4, 68, 8, H - 68, "#29473b");
      px(x - 2, 68, 4, H - 68, "#477361");
    }
    // Horizontal glass transoms
    px(0, 68, W, 8, "#29473b");
    px(0, 210, W, 6, "rgba(71, 115, 97, 0.45)");
    px(0, 380, W, 6, "rgba(71, 115, 97, 0.45)");

    // Glass pane diagonal sheen
    for (let i = 0; i < archCount; i++) {
      const gx = i * archW + 24;
      px(gx, 96, 16, 4, "rgba(220, 250, 238, 0.18)");
      px(gx + 8, 100, 16, 4, "rgba(220, 250, 238, 0.12)");
    }

    // Hanging plants from rafters
    const basketPositions = [110, 270, 480, 690, 850];
    basketPositions.forEach((bx, idx) => {
      const sway = Math.sin(state.time * 1.3 + idx * 1.1) * 6;
      drawHangingBasket(bx, 76 + (idx % 2) * 18, sway);
    });

    // Wooden conservatory platforms
    drawWoodenPlatform(28, 224, 180);
    drawWoodenPlatform(W - 208, 224, 180);
    drawWoodenPlatform(24, H - 56, 260);
    drawWoodenPlatform(W - 284, H - 56, 260);

    // Moving platforms (Level 4+)
    for (const plat of platforms) {
      if (!plat.moving || (plat.activeFromLevel && state.level < plat.activeFromLevel)) continue;
      drawWoodenPlatform(plat.x, plat.y, plat.w);
    }

    // Unstable floor platforms
    for (const plat of platforms) {
      if (!plat.unstable || plat.collapsed) continue;
      const jitter = plat.triggered ? Math.round(Math.sin(state.time * 40) * 2) : 0;
      const ux = plat.x + jitter;
      px(ux, plat.y, plat.w, plat.h, plat.triggered ? "#8c5338" : "#6b5b4b");
      px(ux, plat.y, plat.w, 4, plat.triggered ? "#e06c75" : "#9c8873");
      // Cracks
      px(ux + 24, plat.y + 4, 4, 8, "#2b1d14");
      px(ux + 56, plat.y + 6, 4, 10, "#2b1d14");
      if (plat.triggered) {
        ctx.fillStyle = "#f6d56f";
        ctx.font = "bold 11px system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(`${Math.max(0, plat.timer).toFixed(1)}s`, ux + plat.w / 2, plat.y - 6);
      }
    }

    // Colourful potted flowers on platforms
    drawPixelPot(76, 224, "#ff7b89", "#ffe066");   // Coral rose
    drawPixelPot(152, 224, "#c792ea", "#fff3b0");  // Lavender
    drawPixelPot(W - 152, 224, "#ffb347", "#fff3b0"); // Marigold
    drawPixelPot(W - 76, 224, "#ff7b89", "#ffe066");  // Coral rose

    drawPixelPot(80, H - 56, "#f6d56f", "#ff8c42");   // Sunburst
    drawPixelPot(196, H - 56, "#c792ea", "#ffe066");  // Lavender
    drawPixelPot(W - 196, H - 56, "#ff7b89", "#ffe066"); // Coral
    drawPixelPot(W - 80, H - 56, "#7be495", "#f6d56f");  // Mint fern-bloom
  }

  function drawTerrarium() {
    ctx.save();
    const { x, y, radius, bloomGlow } = terrarium;

    // Outer aura
    const aura = ctx.createRadialGradient(x, y, radius * 0.3, x, y, radius * 1.8);
    aura.addColorStop(0, `rgba(139, 224, 184, ${0.22 + bloomGlow * 0.25})`);
    aura.addColorStop(1, "rgba(139, 224, 184, 0)");
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(x, y, radius * 1.8, 0, Math.PI * 2);
    ctx.fill();

    // Glass dome
    ctx.fillStyle = "rgba(170, 232, 205, 0.12)";
    ctx.strokeStyle = "#c9a252";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Inner botanical sprout
    ctx.strokeStyle = "#8be0b8";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(x, y + 26);
    ctx.quadraticCurveTo(x - 4, y, x, y - 20);
    ctx.stroke();

    ctx.fillStyle = "#8be0b8";
    ctx.beginPath();
    ctx.ellipse(x - 12, y - 4, 12, 6, -0.5, 0, Math.PI * 2);
    ctx.ellipse(x + 12, y - 10, 12, 6, 0.5, 0, Math.PI * 2);
    ctx.fill();

    // Specular glass highlight
    ctx.strokeStyle = "rgba(255, 255, 255, 0.28)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, radius - 8, Math.PI * 1.15, Math.PI * 1.48);
    ctx.stroke();
    ctx.restore();
  }

  function drawSolenoid() {
    ctx.save();
    const { x, y, radius, attracting, coilAngle } = solenoid;

    // Magnetic field rings when attracting
    if (attracting) {
      ctx.strokeStyle = "rgba(139, 224, 184, 0.25)";
      ctx.lineWidth = 1.5;
      for (let r = 45; r <= 165; r += 40) {
        const pulse = (r + (state.time * 80) % 40);
        ctx.beginPath();
        ctx.arc(x, y, pulse, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // Brass solenoid body
    ctx.translate(x, y);
    ctx.rotate(coilAngle);

    ctx.fillStyle = "#2b4538";
    ctx.strokeStyle = "#ecd08b";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Copper coil windings
    ctx.strokeStyle = attracting ? "#8be0b8" : "#c9a252";
    ctx.lineWidth = 2;
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.arc(0, 0, radius - 6 + i * 3, 0, Math.PI * 1.4);
      ctx.stroke();
    }

    // Core glow
    ctx.fillStyle = attracting ? "#8be0b8" : "#f6d56f";
    ctx.beginPath();
    ctx.arc(0, 0, 5, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function drawEntities() {
    // Pulses
    for (const p of pulses) {
      ctx.save();
      ctx.strokeStyle = `rgba(139, 224, 184, ${p.alpha})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Spores
    for (const s of spores) {
      ctx.save();
      const glow = 0.7 + Math.sin(s.phase) * 0.3;
      ctx.fillStyle = s.golden
        ? `rgba(246, 213, 111, ${glow})`
        : `rgba(139, 224, 184, ${glow})`;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = "rgba(255, 255, 255, 0.55)";
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.restore();
    }

    // Blights
    for (const b of blights) {
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(b.rot);
      ctx.fillStyle = "#c94c5c";
      ctx.strokeStyle = "#f2a0aa";
      ctx.lineWidth = 1.5;

      ctx.beginPath();
      const spikes = 6;
      for (let i = 0; i < spikes * 2; i++) {
        const r = i % 2 === 0 ? b.radius : b.radius * 0.5;
        const a = (i * Math.PI) / spikes;
        if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Particles
    for (const pt of particles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Floating score texts
    for (const ft of floatingTexts) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, ft.life);
      ctx.fillStyle = ft.color;
      ctx.font = "bold 15px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    }
  }

  function drawPlayer() {
    ctx.save();
    const x = Math.round(player.x / P) * P;
    const y = Math.round(player.y / P) * P;
    const step = player.grounded && Math.abs(player.vx) > 20 ? Math.round(Math.sin(player.walkCycle) * 4) : 0;

    // Boots
    px(x + 4, y + 30 + (step > 0 ? -2 : 0), 6, 6, "#4a2c18");
    px(x + 14, y + 30 + (step < 0 ? -2 : 0), 6, 6, "#4a2c18");

    // Botanist coat
    px(x + 4, y + 14, 16, 16, "#2e6f56");
    px(x + 8, y + 16, 8, 12, "#c9a252");

    // Head & wide-brim conservatory hat
    px(x + 6, y + 4, 12, 10, "#f2cba5");
    px(x + 2, y + 2, 20, 4, "#7a4b2a");
    px(x + 6, y - 2, 12, 4, "#9e663b");

    // Eyes (facing direction)
    const eyeX = player.facing >= 0 ? x + 13 : x + 7;
    px(eyeX, y + 8, 3, 3, "#14221c");

    ctx.restore();
  }

  function drawSwitchesAndLocks() {
    const targetIdx = rhythm.sequence[rhythm.step];
    const beatPhase = rhythm.beatTimer / rhythm.beatInterval;
    const inWindow = beatPhase < 0.32 || beatPhase > 0.68;

    // Botanical solenoid switches (pressed-flora brass plates)
    switches.forEach((sw, idx) => {
      ctx.save();
      const ready = sw.cooldown <= 0;
      const isTarget = idx === targetIdx && state.running;

      // Rhythmic pulse indicator ring on the next switch in sequence
      if (isTarget) {
        const ringRadius = 18 + (1 - beatPhase) * 26;
        ctx.strokeStyle = inWindow ? "#8be0b8" : "rgba(246, 213, 111, 0.7)";
        ctx.lineWidth = inWindow ? 3 : 2;
        ctx.beginPath();
        ctx.arc(sw.x, sw.y, ringRadius, 0, Math.PI * 2);
        ctx.stroke();
      }

      px(sw.x - 14, sw.y - 14, 28, 28, "#3a5a4a");
      px(sw.x - 12, sw.y - 12, 24, 24, ready ? "#c9a252" : "#6e5a30");
      px(sw.x - 8, sw.y - 8, 16, 16, "#163026");
      // Pressed-flora leaf icon inside
      px(sw.x - 4, sw.y - 6, 8, 12, sw.activeGlow > 0 ? "#f6d56f" : "#8be0b8");

      // Sequence number badge
      ctx.fillStyle = isTarget ? "#f6d56f" : "#a6c2b4";
      ctx.font = "bold 11px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(String(idx + 1), sw.x, sw.y - 20);

      if (sw.activeGlow > 0) {
        ctx.strokeStyle = `rgba(246, 213, 111, ${sw.activeGlow})`;
        ctx.lineWidth = 2;
        ctx.strokeRect(sw.x - 16, sw.y - 16, 32, 32);
      }
      ctx.restore();
    });

    // Pin-lock mechanisms
    for (const lock of pinLocks) {
      ctx.save();
      const pinOffset = lock.anim * 8;
      // Brass lock housing
      px(lock.x - 12, lock.y - 10, 24, 20, lock.unlocked ? "#48c774" : "#7d5f26");
      px(lock.x - 8, lock.y - 6, 16, 12, "#1c2b24");
      // Sliding pin
      px(lock.x - 4, lock.y - 16 - pinOffset, 8, 10, lock.unlocked ? "#8be0b8" : "#ecd08b");
      ctx.restore();
    }

    // Conservatory Exit Gate
    ctx.save();
    px(exitGate.x, exitGate.y, exitGate.w, exitGate.h, exitGate.open ? "#2e6f56" : "#3b2d22");
    px(exitGate.x + 4, exitGate.y + 4, exitGate.w - 8, exitGate.h - 4, exitGate.open ? "#8be0b8" : "#1c1510");
    ctx.fillStyle = exitGate.open ? "#f6d56f" : "#a6c2b4";
    ctx.font = "bold 11px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(exitGate.open ? "EXIT OPEN" : "LOCKED", exitGate.x + exitGate.w / 2, exitGate.y - 8);
    ctx.restore();

    // Level 1 Beginner Tutorial prompts
    if (state.level === 1 && state.running) {
      ctx.save();
      ctx.fillStyle = "rgba(11, 25, 20, 0.78)";
      ctx.fillRect(W / 2 - 230, 88, 460, 44);
      ctx.strokeStyle = "#c9a252";
      ctx.strokeRect(W / 2 - 230, 88, 460, 44);
      ctx.fillStyle = "#eef6f0";
      ctx.font = "bold 13px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(
        exitGate.open
          ? "Gate unlocked! Walk to the glowing EXIT on the right."
          : "Move: A/D or Arrows  |  Jump: SPACE  |  Activate Switch: E or Click",
        W / 2,
        115
      );
      ctx.restore();
    }
  }

  function drawContaminationZones() {
    for (const cz of contaminationZones) {
      ctx.save();
      const grad = ctx.createRadialGradient(cz.x, cz.y, 6, cz.x, cz.y, cz.radius);
      grad.addColorStop(0, "rgba(157, 123, 255, 0.34)");
      grad.addColorStop(0.6, "rgba(72, 199, 116, 0.22)");
      grad.addColorStop(1, "rgba(72, 199, 116, 0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cz.x, cz.y, cz.radius, 0, Math.PI * 2);
      ctx.fill();

      // Floating green and purple spores inside the zone
      for (let i = 0; i < 6; i++) {
        const a = state.time * 1.8 + (i * Math.PI) / 3 + cz.phase;
        const r = cz.radius * 0.55 + Math.sin(state.time * 2.5 + i) * 6;
        const sx = cz.x + Math.cos(a) * r;
        const sy = cz.y + Math.sin(a) * r;
        px(sx - 3, sy - 3, 6, 6, i % 2 === 0 ? "#48c774" : "#9d7bff");
      }
      ctx.restore();
    }
  }

  function render() {
    ctx.save();
    if (state.shake > 0) {
      ctx.translate(
        (Math.random() - 0.5) * state.shake,
        (Math.random() - 0.5) * state.shake
      );
    }

    drawConservatoryBackdrop();
    drawSwitchesAndLocks();
    drawContaminationZones();
    drawTerrarium();
    drawEntities();
    drawPlayer();
    drawSolenoid();

    ctx.restore();
  }

  let lastTime = performance.now();
  function loop(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;

    update(dt);
    render();
    requestAnimationFrame(loop);
  }

  requestAnimationFrame(loop);
})();
