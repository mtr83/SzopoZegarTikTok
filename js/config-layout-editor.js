/**
 * Interactive Free-Form Resize (Border & Background), Draggable Streamer Name,
 * and Gift Alert Display Mode (On/Off + Full/Text-Only) Controller (js/config-layout-editor.js).
 */
(function () {
  'use strict';

  const REF_W = 1080;
  const REF_H = 1920;
  const MIN_SIZE = 120;

  const bus = window.SzopoState.createBus('config-layout-editor');

  const phoneFrame = document.getElementById('phone-frame');
  const previewWorld = document.getElementById('preview-world');
  const zoomPill = document.getElementById('preview-zoom-pill');
  const screenGuide = document.getElementById('preview-screen-guide');
  const overlay = document.getElementById('preview-editor-overlay');
  const rectBox = document.getElementById('editor-rect-box');
  const dimPill = document.getElementById('editor-dim-pill');
  const nameHandle = document.getElementById('editor-name-handle');
  const namePreview = document.getElementById('editor-name-preview');
  const lblHint = document.getElementById('lbl-editor-hint');

  const chkAlertsEnabled = document.getElementById('chk-alerts-enabled');
  const selAlertsMode = document.getElementById('sel-alerts-display-mode');

  const inpBorderW = document.getElementById('inp-border-w');
  const inpBorderH = document.getElementById('inp-border-h');
  const inpBorderX = document.getElementById('inp-border-x');
  const inpBorderY = document.getElementById('inp-border-y');
  const btnBorderReset = document.getElementById('btn-border-rect-reset');

  const inpBgW = document.getElementById('inp-bg-w');
  const inpBgH = document.getElementById('inp-bg-h');
  const inpBgX = document.getElementById('inp-bg-x');
  const inpBgY = document.getElementById('inp-bg-y');
  const btnBgReset = document.getElementById('btn-bg-rect-reset');

  const selNamePos = document.getElementById('sel-name-pos');
  const lblNameXy = document.getElementById('lbl-name-xy');

  let activeTool = 'off'; // 'off' | 'border' | 'bg' | 'name'
  let dragOp = null;
  let currentViewScale = 1;

  function applyViewportAutoFit(state) {
    if (!previewWorld || !phoneFrame) return;
    const bRect = getRectFor(state, 'border');
    const bgRect = getRectFor(state, 'bg');

    // Compute union of 1080x1920 logical screen + frame rect + background rect
    let minX = Math.min(0, bRect.x, bgRect.x);
    let minY = Math.min(0, bRect.y, bgRect.y);
    let maxX = Math.max(REF_W, bRect.x + bRect.w, bgRect.x + bgRect.w);
    let maxY = Math.max(REF_H, bRect.y + bRect.h, bgRect.y + bgRect.h);

    const overflows = minX < 0 || minY < 0 || maxX > REF_W || maxY > REF_H;
    if (overflows) {
      const pad = 70;
      minX -= pad;
      minY -= pad;
      maxX += pad;
      maxY += pad;
    }

    const unionW = Math.max(REF_W, maxX - minX);
    const unionH = Math.max(REF_H, maxY - minY);
    const scale = Math.max(0.22, Math.min(1, REF_W / unionW, REF_H / unionH));
    currentViewScale = scale;

    const frameW = phoneFrame.clientWidth || 280;
    const frameH = phoneFrame.clientHeight || 498;
    const pxPerLogicalX = (frameW / REF_W) * scale;
    const pxPerLogicalY = (frameH / REF_H) * scale;

    // Center the union bounding box cleanly inside #phone-frame
    const contentWpx = (maxX - minX) * pxPerLogicalX;
    const contentHpx = (maxY - minY) * pxPerLogicalY;
    const tx = (frameW - contentWpx) / 2 - minX * pxPerLogicalX;
    const ty = (frameH - contentHpx) / 2 - minY * pxPerLogicalY;

    previewWorld.style.transform = `translate(${tx.toFixed(2)}px, ${ty.toFixed(2)}px) scale(${scale.toFixed(4)})`;
    previewWorld.style.setProperty('--inv-scale', (1 / scale).toFixed(3));

    const zoomedOut = scale < 0.995;
    if (zoomPill) {
      zoomPill.style.display = zoomedOut ? 'block' : 'none';
      zoomPill.textContent = `Skala podglądu: ${Math.round(scale * 100)}%`;
    }
    if (screenGuide) {
      screenGuide.style.display = zoomedOut ? 'block' : 'none';
    }
  }

  function clampRect(r) {
    const w = Math.max(MIN_SIZE, Math.min(3840, Math.round(Number(r.w) || REF_W)));
    const h = Math.max(MIN_SIZE, Math.min(3840, Math.round(Number(r.h) || REF_H)));
    const x = Math.max(-REF_W, Math.min(REF_W, Math.round(Number(r.x) || 0)));
    const y = Math.max(-REF_H, Math.min(REF_H, Math.round(Number(r.y) || 0)));
    return { x, y, w, h };
  }

  function getRectFor(state, kind) {
    const raw = kind === 'border'
      ? (state.theme && state.theme.border && state.theme.border.rect)
      : (state.theme && state.theme.background && state.theme.background.rect);
    return clampRect(raw || { x: 0, y: 0, w: REF_W, h: REF_H });
  }

  function setRectFor(kind, rect, immediate) {
    const clean = clampRect(rect);
    bus.updateState((st) => {
      if (kind === 'border') {
        st.theme.border.rect = clean;
      } else {
        st.theme.background.rect = clean;
      }
    }, { immediate: immediate !== false });
  }

  function setActiveTool(tool) {
    activeTool = tool;
    document.querySelectorAll('[data-edit-tool]').forEach((btn) => {
      const isToolbarBtn = btn.closest('.editor-tool-bar');
      if (isToolbarBtn) {
        btn.classList.toggle('btn-primary', btn.dataset.editTool === tool);
      }
    });

    if (tool === 'off') {
      overlay.style.display = 'none';
      lblHint.textContent = 'Wybierz narzędzie, aby przeciągać lub skalować w dowolnym kierunku.';
    } else if (tool === 'border') {
      overlay.style.display = 'block';
      lblHint.textContent = 'Chwyć narożniki/krawędzie ramki (poziomo, pionowo lub po przekątnej) albo przeciągnij środek.';
    } else if (tool === 'bg') {
      overlay.style.display = 'block';
      lblHint.textContent = 'Chwyć narożniki/krawędzie tła (poziomo, pionowo lub po przekątnej) albo przeciągnij środek.';
    } else if (tool === 'name') {
      overlay.style.display = 'block';
      lblHint.textContent = 'Przeciągnij etykietę z nickiem w dowolne miejsce na tle (drag & drop).';
    }
    syncOverlayFromState(bus.getState());
  }

  document.querySelectorAll('[data-edit-tool]').forEach((btn) => {
    btn.addEventListener('click', () => setActiveTool(btn.dataset.editTool));
  });

  function syncOverlayFromState(state) {
    // Sync Alert controls
    const al = state.alerts || {};
    chkAlertsEnabled.checked = al.enabled !== false;
    selAlertsMode.value = al.displayMode === 'text-only' ? 'text-only' : 'full';
    selAlertsMode.disabled = al.enabled === false;

    // Sync Border & Background numeric inputs (only if not actively focused)
    const bRect = getRectFor(state, 'border');
    if (document.activeElement !== inpBorderW) inpBorderW.value = bRect.w;
    if (document.activeElement !== inpBorderH) inpBorderH.value = bRect.h;
    if (document.activeElement !== inpBorderX) inpBorderX.value = bRect.x;
    if (document.activeElement !== inpBorderY) inpBorderY.value = bRect.y;

    const bgRect = getRectFor(state, 'bg');
    if (document.activeElement !== inpBgW) inpBgW.value = bgRect.w;
    if (document.activeElement !== inpBgH) inpBgH.value = bgRect.h;
    if (document.activeElement !== inpBgX) inpBgX.value = bgRect.x;
    if (document.activeElement !== inpBgY) inpBgY.value = bgRect.y;

    // Sync Streamer Name position display
    const bg = (state.theme && state.theme.background) || {};
    const xy = bg.namePosXY || { enabled: false, xPct: 50, yPct: bg.namePos === 'top' ? 6 : 92 };
    if (xy.enabled) {
      selNamePos.value = 'custom';
      lblNameXy.textContent = `Pozycja własna: X ${Math.round(xy.xPct)}% · Y ${Math.round(xy.yPct)}%`;
    } else {
      selNamePos.value = bg.namePos === 'top' ? 'top' : 'bottom';
      lblNameXy.textContent = bg.namePos === 'top' ? 'Pozycja: Góra (środek)' : 'Pozycja: Dół (środek)';
    }

    // Render interactive overlay handles on phone-frame
    applyViewportAutoFit(state);
    if (activeTool === 'border' || activeTool === 'bg') {
      const r = activeTool === 'border' ? bRect : bgRect;
      rectBox.style.display = 'block';
      nameHandle.style.display = 'none';
      rectBox.classList.toggle('mode-bg', activeTool === 'bg');
      rectBox.style.left = ((r.x / REF_W) * 100).toFixed(2) + '%';
      rectBox.style.top = ((r.y / REF_H) * 100).toFixed(2) + '%';
      rectBox.style.width = ((r.w / REF_W) * 100).toFixed(2) + '%';
      rectBox.style.height = ((r.h / REF_H) * 100).toFixed(2) + '%';
      dimPill.textContent = `${activeTool === 'border' ? 'Ramka' : 'Tło'}: ${r.w} × ${r.h} px`;
    } else if (activeTool === 'name') {
      rectBox.style.display = 'none';
      nameHandle.style.display = 'block';
      const xp = xy.enabled ? Number(xy.xPct) : 50;
      const yp = xy.enabled ? Number(xy.yPct) : (bg.namePos === 'top' ? 6 : 92);
      // Map name position relative to bgRect inside the 1080x1920 preview world!
      const bgLeftPct = (bgRect.x / REF_W) * 100;
      const bgTopPct = (bgRect.y / REF_H) * 100;
      const bgWPct = (bgRect.w / REF_W) * 100;
      const bgHPct = (bgRect.h / REF_H) * 100;
      const worldX = bgLeftPct + (Math.max(4, Math.min(96, xp || 50)) / 100) * bgWPct;
      const worldY = bgTopPct + (Math.max(4, Math.min(96, yp || 92)) / 100) * bgHPct;
      nameHandle.style.left = worldX.toFixed(2) + '%';
      nameHandle.style.top = worldY.toFixed(2) + '%';
      namePreview.textContent = (state.streamerName || '@szopozegar').trim() || '@szopozegar';
    }
  }

  // ==================== ALERT ON/OFF & TEXT-ONLY ====================
  chkAlertsEnabled.addEventListener('change', () => {
    bus.updateState((st) => {
      st.alerts.enabled = chkAlertsEnabled.checked;
    }, { immediate: true });
  });

  selAlertsMode.addEventListener('change', () => {
    bus.updateState((st) => {
      st.alerts.displayMode = selAlertsMode.value === 'text-only' ? 'text-only' : 'full';
    }, { immediate: true });
  });

  // ==================== NUMERIC SIZE INPUTS ====================
  function bindRectInputs(kind, wEl, hEl, xEl, yEl, resetBtn) {
    const commit = () => {
      setRectFor(kind, {
        w: Number(wEl.value),
        h: Number(hEl.value),
        x: Number(xEl.value),
        y: Number(yEl.value)
      });
    };
    [wEl, hEl, xEl, yEl].forEach((el) => el.addEventListener('input', commit));
    resetBtn.addEventListener('click', () => setRectFor(kind, { x: 0, y: 0, w: REF_W, h: REF_H }));
  }

  bindRectInputs('border', inpBorderW, inpBorderH, inpBorderX, inpBorderY, btnBorderReset);
  bindRectInputs('bg', inpBgW, inpBgH, inpBgX, inpBgY, btnBgReset);

  // ==================== POINTER DRAG & 8-WAY FREE-FORM RESIZE ====================
  rectBox.addEventListener('pointerdown', (e) => {
    if (activeTool !== 'border' && activeTool !== 'bg') return;
    e.preventDefault();
    const dir = e.target && e.target.dataset && e.target.dataset.dir ? e.target.dataset.dir : 'move';
    const worldBounds = previewWorld.getBoundingClientRect();
    const startRect = getRectFor(bus.getState(), activeTool);
    dragOp = {
      type: 'rect',
      kind: activeTool,
      dir,
      startX: e.clientX,
      startY: e.clientY,
      startRect,
      frameW: Math.max(1, worldBounds.width),
      frameH: Math.max(1, worldBounds.height)
    };
    rectBox.setPointerCapture(e.pointerId);
  });

  nameHandle.addEventListener('pointerdown', (e) => {
    if (activeTool !== 'name') return;
    e.preventDefault();
    const worldBounds = previewWorld.getBoundingClientRect();
    const bgRect = getRectFor(bus.getState(), 'bg');
    dragOp = {
      type: 'name',
      bgLeft: worldBounds.left + (bgRect.x / REF_W) * worldBounds.width,
      bgTop: worldBounds.top + (bgRect.y / REF_H) * worldBounds.height,
      bgW: Math.max(1, (bgRect.w / REF_W) * worldBounds.width),
      bgH: Math.max(1, (bgRect.h / REF_H) * worldBounds.height)
    };
    nameHandle.setPointerCapture(e.pointerId);
  });

  window.addEventListener('pointermove', (e) => {
    if (!dragOp) return;

    if (dragOp.type === 'name') {
      const xp = Math.max(4, Math.min(96, ((e.clientX - dragOp.bgLeft) / dragOp.bgW) * 100));
      const yp = Math.max(4, Math.min(96, ((e.clientY - dragOp.bgTop) / dragOp.bgH) * 100));
      bus.updateState((st) => {
        st.theme.background.namePosXY = {
          enabled: true,
          xPct: Number(xp.toFixed(1)),
          yPct: Number(yp.toFixed(1))
        };
      }, { immediate: false });
      return;
    }

    if (dragOp.type === 'rect') {
      const dx = ((e.clientX - dragOp.startX) / dragOp.frameW) * REF_W;
      const dy = ((e.clientY - dragOp.startY) / dragOp.frameH) * REF_H;
      const r = Object.assign({}, dragOp.startRect);
      const d = dragOp.dir;

      if (d === 'move') {
        r.x = Math.round(dragOp.startRect.x + dx);
        r.y = Math.round(dragOp.startRect.y + dy);
      } else {
        if (d.includes('e')) {
          r.w = Math.max(MIN_SIZE, Math.round(dragOp.startRect.w + dx));
        }
        if (d.includes('s')) {
          r.h = Math.max(MIN_SIZE, Math.round(dragOp.startRect.h + dy));
        }
        if (d.includes('w')) {
          const newW = Math.max(MIN_SIZE, Math.round(dragOp.startRect.w - dx));
          r.x = Math.round(dragOp.startRect.x + (dragOp.startRect.w - newW));
          r.w = newW;
        }
        if (d.includes('n')) {
          const newH = Math.max(MIN_SIZE, Math.round(dragOp.startRect.h - dy));
          r.y = Math.round(dragOp.startRect.y + (dragOp.startRect.h - newH));
          r.h = newH;
        }
      }
      setRectFor(dragOp.kind, r, false);
    }
  });

  window.addEventListener('pointerup', () => {
    if (dragOp) {
      // Flush final drag position immediately to server (eliminates out-of-order POST race!)
      bus.updateState(() => {}, { immediate: true });
      dragOp = null;
    }
  });

  bus.onMessage((msg) => {
    if (msg.type === 'state_update' && msg.state) {
      syncOverlayFromState(msg.state);
    }
  });

  syncOverlayFromState(bus.getState());
})();
