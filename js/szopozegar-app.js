/**
 * Middle Layer Runtime (layer-szopozegar.html):
 * - Compact transparent SzopoZegar widget (no X/Y/scale controls, zero menus)
 * - Supports both Classic Raccoon default theme and AI Animation Packs (packs/<id>/pack.json)
 * - Automatic Radio playback from persisted state with safe .play().catch()
 *   broadcasting audio status ('playing' | 'blocked' | 'paused' | 'loading' | 'error' | 'stopped') back to config.html
 * - Supports ?qa=1 sandbox mode for Agent 2 (Assembler & QA Tester) inside config.html
 */
(function () {
  'use strict';

  const params = new URLSearchParams(window.location.search);
  const isPreviewIframe = params.get('preview') === '1';
  const isQaIframe = params.get('qa') === '1';
  const bus = window.SzopoState.createBus(isQaIframe ? 'qa-szopozegar' : (isPreviewIframe ? 'preview-szopozegar' : 'layer-szopozegar'));
  const { formatTime, formatDurationShort } = window.SzopoPresets;

  const widgetRoot = document.getElementById('widget-root');
  const stageEl = document.getElementById('stage');
  const raccoonWrap = document.getElementById('raccoon-wrap');
  const raccoonImg = document.getElementById('raccoon-img');
  const pawWrap = document.getElementById('paw-wrap');
  const pawImg = document.getElementById('paw-img');
  const cakeShadow = document.getElementById('cake-shadow');
  const cakePlateImg = document.getElementById('cake-plate-img');
  const cakeWrap = document.getElementById('cake-wrap');
  const cakeImg = document.getElementById('cake-img');
  const cakeBitePath = document.getElementById('cake-bite-path');
  const timerBox = document.getElementById('timer-box');
  const timerEl = document.getElementById('timer');
  const statusLabelEl = document.getElementById('status-label');
  const subtitleLabelEl = document.getElementById('subtitle-label');
  const coinBankPill = document.getElementById('coin-bank-pill');
  const radioAudio = document.getElementById('radio-audio');

  const renderer = window.SzopoRenderer.createRenderer({
    widgetRoot,
    stageEl,
    raccoonWrap,
    raccoonImg,
    pawWrap,
    pawImg,
    cakeShadow,
    cakePlateImg,
    cakeWrap,
    cakeImg,
    cakeBitePath,
    timerBox
  });

  let raccoonTimer = null;
  let pawTimer = null;
  let lastRadioKey = '';
  let fetchedPackCache = {};
  let pendingPackFetchId = '';

  function resolveAndApplyPack(state) {
    const wp = state.widgetPack || {};
    if (wp.mode !== 'ai_pack' || !wp.activePackId || wp.activePackId === 'classic-raccoon') {
      renderer.applyPack(window.SzopoRenderer.CLASSIC_RACCOON_PACK);
      return;
    }
    if (wp.activeManifest && wp.activeManifest.id === wp.activePackId) {
      renderer.applyPack(wp.activeManifest);
      return;
    }
    if (fetchedPackCache[wp.activePackId]) {
      renderer.applyPack(fetchedPackCache[wp.activePackId]);
      return;
    }
    if (pendingPackFetchId !== wp.activePackId) {
      pendingPackFetchId = wp.activePackId;
      fetch('/api/v2/packs/' + encodeURIComponent(wp.activePackId), { cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : null))
        .then((manifest) => {
          if (manifest && manifest.id) {
            fetchedPackCache[manifest.id] = manifest;
            renderer.applyPack(manifest);
          }
        })
        .catch(() => {})
        .finally(() => { pendingPackFetchId = ''; });
    }
  }

  function renderWidget(state) {
    window.SzopoThemes.applyThemeCssVars(state.theme);
    resolveAndApplyPack(state);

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
    renderer.applyDepletion(ratio);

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
    if (e.animationName === 'excitedJump' || e.animationName === 'packCharBounce') {
      raccoonWrap.classList.remove('excited-bounce');
    }
  });
  pawWrap.addEventListener('animationend', (e) => {
    if ((e.animationName === 'pawReach' || e.animationName === 'packArmReach') && pawWrap.classList.contains('paw-fast')) {
      pawWrap.classList.remove('paw-fast');
    }
  });

  // ==================== QA SANDBOX PROTOCOL (only active when ?qa=1) ====================
  if (isQaIframe) {
    let qaErrors = [];
    window.addEventListener('error', (e) => qaErrors.push(String(e.message || 'JS error')));
    window.addEventListener('unhandledrejection', (e) => qaErrors.push(String(e.reason || 'Promise rejection')));

    function waitImagesReady(timeoutMs) {
      const imgs = [raccoonImg, pawImg, cakePlateImg, cakeImg].filter((i) => i && i.style.display !== 'none' && i.getAttribute('src'));
      return Promise.all(imgs.map((img) => new Promise((resolve) => {
        if (img.complete && img.naturalWidth > 0) return resolve();
        const done = () => { img.removeEventListener('load', done); img.removeEventListener('error', done); resolve(); };
        img.addEventListener('load', done);
        img.addEventListener('error', done);
        setTimeout(done, timeoutMs || 3500);
      })));
    }

    window.addEventListener('message', async (ev) => {
      const data = ev.data;
      if (!data || data.channel !== 'szopo_qa') return;

      if (data.cmd === 'load_pack') {
        qaErrors = [];
        widgetRoot.classList.remove('qa-peak-pose');
        renderer.applyPack(data.manifest);
        await waitImagesReady(4000);
        if (typeof data.ratio === 'number') renderer.applyDepletion(data.ratio);
        widgetRoot.classList.toggle('paused-state', !!data.paused);
        if (data.peakPose) widgetRoot.classList.add('qa-peak-pose');
        if (data.excited) triggerExcitedRaccoon();
        if (data.statusLabel !== undefined) statusLabelEl.textContent = data.statusLabel;
        if (data.timerText !== undefined) {
          timerEl.textContent = data.timerText;
          timerEl.classList.toggle('end-text-mode', !!data.endMode);
        }
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            window.parent.postMessage({
              channel: 'szopo_qa',
              reqId: data.reqId,
              geometry: renderer.measureGeometry(),
              errors: qaErrors.slice()
            }, '*');
          });
        });
      }
    });

    window.parent.postMessage({ channel: 'szopo_qa', ready: true }, '*');
    return;
  }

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
  }, 500);

  const initial = bus.getState();
  renderWidget(initial);
  syncRadioFromState(initial);
})();
