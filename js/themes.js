/**
 * Paired AI Theme Generator for SzopoZegar 2.0.
 * Generates complete Theme JSON (colors, typography, border style/SVG, background style/mode,
 * streamer name style) and supports bidirectional cross-sync:
 *   - generateMatchingBorderFromBackground(bgSeed)
 *   - generateMatchingBackgroundFromBorder(borderSeed)
 */
(function (global) {
  'use strict';

  const { normalizePolish } = global.SzopoPresets;

  const FONT_PRESETS = {
    playful: "'Fredoka', 'Nunito', 'Segoe UI', system-ui, sans-serif",
    cyber: "'Orbitron', 'Segoe UI', system-ui, sans-serif",
    royal: "'Cinzel', 'Georgia', serif",
    clean: "'Nunito', 'Segoe UI', system-ui, sans-serif"
  };

  const ARCHETYPES = [
    {
      id: 'cyber',
      name: 'Cyber Neon',
      keys: ['cyber', 'neon', 'gaming', 'gry', 'gier', 'tech', 'futur', 'synth', 'retro', '80', 'arcade', 'matrix'],
      colors: { primary: '#00f5d4', secondary: '#7b2cbf', accent: '#fff3b0', stroke: '#190633', bgDark: '#0b0618', bgMid: '#1f0d3d' },
      typography: 'cyber',
      border: { style: 'cyber-hud', motif: 'cyber', thickness: 7, radius: 6, inset: 12, glow: 24, animated: true, particles: true },
      background: { pattern: 'cyber-grid', nameStyle: 'cyber-tag' }
    },
    {
      id: 'kawaii',
      name: 'Kawaii Róż',
      keys: ['kawaii', 'slodk', 'roz', 'pastel', 'serdusz', 'serce', 'cute', 'anime', 'urocz', 'cukierk'],
      colors: { primary: '#ff99c8', secondary: '#ff477e', accent: '#fff3b0', stroke: '#591632', bgDark: '#260b1d', bgMid: '#4c1636' },
      typography: 'playful',
      border: { style: 'kawaii-sparkle', motif: 'hearts', thickness: 8, radius: 28, inset: 12, glow: 20, animated: true, particles: true },
      background: { pattern: 'soft-orbs', nameStyle: 'kawaii-pill' }
    },
    {
      id: 'forest',
      name: 'Przytulny Las',
      keys: ['las', 'lesn', 'jesien', 'drewn', 'szop', 'przytuln', 'cozy', 'natur', 'lisc', 'zielon', 'mech'],
      colors: { primary: '#74c69d', secondary: '#40916c', accent: '#ffe08a', stroke: '#1b4332', bgDark: '#0d1f17', bgMid: '#1b3b2b' },
      typography: 'playful',
      border: { style: 'cozy-forest', motif: 'leaves', thickness: 9, radius: 26, inset: 12, glow: 14, animated: true, particles: true },
      background: { pattern: 'forest-mist', nameStyle: 'cozy-wood' }
    },
    {
      id: 'royal',
      name: 'Złoty VIP',
      keys: ['zlot', 'gold', 'luksus', 'vip', 'glamour', 'krol', 'diament', 'elegan', 'czarn'],
      colors: { primary: '#fde047', secondary: '#d97706', accent: '#fffbeb', stroke: '#451a03', bgDark: '#120e07', bgMid: '#2b200d' },
      typography: 'royal',
      border: { style: 'royal-gold', motif: 'diamonds', thickness: 8, radius: 18, inset: 12, glow: 22, animated: true, particles: true },
      background: { pattern: 'royal-bokeh', nameStyle: 'royal-gold' }
    },
    {
      id: 'christmas',
      name: 'Świąteczny (Boże Narodzenie)',
      keys: ['swiat', 'swiet', 'boze', 'mikolaj', 'choink', 'gwiazdk', 'christmas', 'xmas', 'santa', 'koled', 'wigil', 'renifer', 'bombk', 'prezenty'],
      colors: { primary: '#e63946', secondary: '#1b8a4b', accent: '#ffd166', stroke: '#3d0814', bgDark: '#0b1f18', bgMid: '#183d2c' },
      typography: 'royal',
      border: { style: 'christmas-festive', motif: 'christmas', thickness: 9, radius: 24, inset: 12, glow: 22, animated: true, particles: true, ringVisible: true },
      background: { pattern: 'christmas-scene', nameStyle: 'royal-gold' }
    },
    {
      id: 'halloween',
      name: 'Halloween (Dynie i Nietoperze)',
      keys: ['hallow', 'dyni', 'duch', 'nietoperz', 'strasz', 'spooky', 'pumpkin', 'witch', 'czarownic'],
      colors: { primary: '#fb8500', secondary: '#7b2cbf', accent: '#ffe066', stroke: '#240046', bgDark: '#120821', bgMid: '#2a1247' },
      typography: 'playful',
      border: { style: 'halloween-spooky', motif: 'halloween', thickness: 8, radius: 22, inset: 12, glow: 24, animated: true, particles: true, ringVisible: true },
      background: { pattern: 'halloween-night', nameStyle: 'neon-glow' }
    },
    {
      id: 'sakura',
      name: 'Sakura (Kwiat Wiśni)',
      keys: ['sakur', 'wisn', 'kwiat', 'wiosn', 'japon', 'blossom', 'flower', 'anime'],
      colors: { primary: '#ffb3c6', secondary: '#fb6f92', accent: '#fff0f3', stroke: '#590d22', bgDark: '#260c1a', bgMid: '#4d1935' },
      typography: 'playful',
      border: { style: 'sakura-blossom', motif: 'sakura', thickness: 7, radius: 28, inset: 12, glow: 18, animated: true, particles: true, ringVisible: true },
      background: { pattern: 'sakura-petals', nameStyle: 'kawaii-pill' }
    },
    {
      id: 'ice',
      name: 'Zimowy Lód',
      keys: ['zim', 'lod', 'snieg', 'sniez', 'mroz', 'winter', 'ice', 'frost', 'blekit'],
      colors: { primary: '#90e0ef', secondary: '#0077b6', accent: '#ffffff', stroke: '#03045e', bgDark: '#061529', bgMid: '#0d2b4e' },
      typography: 'clean',
      border: { style: 'ice-crystal', motif: 'snowflakes', thickness: 8, radius: 24, inset: 12, glow: 24, animated: true, particles: true, ringVisible: true },
      background: { pattern: 'aurora-wave', nameStyle: 'neon-glow' }
    },
    {
      id: 'fire',
      name: 'Ognisty Gaming',
      keys: ['ogien', 'ognist', 'lawa', 'plomien', 'fire', 'czerwon', 'energ', 'hardcore'],
      colors: { primary: '#ff9e00', secondary: '#e63946', accent: '#fff3b0', stroke: '#4a0404', bgDark: '#1c0707', bgMid: '#3d100c' },
      typography: 'cyber',
      border: { style: 'fire-ember', motif: 'flames', thickness: 9, radius: 16, inset: 12, glow: 26, animated: true, particles: true },
      background: { pattern: 'ember-glow', nameStyle: 'cyber-tag' }
    },
    {
      id: 'space',
      name: 'Kosmos Galaktyka',
      keys: ['kosmos', 'galaktyk', 'gwiazd', 'noc', 'nocn', 'space', 'galaxy', 'granat', 'ksiezyc'],
      colors: { primary: '#72efdd', secondary: '#5e60ce', accent: '#ffe066', stroke: '#10002b', bgDark: '#07061a', bgMid: '#181442' },
      typography: 'playful',
      border: { style: 'neon-glow', motif: 'stars', thickness: 7, radius: 26, inset: 12, glow: 24, animated: true, particles: true },
      background: { pattern: 'starfield', nameStyle: 'neon-glow' }
    },
    {
      id: 'minimal',
      name: 'Minimalistyczny',
      keys: ['minimal', 'prost', 'czyst', 'delikatn', 'subteln', 'clean', 'nowoczesn'],
      colors: { primary: '#cbd5e1', secondary: '#64748b', accent: '#ffffff', stroke: '#0f172a', bgDark: '#0f172a', bgMid: '#1e293b' },
      typography: 'clean',
      border: { style: 'minimal-glass', motif: 'none', thickness: 4, radius: 20, inset: 14, glow: 8, animated: false, particles: false },
      background: { pattern: 'soft-orbs', nameStyle: 'minimal-clean' }
    }
  ];

  const COLOR_KEYWORDS = [
    { keys: ['roz', 'pink', 'magenta'], hex: '#ff66a3' },
    { keys: ['fiolet', 'purple', 'violet', 'lawend'], hex: '#9d4edd' },
    { keys: ['turkus', 'cyjan', 'cyan', 'teal', 'aqua'], hex: '#00f5d4' },
    { keys: ['niebiesk', 'blekit', 'blue', 'granat'], hex: '#38bdf8' },
    { keys: ['zielon', 'green', 'szmaragd'], hex: '#2ec4b6' },
    { keys: ['miet', 'mint'], hex: '#5eead4' },
    { keys: ['zlot', 'gold', 'zolt', 'yellow'], hex: '#facc15' },
    { keys: ['pomarancz', 'orange'], hex: '#fb923c' },
    { keys: ['czerwon', 'red', 'rubin'], hex: '#f43f5e' },
    { keys: ['bial', 'white', 'srebr'], hex: '#f1f5f9' }
  ];

  function darkenHex(hex, factor) {
    const clean = (hex || '#ff477e').replace('#', '');
    if (clean.length !== 6) return '#220b1f';
    const r = Math.max(0, Math.min(255, Math.round(parseInt(clean.slice(0, 2), 16) * factor)));
    const g = Math.max(0, Math.min(255, Math.round(parseInt(clean.slice(2, 4), 16) * factor)));
    const b = Math.max(0, Math.min(255, Math.round(parseInt(clean.slice(4, 6), 16) * factor)));
    return '#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('');
  }

  function shiftHexHue(hex, deg) {
    const clean = (hex || '#ff477e').replace('#', '');
    if (clean.length !== 6) return hex;
    let r = parseInt(clean.slice(0, 2), 16) / 255;
    let g = parseInt(clean.slice(2, 4), 16) / 255;
    let b = parseInt(clean.slice(4, 6), 16) / 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    let h = 0, s = 0, l = (max + min) / 2;
    if (max !== min) {
      const d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
      else if (max === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
      h /= 6;
    }
    h = (h + deg / 360 + 1) % 1;
    const hue2rgb = (p, q, t) => {
      if (t < 0) t += 1; if (t > 1) t -= 1;
      if (t < 1 / 6) return p + (q - p) * 6 * t;
      if (t < 1 / 2) return q;
      if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
      return p;
    };
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    const toHex = (v) => Math.max(0, Math.min(255, Math.round(v * 255))).toString(16).padStart(2, '0');
    return '#' + toHex(hue2rgb(p, q, h + 1 / 3)) + toHex(hue2rgb(p, q, h)) + toHex(hue2rgb(p, q, h - 1 / 3));
  }

  function createDefaultTheme() {
    const base = ARCHETYPES[1]; // Kawaii Róż default matching SzopoZegar pink
    return {
      name: 'SzopoZegar Różowy',
      archetype: base.id,
      lastPrompt: '',
      colors: Object.assign({}, base.colors),
      typography: base.typography,
      border: Object.assign({
        enabled: true,
        ringVisible: true,
        badgeText: '',
        badgePos: 'top',
        rect: { x: 0, y: 0, w: 1080, h: 1920 }
      }, base.border),
      background: Object.assign({
        mode: 'static',
        showStreamerName: true,
        namePos: 'bottom',
        namePosXY: { enabled: false, xPct: 50, yPct: 92 },
        rect: { x: 0, y: 0, w: 1080, h: 1920 }
      }, base.background)
    };
  }

  const MASCOT_CATALOG = [
    { id: 'raccoon', labelPl: '🦝 Szop', keys: ['szop', 'raccoon', 'szopik'] },
    { id: 'cat',     labelPl: '🐱 Kotek', keys: ['kot', 'kotek', 'koci', 'cat', 'kitty', 'neko'] },
    { id: 'dog',     labelPl: '🐶 Piesek', keys: ['pies', 'piesek', 'corgi', 'dog', 'shiba', 'psiak'] },
    { id: 'dragon',  labelPl: '🐉 Smok', keys: ['smok', 'smocz', 'dragon'] },
    { id: 'ghost',   labelPl: '👻 Duszek', keys: ['duch', 'duszek', 'ghost', 'upior'] },
    { id: 'pizza',   labelPl: '🍕 Pizza', keys: ['pizza', 'pizz'] },
    { id: 'coffee',  labelPl: '☕ Kawa', keys: ['kawa', 'kawow', 'coffee', 'latte', 'espresso'] },
    { id: 'cake',    labelPl: '🍰 Ciasto', keys: ['ciast', 'tort', 'babeczk', 'cake', 'cupcake'] }
  ];

  function detectMascot(norm) {
    for (const m of MASCOT_CATALOG) {
      if (m.keys.some((k) => norm.includes(k))) return m;
    }
    return null;
  }

  function generateFullThemeFromPrompt(prompt, currentMode, variationStep) {
    const raw = String(prompt || '').trim();
    const norm = normalizePolish(raw);
    const mascot = detectMascot(norm);

    let best = ARCHETYPES[0];
    let bestScore = -1;
    for (const a of ARCHETYPES) {
      let sc = 0;
      for (const k of a.keys) {
        if (norm.includes(k)) {
          sc += (k === 'szop' ? 3 : 10);
        }
      }
      if (sc > bestScore) { bestScore = sc; best = a; }
    }
    if (bestScore <= 0) {
      let hash = 0;
      for (let i = 0; i < norm.length; i++) hash = ((hash << 5) - hash + norm.charCodeAt(i)) | 0;
      best = ARCHETYPES[Math.abs(hash) % ARCHETYPES.length];
    }

    const foundColors = [];
    for (const c of COLOR_KEYWORDS) {
      if (c.keys.some((k) => norm.includes(k)) && !foundColors.includes(c.hex)) foundColors.push(c.hex);
    }

    let primary = foundColors[0] || best.colors.primary;
    let secondary = foundColors[1] || (foundColors[0] ? darkenHex(foundColors[0], 0.72) : best.colors.secondary);
    let accent = best.colors.accent;
    const step = Number(variationStep) || 0;
    if (step > 0) {
      const deg = (step * 34) % 360;
      primary = shiftHexHue(primary, deg);
      secondary = shiftHexHue(secondary, deg + 18);
    }

    const bgDark = darkenHex(secondary, 0.16);
    const bgMid = darkenHex(primary, 0.28);
    const stroke = darkenHex(secondary, 0.36);

    let motif = best.border.motif;
    if (norm.includes('serdusz') || norm.includes('serce')) motif = 'hearts';
    else if (norm.includes('gwiazd')) motif = 'stars';
    else if (norm.includes('lisc') || norm.includes('las')) motif = 'leaves';
    else if (norm.includes('snieg') || norm.includes('lod')) motif = 'snowflakes';
    else if (norm.includes('diament') || norm.includes('vip')) motif = 'diamonds';
    else if (norm.includes('plomien') || norm.includes('ogien')) motif = 'flames';
    else if (norm.includes('cyber') || norm.includes('hud')) motif = 'cyber';
    else if (norm.includes('bez ozdob') || norm.includes('minimal')) motif = 'none';

    const combinedName = (mascot ? `${best.name} + ${mascot.labelPl}` : best.name) + (step > 0 ? ` #${step + 1}` : '');
    return {
      name: combinedName,
      archetype: best.id,
      lastPrompt: raw,
      composition: {
        setting: best.id,
        settingLabelPl: best.name,
        mascot: mascot ? mascot.id : '',
        mascotLabelPl: mascot ? mascot.labelPl : ''
      },
      colors: { primary, secondary, accent, stroke, bgDark, bgMid },
      typography: best.typography,
      border: Object.assign({ enabled: true, ringVisible: true, badgeText: '', badgePos: 'top' }, best.border, { motif }),
      background: Object.assign(
        { mode: currentMode === 'dynamic' ? 'dynamic' : 'static', showStreamerName: true, namePos: 'bottom' },
        best.background
      )
    };
  }

  /**
   * Cross-sync #1: Generate Matching Border from current background theme seed.
   */
  function generateMatchingBorderFromBackground(theme, bgSeed) {
    const src = bgSeed || theme;
    const pat = (src.background && src.background.pattern) || 'soft-orbs';
    const colors = Object.assign({}, theme.colors, src.colors || {});

    const patternToBorder = {
      'cyber-grid':  { style: 'cyber-hud', motif: 'cyber', thickness: 7, radius: 6, glow: 24 },
      'soft-orbs':   { style: 'kawaii-sparkle', motif: 'hearts', thickness: 8, radius: 28, glow: 20 },
      'forest-mist': { style: 'cozy-forest', motif: 'leaves', thickness: 9, radius: 26, glow: 14 },
      'royal-bokeh': { style: 'royal-gold', motif: 'diamonds', thickness: 8, radius: 18, glow: 22 },
      'aurora-wave': { style: 'ice-crystal', motif: 'snowflakes', thickness: 8, radius: 24, glow: 24 },
      'ember-glow':  { style: 'fire-ember', motif: 'flames', thickness: 9, radius: 16, glow: 26 },
      'starfield':   { style: 'neon-glow', motif: 'stars', thickness: 7, radius: 26, glow: 24 }
    };

    const matched = patternToBorder[pat] || patternToBorder['soft-orbs'];
    const isDynamic = ((theme.background && theme.background.mode) || 'static') === 'dynamic';

    return Object.assign({}, theme, {
      colors: Object.assign({}, colors, {
        stroke: darkenHex(colors.secondary || colors.primary, 0.36)
      }),
      border: Object.assign({}, theme.border, matched, {
        enabled: true,
        animated: isDynamic,
        particles: isDynamic
      })
    });
  }

  /**
   * Cross-sync #2: Generate Matching Background from current border theme.
   */
  function generateMatchingBackgroundFromBorder(theme) {
    const bStyle = (theme.border && theme.border.style) || 'neon-glow';
    const colors = Object.assign({}, theme.colors);

    const borderToBg = {
      'christmas-festive': { pattern: 'christmas-scene', nameStyle: 'royal-gold', typography: 'royal' },
      'halloween-spooky':  { pattern: 'halloween-night', nameStyle: 'neon-glow', typography: 'playful' },
      'sakura-blossom':    { pattern: 'sakura-petals', nameStyle: 'kawaii-pill', typography: 'playful' },
      'cyber-hud':         { pattern: 'cyber-grid', nameStyle: 'cyber-tag', typography: 'cyber' },
      'kawaii-sparkle':    { pattern: 'soft-orbs', nameStyle: 'kawaii-pill', typography: 'playful' },
      'cozy-forest':       { pattern: 'forest-mist', nameStyle: 'cozy-wood', typography: 'playful' },
      'royal-gold':        { pattern: 'royal-bokeh', nameStyle: 'royal-gold', typography: 'royal' },
      'ice-crystal':       { pattern: 'aurora-wave', nameStyle: 'neon-glow', typography: 'clean' },
      'fire-ember':        { pattern: 'ember-glow', nameStyle: 'cyber-tag', typography: 'cyber' },
      'neon-glow':         { pattern: 'starfield', nameStyle: 'neon-glow', typography: 'playful' },
      'minimal-glass':     { pattern: 'soft-orbs', nameStyle: 'minimal-clean', typography: 'clean' }
    };

    const matched = borderToBg[bStyle] || borderToBg['neon-glow'];
    return Object.assign({}, theme, {
      typography: matched.typography,
      colors: Object.assign({}, colors, {
        bgDark: darkenHex(colors.secondary, 0.16),
        bgMid: darkenHex(colors.primary, 0.28)
      }),
      background: Object.assign({}, theme.background, {
        pattern: matched.pattern,
        nameStyle: matched.nameStyle
      })
    });
  }

  function buildMascotMiniSvg(mascot, isChristmas, primary, accent) {
    const hat = isChristmas
      ? `<path d="M22 24 C26 8, 44 6, 52 18 L56 24 Z" fill="#e63946" stroke="#ffffff" stroke-width="1.8"/>
         <rect x="20" y="21" width="34" height="6" rx="3" fill="#ffffff"/>
         <circle cx="55" cy="18" r="4.5" fill="#ffffff"/>`
      : '';
    if (mascot === 'raccoon') {
      return `<g transform="translate(8, 12) scale(0.92)">
        <circle cx="22" cy="24" r="8" fill="#7c7c84" stroke="#2b2628" stroke-width="2.5"/>
        <circle cx="52" cy="24" r="8" fill="#7c7c84" stroke="#2b2628" stroke-width="2.5"/>
        <ellipse cx="37" cy="40" rx="22" ry="18" fill="#9a9aa4" stroke="#2b2628" stroke-width="2.8"/>
        <ellipse cx="27" cy="39" rx="8" ry="6" fill="#2b2628"/>
        <ellipse cx="47" cy="39" rx="8" ry="6" fill="#2b2628"/>
        <circle cx="27" cy="38" r="2.8" fill="#ffffff"/>
        <circle cx="47" cy="38" r="2.8" fill="#ffffff"/>
        <ellipse cx="37" cy="46" rx="9" ry="6" fill="#f3f4f6"/>
        <ellipse cx="37" cy="44" rx="3.8" ry="2.6" fill="#1f1b1d"/>
        ${hat}
      </g>`;
    }
    if (mascot === 'cat') {
      return `<g transform="translate(8, 12) scale(0.92)">
        <polygon points="16,32 20,12 32,24" fill="${primary}" stroke="#2b1b2f" stroke-width="2.5"/>
        <polygon points="58,32 54,12 42,24" fill="${primary}" stroke="#2b1b2f" stroke-width="2.5"/>
        <ellipse cx="37" cy="40" rx="21" ry="17" fill="${primary}" stroke="#2b1b2f" stroke-width="2.8"/>
        <circle cx="29" cy="38" r="3.2" fill="#2b1b2f"/><circle cx="45" cy="38" r="3.2" fill="#2b1b2f"/>
        <path d="M33 44 Q37 48 41 44" stroke="#2b1b2f" stroke-width="2.2" fill="none" stroke-linecap="round"/>
        ${hat}
      </g>`;
    }
    if (mascot === 'dog') {
      return `<g transform="translate(8, 12) scale(0.92)">
        <polygon points="15,34 14,12 30,24" fill="#f4a261" stroke="#5c3111" stroke-width="2.5"/>
        <polygon points="59,34 60,12 44,24" fill="#f4a261" stroke="#5c3111" stroke-width="2.5"/>
        <ellipse cx="37" cy="41" rx="21" ry="17" fill="#f4a261" stroke="#5c3111" stroke-width="2.8"/>
        <ellipse cx="37" cy="46" rx="12" ry="9" fill="#ffffff"/>
        <circle cx="29" cy="38" r="3" fill="#2b2d42"/><circle cx="45" cy="38" r="3" fill="#2b2d42"/>
        <ellipse cx="37" cy="44" rx="4" ry="2.8" fill="#2b2d42"/>
        ${hat}
      </g>`;
    }
    if (mascot === 'dragon') {
      return `<g transform="translate(8, 12) scale(0.92)">
        <polygon points="18,28 12,10 28,22" fill="${accent}" stroke="#1b4332" stroke-width="2.2"/>
        <polygon points="56,28 62,10 46,22" fill="${accent}" stroke="#1b4332" stroke-width="2.2"/>
        <ellipse cx="37" cy="40" rx="20" ry="16" fill="#2a9d5c" stroke="#1b4332" stroke-width="2.8"/>
        <circle cx="29" cy="37" r="3.4" fill="${accent}"/><circle cx="45" cy="37" r="3.4" fill="${accent}"/>
        <circle cx="29" cy="37" r="1.5" fill="#111"/><circle cx="45" cy="37" r="1.5" fill="#111"/>
        ${hat}
      </g>`;
    }
    return '';
  }

  function buildCornerSvg(motif, primary, secondary, accent, position, extraMotif) {
    if (motif === 'none' && !extraMotif) return '';
    const isBottom = position === 'bottom';
    let raw = '';

    if (isBottom && extraMotif) {
      const mascotG = buildMascotMiniSvg(extraMotif, motif === 'christmas', primary, accent);
      if (mascotG) {
        const baseAccent = motif === 'christmas'
          ? `<path d="M4 72 C18 68, 48 68, 72 72" stroke="#1b8a4b" stroke-width="7" stroke-linecap="round"/>
             <circle cx="14" cy="68" r="4" fill="#e63946"/><circle cx="62" cy="68" r="4" fill="${accent}"/>`
          : `<path d="M6 70 Q38 64 70 70" stroke="${primary}" stroke-width="4" stroke-linecap="round"/>`;
        raw = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80" width="80" height="80" fill="none">
          ${baseAccent}
          ${mascotG}
        </svg>`;
        return global.SzopoSanitize.sanitizeSvg(raw);
      }
    }

    if (motif === 'christmas') {
      if (isBottom) {
        raw = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80" width="80" height="80" fill="none">
          <path d="M8 22 C12 48, 26 66, 66 70" stroke="#1b8a4b" stroke-width="6" stroke-linecap="round"/>
          <path d="M12 34 C6 46, 16 56, 26 50 C20 42, 16 36, 12 34 Z" fill="#2a9d5c" stroke="#0d4a26" stroke-width="2"/>
          <path d="M26 54 C28 68, 44 70, 46 58 C38 54, 30 52, 26 54 Z" fill="#2a9d5c" stroke="#0d4a26" stroke-width="2"/>
          <rect x="28" y="34" width="24" height="22" rx="4" fill="${primary}" stroke="${accent}" stroke-width="2.2"/>
          <line x1="40" y1="34" x2="40" y2="56" stroke="${accent}" stroke-width="3.2"/>
          <line x1="28" y1="45" x2="52" y2="45" stroke="${accent}" stroke-width="3.2"/>
          <path d="M40 34 C34 26, 30 30, 36 34 M40 34 C46 26, 50 30, 44 34" stroke="${accent}" stroke-width="2.2" fill="none"/>
          <circle cx="18" cy="56" r="4.5" fill="#e63946" stroke="#ffffff" stroke-width="1.4"/>
          <circle cx="24" cy="61" r="4" fill="#d62828" stroke="#ffffff" stroke-width="1.4"/>
          <path d="M62 46 L64 51 L69 53 L64 55 L62 60 L60 55 L55 53 L60 51 Z" fill="${accent}"/>
        </svg>`;
      } else {
        raw = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80" width="80" height="80" fill="none">
          <path d="M8 58 C12 32, 26 14, 62 10" stroke="#1b8a4b" stroke-width="6" stroke-linecap="round"/>
          <path d="M12 46 C6 34, 16 24, 26 30 C20 38, 16 44, 12 46 Z" fill="#2a9d5c" stroke="#0d4a26" stroke-width="2"/>
          <path d="M24 26 C26 12, 42 10, 44 22 C36 26, 28 28, 24 26 Z" fill="#2a9d5c" stroke="#0d4a26" stroke-width="2"/>
          <path d="M40 16 C48 6, 62 10, 60 20 C52 22, 44 20, 40 16 Z" fill="#1b8a4b" stroke="#0d4a26" stroke-width="2"/>
          <circle cx="24" cy="26" r="5" fill="#e63946" stroke="#ffffff" stroke-width="1.5"/>
          <circle cx="31" cy="31" r="4.5" fill="#e63946" stroke="#ffffff" stroke-width="1.5"/>
          <circle cx="22" cy="35" r="4.5" fill="#d62828" stroke="#ffffff" stroke-width="1.5"/>
          <line x1="48" y1="18" x2="48" y2="30" stroke="${accent}" stroke-width="2"/>
          <circle cx="48" cy="39" r="10" fill="${primary}" stroke="${accent}" stroke-width="2.5"/>
          <path d="M41 37 Q48 43 55 37" stroke="${accent}" stroke-width="2" fill="none"/>
          <path d="M64 26 L66 32 L72 34 L66 36 L64 42 L62 36 L56 34 L62 32 Z" fill="${accent}"/>
        </svg>`;
      }
    } else if (motif === 'halloween') {
      if (isBottom) {
        raw = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80" width="80" height="80" fill="none">
          <ellipse cx="32" cy="54" rx="18" ry="14" fill="${primary}" stroke="#3b1100" stroke-width="2.5"/>
          <path d="M32 40 C32 33, 37 32, 39 36" stroke="#2a9d5c" stroke-width="3.5" stroke-linecap="round"/>
          <polygon points="24,51 29,49 27,54" fill="${accent}"/>
          <polygon points="40,51 35,49 37,54" fill="${accent}"/>
          <path d="M23 58 Q32 64 41 58" stroke="${accent}" stroke-width="2.5" stroke-linecap="round"/>
          <path d="M52 38 Q58 32 62 38 Q66 32 72 38 Q66 42 62 40 Q58 42 52 38 Z" fill="${secondary}" stroke="${accent}" stroke-width="1.2"/>
        </svg>`;
      } else {
        raw = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80" width="80" height="80" fill="none">
          <path d="M4 4 L64 4 M4 4 L4 64 M4 4 L46 46 M4 24 Q24 24 24 4 M4 44 Q40 40 44 4" stroke="rgba(255,255,255,0.45)" stroke-width="1.6"/>
          <ellipse cx="28" cy="36" rx="16" ry="13" fill="${primary}" stroke="#3b1100" stroke-width="2.5"/>
          <path d="M28 23 C28 16, 33 15, 35 19" stroke="#2a9d5c" stroke-width="3.5" stroke-linecap="round"/>
          <polygon points="21,33 25,31 24,36" fill="${accent}"/>
          <polygon points="35,33 31,31 32,36" fill="${accent}"/>
          <path d="M20 40 Q28 46 36 40" stroke="${accent}" stroke-width="2.5" stroke-linecap="round"/>
          <path d="M50 18 Q56 12 60 18 Q64 12 70 18 Q64 22 60 20 Q56 22 50 18 Z" fill="${secondary}" stroke="${accent}" stroke-width="1.2"/>
        </svg>`;
      }
    } else if (motif === 'sakura') {
      const branch = isBottom
        ? `<path d="M6 20 C16 44, 32 62, 66 70" stroke="#7f4f24" stroke-width="4.5" stroke-linecap="round"/>`
        : `<path d="M6 60 C16 36, 32 18, 66 10" stroke="#7f4f24" stroke-width="4.5" stroke-linecap="round"/>`;
      const fy1 = isBottom ? 52 : 28;
      const fy2 = isBottom ? 62 : 16;
      raw = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80" width="80" height="80" fill="none">
        ${branch}
        <g transform="translate(26 ${fy1})">
          <circle cx="0" cy="-9" r="6" fill="${primary}"/><circle cx="9" cy="-2" r="6" fill="${primary}"/>
          <circle cx="5" cy="8" r="6" fill="${primary}"/><circle cx="-5" cy="8" r="6" fill="${primary}"/>
          <circle cx="-9" cy="-2" r="6" fill="${primary}"/><circle cx="0" cy="0" r="3.5" fill="${accent}"/>
        </g>
        <g transform="translate(52 ${fy2}) scale(0.75)">
          <circle cx="0" cy="-9" r="6" fill="${secondary}"/><circle cx="9" cy="-2" r="6" fill="${secondary}"/>
          <circle cx="5" cy="8" r="6" fill="${secondary}"/><circle cx="-5" cy="8" r="6" fill="${secondary}"/>
          <circle cx="-9" cy="-2" r="6" fill="${secondary}"/><circle cx="0" cy="0" r="3.5" fill="#ffffff"/>
        </g>
      </svg>`;
    } else if (motif === 'cyber') {
      raw = isBottom
        ? `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64" fill="none">
            <path d="M4 20 L4 52 L12 60 L44 60" stroke="${accent}" stroke-width="4" stroke-linecap="square"/>
            <path d="M12 28 L12 46 L18 52 L36 52" stroke="${primary}" stroke-width="2.5"/>
            <polygon points="4,60 16,60 4,48" fill="${secondary}"/>
            <circle cx="48" cy="60" r="3" fill="${accent}"/><circle cx="4" cy="16" r="3" fill="${accent}"/>
          </svg>`
        : `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64" fill="none">
            <path d="M4 44 L4 12 L12 4 L44 4" stroke="${accent}" stroke-width="4" stroke-linecap="square"/>
            <path d="M12 36 L12 18 L18 12 L36 12" stroke="${primary}" stroke-width="2.5"/>
            <polygon points="4,4 16,4 4,16" fill="${secondary}"/>
            <circle cx="48" cy="4" r="3" fill="${accent}"/><circle cx="4" cy="48" r="3" fill="${accent}"/>
          </svg>`;
    } else if (motif === 'hearts') {
      const hy = isBottom ? 24 : 0;
      raw = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64" fill="none">
        <g transform="translate(0 ${hy})">
          <path d="M22 36 C12 28, 8 20, 14 14 C18 10, 22 14, 22 17 C22 14, 26 10, 30 14 C36 20, 32 28, 22 36 Z" fill="${primary}" stroke="#ffffff" stroke-width="2.5"/>
          <path d="M44 10 L46 15 L51 17 L46 19 L44 24 L42 19 L37 17 L42 15 Z" fill="${accent}"/>
        </g>
      </svg>`;
    } else if (motif === 'leaves') {
      raw = isBottom
        ? `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64" fill="none">
            <path d="M8 20 C8 42, 22 56, 44 56" stroke="${secondary}" stroke-width="4" stroke-linecap="round"/>
            <path d="M14 36 C10 50, 24 54, 30 46 C24 40, 18 36, 14 36 Z" fill="${primary}" stroke="${accent}" stroke-width="2"/>
            <path d="M28 48 C36 56, 48 52, 46 42 C38 42, 32 44, 28 48 Z" fill="${accent}" stroke="${secondary}" stroke-width="1.8"/>
          </svg>`
        : `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64" fill="none">
            <path d="M8 44 C8 22, 22 8, 44 8" stroke="${secondary}" stroke-width="4" stroke-linecap="round"/>
            <path d="M14 28 C10 14, 24 10, 30 18 C24 24, 18 28, 14 28 Z" fill="${primary}" stroke="${accent}" stroke-width="2"/>
            <path d="M28 16 C36 8, 48 12, 46 22 C38 22, 32 20, 28 16 Z" fill="${accent}" stroke="${secondary}" stroke-width="1.8"/>
          </svg>`;
    } else if (motif === 'snowflakes') {
      const cy = isBottom ? 42 : 22;
      raw = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64" fill="none">
        <g stroke="${accent}" stroke-width="2.6" stroke-linecap="round" transform="translate(0 ${cy - 22})">
          <line x1="22" y1="8" x2="22" y2="36"/><line x1="8" y1="22" x2="36" y2="22"/>
          <line x1="12" y1="12" x2="32" y2="32"/><line x1="32" y1="12" x2="12" y2="32"/>
        </g>
        <circle cx="22" cy="${cy}" r="4" fill="#ffffff"/>
      </svg>`;
    } else if (motif === 'diamonds') {
      raw = isBottom
        ? `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64" fill="none">
            <path d="M6 18 L6 54 L10 58 L46 58" stroke="${accent}" stroke-width="3"/>
            <polygon points="20,34 30,44 20,54 10,44" fill="${primary}" stroke="#ffffff" stroke-width="2"/>
            <polygon points="46,46 52,52 46,58 40,52" fill="${accent}"/>
          </svg>`
        : `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64" fill="none">
            <path d="M6 46 L6 10 L10 6 L46 6" stroke="${accent}" stroke-width="3"/>
            <polygon points="20,10 30,20 20,30 10,20" fill="${primary}" stroke="#ffffff" stroke-width="2"/>
            <polygon points="46,6 52,12 46,18 40,12" fill="${accent}"/>
          </svg>`;
    } else if (motif === 'flames') {
      const fy = isBottom ? 18 : 0;
      raw = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64" fill="none">
        <g transform="translate(0 ${fy})">
          <path d="M16 40 C8 30, 12 18, 20 10 C20 18, 26 16, 28 24 C32 18, 36 26, 30 36 C26 42, 18 42, 16 40 Z" fill="${secondary}" stroke="${accent}" stroke-width="2"/>
          <path d="M19 36 C16 30, 19 24, 23 20 C24 25, 27 27, 25 34 Z" fill="${accent}"/>
        </g>
      </svg>`;
    } else {
      const sy = isBottom ? 20 : 0;
      raw = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64" fill="none">
        <g transform="translate(0 ${sy})">
          <path d="M22 6 L26 18 L38 22 L26 26 L22 38 L18 26 L6 22 L18 18 Z" fill="${accent}" stroke="${primary}" stroke-width="2"/>
          <path d="M46 10 L48 15 L53 17 L48 19 L46 24 L44 19 L39 17 L44 15 Z" fill="${primary}"/>
        </g>
      </svg>`;
    }
    return global.SzopoSanitize.sanitizeSvg(raw);
  }

  function buildMascotBgOverlaySvg(mascot, setting, primary, accent) {
    if (!mascot) return '';
    const inner = buildMascotMiniSvg(mascot, setting === 'christmas', primary, accent);
    if (!inner) return '';
    return `<g transform="translate(152, 515) scale(1.45)" opacity="0.92">${inner}</g>`;
  }

  function applyThemeCssVars(theme) {
    const t = theme || createDefaultTheme();
    const c = t.colors || {};
    const root = document.documentElement;
    root.style.setProperty('--theme-primary', c.primary || '#ff7eb3');
    root.style.setProperty('--theme-secondary', c.secondary || '#ff477e');
    root.style.setProperty('--theme-accent', c.accent || '#fff3b0');
    root.style.setProperty('--theme-stroke', c.stroke || darkenHex(c.secondary || '#ff477e', 0.38));
    root.style.setProperty('--theme-bg-dark', c.bgDark || '#160c24');
    root.style.setProperty('--theme-bg-mid', c.bgMid || '#28133d');
    root.style.setProperty('--theme-font', FONT_PRESETS[t.typography] || FONT_PRESETS.playful);
  }

  global.SzopoThemes = {
    FONT_PRESETS,
    ARCHETYPES,
    MASCOT_CATALOG,
    darkenHex,
    createDefaultTheme,
    generateFullThemeFromPrompt,
    generateMatchingBorderFromBackground,
    generateMatchingBackgroundFromBorder,
    buildCornerSvg,
    buildMascotBgOverlaySvg,
    applyThemeCssVars
  };
})(window);
