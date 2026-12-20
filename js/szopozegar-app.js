/**
 * Middle Layer Runtime (layer-szopozegar.html):
 * - Compact transparent SzopoZegar widget (no X/Y/scale controls, zero menus)
 * - Automatic Radio playback from persisted state with safe .play().catch()
 *   broadcasting audio status ('playing' | 'blocked' | 'paused' | 'loading' | 'error' | 'stopped') back to config.html
 */
(function () {
  'use strict';

  const isPreviewIframe = new URLSearchParams(window.location.search).get('preview') === '1';
  const bus = window.SzopoState.createBus(isPreviewIframe ? 'preview-szopozegar' : 'layer-szopozegar');
  const { formatTime, formatDurationShort } = window.SzopoPresets;

  const widgetRoot = document.getElementById('widget-root');
  const raccoonWrap = document.getElementById('raccoon-wrap');
  const pawWrap = document.getElementById('paw-wrap');
  const cakeWrap = document.getElementById('cake-wrap');
  const cakeBitePath = document.getElementById('cake-bite-path');
  const timerEl = document.getElementById('timer');
  const statusLabelEl = document.getElementById('status-label');
  const subtitleLabelEl = document.getElementById('subtitle-label');
  const coinBankPill = document.getElementById('coin-bank-pill');
  const radioAudio = document.getElementById('radio-audio');

  let raccoonTimer = null;
  let pawTimer = null;
  let lastRadioKey = '';

  function buildCakeBitePath(cutX) {
    const bites = 4;
    const step = 1 / bites;
    const rx = 0.055;
    const ry = step * 0.5;
    const xBase = Math.max(0.02, cutX - rx * 0.45);
    let d = `M ${xBase.toFixed(4)} 0 L 1 0 L 1 1 L ${xBase.toFixed(4)} 1`;
    for (let i = bites; i >= 1; i--) {
      const yTop = ((i - 1) * step).toFixed(4);
      d += ` A ${rx.toFixed(4)} ${ry.toFixed(4)} 0 0 0 ${xBase.toFixed(4)} ${yTop}`;
    }
    return d + ' Z';
  }

  function renderWidget(state) {
    window.SzopoThemes.applyThemeCssVars(state.theme);

    const t = state.timer || {};
    const eff = bus.computeEffectiveSeconds(t);
    const maxSec = Math.max(1, Number(t.maxSeconds) || Number(t.initialSeconds) || 600);

    statusLabelEl.textContent = t.statusLabel || '';
    statusLabelEl.style.display = (t.showStatusLabel !== false && (t.statusLabel || '').trim()) ? 'block' : 'none';

    const sub = (t.subtitle || '').trim();
    subtitleLabelEl.textContent = sub;
    subtitleLabelEl.style.display = sub ? 'block' : 'none';

    if (eff > 0) {
      timerEl.textContent = formatTime(eff);
      timerEl.classList.remove('end-text-mode');
    } else {
      timerEl.textContent = t.endText || 'CIASTO ZJEDZONE!';
      timerEl.classList.add('end-text-mode');
    }

    const ratio = Math.max(0, Math.min(1, eff / maxSec));
    if (ratio >= 0.999) {
      cakeWrap.style.clipPath = 'none';
      cakeWrap.style.opacity = '1';
    } else if (ratio <= 0) {
      cakeWrap.style.clipPath = 'inset(0px 0px 0px 100%)';
      cakeWrap.style.opacity = '0';
    } else {
      const cutX = 0.105 + (1 - ratio) * 0.79;
      cakeBitePath.setAttribute('d', buildCakeBitePath(cutX));
      cakeWrap.style.clipPath = 'url(#cake-bite-clip)';
      cakeWrap.style.opacity = '1';
    }

    widgetRoot.classList.toggle('paused-state', !t.running || eff <= 0);

    const c = state.coins || {};
    if (c.mode === 'bank' && c.showBankPill && c.coinsPerStep > 1 && c.bankedCoins > 0) {
      coinBankPill.style.display = 'block';
      coinBankPill.textContent = `Skarbonka: ${c.bankedCoins} / ${c.coinsPerStep} (+${formatDurationShort(c.secondsPerStep)})`;
    } else {
      coinBankPill.style.display = 'none';
    }
  }

  function triggerExcitedRaccoon() {
    clearTimeout(raccoonTimer);
    clearTimeout(pawTimer);
    raccoonWrap.classList.remove('excited-bounce');
    void raccoonWrap.offsetWidth;
    raccoonWrap.classList.add('excited-bounce');
    raccoonTimer = setTimeout(() => raccoonWrap.classList.remove('excited-bounce'), 1350);

    pawWrap.classList.remove('paw-fast');
    void pawWrap.offsetWidth;
    pawWrap.classList.add('paw-fast');
    pawTimer = setTimeout(() => pawWrap.classList.remove('paw-fast'), 2250);
  }

  raccoonWrap.addEventListener('animationend', (e) => {
    if (e.animationName === 'excitedJump') raccoonWrap.classList.remove('excited-bounce');
  });
  pawWrap.addEventListener('animationend', (e) => {
    if (e.animationName === 'pawReach' && pawWrap.classList.contains('paw-fast')) pawWrap.classList.remove('paw-fast');
  });

  // ==================== AUTOMATIC RADIO HANDLING (only in live layer, muted in config.html iframe preview) ====================
  function reportAudioStatus(status, stationName) {
    if (isPreviewIframe) return;
    bus.sendStatusReport('radio_status', {
      status, // 'playing' | 'blocked' | 'paused' | 'loading' | 'error' | 'stopped'
      stationName: stationName || ''
    });
  }

  function syncRadioFromState(state) {
    if (isPreviewIframe) return;
    const r = state.radio || {};
    const st = r.currentStation;
    const vol = r.muted ? 0 : Math.max(0, Math.min(1, (Number(r.volume ?? 35)) / 100));
    radioAudio.volume = vol;

    const key = `${r.playing ? 1 : 0}|${st ? st.url : ''}|${r.rev || 0}`;
    if (key === lastRadioKey) return;
    lastRadioKey = key;

    if (!r.playing || !st || !st.url) {
      if (!radioAudio.paused) radioAudio.pause();
      if (!st) {
        radioAudio.removeAttribute('src');
        reportAudioStatus('stopped', '');
      } else {
        reportAudioStatus('paused', st.name);
      }
      return;
    }

    if (radioAudio.getAttribute('src') !== st.url) {
      radioAudio.src = st.url;
      radioAudio.load();
    }
    reportAudioStatus('loading', st.name);

    const p = radioAudio.play();
    if (p && typeof p.catch === 'function') {
      p.catch((err) => {
        const isAutoplayBlock = err && (err.name === 'NotAllowedError' || /user didn't interact|autoplay/i.test(String(err.message)));
        reportAudioStatus(isAutoplayBlock ? 'blocked' : 'error', st.name);
      });
    }
  }

  radioAudio.addEventListener('playing', () => {
    const st = bus.getState().radio && bus.getState().radio.currentStation;
    reportAudioStatus('playing', st ? st.name : '');
  });
  radioAudio.addEventListener('pause', () => {
    const st = bus.getState().radio && bus.getState().radio.currentStation;
    if (radioAudio.getAttribute('src')) reportAudioStatus('paused', st ? st.name : '');
  });
  radioAudio.addEventListener('error', () => {
    if (!radioAudio.getAttribute('src')) return;
    const st = bus.getState().radio && bus.getState().radio.currentStation;
    reportAudioStatus('error', st ? st.name : '');
  });

  bus.onMessage((msg) => {
    if (msg.type === 'state_update' && msg.state) {
      renderWidget(msg.state);
      syncRadioFromState(msg.state);
    } else if (msg.type === 'gift_event') {
      triggerExcitedRaccoon();
    }
  });

  setInterval(() => {
    renderWidget(bus.getState());
  }, 250);

  const initial = bus.getState();
  renderWidget(initial);
  syncRadioFromState(initial);
})();
