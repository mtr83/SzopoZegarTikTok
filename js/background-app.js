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

  const patternWrap = document.getElementById('bg-pattern-svg');
  const nameWrap = document.getElementById('streamer-name-wrap');
  const nameText = document.getElementById('streamer-name-text');

  function buildPatternSvg(pattern, primary, secondary, accent) {
    let raw = '';
    if (pattern === 'cyber-grid') {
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
      </svg>`;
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
    patternWrap.innerHTML = buildPatternSvg(bg.pattern || 'soft-orbs', c.primary, c.secondary, c.accent);

    const name = (state.streamerName || '').trim();
    const showName = bg.showStreamerName !== false && name.length > 0;
    nameWrap.style.display = showName ? 'flex' : 'none';
    nameWrap.className = `pos-${bg.namePos === 'top' ? 'top' : 'bottom'} style-${bg.nameStyle || 'kawaii-pill'}`;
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
