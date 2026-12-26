/* ==========================================================================
   bhavyyyya — Interactive 3D Particle Globe & Work Preview Spotlight
   ========================================================================== */

(function initParticleGlobe() {
  const canvas = document.getElementById('globe-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const CSS_SIZE = 112;
  const DPR = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = CSS_SIZE * DPR;
  canvas.height = CSS_SIZE * DPR;
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const RADIUS = 34;
  const FOV = 160;
  const HERO_COUNT = 128;
  const INTRO_COUNT = 420;
  const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

  // Build Fibonacci sphere particles: first 128 stay forever, 128..419 appear during big startup
  function makeParticle(bx, by, bz, size, isRed, isExtra, idx) {
    // Deterministic scatter vector for startup coalesce
    const sAngle = idx * 2.39996;
    const sTilt = ((idx % 17) / 17 - 0.5) * 1.4;
    return {
      bx,
      by,
      bz,
      sxOff: bx * 1.8 + Math.cos(sAngle) * 0.9,
      syOff: by * 1.8 + sTilt,
      szOff: bz * 1.8 + Math.sin(sAngle) * 0.9,
      size,
      isRed,
      isExtra
    };
  }

  const heroParticles = [];
  for (let i = 0; i < HERO_COUNT; i++) {
    const y = 1 - (i / (HERO_COUNT - 1)) * 2;
    const r = Math.sqrt(Math.max(0, 1 - y * y));
    const theta = GOLDEN_ANGLE * i;
    const isRed = i % 11 === 3;
    heroParticles.push(
      makeParticle(
        Math.cos(theta) * r,
        y,
        Math.sin(theta) * r,
        isRed ? 1.3 : (i % 4 === 0 ? 1.05 : 0.8),
        isRed,
        false,
        i
      )
    );
  }

  const introParticles = [...heroParticles];
  for (let i = HERO_COUNT; i < INTRO_COUNT; i++) {
    const idx = i - HERO_COUNT;
    const extraTotal = INTRO_COUNT - HERO_COUNT;
    const y = 1 - (idx / (extraTotal - 1)) * 2;
    const r = Math.sqrt(Math.max(0, 1 - y * y));
    const theta = GOLDEN_ANGLE * (idx + 0.5) * 1.618;
    const isRed = i % 13 === 5;
    introParticles.push(
      makeParticle(
        Math.cos(theta) * r,
        y,
        Math.sin(theta) * r,
        isRed ? 1.35 : (i % 3 === 0 ? 1.1 : 0.85),
        isRed,
        true,
        i
      )
    );
  }

  let rotX = 0.41;
  let rotY = 0.4;
  let rotZ = 0.15;

  let velX = 0.0025;
  let velY = 0.0065;
  let velZ = 0.0018;

  // Randomized axis bias that shifts as the cursor moves
  let biasX = (Math.random() - 0.5) * 2;
  let biasY = (Math.random() - 0.5) * 2;
  let biasZ = (Math.random() - 0.5) * 2;
  let lastClientX = null;
  let lastClientY = null;

  let pulseStrength = 0;
  let pulsePhase = 0;

  function renderParticles(targetCtx, list, cx, cy, baseRadius, fov, sizeBoost, extraAlpha, scatterAmount) {
    const cosY = Math.cos(rotY);
    const sinY = Math.sin(rotY);
    const cosX = Math.cos(rotX);
    const sinX = Math.sin(rotX);
    const cosZ = Math.cos(rotZ);
    const sinZ = Math.sin(rotZ);

    const projected = [];

    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      if (p.isExtra && extraAlpha <= 0.01) continue;

      const bx = p.bx + p.sxOff * scatterAmount;
      const by = p.by + p.syOff * scatterAmount;
      const bz = p.bz + p.szOff * scatterAmount;

      // Rotate around Y, X, Z
      const x1 = bx * cosY - bz * sinY;
      const z1 = bx * sinY + bz * cosY;
      const y1 = by;

      const y2 = y1 * cosX - z1 * sinX;
      const z2 = y1 * sinX + z1 * cosX;
      const x2 = x1;

      const x3 = x2 * cosZ - y2 * sinZ;
      const y3 = x2 * sinZ + y2 * cosZ;
      const z3 = z2;

      // Big, slow-motion pulse: broad radial bloom + traveling latitude wave
      let wave = 0;
      let crest = 0;
      if (pulseStrength > 0.001) {
        const bloom = Math.sin(Math.min(Math.PI, pulsePhase * 0.45)) * 0.44;
        const ripple = Math.sin(p.by * 4.2 - pulsePhase) * 0.32;
        wave = (bloom + ripple) * pulseStrength;
        crest = Math.max(0, wave);
      }
      const rad = baseRadius * (1 + wave);

      const px = x3 * rad;
      const py = y3 * rad;
      const pz = z3 * rad;

      const scale = fov / (fov - pz);
      const sx = cx + px * scale;
      const sy = cy + py * scale;

      projected.push({
        sx,
        sy,
        depth: z3,
        scale,
        size: p.size * sizeBoost,
        isRed: p.isRed,
        isExtra: p.isExtra,
        crest
      });
    }

    projected.sort((a, b) => a.depth - b.depth);

    const scatterFade = Math.max(0, 1 - scatterAmount * 0.45);

    for (let i = 0; i < projected.length; i++) {
      const pt = projected[i];
      const t = (pt.depth + 1) * 0.5;
      const fade = (pt.isExtra ? extraAlpha : 1) * scatterFade;
      const alpha = Math.min(1, 0.18 + t * 0.78 + pt.crest * 0.45) * fade;
      const r = pt.size * (0.7 + pt.scale * 0.32) * (1 + pt.crest * 0.95);

      const coreColor = pt.isRed
        ? `rgba(255, 75, 58, ${Math.min(1, alpha + 0.16 * fade).toFixed(3)})`
        : pt.crest > 0.18
          ? `rgba(255, 245, 240, ${alpha.toFixed(3)})`
          : `rgba(233, 233, 230, ${alpha.toFixed(3)})`;

      if (pt.crest > 0.18) {
        targetCtx.beginPath();
        targetCtx.arc(pt.sx, pt.sy, r * 2.1, 0, Math.PI * 2);
        targetCtx.fillStyle = pt.isRed
          ? `rgba(255, 75, 58, ${(pt.crest * 0.28 * fade).toFixed(3)})`
          : `rgba(233, 233, 230, ${(pt.crest * 0.16 * fade).toFixed(3)})`;
        targetCtx.fill();
      }

      targetCtx.fillStyle = coreColor;
      targetCtx.beginPath();
      targetCtx.arc(pt.sx, pt.sy, r, 0, Math.PI * 2);
      targetCtx.fill();
    }
  }

  function projectAndDraw() {
    ctx.clearRect(0, 0, CSS_SIZE, CSS_SIZE);
    renderParticles(ctx, heroParticles, CSS_SIZE / 2, CSS_SIZE / 2, RADIUS, FOV, 1.15, 1, 0);
  }

  const favParticles = heroParticles.filter((p, i) => p.isRed || i % 3 === 0);
  const favCanvas = document.createElement('canvas');
  favCanvas.width = 32;
  favCanvas.height = 32;
  const favCtx = favCanvas.getContext('2d');
  let favLink = document.getElementById('dynamic-favicon');
  if (!favLink) {
    favLink = document.createElement('link');
    favLink.id = 'dynamic-favicon';
    favLink.rel = 'icon';
    document.head.appendChild(favLink);
  }
  let lastFavAt = 0;

  function drawFavicon(now, force) {
    if (!favCtx || !favLink) return;
    if (!force && (document.hidden || now - lastFavAt < 80)) return;
    lastFavAt = now;

    favCtx.clearRect(0, 0, 32, 32);
    favCtx.beginPath();
    favCtx.arc(16, 16, 15, 0, Math.PI * 2);
    favCtx.fillStyle = '#141517';
    favCtx.fill();
    favCtx.lineWidth = 1;
    favCtx.strokeStyle = '#282a2e';
    favCtx.stroke();

    renderParticles(favCtx, favParticles, 16, 16, 10, 44, 1.25, 1, 0);
    favLink.type = 'image/png';
    favLink.href = favCanvas.toDataURL('image/png');
  }

  function triggerPulse() {
    pulseStrength = 1;
    pulsePhase = 0;
    biasX = (Math.random() - 0.5) * 2;
    biasY = (Math.random() - 0.5) * 2;
    biasZ = (Math.random() - 0.5) * 2;
    velX += biasX * 0.015;
    velY += biasY * 0.02;
    velZ += biasZ * 0.012;
  }

  window.addEventListener('pointermove', (e) => {
    if (lastClientX === null || lastClientY === null) {
      lastClientX = e.clientX;
      lastClientY = e.clientY;
      return;
    }

    const dx = e.clientX - lastClientX;
    const dy = e.clientY - lastClientY;
    lastClientX = e.clientX;
    lastClientY = e.clientY;

    const speed = Math.min(40, Math.hypot(dx, dy));
    if (speed < 0.5) return;

    // Gradually randomize XYZ axis weights while moving cursor
    biasX += (Math.random() - 0.5) * 0.35;
    biasY += (Math.random() - 0.5) * 0.35;
    biasZ += (Math.random() - 0.5) * 0.35;

    const norm = Math.hypot(biasX, biasY, biasZ) || 1;
    biasX /= norm;
    biasY /= norm;
    biasZ /= norm;

    const impulse = speed * 0.0026;
    velX += (biasX * impulse + dy * 0.0007) * 0.45;
    velY += (biasY * impulse + dx * 0.0007) * 0.45;
    velZ += (biasZ * impulse + (dx - dy) * 0.0004) * 0.45;

    // Clamp max angular velocity so it stays smooth
    const maxV = 0.075;
    velX = Math.max(-maxV, Math.min(maxV, velX));
    velY = Math.max(-maxV, Math.min(maxV, velY));
    velZ = Math.max(-maxV, Math.min(maxV, velZ));
  }, { passive: true });

  let lastHoverPulseAt = 0;

  function pulseOnHover() {
    const now = performance.now();
    if (now - lastHoverPulseAt < 250) return;
    lastHoverPulseAt = now;
    triggerPulse();
    if (reducedMotion) {
      projectAndDraw();
      drawFavicon(now, true);
    }
  }

  canvas.addEventListener('pointerenter', pulseOnHover);
  canvas.addEventListener('focus', pulseOnHover);

  if (reducedMotion) {
    document.documentElement.classList.remove('intro-pending');
    projectAndDraw();
    drawFavicon(performance.now(), true);
    return;
  }

  // Startup & cross-page globe handoff sequence
  const rootEl = document.documentElement;
  const HANDOFF_KEY = 'bhavyyyya-globe-handoff';
  let handoffData = null;
  if (rootEl.classList.contains('intro-handoff')) {
    rootEl.classList.remove('intro-handoff');
    try {
      const raw = sessionStorage.getItem(HANDOFF_KEY);
      sessionStorage.removeItem(HANDOFF_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Date.now() - parsed.ts < 5000) {
          handoffData = parsed;
        }
      }
    } catch {}
  }

  let introActive = rootEl.classList.contains('intro-pending');
  let outroActive = false;
  let outroUrl = '';
  let outroStart = 0;
  let outroStartCx = 0;
  let outroStartCy = 0;
  let outroStartScale = 1;
  let outroPulsed = false;
  let introCanvas = null;
  let introCtx = null;
  let introStart = performance.now();
  let introPulsed = Boolean(handoffData);

  const COALESCE_MS = handoffData ? 0 : 480;
  const DOCK_START_MS = handoffData ? 60 : 420;
  const DOCK_MS = handoffData ? 1050 : 1350;
  const TOTAL_INTRO_MS = DOCK_START_MS + DOCK_MS;
  const OUTRO_GROW_MS = 560;
  const OUTRO_HOLD_MS = 420;
  const TOTAL_OUTRO_MS = OUTRO_GROW_MS + OUTRO_HOLD_MS;
  let textRevealed = false;
  let sizeIntroCanvas = null;

  function ensureOverlayCanvas() {
    if (introCanvas && introCtx) return;
    introCanvas = document.createElement('canvas');
    introCanvas.className = 'intro-globe-overlay';
    introCanvas.setAttribute('aria-hidden', 'true');
    document.body.appendChild(introCanvas);
    introCtx = introCanvas.getContext('2d');

    sizeIntroCanvas = () => {
      if (!introCanvas || !introCtx) return;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      introCanvas.width = vw * DPR;
      introCanvas.height = vh * DPR;
      introCtx.setTransform(DPR, 0, 0, DPR, 0, 0);
    };
    sizeIntroCanvas();
    window.addEventListener('resize', sizeIntroCanvas, { passive: true });
  }

  function removeOverlayCanvas() {
    if (sizeIntroCanvas) {
      window.removeEventListener('resize', sizeIntroCanvas);
      sizeIntroCanvas = null;
    }
    if (introCanvas && introCanvas.parentNode) {
      introCanvas.parentNode.removeChild(introCanvas);
    }
    introCanvas = null;
    introCtx = null;
  }

  if (introActive) {
    ensureOverlayCanvas();
    if (handoffData) {
      const frames = Math.min(20, Math.max(0, (Date.now() - handoffData.ts) / 16.67));
      velX = handoffData.velX;
      velY = handoffData.velY;
      velZ = handoffData.velZ;
      rotX = handoffData.rotX + velX * frames;
      rotY = handoffData.rotY + velY * frames;
      rotZ = handoffData.rotZ + velZ * frames;
      pulseStrength = Math.max(0.5, handoffData.pulseStrength * Math.pow(0.976, frames));
      pulsePhase = handoffData.pulsePhase + frames * 0.065;
    } else {
      // Start with a smooth multi-axis swirl
      velX = 0.016;
      velY = 0.028;
      velZ = 0.01;
    }
  }

  function easeInOutQuint(t) {
    return t < 0.5 ? 16 * t * t * t * t * t : 1 - Math.pow(-2 * t + 2, 5) / 2;
  }

  function easeOutBackSoft(t) {
    const c1 = 0.65;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  }

  function revealText() {
    if (textRevealed) return;
    textRevealed = true;
    rootEl.classList.add('intro-revealed');
    void rootEl.offsetHeight;
    rootEl.classList.remove('intro-pending');
    // Keep header globe hidden until overlay finishes docking
    canvas.style.opacity = '0';
  }

  function finishIntro() {
    introActive = false;
    revealText();
    canvas.style.opacity = '';
    removeOverlayCanvas();
  }

  function startOutroTransition(targetUrl) {
    if (outroActive) return;
    if (introActive) {
      introActive = false;
    }
    const rect = canvas.getBoundingClientRect();
    outroStartCx = rect.left + rect.width / 2;
    outroStartCy = rect.top + rect.height / 2;
    outroStartScale = rect.width ? rect.width / CSS_SIZE : 1;
    outroActive = true;
    outroUrl = targetUrl;
    outroStart = performance.now();
    outroPulsed = false;

    canvas.style.opacity = '0';
    rootEl.classList.remove('intro-pending', 'intro-revealed');
    rootEl.classList.add('nav-leaving');
    ensureOverlayCanvas();

    velX += (Math.random() - 0.5) * 0.01 + 0.012;
    velY += 0.024;
    velZ += (Math.random() - 0.5) * 0.008 + 0.006;
  }

  const navLinks = document.querySelectorAll(
    'a[href="blogs/"], a[href="14-Des/"], a[href="15-Des/"], a[href="26-Des/"], a[href="../"], a[href="../../"]'
  );
  for (const link of navLinks) {
    link.addEventListener('click', (e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
      e.preventDefault();
      startOutroTransition(link.href);
    });
  }

  window.addEventListener('pageshow', (e) => {
    if (!e.persisted) return;
    outroActive = false;
    outroUrl = '';
    rootEl.classList.remove('nav-leaving', 'intro-pending', 'intro-handoff');
    canvas.style.opacity = '';
    removeOverlayCanvas();
  });

  function tick(now) {
    // Gently damp back toward subtle ambient 3-axis spin
    const targetMult = (introActive || outroActive) ? 1.65 : 1;
    velX += (biasX * 0.004 * targetMult - velX) * 0.03;
    velY += (biasY * 0.0065 * targetMult - velY) * 0.03;
    velZ += (biasZ * 0.0035 * targetMult - velZ) * 0.03;

    rotX += velX;
    rotY += velY;
    rotZ += velZ;

    if (pulseStrength > 0.001) {
      pulsePhase += 0.065;
      pulseStrength *= 0.976;
    } else {
      pulseStrength = 0;
    }

    if (outroActive && introCtx) {
      const elapsed = now - outroStart;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const bigRadius = Math.max(96, Math.min(165, Math.min(vw, vh) * 0.21));

      const progress = Math.min(1, elapsed / OUTRO_GROW_MS);
      const posEase = easeInOutQuint(progress);

      if (!outroPulsed && elapsed >= OUTRO_GROW_MS - 120) {
        outroPulsed = true;
        pulseStrength = 1.25;
        pulsePhase = 0;
      }

      const startR = RADIUS * outroStartScale;
      const startFov = FOV * outroStartScale;
      const startSize = 1.15 * outroStartScale;
      const curCx = outroStartCx + (vw / 2 - outroStartCx) * posEase;
      const curCy = outroStartCy + (vh / 2 - outroStartCy) * posEase;
      const curRadius = startR + (bigRadius - startR) * posEase;
      const curFov = startFov + (bigRadius * 4.6 - startFov) * posEase;
      const curSizeBoost = startSize + (1.75 - startSize) * posEase;
      const extraAlpha = Math.min(1, progress * 1.35);

      introCtx.clearRect(0, 0, vw, vh);
      renderParticles(
        introCtx,
        introParticles,
        curCx,
        curCy,
        curRadius,
        curFov,
        curSizeBoost,
        extraAlpha,
        0
      );

      if (elapsed >= TOTAL_OUTRO_MS) {
        outroActive = false;
        try {
          sessionStorage.setItem(
            HANDOFF_KEY,
            JSON.stringify({
              rotX,
              rotY,
              rotZ,
              velX,
              velY,
              velZ,
              pulseStrength,
              pulsePhase,
              ts: Date.now()
            })
          );
        } catch {}
        window.location.href = outroUrl;
        return;
      }
    } else if (introActive && introCtx) {
      const elapsed = now - introStart;

      // Coalesce from scattered dust into tight sphere over first 480ms (skipped on handoff)
      const coalT = COALESCE_MS > 0 ? Math.min(1, elapsed / COALESCE_MS) : 1;
      const scatterAmount = Math.pow(1 - coalT, 3.2);

      // Fire shockwave pulse right as particles lock into sphere and glide straight to header
      if (!introPulsed && elapsed >= DOCK_START_MS - 60) {
        introPulsed = true;
        pulseStrength = 1.15;
        pulsePhase = 0;
      }

      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const bigRadius = Math.max(96, Math.min(165, Math.min(vw, vh) * 0.21));
      const startCx = vw / 2;
      const startCy = vh / 2;

      const rect = canvas.getBoundingClientRect();
      const targetCx = rect.left + rect.width / 2;
      const targetCy = rect.top + rect.height / 2;
      const targetScale = rect.width ? rect.width / CSS_SIZE : 1;
      const endRadius = RADIUS * targetScale;
      const endFov = FOV * targetScale;
      const endSize = 1.15 * targetScale;

      let progress = 0;
      if (elapsed > DOCK_START_MS) {
        progress = Math.min(1, (elapsed - DOCK_START_MS) / DOCK_MS);
      }

      // Begin cascading text reveal smoothly right as globe finishes docking
      if (progress >= (handoffData ? 0.78 : 0.84) && !textRevealed) {
        revealText();
      }

      const posEase = easeInOutQuint(progress);
      const radEase = progress > 0 ? easeOutBackSoft(progress) : 0;

      const curCx = startCx + (targetCx - startCx) * posEase;
      const curCy = startCy + (targetCy - startCy) * posEase;
      const curRadius = bigRadius + (endRadius - bigRadius) * radEase;
      const curFov = (bigRadius * 4.6) + (endFov - bigRadius * 4.6) * posEase;
      const curSizeBoost = 1.75 + (endSize - 1.75) * posEase;
      const extraAlpha = Math.max(0, 1 - posEase * 1.45);

      introCtx.clearRect(0, 0, vw, vh);
      renderParticles(
        introCtx,
        introParticles,
        curCx,
        curCy,
        curRadius,
        curFov,
        curSizeBoost,
        extraAlpha,
        scatterAmount
      );

      if (elapsed >= TOTAL_INTRO_MS) {
        finishIntro();
        projectAndDraw();
      }
    } else {
      projectAndDraw();
    }

    drawFavicon(now, false);
    requestAnimationFrame(tick);
  }

  requestAnimationFrame(tick);
})();

