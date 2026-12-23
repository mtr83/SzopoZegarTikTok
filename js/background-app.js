/**
 * Bottom Layer Runtime (layer-background.html):
 * - Reads theme.background.mode ('static' = GPU-idle, 'dynamic' = smooth motion)
 * - Renders stylized streamer name
 * - Exports its active theme seed so config.html can "Generate Matching Border"
 */
(function () {
  'use strict';

  const bus = window.SzopoState.createBus('layer-background');
  const { sanitizeSvg } = window.SzopoSanitize;

  const bgSurface = document.getElementById('bg-surface');
  const patternWrap = document.getElementById('bg-pattern-svg');
  const nameWrap = document.getElementById('streamer-name-wrap');
  const nameText = document.getElementById('streamer-name-text');

  function buildPatternSvg(pattern, primary, secondary, accent, composition) {
    let raw = '';
    const mascot = composition && composition.mascot;
    const setting = (composition && composition.setting) || (pattern === 'christmas-scene' ? 'christmas' : '');
    const mascotLayer = (mascot && window.SzopoThemes && window.SzopoThemes.buildMascotBgOverlaySvg)
      ? window.SzopoThemes.buildMascotBgOverlaySvg(mascot, setting, primary, accent)
      : '';
    if (pattern === 'christmas-scene') {
      raw = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 700" preserveAspectRatio="xMidYMid slice">
        <!-- Festive hanging garland & baubles at top -->
        <path d="M0 44 Q100 96 200 54 T400 44 L400 0 L0 0 Z" fill="#1b8a4b" opacity="0.55"/>
        <path d="M0 44 Q100 96 200 54 T400 44" fill="none" stroke="${accent}" stroke-width="3" stroke-dasharray="6 8"/>
        <line x1="85" y1="68" x2="85" y2="112" stroke="${accent}" stroke-width="2"/>
        <circle cx="85" cy="126" r="16" fill="${primary}" stroke="${accent}" stroke-width="2.5"/>
        <line x1="200" y1="54" x2="200" y2="90" stroke="${accent}" stroke-width="2"/>
        <circle cx="200" cy="102" r="13" fill="${accent}" stroke="#ffffff" stroke-width="2"/>
        <line x1="315" y1="68" x2="315" y2="118" stroke="${accent}" stroke-width="2"/>
        <circle cx="315" cy="132" r="16" fill="${primary}" stroke="${accent}" stroke-width="2.5"/>
        <!-- Soft snowfall -->
        <g fill="#ffffff" opacity="0.8">
          <circle cx="48" cy="190" r="3.5"/><circle cx="150" cy="240" r="2.5"/><circle cx="280" cy="210" r="4"/>
          <circle cx="355" cy="300" r="3"/><circle cx="90" cy="360" r="3.5"/><circle cx="220" cy="390" r="2.5"/>
          <circle cx="330" cy="460" r="4"/><circle cx="65" cy="490" r="3"/><circle cx="175" cy="520" r="3"/>
        </g>
        <!-- Snowy pine tree silhouettes at bottom -->
        <polygon points="0,700 55,540 110,700" fill="#134e2c" opacity="0.85"/>
        <polygon points="70,700 135,575 200,700" fill="#1b6b3c" opacity="0.8"/>
        <polygon points="220,700 285,565 350,700" fill="#1b6b3c" opacity="0.8"/>
        <polygon points="295,700 355,530 415,700" fill="#134e2c" opacity="0.9"/>
        <path d="M0 665 Q100 640 200 662 T400 658 L400 700 L0 700 Z" fill="#ffffff" opacity="0.22"/>
        ${mascotLayer}
      </svg>`;
    } else if (pattern === 'halloween-night') {
      raw = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 700" preserveAspectRatio="xMidYMid slice">
        <circle cx="305" cy="120" r="56" fill="${accent}" opacity="0.35"/>
        <circle cx="305" cy="120" r="44" fill="${accent}" opacity="0.55"/>
        <path d="M90 165 Q105 148 118 164 Q130 148 146 165 Q130 174 118 168 Q105 174 90 165 Z" fill="#120821" opacity="0.85"/>
        <path d="M235 205 Q246 194 256 204 Q266 194 277 205 Q266 211 256 207 Q246 211 235 205 Z" fill="#120821" opacity="0.8"/>
        <path d="M0 610 Q120 555 240 605 T400 580 L400 700 L0 700 Z" fill="#160624" opacity="0.85"/>
        <circle cx="80" cy="612" r="24" fill="${primary}" opacity="0.7"/>
        <circle cx="330" cy="620" r="20" fill="${primary}" opacity="0.65"/>
      </svg>`;
    } else if (pattern === 'sakura-petals') {
      raw = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 700" preserveAspectRatio="xMidYMid slice">
        <path d="M0 95 Q110 120 210 75" stroke="#7f4f24" stroke-width="6" fill="none" opacity="0.6"/>
        <path d="M400 170 Q310 190 230 155" stroke="#7f4f24" stroke-width="5" fill="none" opacity="0.55"/>
        <g fill="${primary}" opacity="0.65">
          <ellipse cx="95" cy="108" rx="14" ry="8" transform="rotate(-20 95 108)"/>
          <ellipse cx="155" cy="96" rx="16" ry="9" transform="rotate(15 155 96)"/>
          <ellipse cx="290" cy="175" rx="15" ry="8" transform="rotate(-30 290 175)"/>
          <ellipse cx="75" cy="280" rx="10" ry="6" transform="rotate(35 75 280)"/>
          <ellipse cx="320" cy="360" rx="11" ry="6" transform="rotate(-25 320 360)"/>
          <ellipse cx="140" cy="480" rx="10" ry="6" transform="rotate(20 140 480)"/>
          <ellipse cx="270" cy="570" rx="12" ry="7" transform="rotate(-15 270 570)"/>
        </g>
      </svg>`;
    } else if (pattern === 'cyber-grid') {
      raw = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400" preserveAspectRatio="none">
        <defs><pattern id="cg" width="40" height="40" patternUnits="userSpaceOnUse">
          <path d="M 40 0 L 0 0 0 40" fill="none" stroke="${primary}" stroke-width="1" opacity="0.55"/>
        </pattern></defs>
        <rect width="400" height="400" fill="url(#cg)"/>
      </svg>`;
    } else if (pattern === 'starfield') {
      raw = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 700" preserveAspectRatio="xMidYMid slice">
        <circle cx="50" cy="90" r="2.2" fill="${accent}"/><circle cx="140" cy="180" r="1.5" fill="#ffffff"/>
        <circle cx="310" cy="120" r="2.6" fill="${primary}"/><circle cx="240" cy="290" r="1.8" fill="${accent}"/>
        <circle cx="80" cy="420" r="2.4" fill="${primary}"/><circle cx="340" cy="460" r="2" fill="#ffffff"/>
        <circle cx="180" cy="590" r="2.5" fill="${accent}"/><circle cx="310" cy="630" r="1.6" fill="${primary}"/>
      </svg>`;
    } else if (pattern === 'aurora-wave') {
      raw = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 1000" preserveAspectRatio="none">
        <path d="M0 240 Q150 180 300 250 T600 220 L600 320 Q450 380 300 310 T0 340 Z" fill="${primary}" opacity="0.35"/>
        <path d="M0 640 Q200 580 380 660 T600 620 L600 720 Q420 780 220 700 T0 740 Z" fill="${accent}" opacity="0.22"/>
      </svg>`;
    } else if (pattern === 'forest-mist') {
      raw = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 1000" preserveAspectRatio="none">
        <ellipse cx="140" cy="860" rx="220" ry="90" fill="${primary}" opacity="0.28"/>
        <ellipse cx="470" cy="820" rx="240" ry="100" fill="${secondary}" opacity="0.3"/>
      </svg>`;
    } else if (pattern === 'royal-bokeh') {
      raw = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 700" preserveAspectRatio="xMidYMid slice">
        <circle cx="90" cy="160" r="44" fill="none" stroke="${primary}" stroke-width="1.5" opacity="0.45"/>
        <circle cx="320" cy="340" r="62" fill="none" stroke="${accent}" stroke-width="1.5" opacity="0.35"/>
        <circle cx="120" cy="560" r="52" fill="none" stroke="${primary}" stroke-width="1.5" opacity="0.4"/>
      </svg>`;
    } else if (pattern === 'ember-glow') {
      raw = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 700" preserveAspectRatio="none">
        <polygon points="0,700 120,520 260,640 400,480 400,700" fill="${secondary}" opacity="0.32"/>
      </svg>`;
    } else {
      raw = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 700" preserveAspectRatio="xMidYMid slice">
        <circle cx="70" cy="140" r="36" fill="${primary}" opacity="0.22"/>
        <circle cx="330" cy="520" r="48" fill="${accent}" opacity="0.16"/>
        ${mascotLayer}
      </svg>`;
    }
    if (mascotLayer && !raw.includes('translate(152, 515)')) {
      raw = raw.replace('</svg>', mascotLayer + '</svg>');
    }
    return sanitizeSvg(raw);
  }

  function exportBackgroundSeed(state) {
    const theme = state.theme || window.SzopoThemes.createDefaultTheme();
    const seed = {
      colors: Object.assign({}, theme.colors),
      background: Object.assign({}, theme.background),
      typography: theme.typography,
      exportedAt: Date.now()
    };
    window.__SZOPO_BG_THEME_SEED__ = seed;
    bus.sendStatusReport('bg_seed', { seed });
  }

  function renderBackground(state) {
    const theme = state.theme || window.SzopoThemes.createDefaultTheme();
    window.SzopoThemes.applyThemeCssVars(theme);

    const bg = theme.background || {};
    const mode = bg.mode === 'dynamic' ? 'dynamic' : 'static';
    document.body.classList.toggle('mode-static', mode === 'static');
    document.body.classList.toggle('mode-dynamic', mode === 'dynamic');

    const c = theme.colors || {};
    const pat = bg.pattern || 'soft-orbs';
    patternWrap.innerHTML = buildPatternSvg(pat, c.primary, c.secondary, c.accent, theme.composition);
    const isScenic = pat === 'christmas-scene' || pat === 'halloween-night' || pat === 'sakura-petals' || !!(theme.composition && theme.composition.mascot);
    patternWrap.style.opacity = isScenic ? '0.72' : '0.28';

    // Apply free-scalable background rect (1080x1920 logical reference -> viewport %)
    if (bgSurface) {
      const rect = bg.rect || { x: 0, y: 0, w: 1080, h: 1920 };
      const rx = Number(rect.x) || 0;
      const ry = Number(rect.y) || 0;
      const rw = Math.max(120, Number(rect.w) || 1080);
      const rh = Math.max(120, Number(rect.h) || 1920);
      bgSurface.style.left = ((rx / 1080) * 100).toFixed(3) + '%';
      bgSurface.style.top = ((ry / 1920) * 100).toFixed(3) + '%';
      bgSurface.style.width = ((rw / 1080) * 100).toFixed(3) + '%';
      bgSurface.style.height = ((rh / 1920) * 100).toFixed(3) + '%';
    }

    const name = (state.streamerName || '').trim();
    const showName = bg.showStreamerName !== false && name.length > 0;
    nameWrap.style.display = showName ? 'flex' : 'none';
    const customPos = bg.namePosXY && bg.namePosXY.enabled;
    if (customPos) {
      const xp = Math.max(4, Math.min(96, Number(bg.namePosXY.xPct ?? 50)));
      const yp = Math.max(4, Math.min(96, Number(bg.namePosXY.yPct ?? 92)));
      nameWrap.className = `pos-custom style-${bg.nameStyle || 'kawaii-pill'}`;
      nameWrap.style.left = xp.toFixed(2) + '%';
      nameWrap.style.top = yp.toFixed(2) + '%';
      nameWrap.style.bottom = 'auto';
    } else {
      nameWrap.className = `pos-${bg.namePos === 'top' ? 'top' : 'bottom'} style-${bg.nameStyle || 'kawaii-pill'}`;
      nameWrap.style.left = '';
      nameWrap.style.top = '';
      nameWrap.style.bottom = '';
    }
    nameText.textContent = name;

    exportBackgroundSeed(state);
  }

  bus.onMessage((msg) => {
    if (msg.type === 'state_update' && msg.state) {
      renderBackground(msg.state);
    } else if (msg.type === 'request_bg_seed') {
      exportBackgroundSeed(bus.getState());
    }
  });

  renderBackground(bus.getState());
})();
