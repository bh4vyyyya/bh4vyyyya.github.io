/* ==========================================================================
   bhavyyyya — Interactive 3D Particle Globe & Work Preview Spotlight
   ========================================================================== */

(function initParticleGlobe() {
  const canvas = document.getElementById('globe-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const CSS_SIZE = 76;
  const DPR = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = CSS_SIZE * DPR;
  canvas.height = CSS_SIZE * DPR;
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const RADIUS = 19;
  const FOV = 90;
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
    renderParticles(ctx, heroParticles, CSS_SIZE / 2, CSS_SIZE / 2, RADIUS, FOV, 1, 1, 0);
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

  canvas.addEventListener('click', () => {
    triggerPulse();
    if (reducedMotion) projectAndDraw();
  });

  canvas.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      triggerPulse();
      if (reducedMotion) projectAndDraw();
    }
  });

  if (reducedMotion) {
    document.documentElement.classList.remove('intro-pending');
    projectAndDraw();
    return;
  }

  // Startup sequence: big dense globe pulses & rotates on blank bg, docks into hero spot, then fades in page
  const rootEl = document.documentElement;
  let introActive = rootEl.classList.contains('intro-pending');
  let introCanvas = null;
  let introCtx = null;
  let introStart = performance.now();
  let introPulsed = false;

  const COALESCE_MS = 480;
  const DOCK_START_MS = 420;
  const DOCK_MS = 1350;
  const TOTAL_INTRO_MS = DOCK_START_MS + DOCK_MS;
  let textRevealed = false;
  let sizeIntroCanvas = null;

  if (introActive) {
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

    // Start with a smooth multi-axis swirl
    velX = 0.016;
    velY = 0.028;
    velZ = 0.01;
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
    // Keep hero globe hidden until overlay finishes docking
    canvas.style.opacity = '0';
  }

  function finishIntro() {
    introActive = false;
    revealText();
    canvas.style.opacity = '';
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

  function tick(now) {
    // Gently damp back toward subtle ambient 3-axis spin
    const targetMult = introActive ? 1.65 : 1;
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

    if (introActive && introCtx) {
      const elapsed = now - introStart;

      // Coalesce from scattered dust into tight sphere over first 480ms
      const coalT = Math.min(1, elapsed / COALESCE_MS);
      const scatterAmount = Math.pow(1 - coalT, 3.2);

      // Fire shockwave pulse right as particles lock into sphere and glide straight to hero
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

      let progress = 0;
      if (elapsed > DOCK_START_MS) {
        progress = Math.min(1, (elapsed - DOCK_START_MS) / DOCK_MS);
      }

      // Begin cascading text reveal smoothly right as globe finishes docking
      if (progress >= 0.84 && !textRevealed) {
        revealText();
      }

      const posEase = easeInOutQuint(progress);
      const radEase = progress > 0 ? easeOutBackSoft(progress) : 0;

      const curCx = startCx + (targetCx - startCx) * posEase;
      const curCy = startCy + (targetCy - startCy) * posEase;
      const curRadius = bigRadius + (RADIUS - bigRadius) * radEase;
      const curFov = (bigRadius * 4.6) + (FOV - bigRadius * 4.6) * posEase;
      const curSizeBoost = 1.75 + (1 - 1.75) * posEase;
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

    requestAnimationFrame(tick);
  }

  requestAnimationFrame(tick);
})();

(function initWorkPreviewSpotlight() {
  const rows = Array.from(document.querySelectorAll('.work-row'));
  const stage = document.getElementById('preview-stage');
  const captionEl = document.getElementById('preview-caption');
  if (!rows.length || !stage || !captionEl) return;

  let activeKey = null;
  let swapTimer = null;

  function showPreview(row, immediate) {
    const key = row.dataset.work || '';
    const caption = row.dataset.caption || '';
    const mode = row.dataset.mode === 'full' ? 'full' : 'window';
    const thumbSvg = row.querySelector('.thumb-svg');
    if (!thumbSvg || key === activeKey) return;

    activeKey = key;
    captionEl.textContent = caption;

    const applyContent = () => {
      stage.className = `preview-stage is-${mode}`;
      const cloned = thumbSvg.cloneNode(true);
      cloned.classList.remove('thumb-svg', 'thumb-svg--window', 'thumb-svg--full');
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