(function initSelectedWorkFontCycle() {
  const selectedEl = document.querySelector('.work-display-word[data-word="selected"]');
  const workEl = document.querySelector('.work-display-word[data-word="work"]');
  if (!selectedEl || !workEl) return;

  const fonts = [
    // Pixelated
    { family: '"Silkscreen", monospace', scale: 0.72, weight: '400', tracking: '-0.02em' },
    { family: '"Pixelify Sans", sans-serif', scale: 0.92, weight: '500', tracking: '0em' },
    { family: '"Press Start 2P", monospace', scale: 0.54, weight: '400', tracking: '-0.02em' },
    // Cursive
    { family: '"Ballet", cursive', scale: 1.05, weight: '400', tracking: '0em' },
    { family: '"Italianno", cursive', scale: 1.24, weight: '400', tracking: '0.01em' },
    { family: '"Great Vibes", cursive', scale: 1.08, weight: '400', tracking: '0.01em' },
  ];

  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let selectedIdx = 0;
  let workIdx = 4;
  let turnSelected = true;

  function applyFont(el, idx) {
    const f = fonts[idx];
    el.style.fontFamily = f.family;
    el.style.fontWeight = f.weight;
    el.style.letterSpacing = f.tracking;
    el.style.setProperty('--font-scale', String(f.scale));
  }

  function pickNext(currentIdx, otherIdx) {
    const candidates = [];
    for (let i = 0; i < fonts.length; i++) {
      if (i !== currentIdx && i !== otherIdx) candidates.push(i);
    }
    return candidates[Math.floor(Math.random() * candidates.length)];
  }

  applyFont(selectedEl, selectedIdx);
  applyFont(workEl, workIdx);

  if (prefersReducedMotion.matches) return;

  setInterval(() => {
    if (document.hidden) return;
    const showcase = document.querySelector('.work-showcase');
    if (showcase && showcase.dataset.expanded === 'true') return;

    if (turnSelected) {
      selectedIdx = pickNext(selectedIdx, workIdx);
      applyFont(selectedEl, selectedIdx);
    } else {
      workIdx = pickNext(workIdx, selectedIdx);
      applyFont(workEl, workIdx);
    }
    turnSelected = !turnSelected;
  }, 320);
})();

