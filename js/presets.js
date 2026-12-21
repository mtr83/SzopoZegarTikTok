/**
 * Default gift stickers, curated stream-safe radio catalog, Polish AI radio matcher,
 * and coin-to-time helpers for SzopoZegar 2.0.
 */
(function (global) {
  'use strict';

  function svgDataUrl(svgInner) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 180" width="180" height="180">${svgInner}</svg>`;
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  }

  const DEFAULT_STICKERS = {
    rose: svgDataUrl(`<g>
      <path d="M90 156 C90 120, 90 100, 90 86" stroke="#2f9e44" stroke-width="10" stroke-linecap="round" fill="none"/>
      <path d="M90 128 C64 126, 48 112, 54 102 C64 100, 82 108, 90 122 Z" fill="#40c057" stroke="#1b5e20" stroke-width="4" stroke-linejoin="round"/>
      <path d="M90 116 C116 112, 130 98, 124 88 C114 88, 98 96, 90 110 Z" fill="#51cf66" stroke="#1b5e20" stroke-width="4" stroke-linejoin="round"/>
      <circle cx="90" cy="68" r="34" fill="#ff4d6d" stroke="#800f2f" stroke-width="5"/>
      <path d="M64 66 C66 44, 114 44, 116 66 C112 88, 68 88, 64 66 Z" fill="#ff758f" stroke="#800f2f" stroke-width="4"/>
      <path d="M74 64 C78 52, 102 52, 104 66 C100 76, 80 76, 82 64 C86 58, 96 60, 94 67" fill="none" stroke="#800f2f" stroke-width="4.5" stroke-linecap="round"/>
      <path d="M134 26 L137 33 L144 36 L137 39 L134 46 L131 39 L124 36 L131 33 Z" fill="#fff3bf"/>
    </g>`),
    gg: svgDataUrl(`<g>
      <path d="M90 16 L106 54 L148 56 L115 83 L126 124 L90 100 L54 124 L65 83 L32 56 L74 54 Z" fill="#ffd43b" stroke="#9c4221" stroke-width="5" stroke-linejoin="round"/>
      <rect x="34" y="64" width="112" height="60" rx="22" fill="#7048e8" stroke="#ffffff" stroke-width="5"/>
      <text x="90" y="107" text-anchor="middle" font-family="Fredoka, Arial, sans-serif" font-weight="700" font-size="40" fill="#ffffff">GG!</text>
    </g>`),
    icecream: svgDataUrl(`<g>
      <polygon points="62,92 118,92 90,164" fill="#f4a261" stroke="#7f4f24" stroke-width="5" stroke-linejoin="round"/>
      <circle cx="72" cy="78" r="24" fill="#ff99c8" stroke="#7a1c4b" stroke-width="4.5"/>
      <circle cx="108" cy="78" r="24" fill="#a9def9" stroke="#1d4e89" stroke-width="4.5"/>
      <circle cx="90" cy="54" r="26" fill="#fff3b0" stroke="#9c6644" stroke-width="4.5"/>
      <circle cx="90" cy="28" r="9" fill="#e63946" stroke="#780000" stroke-width="3.5"/>
    </g>`),
    doughnut: svgDataUrl(`<g>
      <circle cx="90" cy="92" r="56" fill="#e9b872" stroke="#7f4f24" stroke-width="5"/>
      <path d="M37 86 C37 50, 143 50, 143 86 C140 100, 128 96, 122 104 C114 114, 102 102, 90 108 C76 114, 66 100, 56 104 C44 108, 38 98, 37 86 Z" fill="#ff70a6" stroke="#8f1d4e" stroke-width="4"/>
      <circle cx="90" cy="92" r="21" fill="none" stroke="#7f4f24" stroke-width="5"/>
      <rect x="64" y="58" width="11" height="4.5" rx="2.2" fill="#ffe066" transform="rotate(-25 69 60)"/>
      <rect x="106" y="60" width="11" height="4.5" rx="2.2" fill="#72efdd" transform="rotate(20 111 62)"/>
    </g>`),
    corgi: svgDataUrl(`<g>
      <path d="M46 78 L34 30 L74 56 Z" fill="#f4a261" stroke="#6c3d15" stroke-width="5" stroke-linejoin="round"/>
      <path d="M134 78 L146 30 L106 56 Z" fill="#f4a261" stroke="#6c3d15" stroke-width="5" stroke-linejoin="round"/>
      <ellipse cx="90" cy="98" rx="52" ry="44" fill="#f4a261" stroke="#6c3d15" stroke-width="5"/>
      <path d="M56 112 C56 88, 76 80, 90 74 C104 80, 124 88, 124 112 C124 132, 108 142, 90 142 C72 142, 56 132, 56 112 Z" fill="#ffffff"/>
      <circle cx="72" cy="94" r="7" fill="#2b2d42"/>
      <circle cx="108" cy="94" r="7" fill="#2b2d42"/>
      <ellipse cx="90" cy="108" rx="8" ry="6" fill="#2b2d42"/>
      <path d="M85 122 Q90 136 95 122 Z" fill="#ff758f"/>
    </g>`),
    galaxy: svgDataUrl(`<g>
      <ellipse cx="90" cy="92" rx="68" ry="26" fill="none" stroke="#72efdd" stroke-width="9" transform="rotate(-20 90 92)"/>
      <circle cx="90" cy="92" r="36" fill="#5e60ce" stroke="#240046" stroke-width="5"/>
      <path d="M62 84 Q90 66 118 84 Q96 102 62 94 Z" fill="#9d4edd" opacity="0.85"/>
      <path d="M28 112 Q90 124 152 72" fill="none" stroke="#ff9ebb" stroke-width="6" stroke-linecap="round"/>
      <path d="M40 42 L44 52 L54 56 L44 60 L40 70 L36 60 L26 56 L36 52 Z" fill="#ffe066"/>
      <path d="M142 114 L145 121 L152 124 L145 127 L142 134 L139 127 L132 124 L139 121 Z" fill="#fff3bf"/>
    </g>`),
    default: svgDataUrl(`<g>
      <rect x="40" y="72" width="100" height="74" rx="14" fill="#ff477e" stroke="#6b0f2a" stroke-width="5"/>
      <rect x="32" y="54" width="116" height="26" rx="10" fill="#ff7eb3" stroke="#6b0f2a" stroke-width="5"/>
      <rect x="81" y="54" width="18" height="92" fill="#ffe066" stroke="#6b0f2a" stroke-width="4"/>
      <path d="M90 54 C70 24, 44 38, 62 54 Z" fill="#ffe066" stroke="#6b0f2a" stroke-width="4" stroke-linejoin="round"/>
      <path d="M90 54 C110 24, 136 38, 118 54 Z" fill="#ffe066" stroke="#6b0f2a" stroke-width="4" stroke-linejoin="round"/>
    </g>`)
  };

  function createDefaultPresents() {
    return [
      { id: 'p_rose', name: 'Róża', aliases: 'rose, róża', coins: 1, tier: 1, image: DEFAULT_STICKERS.rose, originalImage: '', customText: 'Dziękujemy {user} za Różę! +{time}', motion: 'inherit', isDefault: false },
      { id: 'p_gg', name: 'GG', aliases: 'gg', coins: 1, tier: 1, image: DEFAULT_STICKERS.gg, originalImage: '', customText: 'GG {user}! +{time}', motion: 'inherit', isDefault: false },
      { id: 'p_icecream', name: 'Lód w rożku', aliases: 'ice cream cone, ice cream, lód w rożku', coins: 1, tier: 1, image: DEFAULT_STICKERS.icecream, originalImage: '', customText: 'Słodki prezent od {user}! +{time}', motion: 'inherit', isDefault: false },
      { id: 'p_doughnut', name: 'Pączek', aliases: 'doughnut, donut, pączek', coins: 30, tier: 2, image: DEFAULT_STICKERS.doughnut, originalImage: '', customText: 'Mniam! Dzięki {user}! +{time}', motion: 'inherit', isDefault: false },
      { id: 'p_corgi', name: 'Corgi', aliases: 'corgi', coins: 299, tier: 2, image: DEFAULT_STICKERS.corgi, originalImage: '', customText: 'Hau! Wielkie dzięki {user}! +{time}', motion: 'inherit', isDefault: false },
      { id: 'p_galaxy', name: 'Galaktyka', aliases: 'galaxy, galaktyka', coins: 1000, tier: 3, image: DEFAULT_STICKERS.galaxy, originalImage: '', customText: 'GALAKTYKA od {user}! +{time}', motion: 'zoom-bounce', isDefault: false },
      { id: 'p_default', name: 'Domyślny / Inny prezent', aliases: '*', coins: 1, tier: 1, image: DEFAULT_STICKERS.default, originalImage: '', customText: '', motion: 'inherit', isDefault: true }
    ];
  }

  const CURATED_STATIONS = [
    { id: 'rf_chillsynth', name: 'Nightride FM — ChillSynth', url: 'https://stream.nightride.fm/chillsynth.mp3', tags: ['chillsynth', 'synthwave', 'chill', 'ambient', 'nocny', 'instrumental', 'lofi', 'spokojny'], bitrate: 320, royaltyFree: true, licenseLabel: 'Indie / Stream-Friendly', descPl: 'Łagodny, relaksujący synthwave na spokojne wieczorne transmisje.' },
    { id: 'rf_nightride', name: 'Nightride FM — Synthwave & Retrowave', url: 'https://stream.nightride.fm/nightride.mp3', tags: ['synthwave', 'retrowave', 'gaming', 'cyberpunk', 'electronic', '80s', 'energia'], bitrate: 320, royaltyFree: true, licenseLabel: 'Indie / Stream-Friendly', descPl: 'Klimatyczny synthwave i retro elektronika lat 80. do gier i nocnych live.' },
    { id: 'rf_groovesalad', name: 'SomaFM — Groove Salad (Ambient / Chill)', url: 'https://ice2.somafm.com/groovesalad-128-mp3', tags: ['ambient', 'chillout', 'downtempo', 'electronic', 'relax', 'spokojny', 'nocny'], bitrate: 128, royaltyFree: true, licenseLabel: 'Indie / Bez reklam', descPl: 'Gładkie brzmienia ambient i downtempo bez reklam.' },
    { id: 'rf_christmas_lounge', name: 'SomaFM — Christmas Lounge (Świąteczna / Kolędy)', url: 'https://ice2.somafm.com/christmas-128-mp3', tags: ['koledy', 'koleda', 'swieta', 'swiateczna', 'swiateczne', 'boze', 'narodzenie', 'wigilia', 'christmas', 'xmas', 'holiday', 'carols', 'choinka', 'mikolaj', 'zimowa', 'zima', 'lounge', 'spokojny'], bitrate: 128, royaltyFree: true, licenseLabel: '🎄 Świąteczne / Bez reklam', descPl: 'Klimatyczna muzyka świąteczna, aranżacje kolęd i zimowy chill bez reklam.' },
    { id: 'rf_xmas_frisko', name: 'SomaFM — Xmas in Frisko (Świąteczne Indie)', url: 'https://ice2.somafm.com/xmasinfrisko-128-mp3', tags: ['koledy', 'swieta', 'swiateczna', 'swiateczne', 'boze', 'narodzenie', 'wigilia', 'christmas', 'xmas', 'holiday', 'carols', 'choinka', 'mikolaj', 'indie', 'energia'], bitrate: 128, royaltyFree: true, licenseLabel: '🎄 Świąteczne Indie / Bez reklam', descPl: 'Radosne, lekkie brzmienia świąteczne i kolędy w klimacie indie.' },
    { id: 'rf_jolly_soul', name: 'SomaFM — Jolly Ol\' Soul (Świąteczny Soul & Kolędy)', url: 'https://ice2.somafm.com/jollysoul-128-mp3', tags: ['koledy', 'swieta', 'swiateczna', 'swiateczne', 'boze', 'narodzenie', 'wigilia', 'christmas', 'xmas', 'holiday', 'carols', 'soul', 'klasyka'], bitrate: 128, royaltyFree: true, licenseLabel: '🎄 Świąteczne / Bez reklam', descPl: 'Ciepłe, klasyczne piosenki świąteczne i kolędy w stylu soul.' },
    { id: 'rf_secretagent', name: 'SomaFM — Secret Agent (Lounge / Jazz)', url: 'https://ice1.somafm.com/secretagent-128-mp3', tags: ['lounge', 'jazz', 'retro', 'cafe', 'kawiarnia', 'chill'], bitrate: 128, royaltyFree: true, licenseLabel: 'Indie / Bez reklam', descPl: 'Stylowy klimat lounge i kawiarnianego jazzu w tle.' },
    { id: 'rf_defcon', name: 'SomaFM — DEF CON Radio (Elektronika)', url: 'https://ice1.somafm.com/defcon-128-mp3', tags: ['electronic', 'techno', 'gaming', 'cyberpunk', 'energia', 'house', 'edm'], bitrate: 128, royaltyFree: true, licenseLabel: 'Indie / Bez reklam', descPl: 'Energiczna, nowoczesna elektronika na dynamiczne transmisje.' },
    { id: 'rf_classical_swiss', name: 'Radio Swiss Classic (Klasyka / Pianino)', url: 'https://stream.srg-ssr.ch/m/rsc_de/mp3_128', tags: ['classical', 'klasyka', 'piano', 'pianino', 'instrumental', 'spokojny', 'koledy', 'swiateczna'], bitrate: 128, royaltyFree: true, licenseLabel: 'Klasyka / Bez reklam', descPl: 'Spokojna muzyka klasyczna i fortepian bez reklam.' },
    { id: 'rf_chillsky', name: 'Chillsky — Lo-Fi & Chillhop Beats', url: 'https://lfhh.radioca.st/stream', tags: ['lofi', 'chillhop', 'chill', 'beats', 'instrumental', 'spokojny'], bitrate: 128, royaltyFree: true, licenseLabel: 'Stream-Safe / Lo-Fi Beats', descPl: 'Spokojne instrumentalne bity lo-fi bez wokalu — idealne tło do rozmów.' },
    { id: 'rf_swiss_jazz', name: 'Radio Swiss Jazz (Jazz / Swing)', url: 'https://stream.srg-ssr.ch/m/rsj/mp3_128', tags: ['jazz', 'cafe', 'kawiarnia', 'swing', 'blues', 'relax'], bitrate: 128, royaltyFree: false, licenseLabel: 'Radio standardowe', descPl: 'Ciepły jazz i swing w kawiarnianym klimacie.' }
  ];

  function normalizePolish(str) {
    return String(str || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ł/g, 'l');
  }

  function formatTime(secs) {
    const total = Math.max(0, Math.floor(secs));
    const hrs = Math.floor(total / 3600);
    const mins = Math.floor((total % 3600) / 60);
    const rem = total % 60;
    const pad = (n) => (n < 10 ? '0' : '') + n;
    return hrs > 0 ? `${hrs}:${pad(mins)}:${pad(rem)}` : `${mins}:${pad(rem)}`;
  }

  function formatDurationShort(secs) {
    const s = Math.max(0, Math.round(secs));
    if (s === 0) return '0s';
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const r = s % 60;
    const parts = [];
    if (h > 0) parts.push(h + 'h');
    if (m > 0) parts.push(m + 'm');
    if (r > 0) parts.push(r + 's');
    return parts.join(' ');
  }

  function computeTierForCoins(coins, explicitTier) {
    if (explicitTier && explicitTier >= 1 && explicitTier <= 3) return explicitTier;
    if (coins >= 300) return 3;
    if (coins >= 25) return 2;
    return 1;
  }

  function findMatchingPresent(presents, giftName) {
    const list = Array.isArray(presents) ? presents : [];
    const norm = String(giftName || '').toLowerCase().trim();
    let fallback = null;
    for (const p of list) {
      if (p.isDefault || p.aliases === '*') { fallback = p; continue; }
      const names = [p.name, ...(p.aliases || '').split(',')].map((s) => s.toLowerCase().trim()).filter(Boolean);
      if (names.includes(norm)) return p;
    }
    return fallback || list[list.length - 1] || null;
  }

  global.SzopoPresets = {
    DEFAULT_STICKERS,
    createDefaultPresents,
    CURATED_STATIONS,
    normalizePolish,
    formatTime,
    formatDurationShort,
    computeTierForCoins,
    findMatchingPresent
  };
})(window);
