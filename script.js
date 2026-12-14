/* ==========================================================================
   bhavyyyya — Interactive Bayer-Dithered Pixel Egg & Work Preview Spotlight
   ========================================================================== */

(function initPixelEgg() {
  const canvas = document.getElementById('egg-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const W = 30;
  const H = 36;
  const SCALE = 2; // 60x72px
  const FG = '#e9e9e6';

  // 4x4 Bayer ordered dithering matrix (normalized 0..15)
  const BAYER4 = [
    [0, 8, 2, 10],
    [12, 4, 14, 6],
    [3, 11, 1, 9],
    [15, 7, 13, 5]
  ];

  let hatched = false;

  function isInsideEgg(x, y) {
    // Center egg horizontally at 14.5, vertically around 18.5
    const cy = 19;
    const ny = (y - cy) / 12.5;
    if (ny < -1 || ny > 1) return false;

    // Tapered ovoid profile: narrower near top, fuller near bottom
    const taper = 1 - 0.24 * ny;
    const nx = (x - 14.5) / (9.6 * taper);
    return nx * nx + ny * ny <= 1;
  }

  function renderEgg() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = FG;

    if (!hatched) {
      // Solid Bayer-dithered shaded egg (light from top-right)
      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          if (!isInsideEgg(x, y)) continue;

          // Surface normal approximation for shading
          const nx = (x - 14.5) / 9.2;
          const ny = (y - 19) / 12.5;
          const nz = Math.sqrt(Math.max(0, 1 - nx * nx * 0.85 - ny * ny * 0.85));

          // Directional light from upper-right + subtle rim
          const lx = 0.55;
          const ly = -0.58;
          const lz = 0.6;
          let lum = Math.max(0, nx * lx + ny * ly + nz * lz);

          // Rim outline boost on right/bottom edge for crisp silhouette
          const edge = Math.sqrt(nx * nx + ny * ny);
          if (edge > 0.87 && nx > -0.2) lum = Math.max(lum, 0.72);
          if (edge > 0.9 && ny > 0.3) lum = Math.max(lum, 0.55);

          // Keep a clean dark crescent on left-core, bright stipple on lit side
          const threshold = (BAYER4[y & 3][x & 3] + 0.5) / 16;
          if (lum > threshold) {
            ctx.fillRect(x * SCALE, y * SCALE, SCALE, SCALE);
          }
        }
      }
    } else {
      // Hatched / cracked contour egg with tiny crown sprout
      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          const inside = isInsideEgg(x, y);
          if (!inside) continue;

          const edge =
            !isInsideEgg(x - 1, y) ||
            !isInsideEgg(x + 1, y) ||
            !isInsideEgg(x, y - 1) ||
            !isInsideEgg(x, y + 1);

          // Jagged crack line around y = 16..18
          const crackY = 16 + ((x % 4 === 0 || x % 4 === 1) ? 1 : 0);
          const isCrack = Math.abs(y - crackY) < 0.6 && x >= 7 && x <= 22;

          if (edge || isCrack) {
            ctx.fillRect(x * SCALE, y * SCALE, SCALE, SCALE);
            continue;
          }

          // Light Bayer stippling on lower shell
          if (y > crackY + 1) {
            const nx = (x - 14.5) / 9.2;
            const ny = (y - 19) / 12.5;
            const lum = Math.max(0.08, 0.25 + nx * 0.3 + ny * 0.2);
            const threshold = (BAYER4[y & 3][x & 3] + 0.5) / 16;
            if (lum > threshold) {
              ctx.fillRect(x * SCALE, y * SCALE, SCALE, SCALE);
            }
          }
        }
      }

      // Tiny sprout on top of the hatched egg
      const sprout = [
        [14, 5], [15, 5],
        [13, 4], [16, 4],
        [14, 6], [15, 6]
      ];
      for (const [sx, sy] of sprout) {
        ctx.fillRect(sx * SCALE, sy * SCALE, SCALE, SCALE);
      }
    }

    // Subtle pixel shadow baseline at bottom of egg
    for (let x = 4; x <= 25; x++) {
      if (x % 2 === 0 || (x >= 9 && x <= 20)) {
        ctx.fillRect(x * SCALE, 32 * SCALE, SCALE, SCALE);
      }
    }
  }

  function toggleEgg() {
    hatched = !hatched;
    canvas.setAttribute(
      'aria-label',
      hatched ? 'bhavyyyya pixel egg hatched — click to reset' : 'bhavyyyya pixel egg — click to hatch'
    );
    renderEgg();
  }

  canvas.addEventListener('click', toggleEgg);
  canvas.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      toggleEgg();
    }
  });

  renderEgg();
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