(function initWorkWindow() {
  const showcase = document.querySelector('.work-showcase');
  const workWindow = document.querySelector('.work-window');
  const openBtn = document.getElementById('work-window-open');
  const closeBtn = document.getElementById('work-window-close');
  const grid = document.getElementById('work-window-grid');
  const worksList = grid ? grid.querySelector('.works-list') : null;
  if (!showcase || !workWindow || !openBtn || !closeBtn || !grid || !worksList) return;

  // Clone work rows for seamless infinite vertical loop while collapsed
  const originalRows = Array.from(worksList.querySelectorAll('.work-row'));
  const archiveLink = worksList.querySelector('.archive-link');
  if (originalRows.length && !worksList.querySelector('.work-loop-clones')) {
    const clonesWrap = document.createElement('div');
    clonesWrap.className = 'work-loop-clones';
    clonesWrap.setAttribute('aria-hidden', 'true');
    for (const row of originalRows) {
      const clone = row.cloneNode(true);
      clone.classList.add('work-row--clone');
      clone.removeAttribute('data-work');
      clone.setAttribute('tabindex', '-1');
      const thumb = clone.querySelector('.thumb-mat');
      if (thumb) thumb.remove();
      clonesWrap.appendChild(clone);
    }
    worksList.insertBefore(clonesWrap, archiveLink || null);
  }

  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let animId = 0;
  let endTimer = null;

  function clearAnim() {
    clearTimeout(endTimer);
    workWindow.style.transition = '';
    workWindow.style.width = '';
    workWindow.style.height = '';
    worksList.style.animation = '';
    worksList.style.transition = '';
    worksList.style.transform = '';
    workWindow.classList.remove('is-revealing', 'is-shrinking');
    delete workWindow.dataset.animating;
  }

  function expand() {
    if (workWindow.dataset.expanded === 'true' && !workWindow.dataset.animating) return;
    const id = ++animId;
    clearTimeout(endTimer);

    if (prefersReducedMotion.matches) {
      clearAnim();
      openBtn.hidden = true;
      closeBtn.hidden = false;
      grid.inert = false;
      showcase.dataset.expanded = 'true';
      workWindow.dataset.expanded = 'true';
      openBtn.setAttribute('aria-expanded', 'true');
      return;
    }

    const currentY = new DOMMatrixReadOnly(getComputedStyle(worksList).transform).m42;
    const startW = workWindow.offsetWidth;
    const startH = workWindow.offsetHeight;

    worksList.style.animation = 'none';
    worksList.style.transform = '';

    workWindow.style.transition = 'none';
    workWindow.classList.remove('is-shrinking');
    workWindow.dataset.expanded = 'true';
    openBtn.hidden = true;
    closeBtn.hidden = false;
    workWindow.style.width = '100%';
    workWindow.style.height = 'auto';

    const endW = workWindow.offsetWidth;
    const endH = workWindow.offsetHeight;

    workWindow.dataset.expanded = 'false';
    closeBtn.hidden = true;
    openBtn.hidden = false;
    workWindow.style.width = `${startW}px`;
    workWindow.style.height = `${startH}px`;
    worksList.style.transform = `translate3d(0, ${currentY}px, 0)`;
    void workWindow.offsetHeight;

    workWindow.style.transition = '';
    workWindow.dataset.animating = 'true';
    showcase.dataset.expanded = 'true';
    workWindow.dataset.expanded = 'true';
    workWindow.classList.add('is-revealing');
    openBtn.hidden = true;
    closeBtn.hidden = false;
    openBtn.setAttribute('aria-expanded', 'true');
    void workWindow.offsetHeight;

    requestAnimationFrame(() => {
      if (id !== animId) return;
      workWindow.style.width = `${endW}px`;
      workWindow.style.height = `${endH}px`;
      worksList.style.transition = 'transform 0.44s cubic-bezier(0.16, 1, 0.3, 1)';
      worksList.style.transform = 'translate3d(0, 0, 0)';
      workWindow.classList.remove('is-revealing');
    });

    endTimer = setTimeout(() => {
      if (id !== animId) return;
      clearAnim();
      grid.inert = false;
    }, 500);
  }

  function collapse() {
    if (workWindow.dataset.expanded === 'false' && !workWindow.dataset.animating) return;
    const id = ++animId;
    clearTimeout(endTimer);

    const focusWasInside = workWindow.contains(document.activeElement);

    if (prefersReducedMotion.matches) {
      clearAnim();
      closeBtn.hidden = true;
      openBtn.hidden = false;
      grid.inert = true;
      showcase.dataset.expanded = 'false';
      workWindow.dataset.expanded = 'false';
      openBtn.setAttribute('aria-expanded', 'false');
      if (focusWasInside) openBtn.focus();
      return;
    }

    const startW = workWindow.offsetWidth;
    const startH = workWindow.offsetHeight;

    workWindow.style.transition = 'none';
    workWindow.classList.remove('is-revealing');
    delete workWindow.dataset.animating;
    workWindow.dataset.expanded = 'false';
    workWindow.style.width = '';
    workWindow.style.height = '';

    const endW = workWindow.offsetWidth;
    const endH = workWindow.offsetHeight;

    workWindow.dataset.expanded = 'true';
    workWindow.style.width = `${startW}px`;
    workWindow.style.height = `${startH}px`;
    void workWindow.offsetHeight;

    workWindow.style.transition = '';
    workWindow.dataset.animating = 'true';
    grid.inert = true;
    showcase.dataset.expanded = 'false';
    workWindow.classList.add('is-shrinking');

    requestAnimationFrame(() => {
      if (id !== animId) return;
      workWindow.style.width = `${endW}px`;
      workWindow.style.height = `${endH}px`;
    });

    endTimer = setTimeout(() => {
      if (id !== animId) return;
      workWindow.dataset.expanded = 'false';
      closeBtn.hidden = true;
      openBtn.hidden = false;
      clearAnim();
      openBtn.setAttribute('aria-expanded', 'false');
      if (focusWasInside) openBtn.focus();
    }, 480);
  }

  openBtn.addEventListener('click', expand);
  closeBtn.addEventListener('click', collapse);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && workWindow.dataset.expanded === 'true') {
      collapse();
    }
  });
})();

