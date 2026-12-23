/**
 * Top Layer Runtime (layer-border-alerts.html):
 * - Renders sanitized theme-driven screen borders
 * - Manages FIFO Gift Thank-You Alert queue with combo aggregation (e.g. Róża × 10)
 * - Supports 3 visual intensity tiers and broadcasts queue status back to config.html
 */
(function () {
  'use strict';

  const bus = window.SzopoState.createBus('layer-border-alerts');
  const { sanitizeSvg } = window.SzopoSanitize;
  const { formatDurationShort, findMatchingPresent, computeTierForCoins } = window.SzopoPresets;

  const borderLayer = document.getElementById('border-layer');
  const alertsStage = document.getElementById('alerts-stage');

  const fifoQueue = [];
  let activeAlert = null;
  let activeCardEl = null;
  let activeTimer = null;
  let pulseTimer = null;

  function applyBorderTheme(state) {
    const theme = state.theme || window.SzopoThemes.createDefaultTheme();
    window.SzopoThemes.applyThemeCssVars(theme);

    const b = theme.border || {};
    const c = theme.colors || {};
    const root = document.documentElement;
    const thickness = Math.max(0, Number(b.thickness ?? 8));
    const ringHidden = b.ringVisible === false || thickness <= 0;
    root.style.setProperty('--frame-thickness', thickness + 'px');
    root.style.setProperty('--frame-radius', (Number(b.radius ?? 26)) + 'px');
    root.style.setProperty('--frame-inset', (Number(b.inset ?? 12)) + 'px');
    root.style.setProperty('--frame-glow', (Number(b.glow ?? 20)) + 'px');
    root.style.setProperty('--alert-size', (Number(state.alerts && state.alerts.sizePx) || 175) + 'px');

    const style = b.style || 'neon-glow';
    const isAnimated = b.animated !== false;
    borderLayer.className = `style-${style}`
      + (isAnimated ? ' frame-animated' : ' frame-static')
      + (b.enabled !== false ? '' : ' frame-hidden')
      + (ringHidden ? ' ring-hidden' : '');

    // Apply free-scalable frame rect (1080x1920 logical reference -> viewport %)
    const rect = b.rect || { x: 0, y: 0, w: 1080, h: 1920 };
    const rx = Number(rect.x) || 0;
    const ry = Number(rect.y) || 0;
    const rw = Math.max(120, Number(rect.w) || 1080);
    const rh = Math.max(120, Number(rect.h) || 1920);
    const leftPct = ((rx / 1080) * 100).toFixed(3) + '%';
    const topPct = ((ry / 1920) * 100).toFixed(3) + '%';
    const widthPct = ((rw / 1080) * 100).toFixed(3) + '%';
    const heightPct = ((rh / 1920) * 100).toFixed(3) + '%';

    borderLayer.style.left = leftPct;
    borderLayer.style.top = topPct;
    borderLayer.style.width = widthPct;
    borderLayer.style.height = heightPct;
    borderLayer.style.right = 'auto';
    borderLayer.style.bottom = 'auto';

    // Center and scale gift alerts stage proportionally inside the resized frame rect!
    alertsStage.style.left = leftPct;
    alertsStage.style.top = topPct;
    alertsStage.style.width = widthPct;
    alertsStage.style.height = heightPct;
    alertsStage.style.right = 'auto';
    alertsStage.style.bottom = 'auto';
    const frameScale = Math.max(0.35, Math.min(1.45, Math.min(rw / 1080, rh / 1920)));
    root.style.setProperty('--alert-frame-scale', frameScale.toFixed(3));

    // If alerts were turned off while one is active, clear immediately
    if (state.alerts && state.alerts.enabled === false) {
      fifoQueue.length = 0;
      clearTimeout(activeTimer);
      alertsStage.innerHTML = '';
      activeAlert = null;
      activeCardEl = null;
      reportQueueStatus();
    }

    const motif = b.motif && b.motif !== 'auto' ? b.motif : ({
      'christmas-festive': 'christmas', 'halloween-spooky': 'halloween', 'sakura-blossom': 'sakura',
      'cyber-hud': 'cyber', 'kawaii-sparkle': 'hearts', 'cozy-forest': 'leaves',
      'royal-gold': 'diamonds', 'ice-crystal': 'snowflakes', 'fire-ember': 'flames',
      'minimal-glass': 'none'
    }[style] || 'stars');

    // Always sanitize SVG markup before injecting into DOM.
    // Top corners and bottom corners use dedicated upright orientation (no upside-down scaleY flip!).
    const extraMotif = (theme.composition && theme.composition.mascot) || '';
    const topCornerSvg = b.enabled !== false
      ? sanitizeSvg(window.SzopoThemes.buildCornerSvg(motif, c.primary, c.secondary, c.accent, 'top', extraMotif))
      : '';
    const bottomCornerSvg = b.enabled !== false
      ? sanitizeSvg(window.SzopoThemes.buildCornerSvg(motif, c.primary, c.secondary, c.accent, 'bottom', extraMotif))
      : '';
    ['corner-tl', 'corner-tr'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.innerHTML = topCornerSvg;
    });
    ['corner-bl', 'corner-br'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.innerHTML = bottomCornerSvg;
    });

    renderParticles(motif, b.enabled !== false && b.particles !== false, extraMotif);

    const badge = document.getElementById('frame-badge');
    const txt = (b.badgeText || '').trim();
    badge.textContent = txt;
    badge.className = 'pos-' + (b.badgePos === 'bottom' ? 'bottom' : 'top');
    badge.style.display = (b.enabled !== false && txt) ? 'block' : 'none';
  }

  function renderParticles(motif, enabled, extraMotif) {
    const el = document.getElementById('frame-particles');
    if (!enabled) { el.innerHTML = ''; return; }
    const map = {
      christmas: ['❄', '🎄', '★', '🔔', '✦'],
      halloween: ['🎃', '🦇', '✦', '👻'],
      sakura: ['🌸', '✿', '✦'],
      stars: ['✦', '✧', '★'], hearts: ['♥', '✦', '♡'], leaves: ['🍃', '✦', '🍂'],
      snowflakes: ['❄', '✧', '•'], diamonds: ['◆', '✦', '◇'], flames: ['✦', '🔥', '•'],
      cyber: ['▪', '✦', '▸'], none: ['✦']
    };
    const extraGlyphs = {
      raccoon: '🦝', cat: '🐱', dog: '🐶', dragon: '🐉', ghost: '👻',
      pizza: '🍕', coffee: '☕', cake: '🍰', hearts: '💖', stars: '⭐'
    };
    const glyphs = (map[motif] || map.stars).slice();
    if (extraMotif && extraGlyphs[extraMotif]) {
      glyphs.splice(1, 0, extraGlyphs[extraMotif]);
    }
    const spots = [
      { l: '14%', t: '2%' }, { l: '40%', t: '1.5%' }, { l: '70%', t: '1.5%' }, { l: '88%', t: '2%' },
      { l: '1.5%', t: '28%' }, { l: '96.5%', t: '32%' }, { l: '1.5%', t: '66%' }, { l: '96.5%', t: '70%' },
      { l: '22%', t: '96%' }, { l: '78%', t: '96%' }
    ];
    el.innerHTML = spots.map((s, i) =>
      `<span class="frame-particle" style="left:${s.l};top:${s.t};--p-dur:${(3.8 + (i % 4) * 1.1).toFixed(1)}s;--p-delay:${((i * 0.6) % 4).toFixed(2)}s;">${glyphs[i % glyphs.length]}</span>`
    ).join('');
  }

  function pulseBorder(tier) {
    borderLayer.classList.remove('gift-pulse-1', 'gift-pulse-2', 'gift-pulse-3');
    void borderLayer.offsetWidth;
    borderLayer.classList.add('gift-pulse-' + tier);
    clearTimeout(pulseTimer);
    pulseTimer = setTimeout(() => {
      borderLayer.classList.remove('gift-pulse-1', 'gift-pulse-2', 'gift-pulse-3');
    }, tier === 3 ? 1600 : 800);
  }

  function reportQueueStatus() {
    bus.sendStatusReport('queue_status', {
      active: activeAlert ? `${activeAlert.giftName}${activeAlert.count > 1 ? ' × ' + activeAlert.count : ''} (${activeAlert.sender})` : null,
      queued: fifoQueue.length
    });
  }

  function formatCaption(state, alert) {
    const present = findMatchingPresent(state.alerts.presents, alert.giftName);
    const tpl = (present && present.customText && present.customText.trim())
      ? present.customText
      : (state.alerts.template || 'Dziękujemy {user}! +{time}');
    return String(tpl)
      .replace(/\{user\}/gi, alert.sender || 'Widz')
      .replace(/\{gift\}/gi, alert.giftName || 'Prezent')
      .replace(/\{coins\}/gi, String(alert.totalCoins))
      .replace(/\{time\}/gi, alert.addedSeconds > 0 ? formatDurationShort(alert.addedSeconds) : `${alert.totalCoins} mon.`)
      .replace(/\{count\}/gi, String(alert.count));
  }

  function handleIncomingGift(ev) {
    const state = bus.getState();
    if (state.alerts && state.alerts.enabled === false) {
      return;
    }
    const comboWin = Number(state.alerts.comboWindowMs) || 4500;
    const now = Date.now();
    const sender = ev.sender || 'Widz';
    const giftName = ev.giftName || 'Prezent';
    const count = Math.max(1, Number(ev.count) || 1);
    const totalCoins = Math.max(1, Number(ev.coins) || 1);
    const addedSeconds = Math.max(0, Number(ev.addedSeconds) || 0);
    const present = findMatchingPresent(state.alerts.presents, giftName);
    const tier = computeTierForCoins(totalCoins, ev.tier || (present && present.tier));
    const comboKey = (sender + '||' + giftName).toLowerCase();

    // 1. Combo aggregation with currently active alert
    if (activeAlert && activeAlert.comboKey === comboKey && (now - activeAlert.lastTs) <= comboWin) {
      activeAlert.count += count;
      activeAlert.totalCoins += totalCoins;
      activeAlert.addedSeconds += addedSeconds;
      activeAlert.tier = Math.max(activeAlert.tier, computeTierForCoins(activeAlert.totalCoins, ev.tier));
      activeAlert.lastTs = now;
      updateActiveAlertDom();
      pulseBorder(activeAlert.tier);
      scheduleActiveExit();
      reportQueueStatus();
      return;
    }

    // 2. Combo aggregation with last queued item in FIFO
    const tail = fifoQueue.length > 0 ? fifoQueue[fifoQueue.length - 1] : null;
    if (tail && tail.comboKey === comboKey && (now - tail.lastTs) <= comboWin) {
      tail.count += count;
      tail.totalCoins += totalCoins;
      tail.addedSeconds += addedSeconds;
      tail.tier = Math.max(tail.tier, computeTierForCoins(tail.totalCoins, ev.tier));
      tail.lastTs = now;
      reportQueueStatus();
      return;
    }

    // 3. Push new alert to FIFO queue
    fifoQueue.push({
      comboKey,
      sender,
      giftName,
      count,
      totalCoins,
      addedSeconds,
      tier,
      image: ev.image || (present && present.image) || '',
      lastTs: now
    });

    if (!activeAlert) {
      playNextFromQueue();
    } else {
      reportQueueStatus();
    }
  }

  function updateActiveAlertDom() {
    if (!activeCardEl || !activeAlert) return;
    const state = bus.getState();
    const textOnly = state.alerts && state.alerts.displayMode === 'text-only';
    activeCardEl.className = `alert-card tier-${activeAlert.tier}` + (textOnly ? ' mode-text-only' : '');

    const cap = activeCardEl.querySelector('.alert-caption');
    if (cap) cap.textContent = formatCaption(state, activeAlert);

    const sub = activeCardEl.querySelector('.alert-sub');
    if (sub) {
      sub.textContent = activeAlert.count > 1
        ? `${activeAlert.giftName} × ${activeAlert.count} (${activeAlert.totalCoins} mon.)`
        : `${activeAlert.giftName} (${activeAlert.totalCoins} mon.)`;
    }

    let badge = activeCardEl.querySelector('.combo-badge');
    if (activeAlert.count > 1) {
      if (!badge) {
        badge = document.createElement('div');
        badge.className = textOnly ? 'combo-badge combo-badge-inline' : 'combo-badge';
        const wrap = activeCardEl.querySelector('.alert-img-wrap');
        if (wrap) wrap.appendChild(badge);
        else activeCardEl.insertBefore(badge, cap || activeCardEl.firstChild);
      }
      badge.textContent = `×${activeAlert.count}`;
      badge.style.animation = 'none';
      void badge.offsetWidth;
      badge.style.animation = '';
    }
  }

  function scheduleActiveExit() {
    clearTimeout(activeTimer);
    const state = bus.getState();
    const baseMs = Math.max(1200, Math.round((Number(state.alerts.durationSec) || 3.5) * 1000));
    const holdMs = activeAlert && activeAlert.tier === 3 ? baseMs + 1200 : baseMs;
    activeTimer = setTimeout(() => {
      if (!activeCardEl) return;
      activeCardEl.classList.remove('entering');
      activeCardEl.classList.add('leaving');
      setTimeout(() => {
        alertsStage.innerHTML = '';
        activeAlert = null;
        activeCardEl = null;
        playNextFromQueue();
      }, 420);
    }, holdMs);
  }

  function playNextFromQueue() {
    if (fifoQueue.length === 0) {
      activeAlert = null;
      activeCardEl = null;
      reportQueueStatus();
      return;
    }

    const state = bus.getState();
    if (state.alerts && state.alerts.enabled === false) {
      fifoQueue.length = 0;
      activeAlert = null;
      activeCardEl = null;
      reportQueueStatus();
      return;
    }
    const textOnly = state.alerts && state.alerts.displayMode === 'text-only';
    activeAlert = fifoQueue.shift();
    alertsStage.innerHTML = '';

    const card = document.createElement('div');
    card.className = `alert-card tier-${activeAlert.tier} entering` + (textOnly ? ' mode-text-only' : '');

    const aura = document.createElement('div');
    aura.className = 'alert-aura';
    card.appendChild(aura);

    if (activeAlert.tier === 3) {
      const ring = document.createElement('div');
      ring.className = 'tier-3-ring';
      card.appendChild(ring);
    }

    if (activeAlert.tier >= 2) {
      const burst = document.createElement('div');
      burst.className = 'spark-burst';
      const count = activeAlert.tier === 3 ? 12 : 6;
      const chars = activeAlert.tier === 3 ? ['★', '✦', '✨', '◆'] : ['✦', '✧'];
      for (let i = 0; i < count; i++) {
        const ang = (i / count) * Math.PI * 2;
        const dist = activeAlert.tier === 3 ? 150 : 105;
        const sp = document.createElement('span');
        sp.className = 'spark-dot';
        sp.textContent = chars[i % chars.length];
        sp.style.left = '50%';
        sp.style.top = '45%';
        sp.style.setProperty('--sx', Math.round(Math.cos(ang) * dist) + 'px');
        sp.style.setProperty('--sy', Math.round(Math.sin(ang) * dist) + 'px');
        burst.appendChild(sp);
      }
      card.appendChild(burst);
    }

    if (activeAlert.tier === 3) {
      const tag = document.createElement('div');
      tag.className = 'alert-tier-tag';
      tag.textContent = '★ MEGA PREZENT ★';
      card.appendChild(tag);
    }

    if (!textOnly) {
      const imgWrap = document.createElement('div');
      imgWrap.className = 'alert-img-wrap';
      if (activeAlert.image) {
        const img = document.createElement('img');
        img.className = 'alert-img';
        img.src = activeAlert.image;
        img.alt = activeAlert.giftName;
        imgWrap.appendChild(img);
      }
      if (activeAlert.count > 1) {
        const badge = document.createElement('div');
        badge.className = 'combo-badge';
        badge.textContent = `×${activeAlert.count}`;
        imgWrap.appendChild(badge);
      }
      card.appendChild(imgWrap);
    } else if (activeAlert.count > 1) {
      const badge = document.createElement('div');
      badge.className = 'combo-badge combo-badge-inline';
      badge.textContent = `×${activeAlert.count}`;
      card.appendChild(badge);
    }

    if (textOnly || state.alerts.showText !== false) {
      const cap = document.createElement('div');
      cap.className = 'alert-caption';
      cap.textContent = formatCaption(state, activeAlert);
      card.appendChild(cap);

      const sub = document.createElement('div');
      sub.className = 'alert-sub';
      sub.textContent = activeAlert.count > 1
        ? `${activeAlert.giftName} × ${activeAlert.count} (${activeAlert.totalCoins} mon.)`
        : `${activeAlert.giftName} (${activeAlert.totalCoins} mon.)`;
      card.appendChild(sub);
    }

    alertsStage.appendChild(card);
    activeCardEl = card;
    pulseBorder(activeAlert.tier);
    scheduleActiveExit();
    reportQueueStatus();
  }

  bus.onMessage((msg) => {
    if (msg.type === 'state_update' && msg.state) {
      applyBorderTheme(msg.state);
    } else if (msg.type === 'gift_event' && msg.event) {
      handleIncomingGift(msg.event);
    } else if (msg.type === 'clear_queue') {
      fifoQueue.length = 0;
      clearTimeout(activeTimer);
      alertsStage.innerHTML = '';
      activeAlert = null;
      activeCardEl = null;
      reportQueueStatus();
    }
  });

  applyBorderTheme(bus.getState());
  reportQueueStatus();
})();
