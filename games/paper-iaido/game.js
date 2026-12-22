/**
 * 和风居合·纸人突围 (Paper Iaido)
 * Real-time convex polygon slicing along a 3D-projected shrine bridge.
 * 4 difficulty tiers; Shura (修罗) is deliberately much harder than Zangeki Tofu.
 */
(function () {
  'use strict';

  const GAME_ID = 'paper-iaido';
  const TOTAL_DIST = 300; // cm (3.00m)

  const DIFFICULTIES = [
    {
      id: 'easy',
      name: '见习',
      tag: '入门',
      desc: '预警线清晰且持续较久，节奏温和，适合熟悉纸身切割手感。',
      threshold: 10,
      speedBase: 5.4,       // cm/s
      spawnBase: 1.48,      // seconds
      spawnMin: 0.92,
      telegraphBase: 1.08,
      telegraphMin: 0.72,
      invisChance: 0,
      feintChance: 0,
      curseEnabled: false,
      surgeEnabled: false,
      dashCooldown: 0.95
    },
    {
      id: 'normal',
      name: '师范',
      tag: '对标原作',
      desc: '还原《斩击豆腐》的 6 阶段推进：单刀、斜斩、二刀流、浅隐形与网格斩。',
      threshold: 10,
      speedBase: 5.15,
      spawnBase: 1.24,
      spawnMin: 0.62,
      telegraphBase: 0.9,
      telegraphMin: 0.52,
      invisChance: 0.25,
      feintChance: 0.08,
      curseEnabled: false,
      surgeEnabled: false,
      dashCooldown: 1.15
    },
    {
      id: 'hard',
      name: '鬼斧',
      tag: '超越原作',
      desc: '预警线提前消失，加入虚晃假刀与多段交叉网格；门槛提升至 25%。',
      threshold: 25,
      speedBase: 4.9,
      spawnBase: 1.0,
      spawnMin: 0.44,
      telegraphBase: 0.74,
      telegraphMin: 0.42,
      invisChance: 0.48,
      feintChance: 0.2,
      curseEnabled: false,
      surgeEnabled: true,
      dashCooldown: 1.25
    },
    {
      id: 'shura',
      name: '修罗',
      tag: '极限地狱',
      desc: '高频瞬发隐形网格 + 25% 假刀 + 幻惑左右反转 + 动态变速 + 无喘息终段；门槛 40%！',
      threshold: 40,
      speedBase: 4.55,
      spawnBase: 0.82,
      spawnMin: 0.3,
      telegraphBase: 0.62,
      telegraphMin: 0.35,
      invisChance: 0.68,
      feintChance: 0.26,
      curseEnabled: true,
      surgeEnabled: true,
      dashCooldown: 1.38
    }
  ];

  const PHASES = [
    { minDist: 250, label: '序之型 · 单刀', short: '序' },
    { minDist: 200, label: '破之型 · 斜斩', short: '破' },
    { minDist: 150, label: '双之型 · 二刀', short: '双' },
    { minDist: 100, label: '幻之型 · 虚实', short: '幻' },
    { minDist: 50,  label: '灭之型 · 网格', short: '灭' },
    { minDist: 0,   label: '终之型 · 修罗', short: '终' }
  ];

  const canvas = document.getElementById('gameCanvas');
  const ctx = canvas.getContext('2d');
  const audio = new window.IaidoAudio();

  // DOM refs
  const hud = document.getElementById('hud');
  const integrityVal = document.getElementById('integrityVal');
  const integrityBar = document.getElementById('integrityBar');
  const thresholdMark = document.getElementById('thresholdMark');
  const distVal = document.getElementById('distVal');
  const phaseBadge = document.getElementById('phaseBadge');
  const grazeCard = document.getElementById('grazeCard');
  const grazeVal = document.getElementById('grazeVal');
  const progressStrip = document.getElementById('progressStrip');
  const progFill = document.getElementById('progFill');
  const curseBanner = document.getElementById('curseBanner');
  const dashBtn = document.getElementById('dashBtn');
  const startOverlay = document.getElementById('startOverlay');
  const resultOverlay = document.getElementById('resultOverlay');
  const diffGrid = document.getElementById('diffGrid');
  const noHitToggle = document.getElementById('noHitToggle');
  const muteBtn = document.getElementById('muteBtn');

  let W = 1280;
  let H = 720;
  let dpr = 1;

  // Game configuration
  let selectedDiff = DIFFICULTIES[1];
  let noHitMode = false;

  // State machine: 'menu' | 'playing' | 'victory_anim' | 'defeat_anim' | 'result'
  let state = 'menu';
  let elapsed = 0;
  let distance = TOTAL_DIST; // counts down 300 -> 0
  let phaseIndex = 0;
  let hitstopTimer = 0;
  let shakeMag = 0;
  let flashAlpha = 0;
  let flashColor = '#fff';
  let animTimer = 0;
  let taikoTimer = 0;
  let lastResult = null;

  // Playfield coordinates (normalized logical units around player)
  // Player moves within [-BRIDGE_HALF, +BRIDGE_HALF]
  const BRIDGE_HALF = 230;
  const PLAYER_BASE_W = 54; // half-width -> 108px wide
  const PLAYER_BASE_H = 72; // half-height -> 144px tall

  // Player state
  let playerX = 0;
  let playerVx = 0;
  let playerYOffset = 0;
  let playerTilt = 0;
  let playerPoly = [];
  let initialArea = 1;
  let currentArea = 1;
  let dashTimer = 0;
  let dashCooldown = 0;
  let dashDir = 0;
  let dashUsedCount = 0;
  let hitsTaken = 0;
  let grazeCount = 0;
  let grazePopTimer = 0;
  let afterimages = [];
  let burnEdges = []; // visual scorched glow when cut

  // Mirror curse state (Shura)
  let curseActive = false;
  let curseTimer = 0;
  let curseTriggeredOnce = false;
  let curseBannerTimer = 0;

  // Dynamic speed surge
  let speedMult = 1;
  let surgeTimer = 0;

  // Input state
  const keys = { left: false, right: false };
  let pointerActive = false;
  let pointerTargetX = null;

  // Entities
  let slashes = [];     // active / telegraph slashes
  let debris = [];      // severed paper polygons
  let particles = [];   // ink drops, sparks, cherry petals
  let petals = [];      // ambient drifting sakura
  let slashSpawnTimer = 0.8;
  let samuraiPose = 0;  // 0 idle, >0 charging, <0 recoil
  let samuraiFlash = 0;
  let scrollZ = 0;
  let kabutoFly = null; // victory animation flying hat

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth;
    H = window.innerHeight;
    canvas.width = Math.floor(W * dpr);
    canvas.height = Math.floor(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (petals.length === 0) initPetals();
  }

  function initPetals() {
    petals = [];
    for (let i = 0; i < 28; i++) {
      petals.push({
        x: Math.random() * W,
        y: Math.random() * H,
        s: 3 + Math.random() * 5,
        vx: -25 - Math.random() * 45,
        vy: 18 + Math.random() * 35,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 3,
        alpha: 0.45 + Math.random() * 0.45
      });
    }
  }

  function getScale() {
    // Scales logical bridge width smoothly across desktop & mobile
    return Math.min(1.12, Math.max(0.58, (W * 0.78) / (BRIDGE_HALF * 2.1)));
  }

  function playerScreenPos() {
    const s = getScale();
    const cx = W * 0.5;
    const cy = H * 0.72 + playerYOffset;
    return { x: cx + playerX * s, y: cy, s };
  }

  // ===== Difficulty Selection UI =====
  function renderDiffCards() {
    const summary = window.DuoStorage.getGameSummary(GAME_ID);
    diffGrid.innerHTML = '';
    DIFFICULTIES.forEach(d => {
      const rec = summary[d.id];
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'diff-card' + (d.id === 'shura' ? ' shura' : '') + (d.id === selectedDiff.id ? ' selected' : '');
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

  // ===== Game Reset & Start =====
  function startGame() {
    audio.init();
    noHitMode = !!noHitToggle.checked;

    state = 'playing';
    elapsed = 0;
    distance = TOTAL_DIST;
    phaseIndex = 0;
    hitstopTimer = 0;
    shakeMag = 0;
    flashAlpha = 0;
    taikoTimer = 0.2;
    scrollZ = 0;
    kabutoFly = null;

    playerX = 0;
    playerVx = 0;
    playerYOffset = 0;
    playerTilt = 0;
    playerPoly = window.PolyMath.makeTalisman(PLAYER_BASE_W, PLAYER_BASE_H, 16);
    initialArea = window.PolyMath.area(playerPoly);
    currentArea = initialArea;
    dashTimer = 0;
    dashCooldown = 0;
    dashDir = 0;
    dashUsedCount = 0;
    hitsTaken = 0;
    grazeCount = 0;
    grazePopTimer = 0;
    afterimages = [];
    burnEdges = [];

    curseActive = false;
    curseTimer = 0;
    curseTriggeredOnce = false;
    curseBannerTimer = 0;
    curseBanner.classList.remove('show');
    speedMult = 1;
    surgeTimer = 0;

    slashes = [];
    debris = [];
    particles = [];
    slashSpawnTimer = 0.72;
    samuraiPose = 0;
    samuraiFlash = 0;

    thresholdMark.style.left = Math.min(98, noHitMode ? 99 : selectedDiff.threshold) + '%';
    startOverlay.classList.add('hidden');
    resultOverlay.classList.add('hidden');
    hud.classList.remove('hidden');
    progressStrip.classList.remove('hidden');
    grazeCard.style.display = 'none';
    if ('ontouchstart' in window || navigator.maxTouchPoints > 0) {
      dashBtn.classList.add('show');
    }

    audio.playTaiko(0.95);
    updateHUD();
  }

  function returnToMenu() {
    state = 'menu';
    hud.classList.add('hidden');
    progressStrip.classList.add('hidden');
    dashBtn.classList.remove('show');
    curseBanner.classList.remove('show');
    resultOverlay.classList.add('hidden');
    startOverlay.classList.remove('hidden');
    renderDiffCards();
  }

  function integrityPct() {
    return Math.max(0, (currentArea / initialArea) * 100);
  }

  function currentPhase() {
    for (let i = 0; i < PHASES.length; i++) {
      if (distance >= PHASES[i].minDist) return i;
    }
    return PHASES.length - 1;
  }

  // ===== Dash (瞬步) =====
  function triggerDash() {
    if (state !== 'playing') return;
    if (dashCooldown > 0 || dashTimer > 0) return;
    const rawDir = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
    const dir = rawDir !== 0 ? (curseActive ? -rawDir : rawDir) : (playerVx >= 0 ? 1 : -1);
    dashDir = dir;
    dashTimer = 0.16;
    dashCooldown = selectedDiff.dashCooldown;
    dashUsedCount++;
    audio.playDash();
    spawnInkBurst(playerX, 0, 8, '#f3ead8');
  }

  // ===== Pattern Generator (6 Escalating Phases) =====
  function spawnSlashPattern() {
    const p = currentPhase();
    const diff = selectedDiff;
    const progress = 1 - distance / TOTAL_DIST; // 0 -> 1
    const baseTele = Math.max(
      diff.telegraphMin,
      diff.telegraphBase - progress * (diff.telegraphBase - diff.telegraphMin)
    );

    const makeSlash = (ox, oy, angle, opts = {}) => {
      const isFeint = !!opts.feint;
      const isInvis = !isFeint && !!opts.invis;
      const dur = opts.telegraph || baseTele;
      slashes.push({
        ox,
        oy,
        dx: Math.cos(angle),
        dy: Math.sin(angle),
        angle,
        telegraphTotal: dur,
        timer: dur,
        invis: isInvis,
        invisFadeAt: opts.invisFadeAt || (dur * 0.48),
        feint: isFeint,
        executed: false,
        lifeAfter: 0.24,
        heavy: !!opts.heavy,
        width: opts.heavy ? 12 : 7
      });
    };

    const aimJitter = (range) => playerX + (Math.random() * 2 - 1) * range;
    const wantInvis = () => Math.random() < diff.invisChance * (p >= 3 ? 1.15 : 0.4);
    const wantFeint = () => p >= 2 && Math.random() < diff.feintChance;

    // Trigger visual samurai stance
    samuraiPose = 1;
    samuraiFlash = 1;
    audio.playTelegraph(p >= 4 || diff.id === 'shura');

    if (p === 0) {
      // 序之型：单刀直斩 (Vertical or gently tilted)
      const x = Math.max(-BRIDGE_HALF + 30, Math.min(BRIDGE_HALF - 30, aimJitter(115)));
      const tilt = (Math.random() - 0.5) * 0.32;
      makeSlash(x, 0, Math.PI / 2 + tilt);
    } else if (p === 1) {
      // 破之型：斜斩 + 偶尔横切
      if (Math.random() < 0.72) {
        const x = aimJitter(90);
        const angle = (Math.random() < 0.5 ? 1 : -1) * (0.42 + Math.random() * 0.48);
        makeSlash(x, (Math.random() - 0.5) * 45, angle);
      } else {
        // Vertical pair framing a corridor
        const gapCenter = (Math.random() * 2 - 1) * (BRIDGE_HALF - 95);
        const gapHalf = diff.id === 'easy' ? 88 : (diff.id === 'shura' ? 60 : 72);
        makeSlash(gapCenter - gapHalf, 0, Math.PI / 2);
        makeSlash(gapCenter + gapHalf, 0, Math.PI / 2);
      }
    } else if (p === 2) {
      // 双之型：二刀流 X-cut / staggered pincers
      const cx = aimJitter(65);
      if (Math.random() < 0.55) {
        const ang = 0.58 + Math.random() * 0.25;
        makeSlash(cx, -12 + (Math.random() - 0.5) * 30, ang, { invis: wantInvis() });
        makeSlash(cx, -12 + (Math.random() - 0.5) * 30, -ang, { telegraph: baseTele + 0.08, invis: wantInvis() });
      } else {
        // Staggered left-right double strike
        const off = 68 + Math.random() * 40;
        makeSlash(cx - off * 0.5, 0, Math.PI / 2 + (Math.random() - 0.5) * 0.25);
        makeSlash(cx + off * 0.5, 0, Math.PI / 2 + (Math.random() - 0.5) * 0.25, {
          telegraph: baseTele + 0.14,
          feint: wantFeint()
        });
      }
    } else if (p === 3) {
      // 幻之型：虚晃假刀 + 隐形居合
      if (diff.curseEnabled && !curseTriggeredOnce && distance < 142) {
        triggerMirrorCurse();
      }
      if (wantFeint()) {
        const fakeX = playerX;
        const realX = Math.max(-BRIDGE_HALF + 35, Math.min(BRIDGE_HALF - 35, playerX + (Math.random() < 0.5 ? -95 : 95)));
        makeSlash(fakeX, 0, Math.PI / 2, { feint: true, telegraph: baseTele * 0.9 });
        makeSlash(realX, 0, Math.PI / 2 + (Math.random() - 0.5) * 0.45, {
          invis: true,
          telegraph: baseTele * 1.05,
          heavy: true
        });
      } else {
        const angle = (Math.random() - 0.5) * 1.65;
        makeSlash(aimJitter(55), (Math.random() - 0.5) * 40, angle, {
          invis: true,
          invisFadeAt: baseTele * 0.55,
          heavy: Math.random() < 0.4
        });
        if (diff.id === 'hard' || diff.id === 'shura') {
          makeSlash(aimJitter(120), 0, Math.PI / 2, { telegraph: baseTele + 0.18, invis: wantInvis() });
        }
      }
    } else if (p === 4) {
      // 灭之型：网格阵斩 (criss-cross shrinking diamond zones)
      const baseX = (Math.random() - 0.5) * 70;
      const count = diff.id === 'shura' ? 3 : 2;
      const gap = diff.id === 'shura' ? 92 : 112;
      for (let i = -1; i <= 1; i++) {
        if (count === 2 && i === 0) continue;
        makeSlash(baseX + i * gap, 0, 0.72, { invis: wantInvis(), telegraph: baseTele });
        makeSlash(baseX + i * gap, 0, -0.72, { invis: wantInvis(), telegraph: baseTele + 0.09 });
      }
      if (wantFeint()) {
        makeSlash(playerX, 0, Math.PI / 2, { feint: true, telegraph: baseTele * 0.85 });
      }
    } else {
      // 终之型：修罗狂斩 (Zero-breather barrage!)
      const roll = Math.random();
      if (roll < 0.42) {
        // Triple converging fan
        const cx = aimJitter(55);
        makeSlash(cx, 0, Math.PI / 2, { heavy: true, invis: wantInvis() });
        makeSlash(cx, 0, Math.PI / 2 + 0.58, { telegraph: baseTele + 0.06, invis: wantInvis() });
        makeSlash(cx, 0, Math.PI / 2 - 0.58, { telegraph: baseTele + 0.12, invis: wantInvis() });
      } else if (roll < 0.76) {
        // Rapid diagonal scissors aimed straight at player
        const s = Math.random() < 0.5 ? 1 : -1;
        makeSlash(playerX + s * 44, 0, Math.PI / 2 - s * 0.28, { telegraph: baseTele * 0.9, invis: wantInvis() });
        makeSlash(playerX - s * 10, 0, s * 0.62, { telegraph: baseTele * 0.96, heavy: true, invis: diff.id === 'shura' });
        if (diff.id === 'shura') {
          makeSlash(playerX, 0, 0.08 * s, { feint: Math.random() < 0.35, telegraph: baseTele * 0.82 });
        }
      } else {
        // Vertical prison with tiny safe lane
        const safe = (Math.random() * 2 - 1) * (BRIDGE_HALF - 70);
        const safeHalf = diff.id === 'shura' ? 52 : 64;
        makeSlash(safe - safeHalf, 0, Math.PI / 2, { heavy: true });
        makeSlash(safe + safeHalf, 0, Math.PI / 2, { heavy: true });
        if (diff.id === 'shura') {
          makeSlash(safe + (Math.random() - 0.5) * 20, -25, (Math.random() - 0.5) * 0.6, {
            telegraph: baseTele + 0.16,
            invis: true
          });
        }
      }
    }

    // Schedule next wave
    const interval = diff.spawnBase - progress * (diff.spawnBase - diff.spawnMin);
    slashSpawnTimer = Math.max(diff.spawnMin, interval * (0.9 + Math.random() * 0.22));
  }

  function triggerMirrorCurse() {
    curseTriggeredOnce = true;
    curseActive = true;
    curseTimer = 7.2; // 7.2 seconds of inverted controls!
    curseBannerTimer = 2.6;
    curseBanner.classList.add('show');
    audio.playCurse();
    shakeMag = Math.max(shakeMag, 10);
  }

  // ===== Execute Slash & Polygon Slice =====
  function executeSlash(sl) {
    sl.executed = true;
    if (sl.feint) {
      audio.playFeint();
      spawnInkBurst(sl.ox, sl.oy, 10, '#6a5d52');
      return;
    }

    samuraiPose = -0.8;
    audio.playSlash(sl.heavy);
    shakeMag = Math.max(shakeMag, sl.heavy ? 9 : 5);

    // Transform slash line into player-local polygon coordinates (player center = playerX, 0)
    const lx = sl.ox - playerX;
    const ly = sl.oy;

    // Check if dashing (i-frames) -> count as graze!
    const distToCenter = window.PolyMath.minDistancePolyToLine(playerPoly, lx, ly, sl.dx, sl.dy);
    if (dashTimer > 0) {
      if (distToCenter < 48) {
        registerGraze();
      }
      return;
    }

    const hit = window.PolyMath.sliceWithKerf(playerPoly, lx, ly, sl.dx, sl.dy, 0);
    if (!hit) {
      // Near-miss graze check!
      if (distToCenter > 0 && distToCenter < 26) {
        registerGraze();
      }
      return;
    }

    // HIT! Physically sever the polygon!
    const prevArea = currentArea;
    playerPoly = hit.kept;
    currentArea = hit.keptArea;
    hitsTaken++;

    // Push severed paper chunk into physics debris
    const sevWorld = hit.severed.map(pt => ({ x: pt.x + playerX, y: pt.y }));
    const sevCent = window.PolyMath.centroid(sevWorld);
    const localSev = sevWorld.map(pt => ({ x: pt.x - sevCent.x, y: pt.y - sevCent.y }));
    debris.push({
      poly: localSev,
      x: sevCent.x,
      y: sevCent.y,
      vx: hit.severedDir.x * (170 + Math.random() * 140) + (Math.random() - 0.5) * 60,
      vy: hit.severedDir.y * (110 + Math.random() * 90) - 90,
      rot: 0,
      vrot: (Math.random() < 0.5 ? -1 : 1) * (3.5 + Math.random() * 5),
      alpha: 1,
      life: 1.5
    });

    // Add glowing cut-edge scar feedback
    burnEdges.push({
      x1: sl.ox - sl.dx * 120,
      y1: sl.oy - sl.dy * 120,
      x2: sl.ox + sl.dx * 120,
      y2: sl.oy + sl.dy * 120,
      life: 0.45
    });

    // Juice: hitstop, shake, red flash, ink splatter
    hitstopTimer = Math.min(0.085, 0.045 + ((prevArea - currentArea) / initialArea) * 0.14);
    shakeMag = Math.max(shakeMag, 16);
    flashColor = '#c93428';
    flashAlpha = 0.28;
    audio.playHit();
    spawnInkBurst(playerX, 0, 18, '#c93428');
    spawnInkBurst(playerX, 0, 12, '#f3ead8');

    // Defeat check
    const pct = integrityPct();
    if (noHitMode || pct < selectedDiff.threshold) {
      triggerDefeat();
    }
  }

  function registerGraze() {
    grazeCount++;
    grazePopTimer = 0.5;
    grazeCard.style.display = 'block';
    grazeVal.textContent = grazeCount;
    audio.playGraze(grazeCount);
    spawnInkBurst(playerX, 0, 7, '#f2c15e');
  }

  function spawnInkBurst(wx, wy, count, color) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 60 + Math.random() * 240;
      particles.push({
        x: wx,
        y: wy,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 40,
        size: 2.5 + Math.random() * 5,
        color,
        alpha: 1,
        life: 0.45 + Math.random() * 0.45
      });
    }
  }

  function triggerVictory() {
    state = 'victory_anim';
    animTimer = 1.45;
    curseActive = false;
    curseBanner.classList.remove('show');
    slashes = [];
    audio.playVictory();
    shakeMag = 22;
    flashColor = '#fff4d6';
    flashAlpha = 0.55;
    kabutoFly = {
      x: 0,
      y: -85,
      vx: 260,
      vy: -420,
      rot: 0,
      vrot: 9.5
    };
    spawnInkBurst(0, -40, 32, '#f3a6b8');
    spawnInkBurst(0, -40, 26, '#d4a14a');
  }

  function triggerDefeat() {
    state = 'defeat_anim';
    animTimer = 1.25;
    curseActive = false;
    curseBanner.classList.remove('show');
    audio.playDefeat();
    shakeMag = 20;
    // Explode remaining paper into flying scraps
    spawnInkBurst(playerX, 0, 36, '#f3ead8');
    spawnInkBurst(playerX, 0, 24, '#c93428');
  }

  function showResult(cleared) {
    state = 'result';
    const pct = cleared ? integrityPct() : Math.min(integrityPct(), noHitMode ? integrityPct() : integrityPct());
    const rank = window.PolyMath.computeRank(pct, selectedDiff.threshold, cleared, hitsTaken === 0);
    const saved = window.DuoStorage.saveResult(GAME_ID, selectedDiff.id, {
      pct: Math.round(pct * 10) / 10,
      cleared,
      noHit: hitsTaken === 0,
      rank
    });
    lastResult = { cleared, pct, rank, saved };

    const stamp = document.getElementById('resultStamp');
    const title = document.getElementById('resultTitle');
    const sub = document.getElementById('resultSub');
    const corner = document.getElementById('resultCorner');

    if (cleared) {
      stamp.textContent = hitsTaken === 0 ? '无伤贯体' : '贯体制胜';
      stamp.className = 'result-stamp win';
      corner.textContent = '胜';
      title.textContent = selectedDiff.id === 'shura' ? '修罗居合·已被击破！' : '武士斗笠已碎！';
      sub.textContent = hitsTaken === 0
        ? `一刀未中！以 100.0% 完美灵符贯穿【${selectedDiff.name}】武士。`
        : `你顶着狂风暴雨般的刀阵撞翻了【${selectedDiff.name}】武士（门槛 ${selectedDiff.threshold}%）。`;
    } else {
      stamp.textContent = noHitMode ? '一刀破符' : '符碎封入';
      stamp.className = 'result-stamp';
      corner.textContent = '败';
      title.textContent = noHitMode ? '无伤挑战中断' : '纸身残量不足';
      sub.textContent = noHitMode
        ? `在距武士 ${(distance / 100).toFixed(2)}m 处被刃锋划破。`
        : `剩余 ${pct.toFixed(1)}%，低于【${selectedDiff.name}】门槛 ${selectedDiff.threshold}%（还差 ${(distance / 100).toFixed(2)}m）。`;
    }

    document.getElementById('resPct').textContent = `${pct.toFixed(1)}%`;
    document.getElementById('resRank').textContent = rank;
    document.getElementById('resSkill').textContent = `${grazeCount} / ${dashUsedCount}`;
    document.getElementById('resDiff').textContent = `${selectedDiff.name}${noHitMode ? '·无伤' : ''}`;
    document.getElementById('resHits').textContent = `${hitsTaken}`;
    const bestShown = saved.bestClearPct != null ? saved.bestClearPct : saved.bestPct;
    document.getElementById('resBest').textContent = `${bestShown.toFixed(1)}%`;

    hud.classList.add('hidden');
    progressStrip.classList.add('hidden');
    dashBtn.classList.remove('show');
    resultOverlay.classList.remove('hidden');
  }

  // ===== Main Update Loop =====
  function update(rawDt) {
    const dt = Math.min(rawDt, 0.05);

    // Ambient sakura always drifts
    for (const pt of petals) {
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt + Math.sin(elapsed * 1.4 + pt.rot) * 14 * dt;
      pt.rot += pt.vrot * dt;
      if (pt.x < -20) pt.x = W + 20;
      if (pt.y > H + 20) pt.y = -20;
    }

    if (hitstopTimer > 0) {
      hitstopTimer -= dt;
      return;
    }

    shakeMag = Math.max(0, shakeMag - dt * 38);
    flashAlpha = Math.max(0, flashAlpha - dt * 1.5);
    grazePopTimer = Math.max(0, grazePopTimer - dt);
    samuraiFlash = Math.max(0, samuraiFlash - dt * 4);
    samuraiPose += (0 - samuraiPose) * Math.min(1, dt * 6);

    if (state === 'menu' || state === 'result') {
      elapsed += dt;
      scrollZ += dt * 1.2;
      return;
    }

    elapsed += dt;

    // Update debris & particles in all active/end anim states
    for (let i = debris.length - 1; i >= 0; i--) {
      const d = debris[i];
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.vy += 420 * dt;
      d.rot += d.vrot * dt;
      d.life -= dt;
      d.alpha = Math.max(0, d.life / 1.5);
      if (d.life <= 0) debris.splice(i, 1);
    }

    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 260 * dt;
      p.life -= dt;
      p.alpha = Math.max(0, p.life * 1.8);
      if (p.life <= 0) particles.splice(i, 1);
    }

    for (let i = burnEdges.length - 1; i >= 0; i--) {
      burnEdges[i].life -= dt;
      if (burnEdges[i].life <= 0) burnEdges.splice(i, 1);
    }

    if (state === 'victory_anim') {
      animTimer -= dt;
      playerYOffset -= dt * 180;
      if (kabutoFly) {
        kabutoFly.x += kabutoFly.vx * dt;
        kabutoFly.y += kabutoFly.vy * dt;
        kabutoFly.vy += 760 * dt;
        kabutoFly.rot += kabutoFly.vrot * dt;
      }
      if (animTimer <= 0) showResult(true);
      return;
    }

    if (state === 'defeat_anim') {
      animTimer -= dt;
      if (animTimer <= 0) showResult(false);
      return;
    }

    // ===== PLAYING =====
    const pct = integrityPct();

    // Dynamic speed surge on Hard/Shura
    if (selectedDiff.surgeEnabled) {
      surgeTimer -= dt;
      if (surgeTimer <= 0) {
        surgeTimer = 2.6 + Math.random() * 2.2;
        speedMult = Math.random() < 0.45 ? 1.48 : (Math.random() < 0.5 ? 0.72 : 1.0);
      }
    } else {
      speedMult = 1;
    }

    // Advance distance toward samurai
    const speedCm = selectedDiff.speedBase * speedMult * (1 + (1 - distance / TOTAL_DIST) * 0.14);
    distance = Math.max(0, distance - speedCm * dt);
    scrollZ += speedCm * dt * 0.085;

    // Taiko heartbeat intensifies as distance shrinks
    taikoTimer -= dt;
    if (taikoTimer <= 0) {
      const prox = 1 - distance / TOTAL_DIST;
      taikoTimer = Math.max(0.28, 0.78 - prox * 0.44);
      audio.playTaiko(0.45 + prox * 0.55);
    }

    // Mirror curse timer
    if (curseActive) {
      curseTimer -= dt;
      if (curseTimer <= 0) {
        curseActive = false;
        curseBanner.classList.remove('show');
      }
    }
    if (curseBannerTimer > 0) {
      curseBannerTimer -= dt;
      if (curseBannerTimer <= 0 && !curseActive) {
        curseBanner.classList.remove('show');
      }
    }

    // Check phase change
    const newPhase = currentPhase();
    if (newPhase !== phaseIndex) {
      phaseIndex = newPhase;
      phaseBadge.textContent = PHASES[phaseIndex].label;
      audio.playTaiko(1.0);
      flashColor = '#c93428';
      flashAlpha = 0.14;
    }

    // Movement: lighter paper = slightly faster!
    const lightnessBonus = 1 + (1 - pct / 100) * 0.36;
    const maxSpeed = 415 * lightnessBonus;
    dashCooldown = Math.max(0, dashCooldown - dt);
    dashBtn.classList.toggle('cooling', dashCooldown > 0);

    if (dashTimer > 0) {
      dashTimer -= dt;
      playerVx = dashDir * 820;
      afterimages.push({ x: playerX, poly: playerPoly, alpha: 0.55 });
    } else if (pointerActive && pointerTargetX !== null) {
      const mapped = curseActive ? -pointerTargetX : pointerTargetX;
      const diffX = mapped - playerX;
      playerVx = Math.max(-maxSpeed * 1.25, Math.min(maxSpeed * 1.25, diffX * 15));
    } else {
      let input = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
      if (curseActive) input = -input;
      const targetVx = input * maxSpeed;
      playerVx += (targetVx - playerVx) * Math.min(1, dt * 18);
    }

    playerX = Math.max(-BRIDGE_HALF + 18, Math.min(BRIDGE_HALF - 18, playerX + playerVx * dt));
    playerTilt += (playerVx / 900 - playerTilt) * Math.min(1, dt * 14);

    for (let i = afterimages.length - 1; i >= 0; i--) {
      afterimages[i].alpha -= dt * 3.8;
      if (afterimages[i].alpha <= 0) afterimages.splice(i, 1);
    }

    // Spawn & update slashes
    slashSpawnTimer -= dt;
    if (slashSpawnTimer <= 0 && distance > 8) {
      spawnSlashPattern();
    }

    for (let i = slashes.length - 1; i >= 0; i--) {
      const sl = slashes[i];
      if (!sl.executed) {
        sl.timer -= dt;
        if (sl.timer <= 0) {
          executeSlash(sl);
          if (state !== 'playing') return;
        }
      } else {
        sl.lifeAfter -= dt;
        if (sl.lifeAfter <= 0) slashes.splice(i, 1);
      }
    }

    // Victory check!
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
    distVal.textContent = `${(distance / 100).toFixed(2)}m`;
    progFill.style.width = `${((TOTAL_DIST - distance) / TOTAL_DIST) * 100}%`;
    phaseBadge.textContent = PHASES[phaseIndex].label;
  }

  // ===== Rendering (Ukiyo-e / Sumi-e Style) =====
  function render() {
    ctx.save();
    if (shakeMag > 0.2) {
      ctx.translate((Math.random() - 0.5) * shakeMag, (Math.random() - 0.5) * shakeMag);
    }

    drawSkyAndMoon();
    drawBridgeAndTorii();
    drawSamurai();
    drawSlashesTelegraph();
    drawDebris();
    drawPlayer();
    drawSlashesActive();
    drawParticles();
    drawPetals();

    if (flashAlpha > 0.01) {
      ctx.fillStyle = flashColor;
      ctx.globalAlpha = flashAlpha;
      ctx.fillRect(-30, -30, W + 60, H + 60);
      ctx.globalAlpha = 1;
    }

    // Subtle crimson/purple vignette during Shura or Mirror Curse
    if (curseActive) {
      const vg = ctx.createRadialGradient(W * 0.5, H * 0.5, Math.min(W, H) * 0.22, W * 0.5, H * 0.5, Math.max(W, H) * 0.7);
      vg.addColorStop(0, 'rgba(120, 20, 90, 0)');
      vg.addColorStop(1, 'rgba(140, 20, 100, 0.42)');
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, W, H);
    }

    ctx.restore();
  }

  function drawSkyAndMoon() {
    const prox = 1 - distance / TOTAL_DIST;
    const horizonY = H * 0.36;

    // Warm parchment sky fading to tense dusk ink
    const skyGrad = ctx.createLinearGradient(0, 0, 0, H);
    if (curseActive) {
      skyGrad.addColorStop(0, '#3a1b33');
      skyGrad.addColorStop(0.38, '#9b4a5e');
      skyGrad.addColorStop(0.45, '#1e1219');
      skyGrad.addColorStop(1, '#120b0e');
    } else {
      skyGrad.addColorStop(0, '#e8dbc2');
      skyGrad.addColorStop(0.36, prox > 0.75 ? '#d98a70' : '#efe3c8');
      skyGrad.addColorStop(0.44, '#241c18');
      skyGrad.addColorStop(1, '#14100e');
    }
    ctx.fillStyle = skyGrad;
    ctx.fillRect(-30, -30, W + 60, H + 60);

    // Giant vermilion moon
    const moonR = Math.min(W, H) * (0.16 + prox * 0.055);
    const moonY = horizonY - moonR * 0.22;
    ctx.save();
    ctx.beginPath();
    ctx.arc(W * 0.5, moonY, moonR, 0, Math.PI * 2);
    const mGrad = ctx.createRadialGradient(W * 0.5, moonY, moonR * 0.1, W * 0.5, moonY, moonR);
    mGrad.addColorStop(0, curseActive ? '#e85a9a' : '#df4836');
    mGrad.addColorStop(1, curseActive ? '#7d1948' : '#a82218');
    ctx.fillStyle = mGrad;
    ctx.globalAlpha = 0.88;
    ctx.fill();
    ctx.restore();

    // Ink mountain silhouettes
    ctx.fillStyle = curseActive ? '#22101d' : '#2a221d';
    ctx.beginPath();
    ctx.moveTo(-20, horizonY + 12);
    ctx.lineTo(W * 0.14, horizonY - 42);
    ctx.lineTo(W * 0.3, horizonY - 12);
    ctx.lineTo(W * 0.44, horizonY - 30);
    ctx.lineTo(W * 0.56, horizonY - 22);
    ctx.lineTo(W * 0.72, horizonY - 52);
    ctx.lineTo(W * 0.86, horizonY - 18);
    ctx.lineTo(W + 20, horizonY - 36);
    ctx.lineTo(W + 20, horizonY + 25);
    ctx.lineTo(-20, horizonY + 25);
    ctx.closePath();
    ctx.fill();
  }

  function drawBridgeAndTorii() {
    const horizonY = H * 0.38;
    const s = getScale();
    const nearHalfW = BRIDGE_HALF * s * 1.18;
    const farHalfW = nearHalfW * 0.17;
    const cx = W * 0.5;

    // Perspective wooden bridge deck
    const deckGrad = ctx.createLinearGradient(0, horizonY, 0, H);
    deckGrad.addColorStop(0, '#3a2b22');
    deckGrad.addColorStop(0.5, '#594233');
    deckGrad.addColorStop(1, '#32241c');
    ctx.fillStyle = deckGrad;
    ctx.beginPath();
    ctx.moveTo(cx - farHalfW, horizonY);
    ctx.lineTo(cx + farHalfW, horizonY);
    ctx.lineTo(cx + nearHalfW, H + 10);
    ctx.lineTo(cx - nearHalfW, H + 10);
    ctx.closePath();
    ctx.fill();

    // Planks rushing towards camera
    ctx.strokeStyle = 'rgba(20, 12, 8, 0.55)';
    ctx.lineWidth = 2;
    const numPlanks = 18;
    for (let i = 0; i < numPlanks; i++) {
      const t = ((i + (scrollZ % 1)) / numPlanks);
      const p = t * t; // perspective foreshortening
      const y = horizonY + (H + 20 - horizonY) * p;
      const hw = farHalfW + (nearHalfW - farHalfW) * p;
      ctx.beginPath();
      ctx.moveTo(cx - hw, y);
      ctx.lineTo(cx + hw, y);
      ctx.stroke();
    }

    // Vermilion bridge railings
    ctx.strokeStyle = '#9e261c';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(cx - farHalfW, horizonY);
    ctx.lineTo(cx - nearHalfW, H + 10);
    ctx.moveTo(cx + farHalfW, horizonY);
    ctx.lineTo(cx + nearHalfW, H + 10);
    ctx.stroke();

    // Scrolling Torii gates
    const numTorii = 4;
    for (let i = 0; i < numTorii; i++) {
      const t = ((i + (scrollZ * 0.22 % 1)) / numTorii);
      const p = t * t * t;
      if (p < 0.015) continue;
      const y = horizonY + (H * 0.9 - horizonY) * p;
      const hw = (farHalfW + (nearHalfW - farHalfW) * p) * 1.06;
      const th = hw * 1.08;
      ctx.save();
      ctx.globalAlpha = Math.min(1, p * 3.5) * Math.max(0, 1 - Math.max(0, p - 0.72) * 3.5);
      ctx.strokeStyle = '#8b2119';
      ctx.fillStyle = '#a8271d';
      ctx.lineWidth = Math.max(2, 16 * p);
      // Pillars
      ctx.beginPath();
      ctx.moveTo(cx - hw, y);
      ctx.lineTo(cx - hw * 0.96, y - th);
      ctx.moveTo(cx + hw, y);
      ctx.lineTo(cx + hw * 0.96, y - th);
      ctx.stroke();
      // Top kasagi beam
      ctx.fillRect(cx - hw * 1.24, y - th - 10 * p, hw * 2.48, Math.max(3, 14 * p));
      // Lower nuki beam
      ctx.fillRect(cx - hw * 1.12, y - th * 0.78, hw * 2.24, Math.max(2, 8 * p));
      ctx.restore();
    }
  }

  function drawSamurai() {
    const prox = 1 - distance / TOTAL_DIST;
    const cx = W * 0.5;
    const baseY = H * 0.39 + prox * (H * 0.14);
    const scale = 0.58 + prox * 1.05;

    ctx.save();
    ctx.translate(cx, baseY);
    ctx.scale(scale, scale);

    // Shadow aura
    const aura = ctx.createRadialGradient(0, -45, 5, 0, -45, 110);
    aura.addColorStop(0, samuraiFlash > 0.2 ? 'rgba(239, 68, 54, 0.45)' : 'rgba(15, 10, 8, 0.55)');
    aura.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(0, -45, 110, 0, Math.PI * 2);
    ctx.fill();

    // Haori body & crouched Iaido stance
    const crouch = samuraiPose > 0 ? 12 * samuraiPose : 0;
    const sway = Math.sin(elapsed * 4.5) * 3;
    ctx.translate(sway, crouch);

    ctx.fillStyle = '#120f0e';
    ctx.strokeStyle = '#3a2e28';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-48, 12);
    ctx.lineTo(-28, -58);
    ctx.lineTo(28, -58);
    ctx.lineTo(54, 12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Flowing red scarf
    ctx.fillStyle = '#c93428';
    ctx.beginPath();
    ctx.moveTo(-18, -58);
    ctx.lineTo(20, -58);
    ctx.lineTo(14, -46);
    ctx.lineTo(-14, -48);
    ctx.closePath();
    ctx.fill();

    // Flying scarf tail
    ctx.beginPath();
    ctx.moveTo(16, -54);
    ctx.quadraticCurveTo(46, -68 + Math.sin(elapsed * 8) * 14, 72, -48 + Math.cos(elapsed * 7) * 12);
    ctx.lineTo(64, -40 + Math.cos(elapsed * 7) * 10);
    ctx.quadraticCurveTo(42, -56 + Math.sin(elapsed * 8) * 10, 14, -46);
    ctx.fill();

    // Katana hilt glint
    const glint = samuraiFlash > 0.1 || samuraiPose > 0.15;
    if (glint) {
      ctx.strokeStyle = '#fff8e0';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-46, -18);
      ctx.lineTo(-10, -28);
      ctx.stroke();

      // 4-point star glint
      ctx.fillStyle = '#ffffff';
      const gs = 10 + samuraiFlash * 22;
      ctx.beginPath();
      ctx.moveTo(-24, -24 - gs);
      ctx.lineTo(-24 + gs * 0.18, -24 - gs * 0.18);
      ctx.lineTo(-24 + gs, -24);
      ctx.lineTo(-24 + gs * 0.18, -24 + gs * 0.18);
      ctx.lineTo(-24, -24 + gs);
      ctx.lineTo(-24 - gs * 0.18, -24 + gs * 0.18);
      ctx.lineTo(-24 - gs, -24);
      ctx.lineTo(-24 - gs * 0.18, -24 - gs * 0.18);
      ctx.closePath();
      ctx.fill();
    }

    // Straw kasa hat (flies off on victory!)
    if (kabutoFly) {
      ctx.save();
      ctx.translate(kabutoFly.x, kabutoFly.y);
      ctx.rotate(kabutoFly.rot);
      drawKasaHat();
      ctx.restore();
    } else {
      ctx.save();
      ctx.translate(0, -76);
      drawKasaHat();
      ctx.restore();

      // Glowing samurai eyes under brim
      ctx.fillStyle = curseActive ? '#ff7ac2' : '#ff4b3a';
      ctx.shadowColor = ctx.fillStyle;
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.ellipse(-9, -62, 5, 2.2, 0.12, 0, Math.PI * 2);
      ctx.ellipse(9, -62, 5, 2.2, -0.12, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
    }

    ctx.restore();
  }

  function drawKasaHat() {
    ctx.fillStyle = '#221c16';
    ctx.strokeStyle = '#d4a14a';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, -24);
    ctx.lineTo(-64, 8);
    ctx.quadraticCurveTo(0, 18, 64, 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  function drawSlashesTelegraph() {
    const base = playerScreenPos();
    const s = base.s;
    const cx = W * 0.5;
    const cy = H * 0.72;
    const lineLen = Math.max(W, H) * 1.4;

    for (const sl of slashes) {
      if (sl.executed) continue;
      const t = 1 - sl.timer / sl.telegraphTotal; // 0 -> 1
      let alpha = 0.85;

      // Invisible slash fades out midway!
      if (sl.invis && sl.timer < sl.invisFadeAt) {
        alpha = Math.max(0.03, (sl.timer / sl.invisFadeAt) * 0.3);
      }
      // Feint flickers suspiciously near end
      if (sl.feint && t > 0.65) {
        alpha *= 0.35 + Math.sin(elapsed * 55) * 0.3;
      }

      const px = cx + sl.ox * s;
      const py = cy + sl.oy * s;

      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(sl.angle);
      ctx.globalAlpha = alpha;

      // Outer crimson warning band
      const bandW = (sl.heavy ? 38 : 24) * (1 - t * 0.78);
      ctx.fillStyle = sl.feint ? 'rgba(200, 190, 175, 0.22)' : 'rgba(220, 42, 32, 0.2)';
      ctx.fillRect(-lineLen, -bandW * 0.5, lineLen * 2, bandW);

      // Crisp telegraph centerline
      ctx.strokeStyle = sl.feint ? '#d4c9b8' : (t > 0.75 ? '#fff2d8' : '#ef4436');
      ctx.lineWidth = sl.heavy ? 3.5 : 2.2;
      if (sl.feint) ctx.setLineDash([16, 12]);
      ctx.beginPath();
      ctx.moveTo(-lineLen, 0);
      ctx.lineTo(lineLen, 0);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.restore();
    }
  }

  function drawSlashesActive() {
    const base = playerScreenPos();
    const s = base.s;
    const cx = W * 0.5;
    const cy = H * 0.72;
    const lineLen = Math.max(W, H) * 1.4;

    for (const sl of slashes) {
      if (!sl.executed || sl.feint) continue;
      const p = sl.lifeAfter / 0.24; // 1 -> 0
      const px = cx + sl.ox * s;
      const py = cy + sl.oy * s;

      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(sl.angle);
      ctx.globalAlpha = p;

      // White-hot brush blade core
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = (sl.heavy ? 24 : 15) * p;
      ctx.shadowColor = '#ef4436';
      ctx.shadowBlur = 24;
      ctx.beginPath();
      ctx.moveTo(-lineLen, 0);
      ctx.lineTo(lineLen, 0);
      ctx.stroke();

      // Vermilion ink trail
      ctx.strokeStyle = '#c93428';
      ctx.lineWidth = (sl.heavy ? 36 : 22) * p;
      ctx.globalAlpha = p * 0.45;
      ctx.beginPath();
      ctx.moveTo(-lineLen, 0);
      ctx.lineTo(lineLen, 0);
      ctx.stroke();

      ctx.restore();
    }

    // Brief scorched edge lines
    for (const be of burnEdges) {
      ctx.save();
      ctx.globalAlpha = be.life / 0.45;
      ctx.strokeStyle = '#ff6b4a';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(cx + be.x1 * s, cy + be.y1 * s);
      ctx.lineTo(cx + be.x2 * s, cy + be.y2 * s);
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawPlayer() {
    if (state === 'defeat_anim' && animTimer < 0.95) return;
    const { x, y, s } = playerScreenPos();

    // Dash afterimages
    for (const img of afterimages) {
      ctx.save();
      ctx.translate(W * 0.5 + img.x * s, y);
      ctx.scale(s, s);
      ctx.globalAlpha = img.alpha * 0.5;
      ctx.fillStyle = '#fff6e3';
      tracePoly(img.poly);
      ctx.fill();
      ctx.restore();
    }

    // Ground shadow
    ctx.save();
    ctx.translate(x, y + PLAYER_BASE_H * s + 10 * s);
    ctx.scale(1, 0.32);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
    ctx.beginPath();
    ctx.arc(0, 0, PLAYER_BASE_W * s * (0.65 + (integrityPct() / 100) * 0.35), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Paper Doll polygon
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(playerTilt);
    ctx.scale(s, s);

    if (dashTimer > 0) {
      ctx.shadowColor = '#f3ead8';
      ctx.shadowBlur = 22;
    }

    // Clip to polygon so internal talisman markings get naturally cropped as you get sliced!
    tracePoly(playerPoly);
    ctx.fillStyle = integrityPct() < selectedDiff.threshold + 12 ? '#f5dfd5' : '#f4ebd7';
    ctx.fill();

    ctx.save();
    ctx.clip();
    // Subtle red talisman border frame
    ctx.strokeStyle = 'rgba(201, 52, 40, 0.72)';
    ctx.lineWidth = 4;
    ctx.strokeRect(-PLAYER_BASE_W + 9, -PLAYER_BASE_H + 9, PLAYER_BASE_W * 2 - 18, PLAYER_BASE_H * 2 - 18);

    // Traditional vermilion seal glyph
    ctx.fillStyle = 'rgba(201, 52, 40, 0.85)';
    ctx.font = '900 32px "Noto Serif SC", "Songti SC", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('霊', 0, 22);

    // Expressive eyes anchored near polygon centroid
    const cent = window.PolyMath.centroid(playerPoly);
    const panic = integrityPct() < 45 || slashes.some(sl => !sl.executed && sl.timer < 0.25);
    ctx.fillStyle = '#171311';
    const ex = cent.x * 0.55;
    const ey = Math.max(-PLAYER_BASE_H + 22, cent.y * 0.55 - 16);
    if (panic) {
      ctx.beginPath();
      ctx.arc(ex - 11, ey, 5.5, 0, Math.PI * 2);
      ctx.arc(ex + 11, ey, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(ex - 10, ey - 1, 2.1, 0, Math.PI * 2);
      ctx.arc(ex + 12, ey - 1, 2.1, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.ellipse(ex - 11, ey, 4.2, 6, 0, 0, Math.PI * 2);
      ctx.ellipse(ex + 11, ey, 4.2, 6, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Crisp ink silhouette edge
    tracePoly(playerPoly);
    ctx.strokeStyle = curseActive ? '#9b2369' : '#171311';
    ctx.lineWidth = 3.2;
    ctx.stroke();

    // Dash cooldown ring under player
    if (dashCooldown > 0) {
      const ratio = 1 - dashCooldown / selectedDiff.dashCooldown;
      ctx.beginPath();
      ctx.arc(0, PLAYER_BASE_H + 20, 10, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio);
      ctx.strokeStyle = '#f2c15e';
      ctx.lineWidth = 2.6;
      ctx.stroke();
    }

    ctx.restore();
  }

  function drawDebris() {
    const base = playerScreenPos();
    const s = base.s;
    const cx = W * 0.5;
    const cy = H * 0.72;
    for (const d of debris) {
      ctx.save();
      ctx.translate(cx + d.x * s, cy + d.y * s);
      ctx.rotate(d.rot);
      ctx.scale(s, s);
      ctx.globalAlpha = d.alpha;
      tracePoly(d.poly);
      ctx.fillStyle = '#eadec5';
      ctx.fill();
      ctx.strokeStyle = '#c93428';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawParticles() {
    const base = playerScreenPos();
    const s = base.s;
    const cx = W * 0.5;
    const cy = H * 0.72;
    for (const p of particles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.alpha);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(cx + p.x * s, cy + p.y * s, p.size * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawPetals() {
    ctx.fillStyle = curseActive ? '#df90bd' : '#f4b6c2';
    for (const pt of petals) {
      ctx.save();
      ctx.translate(pt.x, pt.y);
      ctx.rotate(pt.rot);
      ctx.globalAlpha = pt.alpha;
      ctx.beginPath();
      ctx.ellipse(0, 0, pt.s, pt.s * 0.48, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function tracePoly(poly) {
    if (!poly || poly.length < 3) return;
    ctx.beginPath();
    ctx.moveTo(poly[0].x, poly[0].y);
    for (let i = 1; i < poly.length; i++) {
      ctx.lineTo(poly[i].x, poly[i].y);
    }
    ctx.closePath();
  }

  // ===== Input Handlers =====
  window.addEventListener('keydown', e => {
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keys.left = true;
    if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keys.right = true;
    if (e.key === ' ' || e.key === 'Shift') {
      if (state === 'playing') {
        e.preventDefault();
        triggerDash();
      }
    }
    if ((e.key === 'r' || e.key === 'R') && (state === 'playing' || state === 'result')) {
      startGame();
    }
    if (e.key === 'Enter' && (state === 'menu' || state === 'result')) {
      startGame();
    }
  });

  window.addEventListener('keyup', e => {
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keys.left = false;
    if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keys.right = false;
  });

  function updatePointer(clientX) {
    const s = getScale();
    const logical = (clientX - W * 0.5) / s;
    pointerTargetX = Math.max(-BRIDGE_HALF + 18, Math.min(BRIDGE_HALF - 18, logical));
  }

  canvas.addEventListener('pointerdown', e => {
    if (state !== 'playing') return;
    pointerActive = true;
    updatePointer(e.clientX);
  });
  canvas.addEventListener('pointermove', e => {
    if (!pointerActive || state !== 'playing') return;
    updatePointer(e.clientX);
  });
  window.addEventListener('pointerup', () => {
    pointerActive = false;
    pointerTargetX = null;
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
  playerPoly = window.PolyMath.makeTalisman(PLAYER_BASE_W, PLAYER_BASE_H, 16);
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