(function initWorkPreviewSpotlight() {
  const rows = Array.from(document.querySelectorAll('.work-row:not(.work-row--clone)'));
  const stage = document.getElementById('preview-stage');
  const captionEl = document.getElementById('preview-caption');
  if (!rows.length || !stage || !captionEl) return;

  let activeKey = null;
  let swapTimer = null;

  function showPreview(row, immediate) {
    const key = row.dataset.work || '';
    const caption = row.dataset.caption || '';
    const mode = row.dataset.mode === 'full'
      ? 'full'
      : (row.dataset.mode === 'paper' ? 'paper' : 'window');
    const thumbMedia = row.querySelector('.thumb-media, .thumb-svg');
    if (!thumbMedia || key === activeKey) return;

    activeKey = key;
    captionEl.textContent = caption;

    const applyContent = () => {
      stage.className = `preview-stage is-${mode}`;
      const cloned = thumbMedia.cloneNode(true);
      cloned.classList.remove(
        'thumb-svg',
        'thumb-svg--window',
        'thumb-svg--full',
        'thumb-media',
        'thumb-media--window',
        'thumb-media--full',
        'thumb-media--paper'
      );
      // Avoid duplicate SVG <defs> IDs between hidden mobile thumbnails and the desktop stage
      const idMap = new Map();
      cloned.querySelectorAll('[id]').forEach((el) => {
        const oldId = el.getAttribute('id');
        const newId = `${oldId}-stage`;
        idMap.set(oldId, newId);
        el.setAttribute('id', newId);
      });
      if (idMap.size > 0) {
        cloned.querySelectorAll('[fill],[stroke]').forEach((el) => {
          for (const attr of ['fill', 'stroke']) {
            const val = el.getAttribute(attr);
            if (!val) continue;
            for (const [oldId, newId] of idMap.entries()) {
              if (val === `url(#${oldId})`) {
                el.setAttribute(attr, `url(#${newId})`);
              }
            }
          }
        });
      }
      stage.replaceChildren(cloned);

      requestAnimationFrame(() => {
        stage.classList.remove('is-entering');
      });
    };

    if (immediate) {
      applyContent();
      return;
    }

    clearTimeout(swapTimer);
    stage.classList.add('is-entering');
    swapTimer = setTimeout(applyContent, 90);
  }

  // Seed initial preview with the first project
  showPreview(rows[0], true);

  for (const row of rows) {
    row.addEventListener('mouseenter', () => showPreview(row, false));
    row.addEventListener('focus', () => showPreview(row, false));
  }
})();
