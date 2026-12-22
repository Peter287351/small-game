/**
 * 霓虹核心·赛博激光切片 (Neon Core)
 * 2D-plane rhythm-synced laser evasion inside a 3D synthwave cyber-tunnel.
 * Real-time octagonal polygon slicing with kerf melting + beat-drop phase dash.
 */
(function () {
  'use strict';

  const GAME_ID = 'neon-core';
  const TOTAL_DIST = 300; // meters

  const DIFFICULTIES = [
    {
      id: 'easy',
      name: 'EASY',
      tag: '入门 · 114 BPM',
      desc: '节拍舒缓，激光预警完整保留，无旋转与反转干扰。',
      threshold: 10,
      bpm: 114,
      speedBase: 5.5,
      invisChance: 0,
      ghostChance: 0,
      invertEnabled: false,
      rollEnabled: false,
      beatsPerWave: [2, 2, 2, 2, 1, 1],
      dashCooldown: 0.9
    },
    {
      id: 'normal',
      name: 'NORMAL',
      tag: '对标原作 · 128 BPM',
      desc: '标准电音节奏推进：单轴 → 斜剪 → 旋转刃 → 闪烁 → 矩阵 → 超频。',
      threshold: 10,
      bpm: 128,
      speedBase: 5.2,
      invisChance: 0.25,
      ghostChance: 0.1,
      invertEnabled: false,
      rollEnabled: false,
      beatsPerWave: [2, 2, 2, 1, 1, 1],
      dashCooldown: 1.05
    },
    {
      id: 'hard',
      name: 'HARD',
      tag: '超越原作 · 142 BPM',
      desc: '预警光束提前淡出，混入虚影假激光与旋转切割刃；门槛 25%。',
      threshold: 25,
      bpm: 142,
      speedBase: 4.95,
      invisChance: 0.46,
      ghostChance: 0.2,
      invertEnabled: false,
      rollEnabled: true,
      beatsPerWave: [2, 2, 2, 2, 1, 1],
      dashCooldown: 1.05
    },
    {
      id: 'extreme',
      name: 'OVERCLOCK',
      tag: '极限地狱 · 158 BPM',
      desc: '158 BPM 高速节拍激光网 + 信号反转 + 视角滚转 + 极限超频终段；门槛 40%！',
      threshold: 40,
      bpm: 158,
      speedBase: 4.65,
      invisChance: 0.62,
      ghostChance: 0.25,
      invertEnabled: true,
      rollEnabled: true,
      beatsPerWave: [2, 2, 2, 2, 2, 1],
      dashCooldown: 1.15
    }
  ];

  const SECTORS = [
    { minDist: 250, label: 'SEC 01 · BOOT' },
    { minDist: 200, label: 'SEC 02 · SYNC' },
    { minDist: 150, label: 'SEC 03 · ROTATE' },
    { minDist: 100, label: 'SEC 04 · GLITCH' },
    { minDist: 50,  label: 'SEC 05 · MATRIX' },
    { minDist: 0,   label: 'SEC 06 · OVERDRIVE' }
  ];

  const canvas = document.getElementById('gameCanvas');
  const ctx = canvas.getContext('2d');
  const audio = new window.NeonAudio();

  // DOM refs
  const hud = document.getElementById('hud');
  const integrityVal = document.getElementById('integrityVal');
  const integrityBar = document.getElementById('integrityBar');
  const thresholdMark = document.getElementById('thresholdMark');
  const distVal = document.getElementById('distVal');
  const sectorBadge = document.getElementById('sectorBadge');
  const bpmPill = document.getElementById('bpmPill');
  const syncCard = document.getElementById('syncCard');
  const syncVal = document.getElementById('syncVal');
  const progressStrip = document.getElementById('progressStrip');
  const progFill = document.getElementById('progFill');
  const syncBanner = document.getElementById('syncBanner');
  const dashBtn = document.getElementById('dashBtn');
  const startOverlay = document.getElementById('startOverlay');
  const resultOverlay = document.getElementById('resultOverlay');
  const diffGrid = document.getElementById('diffGrid');
  const noHitToggle = document.getElementById('noHitToggle');
  const muteBtn = document.getElementById('muteBtn');

  let W = 1280;
  let H = 720;
  let dpr = 1;

  // Logical 2D arena centered at (0, 0)
  const ARENA_W = 290; // half-width
  const ARENA_H = 195; // half-height
  const PRISM_R = 54;  // octagon radius

  let selectedDiff = DIFFICULTIES[1];
  let noHitMode = false;
  let state = 'menu';

  // Timing & Beat Clock
  let elapsed = 0;
  let distance = TOTAL_DIST;
  let sectorIndex = 0;
  let beatPeriod = 60 / 128;
  let beatAccum = 0;
  let beatCount = 0;
  let subFired = false;
  let beatPulse = 0; // 1 on beat drop -> 0 decay
  let waveBeatCountdown = 1;

  // Juice / Camera
  let hitstopTimer = 0;
  let shakeMag = 0;
  let glitchTimer = 0;
  let camRoll = 0;
  let targetRoll = 0;
  let flashAlpha = 0;
  let flashColor = '#00f0ff';
  let scrollZ = 0;
  let animTimer = 0;
  let bannerTimer = 0;

  // Invert curse (Overclock)
  let invertActive = false;
  let invertTimer = 0;
  let invertTriggered = false;

  // Player state
  let px = 0, py = 20;
  let pvx = 0, pvy = 0;
  let lastMoveDirX = 1, lastMoveDirY = 0;
  let lastSafe = { x: 0, y: 30 };
  let playerPoly = [];
  let initialArea = 1;
  let currentArea = 1;
  let dashTimer = 0;
  let dashCooldown = 0;
  let dashDirX = 0, dashDirY = 0;
  let hitsTaken = 0;
  let grazeCount = 0;
  let perfectSyncCount = 0;
  let afterimages = [];
  let burnLines = [];

  // Input
  const keys = { left: false, right: false, up: false, down: false };
  let pointerActive = false;
  let pointerTarget = null;

  // Entities
  let lasers = [];     // beat-synced beams (telegraph -> fire)
  let rotors = [];     // rotating cutting guillotine blades
  let shards = [];     // severed neon polygon debris
  let sparks = [];     // impact sparks & particles

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth;
    H = window.innerHeight;
    canvas.width = Math.floor(W * dpr);
    canvas.height = Math.floor(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function getScale() {
    const sx = (W * 0.84) / (ARENA_W * 2);
    const sy = (H * 0.68) / (ARENA_H * 2);
    return Math.min(1.22, Math.max(0.55, Math.min(sx, sy)));
  }

  function renderDiffCards() {
    const summary = window.DuoStorage.getGameSummary(GAME_ID);
    diffGrid.innerHTML = '';
    DIFFICULTIES.forEach(d => {
      const rec = summary[d.id];
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'diff-card' + (d.id === 'extreme' ? ' extreme' : '') + (d.id === selectedDiff.id ? ' selected' : '');
      const bestText = rec
        ? (rec.cleared
          ? `最高通关 ${rec.bestClearPct.toFixed(1)}% · ${rec.bestRank}${rec.noHit ? ' 👑' : ''}`
          : `最高残量 ${rec.bestPct.toFixed(1)}%`)
        : '暂无记录';
      card.innerHTML = `
        <div class="diff-head">
          <span class="diff-name">${d.name}</span>
          <span class="diff-tag">${d.tag}</span>
        </div>
        <div class="diff-desc">${d.desc}</div>
        <div class="diff-meta">通关门槛 ≥ ${d.threshold}% · ${bestText}</div>
      `;
      card.addEventListener('click', () => {
        selectedDiff = d;
        renderDiffCards();
      });
      diffGrid.appendChild(card);
    });
  }

  function startGame() {
    audio.init();
    noHitMode = !!noHitToggle.checked;

    state = 'playing';
    elapsed = 0;
    distance = TOTAL_DIST;
    sectorIndex = 0;
    beatPeriod = 60 / selectedDiff.bpm;
    beatAccum = 0;
    beatCount = 0;
    subFired = false;
    beatPulse = 1;
    waveBeatCountdown = 2;

    hitstopTimer = 0;
    shakeMag = 0;
    glitchTimer = 0;
    camRoll = 0;
    targetRoll = 0;
    flashAlpha = 0;
    bannerTimer = 0;
    invertActive = false;
    invertTimer = 0;
    invertTriggered = false;
    syncBanner.classList.remove('show');

    px = 0; py = 30;
    pvx = 0; pvy = 0;
    lastMoveDirX = 1; lastMoveDirY = 0;
    lastSafe = { x: 0, y: 30 };
    playerPoly = window.PolyMath.makeOctagon(PRISM_R, Math.PI / 8);
    initialArea = window.PolyMath.area(playerPoly);
    currentArea = initialArea;
    dashTimer = 0;
    dashCooldown = 0;
    hitsTaken = 0;
    grazeCount = 0;
    perfectSyncCount = 0;
    afterimages = [];
    burnLines = [];

    lasers = [];
    rotors = [];
    shards = [];
    sparks = [];

    thresholdMark.style.left = Math.min(98, noHitMode ? 99 : selectedDiff.threshold) + '%';
    bpmPill.textContent = `${selectedDiff.bpm} BPM`;
    sectorBadge.textContent = SECTORS[0].label;
    syncCard.style.display = 'none';
    startOverlay.classList.add('hidden');
    resultOverlay.classList.add('hidden');
    hud.classList.remove('hidden');
    progressStrip.classList.remove('hidden');
    if ('ontouchstart' in window || navigator.maxTouchPoints > 0) {
      dashBtn.classList.add('show');
    }

    audio.playBeatStep(0, 0);
    updateHUD();
  }

  function returnToMenu() {
    state = 'menu';
    hud.classList.add('hidden');
    progressStrip.classList.add('hidden');
    dashBtn.classList.remove('show');
    syncBanner.classList.remove('show');
    resultOverlay.classList.add('hidden');
    startOverlay.classList.remove('hidden');
    renderDiffCards();
  }

  function integrityPct() {
    return Math.max(0, (currentArea / initialArea) * 100);
  }

  function currentSector() {
    for (let i = 0; i < SECTORS.length; i++) {
      if (distance >= SECTORS[i].minDist) return i;
    }
    return SECTORS.length - 1;
  }

  function showBanner(text, kind, dur = 1.6) {
    syncBanner.textContent = text;
    syncBanner.className = `sync-banner ${kind} show`;
    bannerTimer = dur;
  }

  function getPlayerBounds() {
    const b = window.PolyMath.bbox(playerPoly);
    const pad = 6;
    const minX = -ARENA_W + pad - b.minX;
    const maxX = ARENA_W - pad - b.maxX;
    const minY = -ARENA_H + pad - b.minY;
    const maxY = ARENA_H - pad - b.maxY;
    const cx = (b.minX + b.maxX) * 0.5;
    const cy = (b.minY + b.maxY) * 0.5;
    const radius = Math.max(22, Math.max(b.width, b.height) * 0.5);
    return {
      minX: minX > maxX ? 0 : minX,
      maxX: minX > maxX ? 0 : maxX,
      minY: minY > maxY ? 0 : minY,
      maxY: minY > maxY ? 0 : maxY,
      cx,
      cy,
      radius,
      bbox: b
    };
  }

  function clampPlayerPos(x, y) {
    const b = getPlayerBounds();
    return {
      x: Math.max(b.minX, Math.min(b.maxX, x)),
      y: Math.max(b.minY, Math.min(b.maxY, y))
    };
  }

  function getPlayerMaxSpeed() {
    return 390 * (1 + (1 - integrityPct() / 100) * 0.28);
  }

  function resetKeys() {
    keys.left = false;
    keys.right = false;
    keys.up = false;
    keys.down = false;
  }

  // ===== Beat-Synced Phase Blink =====
  function triggerDash() {
    if (state !== 'playing' || dashCooldown > 0 || dashTimer > 0) return;
    const bounds = getPlayerBounds();
    let dx = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
    let dy = (keys.down ? 1 : 0) - (keys.up ? 1 : 0);
    if (invertActive) { dx = -dx; dy = -dy; }

    if (dx === 0 && dy === 0) {
      if (pointerActive && pointerTarget) {
        const tx = invertActive ? -pointerTarget.x : pointerTarget.x;
        const ty = invertActive ? -pointerTarget.y : pointerTarget.y;
        dx = tx - px;
        dy = ty - py;
      } else if (Math.hypot(pvx, pvy) > 20) {
        dx = pvx; dy = pvy;
      } else {
        dx = lastMoveDirX; dy = lastMoveDirY;
      }
    }
    const m = Math.hypot(dx, dy);
    if (m > 0.001) { dx /= m; dy /= m; }
    else { dx = 1; dy = 0; }

    // Reflect away from arena walls if dashing straight into a boundary
    if (dx < -0.2 && px <= bounds.minX + 8) dx = Math.abs(dx);
    if (dx > 0.2 && px >= bounds.maxX - 8) dx = -Math.abs(dx);
    if (dy < -0.2 && py <= bounds.minY + 8) dy = Math.abs(dy);
    if (dy > 0.2 && py >= bounds.maxY - 8) dy = -Math.abs(dy);
    const m2 = Math.hypot(dx, dy) || 1;
    dashDirX = dx / m2;
    dashDirY = dy / m2;
    lastMoveDirX = dashDirX;
    lastMoveDirY = dashDirY;
    dashTimer = 0.14;

    // Check PERFECT SYNC timing against nearest beat drop (±105ms)
    const distToBeat = Math.min(beatAccum, beatPeriod - beatAccum);
    const isPerfect = distToBeat <= 0.105;
    if (isPerfect) {
      perfectSyncCount++;
      dashCooldown = selectedDiff.dashCooldown * 0.55;
      audio.playDash(true);
      showBanner('PERFECT SYNC', 'perfect', 0.65);
      syncCard.style.display = 'block';
      syncVal.textContent = grazeCount + perfectSyncCount;
      spawnSparks(px, py, 14, '#00f0ff');
    } else {
      dashCooldown = selectedDiff.dashCooldown;
      audio.playDash(false);
      spawnSparks(px, py, 7, '#a5f8ff');
    }
  }

  // ===== Fairness-Guaranteed Rhythm Laser Pattern Generator =====
  // Every real laser in a wave strictly clears a reachable 2D safe circle
  // larger than the player's live polygon bbox!
  function spawnBeatWave() {
    const s = currentSector();
    const diff = selectedDiff;
    const isGhost = () => s >= 3 && Math.random() < diff.ghostChance;
    const isInvis = () => s >= 2 && Math.random() < diff.invisChance;
    const teleBeats = s >= 4
      ? (diff.id === 'extreme' ? 1.55 : 1.75)
      : (diff.id === 'easy' ? 2.2 : 1.85);
    const teleSec = teleBeats * beatPeriod;

    const bounds = getPlayerBounds();
    const safeMargin = diff.id === 'easy' ? 40 : (diff.id === 'normal' ? 30 : (diff.id === 'hard' ? 22 : 16));
    const safeR = bounds.radius + safeMargin;
    const maxSpeed = getPlayerMaxSpeed();
    const maxReach = Math.max(90, maxSpeed * 0.6 * teleSec);

    // Pick a reachable safe 2D center inside actual arena bounds
    const loX = Math.max(bounds.minX, lastSafe.x - maxReach);
    const hiX = Math.min(bounds.maxX, lastSafe.x + maxReach);
    const loY = Math.max(bounds.minY, lastSafe.y - maxReach * 0.85);
    const hiY = Math.min(bounds.maxY, lastSafe.y + maxReach * 0.85);
    let sx = loX + Math.random() * Math.max(0, hiX - loX);
    let sy = loY + Math.random() * Math.max(0, hiY - loY);
    if (Math.hypot(sx - px, sy - py) < 42) {
      const ang = Math.random() * Math.PI * 2;
      sx = Math.max(loX, Math.min(hiX, px + Math.cos(ang) * 76));
      sy = Math.max(loY, Math.min(hiY, py + Math.sin(ang) * 62));
    }
    const safeWorldX = sx + bounds.cx;
    const safeWorldY = sy + bounds.cy;
    lastSafe = { x: sx, y: sy };

    const addLaser = (ox, oy, angle, opts = {}) => {
      const dur = opts.dur || teleSec;
      const isGhostBeam = !!opts.ghost;
      let tx = ox;
      let ty = oy;

      if (!isGhostBeam) {
        const dx = Math.cos(angle);
        const dy = Math.sin(angle);
        const nx = -dy;
        const ny = dx;
        const signedD = nx * (safeWorldX - tx) + ny * (safeWorldY - ty);
        if (Math.abs(signedD) < safeR) {
          if (opts.strictSkip) return false;
          // Push line along its normal cleanly outside the safe circle
          const pushSign = signedD >= 0 ? -1 : 1;
          const shift = (safeR - Math.abs(signedD) + 10) * pushSign;
          tx += nx * shift;
          ty += ny * shift;
        }
      }

      lasers.push({
        ox: tx,
        oy: ty,
        dx: Math.cos(angle),
        dy: Math.sin(angle),
        angle,
        teleTotal: dur,
        timer: dur,
        invis: !!opts.invis && !isGhostBeam,
        ghost: isGhostBeam,
        fired: false,
        lifeAfter: 0.22,
        heavy: !!opts.heavy
      });
      return true;
    };

    const addRotor = (cx, cy, startAng, angVel, lifeBeats, arms = 1) => {
      // Max 1 rotor at a time so players never get trapped between dual blenders
      if (rotors.length >= 1) return;
      rotors.push({
        cx,
        cy,
        angle: startAng,
        angVel,
        arms,
        warmup: beatPeriod * 2.0,
        life: lifeBeats * beatPeriod,
        hitCooldown: 0
      });
    };

    audio.playLaserCharge();

    if (s === 0) {
      // BOOT: Single vertical or horizontal on-beat beam aimed near player
      if (Math.random() < 0.5) {
        addLaser(px + (Math.random() - 0.5) * 40, 0, Math.PI / 2);
      } else {
        addLaser(0, py + (Math.random() - 0.5) * 35, 0);
      }
    } else if (s === 1) {
      // SYNC: Diagonal slash or framed parallel corridor around safe point
      if (Math.random() < 0.55) {
        const ang = (Math.random() < 0.5 ? 1 : -1) * (0.62 + Math.random() * 0.26);
        addLaser(px, py, ang, { invis: isInvis() });
      } else {
        const isHoriz = Math.random() < 0.5;
        if (isHoriz) {
          addLaser(0, safeWorldY - safeR - 14, 0);
          addLaser(0, safeWorldY + safeR + 14, 0);
        } else {
          addLaser(safeWorldX - safeR - 14, 0, Math.PI / 2);
          addLaser(safeWorldX + safeR + 14, 0, Math.PI / 2);
        }
      }
    } else if (s === 2) {
      // ROTATE: 1 smooth sweeping rotor + 1 supporting beam outside safe zone
      const dir = Math.random() < 0.5 ? 1 : -1;
      const speed = (diff.id === 'extreme' ? 1.05 : 0.8) * dir;
      addRotor(0, 0, Math.atan2(sy, sx) + Math.PI * 0.5, speed, 5.0, 1);
      addLaser(px, py, Math.random() * Math.PI, { invis: isInvis(), strictSkip: rotors.length > 0 });
    } else if (s === 3) {
      // GLITCH: Ghost fake beam + invisible real beam + invert curse!
      if (diff.invertEnabled && !invertTriggered && distance < 140) {
        invertTriggered = true;
        invertActive = true;
        invertTimer = 6.5;
        audio.playInvert();
        showBanner('SIGNAL INVERTED', 'invert', 2.4);
        glitchTimer = 0.45;
      }
      if (isGhost()) {
        addLaser(safeWorldX, safeWorldY, Math.random() * Math.PI, { ghost: true, dur: teleSec * 0.92 });
      }
      addLaser(px, py, Math.random() * Math.PI, { invis: true, heavy: true });
      if (diff.id === 'hard' || diff.id === 'extreme') {
        const sideAng = Math.random() < 0.5 ? Math.PI / 2 : 0;
        addLaser(safeWorldX + (sideAng === 0 ? 0 : (safeR + 28)), safeWorldY + (sideAng === 0 ? (safeR + 28) : 0), sideAng, {
          dur: teleSec + beatPeriod * 0.3,
          invis: isInvis(),
          strictSkip: true
        });
      }
    } else if (s === 4) {
      // MATRIX: Criss-cross corridor strictly framing (safeWorldX, safeWorldY)!
      if (Math.random() < 0.5) {
        addLaser(safeWorldX - safeR - 14, 0, Math.PI / 2, { invis: isInvis() });
        addLaser(safeWorldX + safeR + 14, 0, Math.PI / 2, { invis: isInvis() });
        addLaser(0, safeWorldY + (safeWorldY > 0 ? -(safeR + 16) : (safeR + 16)), 0, {
          dur: teleSec + beatPeriod * 0.2,
          heavy: true
        });
      } else {
        addLaser(safeWorldX - safeR - 16, safeWorldY, 0.72, { invis: isInvis() });
        addLaser(safeWorldX + safeR + 16, safeWorldY, -0.72, { invis: isInvis(), dur: teleSec + beatPeriod * 0.2 });
        if (diff.id === 'extreme' && Math.random() < 0.45) {
          addLaser(safeWorldX, safeWorldY, Math.PI / 2, { ghost: true, dur: teleSec * 0.85 });
        }
      }
    } else {
      // OVERDRIVE: Intense rhythm barrage with guaranteed escape pocket
      if (rotors.length === 0) {
        addRotor(
          0,
          0,
          Math.atan2(sy, sx) + Math.PI * 0.5,
          (Math.random() < 0.5 ? 1 : -1) * (diff.id === 'extreme' ? 1.12 : 0.88),
          4.5,
          diff.id === 'extreme' ? 2 : 1
        );
      }
      const maxBeams = rotors.length > 0 ? 1 : (diff.id === 'extreme' ? 2 : 2);
      const baseAng = Math.random() * Math.PI;
      for (let i = 0; i < maxBeams; i++) {
        const ang = baseAng + i * (Math.PI * 0.5);
        addLaser(
          safeWorldX + Math.cos(ang + Math.PI * 0.5) * (safeR + 18),
          safeWorldY + Math.sin(ang + Math.PI * 0.5) * (safeR + 18),
          ang,
          { dur: teleSec + i * beatPeriod * 0.24, invis: isInvis(), heavy: i === 0 }
        );
      }
    }
  }

  // ===== Slice Execution =====
  function fireLaser(lz) {
    lz.fired = true;
    if (lz.ghost) return;
    audio.playLaserFire(lz.heavy);
    shakeMag = Math.max(shakeMag, lz.heavy ? 8 : 5);
    applyLineCut(lz.ox, lz.oy, lz.dx, lz.dy, 2.2);
  }

  function applyLineCut(ox, oy, dx, dy, kerfHalf) {
    const lx = ox - px;
    const ly = oy - py;
    const dist = window.PolyMath.minDistancePolyToLine(playerPoly, lx, ly, dx, dy);

    if (dashTimer > 0) {
      if (dist < 42) registerGraze();
      return false;
    }

    const hit = window.PolyMath.sliceWithKerf(playerPoly, lx, ly, dx, dy, kerfHalf);
    if (!hit) {
      if (dist > 0 && dist < 24) registerGraze();
      return false;
    }

    const prevArea = currentArea;
    playerPoly = hit.kept;
    currentArea = hit.keptArea;
    hitsTaken++;

    // Spawn severed neon polygon shard
    const sevWorld = hit.severed.map(pt => ({ x: pt.x + px, y: pt.y + py }));
    const sc = window.PolyMath.centroid(sevWorld);
    shards.push({
      poly: sevWorld.map(pt => ({ x: pt.x - sc.x, y: pt.y - sc.y })),
      x: sc.x,
      y: sc.y,
      vx: hit.severedDir.x * (180 + Math.random() * 140),
      vy: hit.severedDir.y * (180 + Math.random() * 140),
      rot: 0,
      vrot: (Math.random() < 0.5 ? -1 : 1) * (4 + Math.random() * 5),
      life: 1.35
    });

    burnLines.push({
      x1: ox - dx * 260, y1: oy - dy * 260,
      x2: ox + dx * 260, y2: oy + dy * 260,
      life: 0.35
    });

    // Glitch juice
    hitstopTimer = Math.min(0.075, 0.04 + ((prevArea - currentArea) / initialArea) * 0.12);
    shakeMag = Math.max(shakeMag, 16);
    glitchTimer = 0.28;
    flashColor = '#ff2a85';
    flashAlpha = 0.26;
    audio.playSliceHit();
    spawnSparks(px, py, 20, '#ff2a85');
    spawnSparks(px, py, 14, '#00f0ff');

    if (noHitMode || integrityPct() < selectedDiff.threshold) {
      triggerDefeat();
    }
    return true;
  }

  function registerGraze() {
    grazeCount++;
    syncCard.style.display = 'block';
    syncVal.textContent = grazeCount + perfectSyncCount;
    audio.playGraze(grazeCount);
    spawnSparks(px, py, 6, '#44ff9a');
  }

  function spawnSparks(wx, wy, count, color) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 80 + Math.random() * 280;
      sparks.push({
        x: wx, y: wy,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        size: 2 + Math.random() * 3.8,
        color,
        life: 0.35 + Math.random() * 0.35
      });
    }
  }

  function triggerVictory() {
    state = 'victory_anim';
    animTimer = 1.45;
    lasers = [];
    rotors = [];
    invertActive = false;
    syncBanner.classList.remove('show');
    audio.playVictory();
    shakeMag = 24;
    flashColor = '#00f0ff';
    flashAlpha = 0.6;
    spawnSparks(0, 0, 50, '#00f0ff');
    spawnSparks(0, 0, 35, '#ff2a85');
  }

  function triggerDefeat() {
    state = 'defeat_anim';
    animTimer = 1.2;
    invertActive = false;
    syncBanner.classList.remove('show');
    audio.playDefeat();
    shakeMag = 22;
    glitchTimer = 0.55;
    spawnSparks(px, py, 44, '#ff2a85');
    spawnSparks(px, py, 28, '#00f0ff');
  }

  function showResult(cleared) {
    state = 'result';
    const pct = integrityPct();
    const rank = window.PolyMath.computeRank(pct, selectedDiff.threshold, cleared, hitsTaken === 0);
    const saved = window.DuoStorage.saveResult(GAME_ID, selectedDiff.id, {
      pct: Math.round(pct * 10) / 10,
      cleared,
      noHit: hitsTaken === 0,
      rank
    });

    const badge = document.getElementById('resultBadge');
    const title = document.getElementById('resultTitle');
    const sub = document.getElementById('resultSub');
    if (cleared) {
      badge.textContent = hitsTaken === 0 ? 'FLAWLESS BREACH' : 'CORE BREACHED';
      badge.className = 'result-badge win';
      title.textContent = selectedDiff.id === 'extreme' ? 'OVERCLOCK 已被击穿！' : 'AI 核心已击碎！';
      sub.textContent = hitsTaken === 0
        ? `100.0% 无伤突破【${selectedDiff.name}】(${selectedDiff.bpm} BPM)！`
        : `你冲破激光矩阵击毁了【${selectedDiff.name}】AI 核心（门槛 ${selectedDiff.threshold}%）。`;
    } else {
      badge.textContent = noHitMode ? 'ONE-HIT FAIL' : 'SYSTEM SHATTERED';
      badge.className = 'result-badge';
      title.textContent = noHitMode ? '无伤核心已破损' : '棱晶残量不足';
      sub.textContent = noHitMode
        ? `在距 AI 核心 ${distance.toFixed(0)}m 处被激光刃击中。`
        : `剩余 ${pct.toFixed(1)}%，低于【${selectedDiff.name}】门槛 ${selectedDiff.threshold}%（还差 ${distance.toFixed(0)}m）。`;
    }

    document.getElementById('resPct').textContent = `${pct.toFixed(1)}%`;
    document.getElementById('resRank').textContent = rank;
    document.getElementById('resSkill').textContent = `${grazeCount} / ${perfectSyncCount}`;
    document.getElementById('resDiff').textContent = `${selectedDiff.name}${noHitMode ? '·无伤' : ''}`;
    document.getElementById('resHits').textContent = `${hitsTaken}`;
    const bestShown = saved.bestClearPct != null ? saved.bestClearPct : saved.bestPct;
    document.getElementById('resBest').textContent = `${bestShown.toFixed(1)}%`;

    hud.classList.add('hidden');
    progressStrip.classList.add('hidden');
    dashBtn.classList.remove('show');
    resultOverlay.classList.remove('hidden');
  }

  // ===== Main Update =====
  function update(rawDt) {
    const dt = Math.min(rawDt, 0.05);

    if (hitstopTimer > 0) {
      hitstopTimer -= dt;
      return;
    }

    shakeMag = Math.max(0, shakeMag - dt * 40);
    glitchTimer = Math.max(0, glitchTimer - dt);
    flashAlpha = Math.max(0, flashAlpha - dt * 1.8);
    beatPulse = Math.max(0, beatPulse - dt * 4.2);

    if (bannerTimer > 0) {
      bannerTimer -= dt;
      if (bannerTimer <= 0 && !invertActive) {
        syncBanner.classList.remove('show');
      }
    }

    if (state === 'menu' || state === 'result') {
      elapsed += dt;
      scrollZ += dt * 1.6;
      return;
    }

    elapsed += dt;

    // Debris & sparks
    for (let i = shards.length - 1; i >= 0; i--) {
      const sh = shards[i];
      sh.x += sh.vx * dt;
      sh.y += sh.vy * dt;
      sh.vx *= 0.98;
      sh.vy *= 0.98;
      sh.rot += sh.vrot * dt;
      sh.life -= dt;
      if (sh.life <= 0) shards.splice(i, 1);
    }
    for (let i = sparks.length - 1; i >= 0; i--) {
      const sp = sparks[i];
      sp.x += sp.vx * dt;
      sp.y += sp.vy * dt;
      sp.life -= dt;
      if (sp.life <= 0) sparks.splice(i, 1);
    }
    for (let i = burnLines.length - 1; i >= 0; i--) {
      burnLines[i].life -= dt;
      if (burnLines[i].life <= 0) burnLines.splice(i, 1);
    }

    if (state === 'victory_anim') {
      animTimer -= dt;
      scrollZ += dt * 14;
      if (animTimer <= 0) showResult(true);
      return;
    }
    if (state === 'defeat_anim') {
      animTimer -= dt;
      if (animTimer <= 0) showResult(false);
      return;
    }

    // ===== PLAYING =====
    const secIdx = currentSector();
    if (secIdx !== sectorIndex) {
      sectorIndex = secIdx;
      sectorBadge.textContent = SECTORS[sectorIndex].label;
      flashColor = '#00f0ff';
      flashAlpha = 0.16;
      if (selectedDiff.rollEnabled) {
        targetRoll = (sectorIndex % 2 === 0 ? 1 : -1) * (sectorIndex >= 4 ? 0.065 : 0.032);
      }
    }
    camRoll += (targetRoll - camRoll) * Math.min(1, dt * 2.5);

    // Distance advance
    const speed = selectedDiff.speedBase * (1 + (1 - distance / TOTAL_DIST) * 0.18);
    distance = Math.max(0, distance - speed * dt);
    scrollZ += speed * dt * 0.35;

    // Invert curse countdown
    if (invertActive) {
      invertTimer -= dt;
      if (invertTimer <= 0) {
        invertActive = false;
        syncBanner.classList.remove('show');
      }
    }

    // Beat sequencer clock
    beatAccum += dt;
    if (!subFired && beatAccum >= beatPeriod * 0.5) {
      subFired = true;
      audio.playSubTick(beatCount, sectorIndex);
    }
    if (beatAccum >= beatPeriod) {
      beatAccum -= beatPeriod;
      subFired = false;
      beatCount++;
      beatPulse = 1;
      audio.playBeatStep(beatCount, sectorIndex);
      if (distance > 12) {
        waveBeatCountdown--;
        if (waveBeatCountdown <= 0) {
          spawnBeatWave();
          waveBeatCountdown = selectedDiff.beatsPerWave[sectorIndex] || 1;
        }
      }
    }

    // 2D Player Movement
    const maxSpeed = getPlayerMaxSpeed();
    dashCooldown = Math.max(0, dashCooldown - dt);
    dashBtn.classList.toggle('cooling', dashCooldown > 0);

    if (dashTimer > 0) {
      dashTimer -= dt;
      pvx = dashDirX * 820;
      pvy = dashDirY * 820;
      afterimages.push({ x: px, y: py, poly: playerPoly, alpha: 0.6 });
    } else if (pointerActive && pointerTarget) {
      const tx = invertActive ? -pointerTarget.x : pointerTarget.x;
      const ty = invertActive ? -pointerTarget.y : pointerTarget.y;
      pvx = Math.max(-maxSpeed * 1.4, Math.min(maxSpeed * 1.4, (tx - px) * 15));
      pvy = Math.max(-maxSpeed * 1.4, Math.min(maxSpeed * 1.4, (ty - py) * 15));
      if (Math.hypot(pvx, pvy) > 25) {
        const m = Math.hypot(pvx, pvy);
        lastMoveDirX = pvx / m;
        lastMoveDirY = pvy / m;
      }
    } else {
      let ix = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
      let iy = (keys.down ? 1 : 0) - (keys.up ? 1 : 0);
      if (invertActive) { ix = -ix; iy = -iy; }
      const len = Math.hypot(ix, iy);
      if (len > 0) {
        ix /= len; iy /= len;
        lastMoveDirX = ix;
        lastMoveDirY = iy;
      }
      pvx += (ix * maxSpeed - pvx) * Math.min(1, dt * 19);
      pvy += (iy * maxSpeed - pvy) * Math.min(1, dt * 19);
    }

    const clamped = clampPlayerPos(px + pvx * dt, py + pvy * dt);
    px = clamped.x;
    py = clamped.y;

    for (let i = afterimages.length - 1; i >= 0; i--) {
      afterimages[i].alpha -= dt * 4.2;
      if (afterimages[i].alpha <= 0) afterimages.splice(i, 1);
    }

    // Update lasers
    for (let i = lasers.length - 1; i >= 0; i--) {
      const lz = lasers[i];
      if (!lz.fired) {
        lz.timer -= dt;
        if (lz.timer <= 0) {
          fireLaser(lz);
          if (state !== 'playing') return;
        }
      } else {
        lz.lifeAfter -= dt;
        if (lz.lifeAfter <= 0) lasers.splice(i, 1);
      }
    }

    // Update rotating guillotine blades
    for (let i = rotors.length - 1; i >= 0; i--) {
      const r = rotors[i];
      if (r.warmup > 0) {
        r.warmup -= dt;
      } else {
        r.angle += r.angVel * dt;
        r.life -= dt;
        r.hitCooldown = Math.max(0, r.hitCooldown - dt);
        if (r.hitCooldown <= 0) {
          for (let a = 0; a < r.arms; a++) {
            const ang = r.angle + (a * Math.PI) / r.arms;
            const didCut = applyLineCut(r.cx, r.cy, Math.cos(ang), Math.sin(ang), 2.0);
            if (didCut) {
              r.hitCooldown = 0.6;
              if (state !== 'playing') return;
              break;
            }
          }
        }
      }
      if (r.life <= 0) rotors.splice(i, 1);
    }

    if (distance <= 0) {
      triggerVictory();
      return;
    }

    updateHUD();
  }

  function updateHUD() {
    const pct = integrityPct();
    integrityVal.textContent = `${pct.toFixed(1)}%`;
    integrityVal.classList.toggle('danger', pct < selectedDiff.threshold + 12);
    integrityBar.style.width = `${Math.min(100, pct)}%`;
    distVal.textContent = `${Math.ceil(distance)}m`;
    progFill.style.width = `${((TOTAL_DIST - distance) / TOTAL_DIST) * 100}%`;
  }

  // ===== Rendering (Synthwave Cyber-Tunnel) =====
  function render() {
    ctx.save();
    ctx.fillStyle = '#070511';
    ctx.fillRect(0, 0, W, H);

    ctx.translate(W * 0.5, H * 0.5);
    if (camRoll !== 0) ctx.rotate(camRoll);
    if (shakeMag > 0.2) {
      ctx.translate((Math.random() - 0.5) * shakeMag, (Math.random() - 0.5) * shakeMag);
    }

    drawTunnelAndCore();
    drawArenaFrame();
    drawLaserTelegraphs();
    drawRotors();
    drawShards();
    drawPlayer();
    drawLaserActive();
    drawSparks();

    ctx.restore();

    if (flashAlpha > 0.01) {
      ctx.fillStyle = flashColor;
      ctx.globalAlpha = flashAlpha;
      ctx.fillRect(0, 0, W, H);
      ctx.globalAlpha = 1;
    }

    if (glitchTimer > 0) {
      ctx.fillStyle = 'rgba(255, 42, 133, 0.16)';
      for (let i = 0; i < 4; i++) {
        ctx.fillRect(0, Math.random() * H, W, 6 + Math.random() * 14);
      }
    }

    if (invertActive) {
      const vg = ctx.createRadialGradient(W * 0.5, H * 0.5, Math.min(W, H) * 0.24, W * 0.5, H * 0.5, Math.max(W, H) * 0.72);
      vg.addColorStop(0, 'rgba(255, 42, 133, 0)');
      vg.addColorStop(1, 'rgba(255, 42, 133, 0.36)');
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, W, H);
    }
  }

  function drawTunnelAndCore() {
    const prox = 1 - distance / TOTAL_DIST;
    const maxR = Math.hypot(W, H) * 0.62;

    // Perspective grid tunnel squares flying past
    const rings = 11;
    for (let i = 0; i < rings; i++) {
      const t = (i + (scrollZ % 1)) / rings;
      const p = t * t * t;
      const rx = maxR * 0.85 * p + 26;
      const ry = maxR * 0.56 * p + 18;
      ctx.strokeStyle = i % 2 === 0
        ? `rgba(0, 240, 255, ${0.12 + p * 0.35 + beatPulse * 0.14})`
        : `rgba(180, 45, 255, ${0.1 + p * 0.28 + beatPulse * 0.12})`;
      ctx.lineWidth = 1.2 + p * 2.2;
      ctx.strokeRect(-rx, -ry, rx * 2, ry * 2);
    }

    // Corner perspective lines
    ctx.strokeStyle = 'rgba(0, 240, 255, 0.18)';
    ctx.lineWidth = 1.5;
    [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([sx, sy]) => {
      ctx.beginPath();
      ctx.moveTo(sx * 28, sy * 20);
      ctx.lineTo(sx * maxR, sy * maxR * 0.68);
      ctx.stroke();
    });

    // Colossal Rogue AI Core at vanishing point
    const coreR = 26 + prox * 62 + beatPulse * 14;
    const cg = ctx.createRadialGradient(0, 0, coreR * 0.1, 0, 0, coreR * 2.2);
    cg.addColorStop(0, invertActive ? 'rgba(255, 42, 133, 0.95)' : 'rgba(255, 65, 165, 0.85)');
    cg.addColorStop(0.45, 'rgba(130, 30, 255, 0.26)');
    cg.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.arc(0, 0, coreR * 2.2, 0, Math.PI * 2);
    ctx.fill();

    // Rotating outer AI ring
    ctx.save();
    ctx.rotate(elapsed * (0.7 + prox * 1.4));
    ctx.strokeStyle = invertActive ? '#ff99d6' : '#00f0ff';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI * 2) / 8;
      const rr = coreR * 1.18;
      if (i === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
      else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    ctx.closePath();
    ctx.stroke();
    ctx.restore();

    // Contracting Beat Ring synced to music!
    const beatFrac = 1 - beatAccum / beatPeriod; // 1 -> 0
    ctx.save();
    ctx.strokeStyle = `rgba(0, 240, 255, ${0.18 + beatFrac * 0.5})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, coreR + beatFrac * 180, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Core eye
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(0, 0, coreR * 0.34, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawArenaFrame() {
    const s = getScale();
    const hw = ARENA_W * s;
    const hh = ARENA_H * s;
    ctx.save();
    ctx.strokeStyle = invertActive ? 'rgba(255, 42, 133, 0.7)' : 'rgba(0, 240, 255, 0.32)';
    ctx.lineWidth = 1.6;
    ctx.setLineDash([12, 10]);
    ctx.strokeRect(-hw, -hh, hw * 2, hh * 2);
    ctx.setLineDash([]);
    ctx.restore();
  }

  function drawLaserTelegraphs() {
    const s = getScale();
    const len = Math.max(W, H) * 1.4;
    for (const lz of lasers) {
      if (lz.fired) continue;
      const t = 1 - lz.timer / lz.teleTotal; // 0 -> 1
      let alpha = 0.86;
      if (lz.invis && lz.timer < lz.teleTotal * 0.48) {
        alpha = Math.max(0.14, (lz.timer / (lz.teleTotal * 0.48)) * 0.36);
      }
      if (lz.ghost && t > 0.55) {
        alpha *= 0.35 + Math.sin(elapsed * 60) * 0.3;
      }

      ctx.save();
      ctx.translate(lz.ox * s, lz.oy * s);
      ctx.rotate(lz.angle);
      ctx.globalAlpha = alpha;

      const bw = (lz.heavy ? 32 : 20) * (1 - t * 0.78);
      ctx.fillStyle = lz.ghost ? 'rgba(0, 240, 255, 0.16)' : 'rgba(255, 42, 133, 0.22)';
      ctx.fillRect(-len, -bw * 0.5, len * 2, bw);

      ctx.strokeStyle = lz.ghost ? '#00f0ff' : (t > 0.78 ? '#fff' : '#ff2a85');
      ctx.lineWidth = lz.heavy ? 3.2 : 2;
      if (lz.ghost) ctx.setLineDash([14, 12]);
      ctx.beginPath();
      ctx.moveTo(-len, 0);
      ctx.lineTo(len, 0);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }
  }

  function drawLaserActive() {
    const s = getScale();
    const len = Math.max(W, H) * 1.4;
    for (const lz of lasers) {
      if (!lz.fired || lz.ghost) continue;
      const p = lz.lifeAfter / 0.22;
      ctx.save();
      ctx.translate(lz.ox * s, lz.oy * s);
      ctx.rotate(lz.angle);
      ctx.globalAlpha = p;
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = (lz.heavy ? 22 : 14) * p;
      ctx.shadowColor = '#ff2a85';
      ctx.shadowBlur = 26;
      ctx.beginPath();
      ctx.moveTo(-len, 0);
      ctx.lineTo(len, 0);
      ctx.stroke();
      ctx.restore();
    }

    for (const bl of burnLines) {
      ctx.save();
      ctx.globalAlpha = bl.life / 0.35;
      ctx.strokeStyle = '#00f0ff';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(bl.x1 * s, bl.y1 * s);
      ctx.lineTo(bl.x2 * s, bl.y2 * s);
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawRotors() {
    const s = getScale();
    const len = Math.max(W, H) * 0.9;
    for (const r of rotors) {
      ctx.save();
      ctx.translate(r.cx * s, r.cy * s);
      const isWarm = r.warmup > 0;
      for (let a = 0; a < r.arms; a++) {
        const ang = r.angle + (a * Math.PI) / r.arms;
        ctx.save();
        ctx.rotate(ang);
        if (isWarm) {
          ctx.globalAlpha = 0.4 + Math.sin(elapsed * 26) * 0.22;
          ctx.strokeStyle = '#ff9944';
          ctx.lineWidth = 2.5;
          ctx.setLineDash([12, 10]);
          ctx.beginPath();
          ctx.moveTo(-len, 0);
          ctx.lineTo(len, 0);
          ctx.stroke();
          ctx.setLineDash([]);
        } else {
          ctx.strokeStyle = '#ffea85';
          ctx.lineWidth = 10;
          ctx.shadowColor = '#ff5500';
          ctx.shadowBlur = 24;
          ctx.beginPath();
          ctx.moveTo(-len, 0);
          ctx.lineTo(len, 0);
          ctx.stroke();
          ctx.strokeStyle = '#fff';
          ctx.lineWidth = 3;
          ctx.stroke();
        }
        ctx.restore();
      }
      // Hub + clear spin direction arrow during warmup
      if (isWarm) {
        const spinDir = r.angVel >= 0 ? 1 : -1;
        ctx.strokeStyle = '#ffbb66';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(0, 0, 26 * s, r.angle, r.angle + spinDir * 1.15, spinDir < 0);
        ctx.stroke();
      }
      ctx.fillStyle = isWarm ? '#ff9944' : '#ff2a85';
      ctx.beginPath();
      ctx.arc(0, 0, 10 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawPlayer() {
    if (state === 'defeat_anim' && animTimer < 0.85) return;
    const s = getScale();

    // Afterimages
    for (const img of afterimages) {
      ctx.save();
      ctx.translate(img.x * s, img.y * s);
      ctx.scale(s, s);
      ctx.globalAlpha = img.alpha * 0.5;
      tracePoly(img.poly);
      ctx.fillStyle = '#00f0ff';
      ctx.fill();
      ctx.restore();
    }

    ctx.save();
    ctx.translate(px * s, py * s);
    ctx.scale(s, s);

    // Subtle neon glow
    ctx.shadowColor = dashTimer > 0 ? '#ffffff' : (invertActive ? '#ff2a85' : '#00f0ff');
    ctx.shadowBlur = dashTimer > 0 ? 30 : 18 + beatPulse * 10;

    tracePoly(playerPoly);
    const fill = ctx.createRadialGradient(0, 0, 4, 0, 0, PRISM_R);
    fill.addColorStop(0, '#e8ffff');
    fill.addColorStop(0.48, invertActive ? '#ff4da6' : '#00d9ff');
    fill.addColorStop(1, invertActive ? '#6d1249' : '#0b4b75');
    ctx.fillStyle = fill;
    ctx.fill();

    // Inner wireframe prism core clipped to remaining polygon
    ctx.save();
    ctx.clip();
    const cent = window.PolyMath.centroid(playerPoly);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cent.x * 0.4, cent.y * 0.4, 18 + beatPulse * 4, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(cent.x * 0.4, cent.y * 0.4, 7 + beatPulse * 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    tracePoly(playerPoly);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.6;
    ctx.stroke();
    ctx.shadowBlur = 0;

    // Cooldown ring
    if (dashCooldown > 0) {
      const ratio = 1 - dashCooldown / selectedDiff.dashCooldown;
      ctx.beginPath();
      ctx.arc(0, 0, PRISM_R + 12, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio);
      ctx.strokeStyle = 'rgba(0, 240, 255, 0.6)';
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }

    ctx.restore();

    // Subtle target reticle when dragging (in arena coords, makes inverted pointer crystal clear)
    if (pointerActive && pointerTarget && state === 'playing') {
      const rx = (invertActive ? -pointerTarget.x : pointerTarget.x) * s;
      const ry = (invertActive ? -pointerTarget.y : pointerTarget.y) * s;
      ctx.save();
      ctx.strokeStyle = invertActive ? '#ff99d6' : 'rgba(0, 240, 255, 0.72)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(rx, ry, 10, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawShards() {
    const s = getScale();
    for (const sh of shards) {
      ctx.save();
      ctx.translate(sh.x * s, sh.y * s);
      ctx.rotate(sh.rot);
      ctx.scale(s, s);
      ctx.globalAlpha = Math.max(0, sh.life / 1.35);
      tracePoly(sh.poly);
      ctx.fillStyle = '#00d9ff';
      ctx.fill();
      ctx.strokeStyle = '#ff2a85';
      ctx.lineWidth = 2.2;
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawSparks() {
    const s = getScale();
    for (const sp of sparks) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, sp.life * 2);
      ctx.fillStyle = sp.color;
      ctx.beginPath();
      ctx.arc(sp.x * s, sp.y * s, sp.size * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function tracePoly(poly) {
    if (!poly || poly.length < 3) return;
    ctx.beginPath();
    ctx.moveTo(poly[0].x, poly[0].y);
    for (let i = 1; i < poly.length; i++) ctx.lineTo(poly[i].x, poly[i].y);
    ctx.closePath();
  }

  // ===== Inputs =====
  window.addEventListener('keydown', e => {
    const k = e.key.toLowerCase();
    if (k === 'arrowleft' || k === 'a') keys.left = true;
    if (k === 'arrowright' || k === 'd') keys.right = true;
    if (k === 'arrowup' || k === 'w') keys.up = true;
    if (k === 'arrowdown' || k === 's') keys.down = true;
    if (e.key === ' ' || e.key === 'Shift') {
      if (state === 'playing') { e.preventDefault(); triggerDash(); }
    }
    if (k === 'r' && (state === 'playing' || state === 'result')) startGame();
    if (e.key === 'Enter' && (state === 'menu' || state === 'result')) startGame();
  });

  window.addEventListener('keyup', e => {
    const k = e.key.toLowerCase();
    if (k === 'arrowleft' || k === 'a') keys.left = false;
    if (k === 'arrowright' || k === 'd') keys.right = false;
    if (k === 'arrowup' || k === 'w') keys.up = false;
    if (k === 'arrowdown' || k === 's') keys.down = false;
  });

  function updatePointer(clientX, clientY) {
    const s = getScale();
    const dx = clientX - W * 0.5;
    const dy = clientY - H * 0.5;
    // Un-rotate by -camRoll so pointer dragging stays 1:1 with cursor/finger
    const cos = Math.cos(-camRoll);
    const sin = Math.sin(-camRoll);
    const lx = (dx * cos - dy * sin) / s;
    const ly = (dx * sin + dy * cos) / s;
    pointerTarget = {
      x: Math.max(-ARENA_W, Math.min(ARENA_W, lx)),
      y: Math.max(-ARENA_H, Math.min(ARENA_H, ly))
    };
  }

  window.addEventListener('blur', resetKeys);
  document.addEventListener('visibilitychange', () => { if (document.hidden) resetKeys(); });

  canvas.addEventListener('pointerdown', e => {
    if (state !== 'playing') return;
    pointerActive = true;
    updatePointer(e.clientX, e.clientY);
  });
  canvas.addEventListener('pointermove', e => {
    if (!pointerActive || state !== 'playing') return;
    updatePointer(e.clientX, e.clientY);
  });
  window.addEventListener('pointerup', () => {
    pointerActive = false;
    pointerTarget = null;
  });

  dashBtn.addEventListener('pointerdown', e => {
    e.preventDefault();
    e.stopPropagation();
    triggerDash();
  });

  document.getElementById('startBtn').addEventListener('click', startGame);
  document.getElementById('retryBtn').addEventListener('click', startGame);
  document.getElementById('restartBtn').addEventListener('click', startGame);
  document.getElementById('menuBtn').addEventListener('click', returnToMenu);
  document.getElementById('changeDiffBtn').addEventListener('click', returnToMenu);
  muteBtn.addEventListener('click', () => {
    const muted = audio.toggleMute();
    muteBtn.textContent = muted ? '🔇' : '🔊';
  });

  window.addEventListener('resize', resize);

  // ===== Boot =====
  resize();
  playerPoly = window.PolyMath.makeOctagon(PRISM_R, Math.PI / 8);
  initialArea = window.PolyMath.area(playerPoly);
  currentArea = initialArea;
  renderDiffCards();

  let lastTs = performance.now();
  function loop(ts) {
    const dt = (ts - lastTs) / 1000;
    lastTs = ts;
    update(dt);
    render();
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
})();
