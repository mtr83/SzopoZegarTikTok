/**
 * Universal SzopoZegar Widget Renderer (js/szopozegar-renderer.js)
 * Renders either the built-in Classic Raccoon & Cake theme ('classic-raccoon')
 * or any AI-generated Animation Pack (packs/<id>/pack.json) inside layer-szopozegar.html.
 * Supports 4 depletion modes: bite-left-to-right, drain-top-to-bottom, melt-shrink, radial-slices.
 */
(function (global) {
  'use strict';

  const CLASSIC_RACCOON_PACK = {
    id: 'classic-raccoon',
    name: 'Domyślny SzopoZegar (Szop i ciasto)',
    builtin: true,
    status: 'verified',
    stage: { width: 456, height: 264 },
    timerDefaults: {
      statusLabel: 'Pozostały czas ciasta',
      endText: 'CIASTO ZJEDZONE!'
    },
    layers: {
      characterBase: { src: 'raccoon.png', x: 16, y: 14, w: 210, h: 244, z: 3 },
      animatedPart:  { src: 'paw.png', x: 118, y: 139, w: 92, h: 50, z: 4, pivot: '4px 28px' },
      consumableBase:{ src: 'cake-plate.png', x: 224, y: 65, w: 216, h: 189, z: 1 },
      consumableFill:{ src: 'cake-body.png', x: 224, y: 65, w: 216, h: 189, z: 2, depleteMode: 'bite-left-to-right', bounds: { start: 0.105, end: 0.895 } }
    },
    animations: {
      idleReach: { durationSec: 3.0, translateX: 0, translateY: 0, rotateDeg: -10, scaleX: 1.18 },
      excitedBounce: { durationSec: 0.42, jumpPx: 14 }
    }
  };

  function buildBitePath(cutX) {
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

  function buildRadialSlicePath(ratio) {
    // Clockwise remaining sector centered at (0.5, 0.5), starting at 12 o'clock (-90deg)
    const r = 0.72;
    const angle = Math.max(0.01, Math.min(0.999, ratio)) * Math.PI * 2;
    const startAngle = -Math.PI / 2;
    const endAngle = startAngle + angle;
    const x1 = 0.5 + r * Math.cos(startAngle);
    const y1 = 0.5 + r * Math.sin(startAngle);
    const x2 = 0.5 + r * Math.cos(endAngle);
    const y2 = 0.5 + r * Math.sin(endAngle);
    const largeArc = angle > Math.PI ? 1 : 0;
    return `M 0.5 0.5 L ${x1.toFixed(4)} ${y1.toFixed(4)} A ${r} ${r} 0 ${largeArc} 1 ${x2.toFixed(4)} ${y2.toFixed(4)} Z`;
  }

  function resolveAssetUrl(src, cacheTag) {
    if (!src) return '';
    if (src.startsWith('data:') || src.startsWith('blob:') || src.startsWith('http://') || src.startsWith('https://')) {
      return src;
    }
    if (!cacheTag) return src;
    return src + (src.includes('?') ? '&' : '?') + 'v=' + encodeURIComponent(cacheTag);
  }

  function createRenderer(els) {
    let activePackKey = '';
    let activeManifest = CLASSIC_RACCOON_PACK;

    function clearInlinePackStyles() {
      els.widgetRoot.classList.remove('custom-pack-mode');
      els.stageEl.style.width = '';
      els.stageEl.style.height = '';
      [els.raccoonWrap, els.pawWrap, els.cakeShadow].forEach((el) => {
        if (!el) return;
        el.style.left = '';
        el.style.top = '';
        el.style.bottom = '';
        el.style.width = '';
        el.style.height = '';
        el.style.zIndex = '';
        el.style.transformOrigin = '';
      });
      if (els.cakeWrap) {
        els.cakeWrap.style.transform = '';
        els.cakeWrap.style.transformOrigin = '';
      }
      els.widgetRoot.style.removeProperty('--pack-reach-dur');
      els.widgetRoot.style.removeProperty('--pack-reach-tx');
      els.widgetRoot.style.removeProperty('--pack-reach-ty');
      els.widgetRoot.style.removeProperty('--pack-reach-rot');
      els.widgetRoot.style.removeProperty('--pack-reach-sx');
      els.widgetRoot.style.removeProperty('--pack-jump-px');
    }

    function applyPack(manifest) {
      const m = (manifest && manifest.id && manifest.id !== 'classic-raccoon') ? manifest : CLASSIC_RACCOON_PACK;
      const key = `${m.id}|${m.updatedAtMs || 0}|${JSON.stringify(m.layers || {})}|${JSON.stringify(m.animations || {})}`;
      if (key === activePackKey) return m;
      activePackKey = key;
      activeManifest = m;

      if (m.id === 'classic-raccoon') {
        clearInlinePackStyles();
        if (els.raccoonImg.getAttribute('src') !== 'raccoon.png') els.raccoonImg.src = 'raccoon.png';
        if (els.pawImg.getAttribute('src') !== 'paw.png') els.pawImg.src = 'paw.png';
        if (els.cakePlateImg.getAttribute('src') !== 'cake-plate.png') els.cakePlateImg.src = 'cake-plate.png';
        if (els.cakeImg.getAttribute('src') !== 'cake-body.png') els.cakeImg.src = 'cake-body.png';
        els.cakePlateImg.style.display = 'block';
        return m;
      }

      const v = m.updatedAtMs || Date.now();
      const stage = m.stage || { width: 456, height: 264 };
      const layers = m.layers || {};
      const cBase = layers.characterBase || {};
      const aPart = layers.animatedPart || {};
      const conBase = layers.consumableBase || {};
      const conFill = layers.consumableFill || {};
      const anim = m.animations || {};
      const reach = anim.idleReach || {};
      const bounce = anim.excitedBounce || {};

      els.widgetRoot.classList.add('custom-pack-mode');
      els.stageEl.style.width = `${Number(stage.width) || 456}px`;
      els.stageEl.style.height = `${Number(stage.height) || 264}px`;

      // Character base
      els.raccoonWrap.style.left = `${Number(cBase.x) || 16}px`;
      els.raccoonWrap.style.top = `${Number(cBase.y) || 14}px`;
      els.raccoonWrap.style.bottom = 'auto';
      els.raccoonWrap.style.width = `${Number(cBase.w) || 200}px`;
      els.raccoonWrap.style.height = `${Number(cBase.h) || 220}px`;
      els.raccoonWrap.style.zIndex = String(cBase.z ?? 3);
      els.raccoonImg.src = resolveAssetUrl(cBase.src || 'raccoon.png', v);

      // Animated part (positioned relative to raccoonWrap!)
      const relX = (Number(aPart.x) || 140) - (Number(cBase.x) || 16);
      const relY = (Number(aPart.y) || 110) - (Number(cBase.y) || 14);
      els.pawWrap.style.left = `${relX}px`;
      els.pawWrap.style.top = `${relY}px`;
      els.pawWrap.style.width = `${Number(aPart.w) || 96}px`;
      els.pawWrap.style.height = `${Number(aPart.h) || 64}px`;
      els.pawWrap.style.zIndex = String(aPart.z ?? 4);
      els.pawWrap.style.transformOrigin = aPart.pivot || '12% 55%';
      els.pawImg.src = resolveAssetUrl(aPart.src || 'paw.png', v);

      // Consumable container (base + fill)
      const cx = Number(conFill.x ?? conBase.x ?? 232);
      const cy = Number(conFill.y ?? conBase.y ?? 58);
      const cw = Number(conFill.w ?? conBase.w ?? 206);
      const ch = Number(conFill.h ?? conBase.h ?? 186);
      els.cakeShadow.style.left = `${cx}px`;
      els.cakeShadow.style.top = `${cy}px`;
      els.cakeShadow.style.bottom = 'auto';
      els.cakeShadow.style.width = `${cw}px`;
      els.cakeShadow.style.height = `${ch}px`;
      els.cakeShadow.style.zIndex = String(conBase.z ?? 2);

      if (conBase.src) {
        els.cakePlateImg.style.display = 'block';
        els.cakePlateImg.src = resolveAssetUrl(conBase.src, v);
      } else {
        els.cakePlateImg.style.display = 'none';
      }
      els.cakeImg.src = resolveAssetUrl(conFill.src || 'cake-body.png', v);

      // Animation variables
      els.widgetRoot.style.setProperty('--pack-reach-dur', `${Math.max(0.8, Number(reach.durationSec) || 2.6)}s`);
      els.widgetRoot.style.setProperty('--pack-reach-tx', `${Number(reach.translateX ?? 20)}px`);
      els.widgetRoot.style.setProperty('--pack-reach-ty', `${Number(reach.translateY ?? -4)}px`);
      els.widgetRoot.style.setProperty('--pack-reach-rot', `${Number(reach.rotateDeg ?? -8)}deg`);
      els.widgetRoot.style.setProperty('--pack-reach-sx', String(Number(reach.scaleX ?? 1.08)));
      els.widgetRoot.style.setProperty('--pack-jump-px', `-${Math.abs(Number(bounce.jumpPx ?? 14))}px`);

      return m;
    }

    function applyDepletion(ratio) {
      const clamped = Math.max(0, Math.min(1, Number(ratio) || 0));
      const fill = (activeManifest.layers && activeManifest.layers.consumableFill) || {};
      const mode = fill.depleteMode || 'bite-left-to-right';
      const bounds = fill.bounds || { start: 0.105, end: 0.895 };

      els.cakeWrap.style.transform = '';
      els.cakeWrap.style.transformOrigin = 'bottom center';

      if (clamped >= 0.999) {
        els.cakeWrap.style.clipPath = 'none';
        els.cakeWrap.style.opacity = '1';
        return;
      }
      if (clamped <= 0) {
        els.cakeWrap.style.clipPath = 'inset(100% 0 0 0)';
        els.cakeWrap.style.opacity = '0';
        return;
      }

      els.cakeWrap.style.opacity = '1';

      if (mode === 'drain-top-to-bottom') {
        const start = Number(bounds.start ?? 0.12);
        const end = Number(bounds.end ?? 0.90);
        const cutPct = (start + (1 - clamped) * (end - start)) * 100;
        els.cakeWrap.style.clipPath = `inset(${cutPct.toFixed(2)}% 0 0 0)`;
      } else if (mode === 'melt-shrink') {
        const scaleY = 0.15 + clamped * 0.85;
        const scaleX = 1 + (1 - clamped) * 0.12;
        els.cakeWrap.style.clipPath = 'none';
        els.cakeWrap.style.transform = `scale(${scaleX.toFixed(3)}, ${scaleY.toFixed(3)})`;
      } else if (mode === 'radial-slices') {
        els.cakeBitePath.setAttribute('d', buildRadialSlicePath(clamped));
        els.cakeWrap.style.clipPath = 'url(#cake-bite-clip)';
      } else {
        // Default: bite-left-to-right
        const start = Number(bounds.start ?? 0.105);
        const end = Number(bounds.end ?? 0.895);
        const cutX = start + (1 - clamped) * (end - start);
        els.cakeBitePath.setAttribute('d', buildBitePath(cutX));
        els.cakeWrap.style.clipPath = 'url(#cake-bite-clip)';
      }
    }

    function measureGeometry() {
      const rectOf = (el) => {
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return { x: r.left, y: r.top, w: r.width, h: r.height, right: r.right, bottom: r.bottom };
      };
      const imgInfo = (img) => ({
        src: img ? (img.getAttribute('src') || '') : '',
        complete: !!(img && img.complete),
        naturalWidth: img ? img.naturalWidth : 0,
        naturalHeight: img ? img.naturalHeight : 0
      });
      return {
        packId: activeManifest.id,
        stage: rectOf(els.stageEl),
        character: rectOf(els.raccoonWrap),
        animatedPart: rectOf(els.pawWrap),
        consumable: rectOf(els.cakeShadow),
        consumableFill: rectOf(els.cakeWrap),
        timerBox: rectOf(els.timerBox),
        paused: els.widgetRoot.classList.contains('paused-state'),
        clipPath: els.cakeWrap.style.clipPath || 'none',
        opacity: els.cakeWrap.style.opacity || '1',
        images: {
          characterBase: imgInfo(els.raccoonImg),
          animatedPart: imgInfo(els.pawImg),
          consumableBase: imgInfo(els.cakePlateImg),
          consumableFill: imgInfo(els.cakeImg)
        }
      };
    }

    return {
      applyPack,
      applyDepletion,
      measureGeometry,
      getActiveManifest: () => activeManifest
    };
  }

  global.SzopoRenderer = {
    CLASSIC_RACCOON_PACK,
    createRenderer
  };
})(window);
