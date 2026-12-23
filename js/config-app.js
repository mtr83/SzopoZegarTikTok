/**
 * Control Panel & Live 3-Layer Preview Hub Controller (config.html).
 * All configuration lives exclusively here; broadcasts state to all 3 live layers.
 */
(function () {
  'use strict';

  const bus = window.SzopoState.createBus('config');
  const { escapeHtml } = window.SzopoSanitize;
  const { CURATED_STATIONS, normalizePolish, computeTierForCoins, findMatchingPresent } = window.SzopoPresets;

  let ws = null;
  let wsTimer = null;
  let variationStep = 0;
  let latestBgSeed = null;

  // ==================== LAYER URLS & PREVIEW SWITCHER ====================
  function populateLayerUrls() {
    const base = window.location.protocol !== 'file:'
      ? window.location.origin + '/'
      : window.location.href.replace(/[^/]*$/, '');
    document.getElementById('url-layer-border').value = base + 'layer-border-alerts.html';
    document.getElementById('url-layer-szopo').value = base + 'layer-szopozegar.html';
    document.getElementById('url-layer-bg').value = base + 'layer-background.html';
  }

  document.querySelectorAll('.copy-url-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const inp = document.getElementById(btn.dataset.target);
      try { await navigator.clipboard.writeText(inp.value); }
      catch (_) { inp.select(); document.execCommand('copy'); }
      const old = btn.textContent;
      btn.textContent = '✓ OK!';
      setTimeout(() => { btn.textContent = old; }, 1400);
    });
  });

  document.querySelectorAll('[data-preview]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-preview]').forEach((b) => b.classList.remove('btn-primary'));
      btn.classList.add('btn-primary');
      const mode = btn.dataset.preview;
      document.getElementById('prev-border').classList.toggle('hidden-layer', mode !== 'all' && mode !== 'border');
      document.getElementById('prev-szopo').classList.toggle('hidden-layer', mode !== 'all' && mode !== 'szopo');
      document.getElementById('prev-bg').classList.toggle('hidden-layer', mode !== 'all' && mode !== 'bg');
    });
  });

  // Tabs
  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
      document.querySelectorAll('.tab-pane').forEach((p) => p.classList.remove('active'));
      btn.classList.add('active');
      document.getElementById(btn.dataset.tab).classList.add('active');
    });
  });

  // ==================== TIMER & COINS CONTROLS ====================
  function materializeTimer(st) {
    const eff = bus.computeEffectiveSeconds(st.timer);
    st.timer.currentSeconds = eff;
    st.timer.updatedAtMs = Date.now();
  }

  document.getElementById('btn-timer-toggle').addEventListener('click', () => {
    bus.updateState((st) => {
      materializeTimer(st);
      st.timer.running = !st.timer.running;
    }, { immediate: true });
  });

  document.getElementById('btn-timer-reset').addEventListener('click', () => {
    bus.updateState((st) => {
      st.timer.maxSeconds = st.timer.initialSeconds;
      st.timer.currentSeconds = st.timer.initialSeconds;
      st.timer.updatedAtMs = Date.now();
    }, { immediate: true });
  });

  document.querySelectorAll('[data-delta]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const delta = parseInt(btn.dataset.delta, 10) || 0;
      bus.updateState((st) => {
        materializeTimer(st);
        st.timer.currentSeconds = Math.max(0, st.timer.currentSeconds + delta);
        if (st.timer.currentSeconds > st.timer.maxSeconds) st.timer.maxSeconds = st.timer.currentSeconds;
      }, { immediate: true });
    });
  });

  document.getElementById('btn-apply-init').addEventListener('click', () => {
    const mins = Math.max(1, parseInt(document.getElementById('inp-init-min').value, 10) || 10);
    const secs = mins * 60;
    bus.updateState((st) => {
      st.timer.initialSeconds = secs;
      st.timer.maxSeconds = secs;
      st.timer.currentSeconds = secs;
      st.timer.updatedAtMs = Date.now();
    }, { immediate: true });
  });

  document.getElementById('inp-status-label').addEventListener('input', (e) => {
    bus.updateState((st) => { st.timer.statusLabel = e.target.value; });
  });
  document.getElementById('inp-end-text').addEventListener('input', (e) => {
    bus.updateState((st) => { st.timer.endText = e.target.value; });
  });
  document.getElementById('inp-subtitle').addEventListener('input', (e) => {
    bus.updateState((st) => { st.timer.subtitle = e.target.value; });
  });

  document.getElementById('inp-sec-step').addEventListener('input', (e) => {
    bus.updateState((st) => { st.coins.secondsPerStep = Math.max(1, parseInt(e.target.value, 10) || 1); });
  });
  document.getElementById('inp-coin-step').addEventListener('input', (e) => {
    bus.updateState((st) => { st.coins.coinsPerStep = Math.max(1, parseInt(e.target.value, 10) || 1); });
  });
  document.getElementById('sel-coin-mode').addEventListener('change', (e) => {
    bus.updateState((st) => { st.coins.mode = e.target.value; });
  });

  // ==================== GIFT PROCESSING & MANUAL TIER 1/2/3/COMBO TESTS ====================
  function processGift(giftName, sender, coins, count, explicitTier) {
    const st = bus.getState();
    const present = findMatchingPresent(st.alerts.presents, giftName);
    const unitCoins = Math.max(1, Number(coins) || (present ? present.coins : 1));
    const qty = Math.max(1, Number(count) || 1);
    const totalCoins = unitCoins * qty;

    let added = 0;
    bus.updateState((s) => {
      materializeTimer(s);
      const secPer = Math.max(1, Number(s.coins.secondsPerStep) || 15);
      const coinPer = Math.max(1, Number(s.coins.coinsPerStep) || 1);
      if (s.coins.mode === 'bank') {
        const combined = (Number(s.coins.bankedCoins) || 0) + totalCoins;
        added = Math.floor(combined / coinPer) * secPer;
        s.coins.bankedCoins = combined % coinPer;
      } else {
        added = Math.max(1, Math.round((totalCoins / coinPer) * secPer));
      }
      if (added > 0) {
        s.timer.currentSeconds += added;
        if (s.timer.allowExceedMax && s.timer.currentSeconds > s.timer.maxSeconds) {
          s.timer.maxSeconds = s.timer.currentSeconds;
        }
      }
    }, { immediate: true });

    bus.sendGiftEvent({
      giftName,
      sender,
      coins: totalCoins,
      count: qty,
      addedSeconds: added,
      tier: computeTierForCoins(totalCoins, explicitTier || (present && present.tier)),
      image: present ? present.image : ''
    });
  }

  document.getElementById('btn-test-t1').addEventListener('click', () => processGift('Róża', 'Widz1', 1, 1, 1));
  document.getElementById('btn-test-t2').addEventListener('click', () => processGift('Pączek', 'SuperFan', 30, 1, 2));
  document.getElementById('btn-test-t3').addEventListener('click', () => processGift('Galaktyka', 'VIP_Boss', 1000, 1, 3));
  document.getElementById('btn-test-combo').addEventListener('click', () => {
    // Fires 2 rapid bursts to demonstrate live combo aggregation (Róża × 10)
    processGift('Róża', 'ComboFan', 1, 5, 1);
    setTimeout(() => processGift('Róża', 'ComboFan', 1, 5, 1), 350);
  });
  document.getElementById('btn-clear-queue').addEventListener('click', () => {
    bus.sendStatusReport('clear_queue', {});
  });

  document.getElementById('inp-alert-tpl').addEventListener('input', (e) => {
    bus.updateState((st) => { st.alerts.template = e.target.value; });
  });
  document.getElementById('inp-alert-dur').addEventListener('input', (e) => {
    const v = parseFloat(e.target.value) || 3.5;
    document.getElementById('lbl-alert-dur').textContent = v.toFixed(1) + 's';
    bus.updateState((st) => { st.alerts.durationSec = v; });
  });
  document.getElementById('inp-alert-size').addEventListener('input', (e) => {
    const v = parseInt(e.target.value, 10) || 175;
    document.getElementById('lbl-alert-size').textContent = v + 'px';
    bus.updateState((st) => { st.alerts.sizePx = v; });
  });

  function renderPresentsCompact(state) {
    const el = document.getElementById('presents-compact-list');
    el.innerHTML = '';
    (state.alerts.presents || []).forEach((p) => {
      const row = document.createElement('div');
      row.className = 'present-mini';
      row.innerHTML = `
        <img src="${escapeHtml(p.image)}" alt="${escapeHtml(p.name)}">
        <div style="flex:1;min-width:0;">
          <div style="font-size:12.5px;font-weight:700;">${escapeHtml(p.name)}</div>
          <div style="font-size:11px;color:#9ca3af;">${p.coins} mon. · Poziom ${p.tier || 1}</div>
        </div>
        <button type="button" class="btn btn-sm btn-success">Testuj</button>
      `;
      row.querySelector('button').addEventListener('click', () => {
        processGift(p.isDefault ? 'Prezent' : p.name, 'Tester', p.coins || 1, 1, p.tier || 1);
      });
      el.appendChild(row);
    });
  }

  // ==================== RADIO CONTROLS & AUDIO STATUS FROM layer-szopozegar.html ====================
  function updateAudioStatusBadge(status, stationName) {
    const map = {
      playing: { cls: 'ok', text: '▶ Gra na żywo' },
      blocked: { cls: 'warn', text: '🔒 Zablokowane (autoplay)' },
      paused:  { cls: '', text: '⏸ Wstrzymane' },
      loading: { cls: 'warn', text: '⏳ Łączenie...' },
      error:   { cls: 'err', text: '⚠ Błąd strumienia' },
      stopped: { cls: '', text: '⏹ Wyłączone' }
    };
    const info = map[status] || map.stopped;
    const topBadge = document.getElementById('badge-audio');
    const detBadge = document.getElementById('badge-audio-detail');
    topBadge.className = 'badge ' + info.cls;
    topBadge.textContent = 'Radio: ' + info.text;
    detBadge.className = 'badge ' + info.cls;
    detBadge.textContent = info.text;
    document.getElementById('radio-blocked-hint').style.display = status === 'blocked' ? 'block' : 'none';
    if (stationName) document.getElementById('lbl-radio-station').textContent = stationName;
  }

  document.getElementById('btn-radio-toggle').addEventListener('click', () => {
    bus.updateState((st) => {
      if (!st.radio.currentStation) st.radio.currentStation = CURATED_STATIONS[0];
      st.radio.playing = !st.radio.playing;
      st.radio.rev = Date.now();
    }, { immediate: true });
  });

  document.getElementById('btn-radio-mute').addEventListener('click', () => {
    bus.updateState((st) => {
      st.radio.muted = !st.radio.muted;
      st.radio.rev = Date.now();
    }, { immediate: true });
  });

  document.getElementById('inp-radio-vol').addEventListener('input', (e) => {
    const v = parseInt(e.target.value, 10) || 0;
    document.getElementById('lbl-radio-vol').textContent = v + '%';
    bus.updateState((st) => {
      st.radio.volume = v;
      if (v > 0) st.radio.muted = false;
    });
  });

  document.getElementById('chk-radio-rf').addEventListener('change', (e) => {
    bus.updateState((st) => { st.radio.royaltyFreeOnly = e.target.checked; });
  });

  function isFestiveQuery(norm) {
    return /koled|swiat|swiet|boze|narodz|wigil|choink|mikolaj|christmas|xmas|carol|holiday|gwiazdk|renifer/.test(norm);
  }

  function renderRadioStationsList(stations) {
    const listEl = document.getElementById('radio-stations-list');
    listEl.innerHTML = '';
    if (!stations.length) {
      listEl.innerHTML = '<div class="hint">Nie znaleziono pasujących stacji. Spróbuj innego słowa (np. kolędy, lofi, jazz, rock).</div>';
      return;
    }
    stations.forEach((s) => {
      const row = document.createElement('div');
      row.className = 'present-mini';
      row.innerHTML = `
        <div style="flex:1;min-width:0;">
          <div style="font-size:12px;font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(s.name)}</div>
          <div style="font-size:10.5px;color:${s.royaltyFree ? '#86efac' : '#fde047'};">${escapeHtml(s.licenseLabel || 'Radio internetowe')}${s.bitrate ? ' · ' + s.bitrate + ' kbps' : ''}</div>
        </div>
        <button type="button" class="btn btn-sm btn-primary" title="Odtwórz stację">&#9654;</button>
      `;
      row.querySelector('button').addEventListener('click', () => {
        bus.updateState((st) => {
          st.radio.currentStation = s;
          st.radio.playing = true;
          st.radio.rev = Date.now();
        }, { immediate: true });
      });
      listEl.appendChild(row);
    });
  }

  let radioShuffleRound = 0;

  function detectRadioGenres(norm) {
    const map = [
      ['pop', /pop|hity|hit|przeboj|top40|mainstream|party|radio/],
      ['rock', /rock|metal|gitar|punk|alternat/],
      ['jazz', /jazz|swing|kawiarn|blues|lounge/],
      ['lofi', /lofi|lo-fi|chillhop|beats|study/],
      ['dance', /dance|club|klub|house|edm|disco|techno|elektr|energia/],
      ['classical', /klasyk|klasyczn|classic|pian|symfon|tradycyjn/],
      ['chill', /chill|ambient|relax|spokoj|nocn|downtempo/],
      ['synthwave', /synth|retro|cyber|80s|vapor/],
      ['indie', /indie|acoustic|folk/]
    ];
    const found = [];
    for (const [g, re] of map) {
      if (re.test(norm)) found.push(g);
    }
    return found;
  }

  async function fetchRadioBrowserLive(prompt, norm, offset) {
    const festive = isFestiveQuery(norm);
    const wantsCarolsOnly = /koled/.test(norm) && !/pop|rock|dance|hity|jazz|lofi|party/.test(norm);
    const genres = detectRadioGenres(norm);
    const endpoints = [];
    const off = Math.max(0, (Number(offset) || 0) * 6);

    if (festive) {
      if (genres.length > 0) {
        // Multi-genre festive query (e.g. "święta pop" -> tagList=christmas,pop!)
        const g = genres[0];
        endpoints.push(`https://de1.api.radio-browser.info/json/stations/search?tagList=christmas,${encodeURIComponent(g)}&hidebroken=true&order=clicktrend&reverse=true&offset=${off}&limit=14`);
        endpoints.push(`https://de1.api.radio-browser.info/json/stations/search?name=christmas%20${encodeURIComponent(g)}&hidebroken=true&order=votes&reverse=true&offset=${off}&limit=10`);
        endpoints.push(`https://de1.api.radio-browser.info/json/stations/search?tag=christmas&hidebroken=true&order=clickcount&reverse=true&offset=${off}&limit=18`);
      } else if (wantsCarolsOnly) {
        endpoints.push(`https://de1.api.radio-browser.info/json/stations/search?name=kol%C4%99dy&hidebroken=true&order=votes&reverse=true&offset=${off}&limit=10`);
        endpoints.push(`https://de1.api.radio-browser.info/json/stations/search?tag=christmas&countrycode=PL&hidebroken=true&order=votes&reverse=true&offset=${off}&limit=10`);
      } else {
        endpoints.push(`https://de1.api.radio-browser.info/json/stations/search?tag=christmas&hidebroken=true&order=clicktrend&reverse=true&offset=${off}&limit=18`);
        endpoints.push(`https://de1.api.radio-browser.info/json/stations/search?tag=christmas&countrycode=PL&hidebroken=true&order=votes&reverse=true&offset=${off}&limit=8`);
      }
    } else if (norm) {
      if (genres.length >= 2) {
        endpoints.push(`https://de1.api.radio-browser.info/json/stations/search?tagList=${encodeURIComponent(genres[0])},${encodeURIComponent(genres[1])}&hidebroken=true&order=clicktrend&reverse=true&offset=${off}&limit=12`);
      }
      if (genres.length >= 1) {
        endpoints.push(`https://de1.api.radio-browser.info/json/stations/search?tag=${encodeURIComponent(genres[0])}&hidebroken=true&order=clicktrend&reverse=true&offset=${off}&limit=14`);
      }
      endpoints.push(`https://de1.api.radio-browser.info/json/stations/search?name=${encodeURIComponent(prompt)}&hidebroken=true&order=votes&reverse=true&offset=${off}&limit=10`);
    }

    const out = [];
    const seen = new Set();
    for (const url of endpoints) {
      try {
        const ctrl = new AbortController();
        const tid = setTimeout(() => ctrl.abort(), 3800);
        const resp = await fetch(url, { signal: ctrl.signal });
        clearTimeout(tid);
        if (!resp.ok) continue;
        const arr = await resp.json();
        if (!Array.isArray(arr)) continue;
        for (const item of arr) {
          const streamUrl = String(item.url_resolved || item.url || '').trim();
          if (!streamUrl.startsWith('https://') || seen.has(streamUrl)) continue;
          if (item.lastcheckok !== 1) continue;
          if (/somafm\.com\/(christmas|xmas|jolly)/i.test(streamUrl)) continue;
          const codec = String(item.codec || '').toUpperCase();
          if (codec && !/MP3|AAC|OGG/.test(codec)) continue;
          seen.add(streamUrl);
          const tagsStr = String(item.tags || '');
          const hay = normalizePolish((item.name || '') + ' ' + tagsStr);
          let score = 20;
          genres.forEach((g) => { if (hay.includes(g) || (g === 'pop' && /hit|top|pop|party|radio/.test(hay))) score += 35; });
          if (festive && /christmas|xmas|swiat|koled|holiday/.test(hay)) score += 25;
          // If user asked for festive + pop/dance/rock, demote classical carols so pop streams rank first!
          if (festive && genres.length > 0 && !genres.includes('classical') && /koled|carol|classic|church|choir/.test(hay)) {
            score -= 25;
          }
          if (wantsCarolsOnly && /koled|kolęd|carol|polsk/.test(hay)) score += 35;
          // Small random jitter so repeated clicks / "Inne" return varied stations
          score += Math.random() * 8;
          const isPl = String(item.countrycode || '').toUpperCase() === 'PL';
          out.push({
            id: 'rb_' + (item.stationuuid || Math.random().toString(36).slice(2, 8)),
            name: String(item.name || 'Stacja radiowa').trim(),
            url: streamUrl,
            tags: tagsStr.split(',').map((t) => t.trim()).filter(Boolean),
            bitrate: Number(item.bitrate) || 128,
            royaltyFree: false,
            licenseLabel: isPl ? '🇵🇱 Radio Browser (Polska)' : `🌐 Radio Browser (${genres[0] || (festive ? 'Świąteczne' : 'Live')})`,
            descPl: tagsStr || 'Stacja internetowa na żywo',
            sc: score
          });
        }
      } catch (_) {}
    }
    return out.sort((a, b) => (b.sc || 0) - (a.sc || 0));
  }

  async function runRadioAiSearch(rawPrompt, autoPlay, isShuffle) {
    const prompt = String(rawPrompt || '').trim();
    const norm = normalizePolish(prompt);
    const rfOnly = bus.getState().radio.royaltyFreeOnly !== false;
    const statusEl = document.getElementById('lbl-radio-search-status');
    const festive = isFestiveQuery(norm);
    const genres = detectRadioGenres(norm);

    if (isShuffle) radioShuffleRound = (radioShuffleRound + 1) % 5;
    else radioShuffleRound = 0;

    const words = norm.split(/\s+/).filter((w) => w.length >= 3);
    const stems = words.map((w) => w.slice(0, Math.min(w.length, 5)));

    const curatedScored = CURATED_STATIONS
      .filter((s) => !rfOnly || s.royaltyFree)
      .map((s) => {
        let sc = 0;
        const hay = normalizePolish(s.name + ' ' + s.tags.join(' ') + ' ' + s.descPl);
        words.forEach((w, idx) => {
          if (hay.includes(w)) sc += 30;
          else if (stems[idx].length >= 4 && hay.includes(stems[idx])) sc += 20;
        });
        return Object.assign({}, s, { sc: sc > 0 ? sc + Math.random() * 5 : 0 });
      })
      .filter((s) => !prompt || s.sc > 0)
      .sort((a, b) => b.sc - a.sc);

    if (statusEl) {
      statusEl.textContent = prompt
        ? `Szukam działających stacji dla „${prompt}”${genres.length ? ' (gatunek: ' + genres.join(', ') + ')' : ''}…`
        : 'Polecane stacje stream-safe:';
    }

    let merged = curatedScored.slice(0, 6);
    if (prompt) {
      const liveStations = await fetchRadioBrowserLive(prompt, norm, radioShuffleRound);
      const seenUrls = new Set();
      const combined = [];
      const addUnique = (arr) => {
        for (const s of arr) {
          if (!s || !s.url || seenUrls.has(s.url)) continue;
          seenUrls.add(s.url);
          combined.push(s);
        }
      };
      // Prioritize live Radio Browser matches for festive & specific genre queries!
      if (festive || genres.includes('pop') || genres.includes('rock') || liveStations.length > 0) {
        addUnique(liveStations.slice(0, 6));
        addUnique(curatedScored.slice(0, 3));
      } else {
        addUnique(curatedScored.slice(0, 4));
        addUnique(liveStations.slice(0, 4));
      }
      merged = combined.length ? combined.slice(0, 8) : CURATED_STATIONS.slice(0, 6);
      renderRadioStationsList(merged);
      if (statusEl) {
        statusEl.textContent = `Znaleziono ${merged.length} działających stacji${radioShuffleRound > 0 ? ' (zestaw #' + (radioShuffleRound + 1) + ')' : ''}. Kliknij ▶ aby włączyć lub 🔄 Inne.`;
      }
    } else {
      renderRadioStationsList(merged.length ? merged : CURATED_STATIONS.slice(0, 6));
    }

    if (autoPlay && merged[0]) {
      bus.updateState((st) => {
        st.radio.lastPrompt = prompt;
        st.radio.currentStation = merged[0];
        st.radio.playing = true;
        st.radio.rev = Date.now();
      }, { immediate: true });
    }
  }

  document.getElementById('btn-radio-ai').addEventListener('click', () => {
    runRadioAiSearch(document.getElementById('inp-radio-prompt').value, true, false);
  });
  document.getElementById('btn-radio-shuffle').addEventListener('click', () => {
    const q = document.getElementById('inp-radio-prompt').value.trim() || 'pop chill';
    runRadioAiSearch(q, false, true);
  });
  document.getElementById('inp-radio-prompt').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      runRadioAiSearch(e.target.value, true, false);
    }
  });
  document.querySelectorAll('.radio-mood-chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      const q = chip.dataset.radioQ || '';
      document.getElementById('inp-radio-prompt').value = q;
      runRadioAiSearch(q, true, false);
    });
  });

  // Populate default curated stations list in the dedicated Radio tab on startup
  renderRadioStationsList(CURATED_STATIONS.slice(0, 6));

  // ==================== PAIRED AI THEME GENERATOR + CROSS-SYNC + BACKGROUND SETTINGS ====================
  function showThemeSummary(label, theme) {
    const box = document.getElementById('theme-summary');
    const c = theme.colors || {};
    box.style.display = 'block';
    box.innerHTML = `
      <strong>${escapeHtml(label)}:</strong> ${escapeHtml(theme.name || 'Własny')}<br>
      <span class="swatch" style="background:${c.primary}"></span>
      <span class="swatch" style="background:${c.secondary}"></span>
      <span class="swatch" style="background:${c.accent}"></span>
      <span class="swatch" style="background:${c.bgDark}"></span>
      Ramka: <strong>${escapeHtml(theme.border.style)}</strong> · Tło: <strong>${escapeHtml(theme.background.pattern)} (${theme.background.mode})</strong>
    `;
  }

  function runFullThemeGen(prompt, isVar) {
    if (isVar) variationStep++; else variationStep = 0;
    const curMode = bus.getState().theme.background.mode || 'static';
    const nextTheme = window.SzopoThemes.generateFullThemeFromPrompt(prompt, curMode, variationStep);
    bus.updateState((st) => {
      // Preserve custom border badge text, custom rects & streamer name position
      nextTheme.border.badgeText = st.theme.border.badgeText || '';
      nextTheme.border.rect = Object.assign({ x: 0, y: 0, w: 1080, h: 1920 }, st.theme.border.rect || {});
      nextTheme.background.namePos = st.theme.background.namePos || 'bottom';
      nextTheme.background.namePosXY = Object.assign({ enabled: false, xPct: 50, yPct: 92 }, st.theme.background.namePosXY || {});
      nextTheme.background.rect = Object.assign({ x: 0, y: 0, w: 1080, h: 1920 }, st.theme.background.rect || {});
      st.theme = nextTheme;
    }, { immediate: true });
    showThemeSummary('Wygenerowano pełny motyw AI', nextTheme);
  }

  document.getElementById('btn-gen-theme').addEventListener('click', () => {
    runFullThemeGen(document.getElementById('inp-theme-prompt').value, false);
  });
  document.getElementById('btn-gen-var').addEventListener('click', () => {
    runFullThemeGen(document.getElementById('inp-theme-prompt').value, true);
  });
  document.querySelectorAll('.theme-chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      document.getElementById('inp-theme-prompt').value = chip.dataset.prompt;
      runFullThemeGen(chip.dataset.prompt, false);
    });
  });

  // Cross-sync #1: Generate Matching Border from current background theme seed
  document.getElementById('btn-match-border').addEventListener('click', () => {
    let updated = null;
    bus.updateState((st) => {
      const seed = latestBgSeed || st.bgExportedSeed || st.theme;
      st.theme = window.SzopoThemes.generateMatchingBorderFromBackground(st.theme, seed);
      updated = st.theme;
    }, { immediate: true });
    if (updated) showThemeSummary('Dopasowano obwódkę do tła', updated);
  });

  // Cross-sync #2: Generate Matching Background from current border theme
  document.getElementById('btn-match-bg').addEventListener('click', () => {
    let updated = null;
    bus.updateState((st) => {
      st.theme = window.SzopoThemes.generateMatchingBackgroundFromBorder(st.theme);
      updated = st.theme;
    }, { immediate: true });
    if (updated) showThemeSummary('Dopasowano tło do obwódki', updated);
  });

  // Colors & Typography
  ['inp-c1', 'inp-c2', 'inp-c3', 'inp-bg-dark'].forEach((id) => {
    document.getElementById(id).addEventListener('input', () => {
      bus.updateState((st) => {
        st.theme.colors.primary = document.getElementById('inp-c1').value;
        st.theme.colors.secondary = document.getElementById('inp-c2').value;
        st.theme.colors.accent = document.getElementById('inp-c3').value;
        st.theme.colors.bgDark = document.getElementById('inp-bg-dark').value;
        st.theme.colors.stroke = window.SzopoThemes.darkenHex(st.theme.colors.secondary, 0.36);
      });
    });
  });
  document.getElementById('sel-typo').addEventListener('change', (e) => {
    bus.updateState((st) => { st.theme.typography = e.target.value; });
  });

  // Background Static / Dynamic Mode + Streamer Name
  document.getElementById('btn-bg-static').addEventListener('click', () => {
    bus.updateState((st) => { st.theme.background.mode = 'static'; }, { immediate: true });
  });
  document.getElementById('btn-bg-dynamic').addEventListener('click', () => {
    bus.updateState((st) => { st.theme.background.mode = 'dynamic'; }, { immediate: true });
  });
  document.getElementById('sel-bg-pattern').addEventListener('change', (e) => {
    bus.updateState((st) => { st.theme.background.pattern = e.target.value; });
  });
  document.getElementById('sel-name-style').addEventListener('change', (e) => {
    bus.updateState((st) => { st.theme.background.nameStyle = e.target.value; });
  });
  document.getElementById('inp-streamer-name').addEventListener('input', (e) => {
    bus.updateState((st) => { st.streamerName = e.target.value; });
  });
  document.getElementById('sel-name-pos').addEventListener('change', (e) => {
    const val = e.target.value;
    bus.updateState((st) => {
      if (val === 'custom') {
        if (!st.theme.background.namePosXY) st.theme.background.namePosXY = { enabled: true, xPct: 50, yPct: 92 };
        st.theme.background.namePosXY.enabled = true;
      } else {
        st.theme.background.namePos = val;
        st.theme.background.namePosXY = { enabled: false, xPct: 50, yPct: val === 'top' ? 6 : 92 };
      }
    }, { immediate: true });
  });

  // Border settings
  document.getElementById('btn-border-static').addEventListener('click', () => {
    bus.updateState((st) => { st.theme.border.animated = false; }, { immediate: true });
  });
  document.getElementById('btn-border-dynamic').addEventListener('click', () => {
    bus.updateState((st) => { st.theme.border.animated = true; }, { immediate: true });
  });
  document.getElementById('chk-border-on').addEventListener('change', (e) => {
    bus.updateState((st) => { st.theme.border.enabled = e.target.checked; }, { immediate: true });
  });
  document.getElementById('chk-border-ring').addEventListener('change', (e) => {
    bus.updateState((st) => { st.theme.border.ringVisible = e.target.checked; }, { immediate: true });
  });
  document.getElementById('chk-border-particles').addEventListener('change', (e) => {
    bus.updateState((st) => { st.theme.border.particles = e.target.checked; }, { immediate: true });
  });
  document.getElementById('inp-border-thickness').addEventListener('input', (e) => {
    const val = Math.max(0, Math.min(24, parseInt(e.target.value, 10) || 0));
    document.getElementById('lbl-border-thickness').textContent = val + 'px';
    bus.updateState((st) => { st.theme.border.thickness = val; }, { immediate: true });
  });
  document.getElementById('sel-border-style').addEventListener('change', (e) => {
    bus.updateState((st) => { st.theme.border.style = e.target.value; });
  });
  document.getElementById('sel-border-motif').addEventListener('change', (e) => {
    bus.updateState((st) => { st.theme.border.motif = e.target.value; });
  });
  document.getElementById('inp-border-badge').addEventListener('input', (e) => {
    bus.updateState((st) => { st.theme.border.badgeText = e.target.value; });
  });

  // ==================== TIKFINITY WEBSOCKET & BACKUP ====================
  function connectTikFinity() {
    clearTimeout(wsTimer);
    if (ws) { try { ws.onclose = null; ws.close(); } catch (_) {} ws = null; }
    const url = (bus.getState().tikfinity.wsUrl || '').trim();
    const badge = document.getElementById('badge-ws');
    if (!url) { badge.className = 'badge'; badge.textContent = 'TikFinity: Wyłączono'; return; }
    badge.className = 'badge warn';
    badge.textContent = 'TikFinity: Łączenie...';
    try {
      ws = new WebSocket(url);
      ws.onopen = () => { badge.className = 'badge ok'; badge.textContent = 'TikFinity: Połączono'; };
      ws.onmessage = (e) => {
        try {
          const pkt = JSON.parse(e.data);
          if (pkt.event === 'gift' && pkt.data) {
            const d = pkt.data;
            const waitEnd = bus.getState().tikfinity.waitRepeatEnd !== false;
            if (!waitEnd || d.giftType !== 1 || d.repeatEnd) {
              processGift(d.giftName || 'Prezent', d.nickname || 'Widz', Number(d.diamondCount || d.coins || 0), Number(d.repeatCount || 1));
            }
          }
        } catch (_) {}
      };
      ws.onerror = () => { badge.className = 'badge'; badge.textContent = 'TikFinity: Offline'; };
      ws.onclose = () => { badge.className = 'badge'; badge.textContent = 'TikFinity: Offline'; wsTimer = setTimeout(connectTikFinity, 5000); };
    } catch (_) {
      badge.className = 'badge err'; badge.textContent = 'TikFinity: Błąd URL';
    }
  }

  document.getElementById('btn-ws-reconn').addEventListener('click', () => {
    bus.updateState((st) => { st.tikfinity.wsUrl = document.getElementById('inp-ws-url').value.trim(); });
    connectTikFinity();
  });
  document.getElementById('chk-ws-streak').addEventListener('change', (e) => {
    bus.updateState((st) => { st.tikfinity.waitRepeatEnd = e.target.checked; });
  });

  document.getElementById('btn-export').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(bus.getState(), null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'szopozegar-2.0-state.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });
  document.getElementById('btn-import').addEventListener('click', () => document.getElementById('inp-import').click());
  document.getElementById('inp-import').addEventListener('change', (e) => {
    const f = e.target.files && e.target.files[0];
    if (!f) return;
    const r = new FileReader();
    r.onload = () => {
      try {
        const parsed = JSON.parse(r.result);
        const merged = window.SzopoState.deepMergeState(parsed);
        bus.updateState((st) => Object.assign(st, merged), { immediate: true });
      } catch (err) {
        alert('Nieprawidłowy plik JSON: ' + err.message);
      }
    };
    r.readAsText(f);
  });
  document.getElementById('btn-reset-all').addEventListener('click', () => {
    if (!confirm('Przywrócić wszystkie ustawienia SzopoZegara 2.0 do domyślnych?')) return;
    const def = window.SzopoState.createInitialState();
    bus.updateState((st) => Object.assign(st, def), { immediate: true });
  });

  // ==================== SYNC UI FROM SHARED STATE ====================
  function syncUi(state) {
    const t = state.timer || {};
    document.getElementById('btn-timer-toggle').innerHTML = t.running ? '&#10074;&#10074; Pauza' : '&#9654; Start';
    if (document.activeElement?.id !== 'inp-init-min') document.getElementById('inp-init-min').value = Math.max(1, Math.round((t.initialSeconds || 600) / 60));
    if (document.activeElement?.id !== 'inp-status-label') document.getElementById('inp-status-label').value = t.statusLabel || '';
    if (document.activeElement?.id !== 'inp-end-text') document.getElementById('inp-end-text').value = t.endText || '';
    if (document.activeElement?.id !== 'inp-subtitle') document.getElementById('inp-subtitle').value = t.subtitle || '';

    document.getElementById('inp-sec-step').value = state.coins.secondsPerStep || 15;
    document.getElementById('inp-coin-step').value = state.coins.coinsPerStep || 1;
    document.getElementById('sel-coin-mode').value = state.coins.mode || 'proportional';

    const r = state.radio || {};
    document.getElementById('lbl-radio-station').textContent = r.currentStation ? r.currentStation.name : 'Nie wybrano stacji';
    document.getElementById('btn-radio-toggle').innerHTML = r.playing ? '&#10074;&#10074; Zatrzymaj radio' : '&#9654; Włącz radio';
    document.getElementById('btn-radio-mute').innerHTML = r.muted ? '&#128263;' : '&#128266;';
    document.getElementById('inp-radio-vol').value = r.volume ?? 35;
    document.getElementById('lbl-radio-vol').textContent = (r.volume ?? 35) + '%';
    document.getElementById('chk-radio-rf').checked = r.royaltyFreeOnly !== false;

    if (document.activeElement?.id !== 'inp-alert-tpl') document.getElementById('inp-alert-tpl').value = state.alerts.template || '';
    document.getElementById('inp-alert-dur').value = state.alerts.durationSec || 3.5;
    document.getElementById('lbl-alert-dur').textContent = Number(state.alerts.durationSec || 3.5).toFixed(1) + 's';
    document.getElementById('inp-alert-size').value = state.alerts.sizePx || 175;
    document.getElementById('lbl-alert-size').textContent = (state.alerts.sizePx || 175) + 'px';

    const th = state.theme || {};
    document.getElementById('inp-c1').value = (th.colors && th.colors.primary) || '#ff99c8';
    document.getElementById('inp-c2').value = (th.colors && th.colors.secondary) || '#ff477e';
    document.getElementById('inp-c3').value = (th.colors && th.colors.accent) || '#fff3b0';
    document.getElementById('inp-bg-dark').value = (th.colors && th.colors.bgDark) || '#260b1d';
    document.getElementById('sel-typo').value = th.typography || 'playful';

    const isDyn = th.background && th.background.mode === 'dynamic';
    document.getElementById('btn-bg-static').classList.toggle('active', !isDyn);
    document.getElementById('btn-bg-dynamic').classList.toggle('active', isDyn);
    document.getElementById('sel-bg-pattern').value = (th.background && th.background.pattern) || 'soft-orbs';
    document.getElementById('sel-name-style').value = (th.background && th.background.nameStyle) || 'kawaii-pill';
    if (document.activeElement?.id !== 'inp-streamer-name') document.getElementById('inp-streamer-name').value = state.streamerName || '';
    document.getElementById('sel-name-pos').value = (th.background && th.background.namePosXY && th.background.namePosXY.enabled)
      ? 'custom'
      : ((th.background && th.background.namePos) || 'bottom');

    const isBorderAnim = !(th.border && th.border.animated === false);
    document.getElementById('btn-border-static').classList.toggle('active', !isBorderAnim);
    document.getElementById('btn-border-dynamic').classList.toggle('active', isBorderAnim);
    document.getElementById('chk-border-on').checked = !(th.border && th.border.enabled === false);
    document.getElementById('chk-border-ring').checked = !(th.border && th.border.ringVisible === false);
    document.getElementById('chk-border-particles').checked = !(th.border && th.border.particles === false);
    const bThick = Number(th.border && th.border.thickness !== undefined ? th.border.thickness : 8);
    document.getElementById('inp-border-thickness').value = bThick;
    document.getElementById('lbl-border-thickness').textContent = bThick + 'px';
    document.getElementById('sel-border-style').value = (th.border && th.border.style) || 'kawaii-sparkle';
    document.getElementById('sel-border-motif').value = (th.border && th.border.motif) || 'auto';
    if (document.activeElement?.id !== 'inp-border-badge') document.getElementById('inp-border-badge').value = (th.border && th.border.badgeText) || '';

    document.getElementById('inp-ws-url').value = (state.tikfinity && state.tikfinity.wsUrl) || 'ws://localhost:21213/';
    document.getElementById('chk-ws-streak').checked = !(state.tikfinity && state.tikfinity.waitRepeatEnd === false);

    renderPresentsCompact(state);
  }

  bus.onMessage((msg) => {
    if (msg.type === 'state_update' && msg.state) {
      syncUi(msg.state);
    } else if (msg.type === 'radio_status') {
      updateAudioStatusBadge(msg.status, msg.stationName);
    } else if (msg.type === 'queue_status') {
      const qEl = document.getElementById('lbl-queue-status');
      if (msg.active) {
        qEl.textContent = `Teraz: ${msg.active} · W kolejce: ${msg.queued || 0}`;
      } else {
        qEl.textContent = `Kolejka FIFO: pusta (${msg.queued || 0})`;
      }
    } else if (msg.type === 'bg_seed' && msg.seed) {
      latestBgSeed = msg.seed;
    }
  });

  populateLayerUrls();
  syncUi(bus.getState());
  connectTikFinity();
})();
