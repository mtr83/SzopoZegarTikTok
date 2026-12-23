/**
 * Unified Shared State Bus for SzopoZegar 2.0 (4-page modular architecture).
 * Syncs across all 4 pages via:
 *   1. localStorage (instant persistence so refreshing any Browser Source never resets state)
 *   2. BroadcastChannel('tiktok_overlay') (real-time push across same-origin tabs/iframes)
 *   3. Local server /api/config & /api/state (real-time sync across separate TikTok Live Studio Browser Source processes)
 */
(function (global) {
  'use strict';

  const STORAGE_KEY = 'szopozegar_v2_overlay_state';
  const CHANNEL_NAME = 'tiktok_overlay';

  function createInitialState() {
    return {
      version: 1,
      updatedAtMs: Date.now(),
      streamerName: '@szopozegar',
      timer: {
        initialSeconds: 600,
        maxSeconds: 600,
        currentSeconds: 600,
        running: false,
        updatedAtMs: Date.now(),
        allowExceedMax: true,
        statusLabel: 'Pozostały czas ciasta',
        showStatusLabel: true,
        endText: 'CIASTO ZJEDZONE!',
        subtitle: ''
      },
      coins: {
        secondsPerStep: 15,
        coinsPerStep: 1,
        mode: 'proportional',
        maxAddPerGift: 0,
        bankedCoins: 0,
        showBankPill: true
      },
      alerts: {
        enabled: true,
        displayMode: 'full', // 'full' | 'text-only'
        durationSec: 3.5,
        sizePx: 170,
        motion: 'zoom-bounce',
        template: 'Dziękujemy {user}! +{time}',
        showText: true,
        comboWindowMs: 4500,
        presents: global.SzopoPresets.createDefaultPresents()
      },
      radio: {
        playing: false,
        volume: 35,
        muted: false,
        royaltyFreeOnly: true,
        autoConnect: true,
        lastPrompt: '',
        currentStation: null,
        favorites: [],
        rev: 0
      },
      tikfinity: {
        wsUrl: 'ws://localhost:21213/',
        waitRepeatEnd: true
      },
      theme: global.SzopoThemes.createDefaultTheme(),
      widgetPack: {
        mode: 'default', // 'default' | 'ai_pack'
        activePackId: 'classic-raccoon',
        activeManifest: null
      },
      aiStudio: {
        apiKey: ''
      },
      bgExportedSeed: null
    };
  }

  function deepMergeState(saved) {
    const def = createInitialState();
    if (!saved || typeof saved !== 'object') return def;
    return {
      version: Number(saved.version) || def.version,
      updatedAtMs: Number(saved.updatedAtMs) || Date.now(),
      streamerName: typeof saved.streamerName === 'string' ? saved.streamerName : def.streamerName,
      timer: Object.assign({}, def.timer, saved.timer || {}),
      coins: Object.assign({}, def.coins, saved.coins || {}),
      alerts: Object.assign({}, def.alerts, saved.alerts || {}, {
        presents: Array.isArray(saved.alerts && saved.alerts.presents) && saved.alerts.presents.length
          ? saved.alerts.presents
          : def.alerts.presents
      }),
      radio: Object.assign({}, def.radio, saved.radio || {}, {
        favorites: Array.isArray(saved.radio && saved.radio.favorites) ? saved.radio.favorites : []
      }),
      tikfinity: Object.assign({}, def.tikfinity, saved.tikfinity || {}),
      theme: Object.assign({}, def.theme, saved.theme || {}, {
        colors: Object.assign({}, def.theme.colors, (saved.theme && saved.theme.colors) || {}),
        border: Object.assign({}, def.theme.border, (saved.theme && saved.theme.border) || {}, {
          rect: Object.assign({}, def.theme.border.rect, (saved.theme && saved.theme.border && saved.theme.border.rect) || {})
        }),
        background: Object.assign({}, def.theme.background, (saved.theme && saved.theme.background) || {}, {
          rect: Object.assign({}, def.theme.background.rect, (saved.theme && saved.theme.background && saved.theme.background.rect) || {}),
          namePosXY: Object.assign({}, def.theme.background.namePosXY, (saved.theme && saved.theme.background && saved.theme.background.namePosXY) || {})
        })
      }),
      widgetPack: Object.assign({}, def.widgetPack, saved.widgetPack || {}),
      aiStudio: Object.assign({}, def.aiStudio, saved.aiStudio || {}),
      bgExportedSeed: saved.bgExportedSeed || null
    };
  }

  function computeEffectiveSeconds(timer) {
    if (!timer) return 0;
    const base = Math.max(0, Math.floor(Number(timer.currentSeconds) || 0));
    if (!timer.running || base <= 0) return base;
    const elapsed = Math.max(0, Math.floor((Date.now() - (Number(timer.updatedAtMs) || Date.now())) / 1000));
    return Math.max(0, base - elapsed);
  }

  function createBus(role) {
    const instanceId = role + '_' + Math.random().toString(36).slice(2, 9);
    const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(CHANNEL_NAME) : null;
    const listeners = new Set();
    let state = loadFromLocalStorage();
    let lastServerVersion = -1;
    let lastServerEventId = 0;
    let serverAvailable = false;
    const seenClientEventIds = new Set();

    function markEventSeen(ev) {
      const cid = ev && ev.clientEventId;
      if (!cid) return false;
      if (seenClientEventIds.has(cid)) return true;
      seenClientEventIds.add(cid);
      if (seenClientEventIds.size > 100) {
        const first = seenClientEventIds.values().next().value;
        seenClientEventIds.delete(first);
      }
      return false;
    }

    function loadFromLocalStorage() {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) return deepMergeState(JSON.parse(raw));
      } catch (_) {}
      return createInitialState();
    }

    function saveToLocalStorage(nextState) {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(nextState));
      } catch (_) {}
    }

    function emit(msg) {
      for (const fn of listeners) {
        try { fn(msg); } catch (err) { console.error('[SzopoState]', err); }
      }
    }

    function broadcast(msg) {
      const packet = Object.assign({}, msg, { senderId: instanceId, ts: Date.now() });
      if (channel) {
        try { channel.postMessage(packet); } catch (_) {}
      }
    }

    let serverPushTimer = null;
    function pushStateToServer(immediate, extraEvent) {
      if (window.location.protocol === 'file:') return;
      const run = async () => {
        try {
          const payload = {
            v2State: state,
            event: extraEvent || undefined
          };
          const resp = await fetch('/api/v2/state', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
          });
          if (resp.ok) {
            serverAvailable = true;
            const res = await resp.json();
            if (res && typeof res.serverVersion === 'number') {
              lastServerVersion = res.serverVersion;
            }
            if (res && res.lastEvent && res.lastEvent.id) {
              lastServerEventId = Math.max(lastServerEventId, res.lastEvent.id);
            }
          }
        } catch (_) {}
      };
      clearTimeout(serverPushTimer);
      if (immediate) run();
      else serverPushTimer = setTimeout(run, 180);
    }

    function updateState(mutator, opts) {
      const options = opts || {};
      mutator(state);
      state.version = (Number(state.version) || 0) + 1;
      state.updatedAtMs = Date.now();
      saveToLocalStorage(state);
      broadcast({ type: 'state_update', state });
      pushStateToServer(!!options.immediate, options.event || null);
      emit({ type: 'state_update', state, local: true });
    }

    function sendGiftEvent(giftPayload) {
      const cid = 'g_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7);
      const ev = Object.assign({
        id: cid,
        clientEventId: cid,
        ts: Date.now(),
        originId: instanceId
      }, giftPayload);
      markEventSeen(ev);
      broadcast({ type: 'gift_event', event: ev });
      pushStateToServer(true, ev);
      emit({ type: 'gift_event', event: ev, local: true });
    }

    function sendStatusReport(type, payload) {
      const msg = Object.assign({ type }, payload);
      broadcast(msg);
      // Also mirror audio/queue status on server so cross-process config.html sees it
      if (window.location.protocol !== 'file:') {
        fetch('/api/v2/telemetry', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(msg)
        }).catch(() => {});
      }
    }

    if (channel) {
      channel.onmessage = (e) => {
        const msg = e.data;
        if (!msg || msg.senderId === instanceId) return;
        if (msg.type === 'state_update' && msg.state) {
          state = deepMergeState(msg.state);
          saveToLocalStorage(state);
          emit({ type: 'state_update', state, local: false });
        } else if (msg.type === 'gift_event' && msg.event) {
          if (!markEventSeen(msg.event)) emit(msg);
        } else {
          emit(msg);
        }
      };
    }

    window.addEventListener('storage', (e) => {
      if (e.key === STORAGE_KEY && e.newValue) {
        try {
          state = deepMergeState(JSON.parse(e.newValue));
          emit({ type: 'state_update', state, local: false });
        } catch (_) {}
      }
    });

    async function syncFromServerOnce() {
      if (window.location.protocol === 'file:') return;
      try {
        const resp = await fetch('/api/v2/state', { cache: 'no-store' });
        if (!resp.ok) return;
        serverAvailable = true;
        const data = await resp.json();
        if (data && data.v2State && typeof data.serverVersion === 'number' && data.serverVersion > lastServerVersion) {
          lastServerVersion = data.serverVersion;
          if ((Number(data.v2State.updatedAtMs) || 0) >= (Number(state.updatedAtMs) || 0)) {
            state = deepMergeState(data.v2State);
            saveToLocalStorage(state);
            emit({ type: 'state_update', state, local: false });
          }
        }
        if (data && Array.isArray(data.events)) {
          for (const ev of data.events) {
            if (!ev || !ev.id || ev.id <= lastServerEventId) continue;
            lastServerEventId = ev.id;
            if (ev.originId === instanceId) continue;
            if (markEventSeen(ev)) continue;
            emit({ type: 'gift_event', event: ev, local: false });
          }
        }
        if (data && data.telemetry) {
          if (data.telemetry.radio_status) emit(data.telemetry.radio_status);
          if (data.telemetry.queue_status) emit(data.telemetry.queue_status);
          if (data.telemetry.bg_seed) emit(data.telemetry.bg_seed);
        }
      } catch (_) {}
    }

    // Initial server bootstrap + lightweight cross-process poll (for separate TikTok Live Studio sources)
    syncFromServerOnce().then(() => {
      if (serverAvailable && lastServerVersion === 0 && role === 'config') {
        pushStateToServer(true);
      }
    });
    if (window.location.protocol !== 'file:') {
      setInterval(syncFromServerOnce, 900);
    }

    return {
      role,
      instanceId,
      getState: () => state,
      updateState,
      sendGiftEvent,
      sendStatusReport,
      computeEffectiveSeconds,
      onMessage: (fn) => { listeners.add(fn); return () => listeners.delete(fn); },
      isServerAvailable: () => serverAvailable
    };
  }

  global.SzopoState = {
    STORAGE_KEY,
    CHANNEL_NAME,
    createInitialState,
    deepMergeState,
    computeEffectiveSeconds,
    createBus
  };
})(window);
