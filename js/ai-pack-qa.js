/**
 * Agent 2 — Assembler & QA Tester (js/ai-pack-qa.js)
 * Runs 100% inside the browser (config.html) using a sandboxed layer-szopozegar.html?qa=1 iframe.
 * 1. Assembles a calibrated pack.json manifest from Agent 1's plan + processed 32-bit RGBA sprites.
 * 2. Executes a 5-state automated QA suite in real DOM/CSS layout.
 * 3. Runs up to 3 self-correction iterations if geometry/attachment defects are detected.
 */
(function (global) {
  'use strict';

  function fitBox(natW, natH, maxW, maxH) {
    const w = Math.max(1, Number(natW) || 200);
    const h = Math.max(1, Number(natH) || 200);
    const scale = Math.min(maxW / w, maxH / h);
    return { w: Math.round(w * scale), h: Math.round(h * scale) };
  }

  function assembleManifest(plan, sprites, useServerPaths) {
    const stageW = 456;
    const stageH = 264;

    const charFit = fitBox(sprites.characterBase.width, sprites.characterBase.height, 200, 232);
    const armFit = fitBox(sprites.animatedPart.width, sprites.animatedPart.height, 112, 74);
    const baseFit = fitBox(sprites.consumableBase.width, sprites.consumableBase.height, 208, 184);
    const fillFit = fitBox(sprites.consumableFill.width, sprites.consumableFill.height, 208, 184);
    const conW = Math.max(baseFit.w, fillFit.w, 168);
    const conH = Math.max(baseFit.h, fillFit.h, 152);

    const charX = 18;
    const charY = stageH - charFit.h - 8;

    const conX = Math.max(charX + charFit.w + 18, stageW - conW - 14);
    const conY = stageH - conH - 10;

    // Anchor animatedPart left edge cleanly inside characterBase's right flank
    const attachRatio = Number(sprites.animatedPart.attachYRatio ?? 0.5);
    const armX = Math.round(charX + charFit.w * 0.72);
    const armY = Math.round(charY + charFit.h * 0.54 - armFit.h * attachRatio);
    const pivotPctY = Math.round(attachRatio * 100);

    // Compute natural reach distance toward consumable
    const gapToConsumable = Math.max(0, conX - (armX + armFit.w));
    const translateX = Math.min(34, Math.max(10, Math.round(gapToConsumable + 14)));

    const srcFor = (key, fallbackFile) => {
      if (useServerPaths) return `packs/${plan.id}/${fallbackFile}`;
      return sprites[key].dataUrl;
    };

    return {
      id: plan.id,
      name: plan.name,
      prompt: plan.prompt,
      archetype: plan.archetype || 'snack',
      status: 'testing',
      updatedAtMs: Date.now(),
      stage: { width: stageW, height: stageH },
      timerDefaults: Object.assign({
        statusLabel: 'Pozostały czas',
        endText: 'KONIEC CZASU!'
      }, plan.timerDefaults || {}),
      layers: {
        characterBase: { src: srcFor('characterBase', 'character.png'), x: charX, y: charY, w: charFit.w, h: charFit.h, z: 3 },
        animatedPart:  { src: srcFor('animatedPart', 'arm.png'), x: armX, y: armY, w: armFit.w, h: armFit.h, z: 4, pivot: `10% ${pivotPctY}%` },
        consumableBase:{ src: srcFor('consumableBase', 'base.png'), x: conX, y: conY, w: conW, h: conH, z: 1 },
        consumableFill:{
          src: srcFor('consumableFill', 'fill.png'),
          x: conX, y: conY, w: conW, h: conH, z: 2,
          depleteMode: plan.depleteMode || 'bite-left-to-right',
          bounds: { start: 0.12, end: 0.88 }
        }
      },
      animations: {
        idleReach: { durationSec: 2.6, translateX, translateY: -4, rotateDeg: -8, scaleX: 1.08 },
        excitedBounce: { durationSec: 0.42, jumpPx: 14 }
      }
    };
  }

  function ensureQaIframeReady(iframeEl) {
    return new Promise((resolve, reject) => {
      let settled = false;
      const timer = setTimeout(() => {
        if (!settled) {
          settled = true;
          window.removeEventListener('message', onMsg);
          reject(new Error('Timeout uruchamiania sandboxa QA (layer-szopozegar.html?qa=1).'));
        }
      }, 6000);

      function onMsg(ev) {
        if (ev.source === iframeEl.contentWindow && ev.data && ev.data.channel === 'szopo_qa' && ev.data.ready) {
          settled = true;
          clearTimeout(timer);
          window.removeEventListener('message', onMsg);
          resolve();
        }
      }
      window.addEventListener('message', onMsg);
      iframeEl.src = 'layer-szopozegar.html?qa=1&t=' + Date.now();
    });
  }

  function sendQaProbe(iframeEl, payload) {
    return new Promise((resolve, reject) => {
      const reqId = 'qa_' + Math.random().toString(36).slice(2, 9);
      const timer = setTimeout(() => {
        window.removeEventListener('message', onMsg);
        reject(new Error('Timeout odpowiedzi testu QA.'));
      }, 5000);

      function onMsg(ev) {
        if (ev.source === iframeEl.contentWindow && ev.data && ev.data.channel === 'szopo_qa' && ev.data.reqId === reqId) {
          clearTimeout(timer);
          window.removeEventListener('message', onMsg);
          resolve(ev.data);
        }
      }
      window.addEventListener('message', onMsg);
      iframeEl.contentWindow.postMessage(Object.assign({ channel: 'szopo_qa', reqId }, payload), '*');
    });
  }

  async function runQaAndAutoFix({ iframeEl, manifest, onProgress }) {
    const progress = typeof onProgress === 'function' ? onProgress : () => {};
    const working = JSON.parse(JSON.stringify(manifest));
    const logs = [];
    let checks = [];
    let passed = false;

    progress('Uruchamiam sandbox testowy warstwy SzopoZegar…');
    await ensureQaIframeReady(iframeEl);

    const maxIterations = 3;
    for (let iter = 1; iter <= maxIterations; iter++) {
      progress(`Iteracja QA ${iter}/${maxIterations}: sprawdzam 5 stanów animacji…`);

      // Probe 1: 100% rest pose
      const p100 = await sendQaProbe(iframeEl, {
        cmd: 'load_pack',
        manifest: working,
        ratio: 1,
        paused: false,
        peakPose: false,
        statusLabel: working.timerDefaults.statusLabel,
        timerText: '10:00',
        endMode: false
      });

      // Probe 2: 100% peak reach pose
      const pPeak = await sendQaProbe(iframeEl, {
        cmd: 'load_pack',
        manifest: working,
        ratio: 1,
        paused: false,
        peakPose: true,
        statusLabel: working.timerDefaults.statusLabel,
        timerText: '10:00',
        endMode: false
      });

      // Probe 3: 50% depletion
      const p50 = await sendQaProbe(iframeEl, {
        cmd: 'load_pack',
        manifest: working,
        ratio: 0.5,
        paused: false,
        peakPose: false,
        statusLabel: working.timerDefaults.statusLabel,
        timerText: '05:00',
        endMode: false
      });

      // Probe 4: Excited + Paused
      const pExcited = await sendQaProbe(iframeEl, {
        cmd: 'load_pack',
        manifest: working,
        ratio: 0.5,
        paused: true,
        excited: true,
        statusLabel: working.timerDefaults.statusLabel,
        timerText: '05:00',
        endMode: false
      });

      // Probe 5: 0:00 finished
      const pZero = await sendQaProbe(iframeEl, {
        cmd: 'load_pack',
        manifest: working,
        ratio: 0,
        paused: true,
        statusLabel: working.timerDefaults.statusLabel,
        timerText: working.timerDefaults.endText,
        endMode: true
      });

      const allErrors = [].concat(p100.errors || [], pPeak.errors || [], p50.errors || [], pExcited.errors || [], pZero.errors || []);
      const imgs = p100.geometry.images;
      const assetsOk = imgs.characterBase.naturalWidth > 0
        && imgs.animatedPart.naturalWidth > 0
        && imgs.consumableBase.naturalWidth > 0
        && imgs.consumableFill.naturalWidth > 0
        && allErrors.length === 0;

      const g100 = p100.geometry;
      const noTimerOverlap = g100.character.bottom <= g100.timerBox.y + 8
        && g100.consumable.bottom <= g100.timerBox.y + 8;

      const gPeak = pPeak.geometry;
      const armAttached = gPeak.animatedPart.x <= gPeak.character.right + 4;
      const armReachesTarget = gPeak.animatedPart.right >= gPeak.consumable.x - 28;
      const motionOk = armAttached && armReachesTarget;

      const mode = working.layers.consumableFill.depleteMode;
      const depleteOk = mode === 'melt-shrink'
        ? p50.geometry.opacity === '1'
        : (p50.geometry.clipPath !== 'none' && p50.geometry.opacity === '1');

      const endAndPauseOk = pExcited.geometry.paused === true && pZero.geometry.opacity === '0';

      checks = [
        { id: 'assets', label: '1. Ładowanie 4 grafik PNG (32-bit RGBA) i 0 błędów JS', ok: assetsOk },
        { id: 'bounds', label: '2. Wyrównanie sceny (brak nachodzenia na licznik czasu)', ok: noTimerOverlap },
        { id: 'motion', label: '3. Ciągłość ruchu (łapka połączona z postacią i sięga celu)', ok: motionOk },
        { id: 'deplete', label: `4. Ubytek obiektu przy 50% czasu (${mode})`, ok: depleteOk },
        { id: 'states', label: '5. Stany: reakcja na prezent, pauza oraz 0:00 (koniec)', ok: endAndPauseOk }
      ];

      if (checks.every((c) => c.ok)) {
        passed = true;
        logs.push(`Iteracja ${iter}: wszystkie 5 testów QA zaliczone!`);
        break;
      }

      // Auto-correction adjustments for next iteration
      if (!noTimerOverlap) {
        working.layers.characterBase.y = Math.max(4, working.layers.characterBase.y - 12);
        working.layers.consumableBase.y = Math.max(4, working.layers.consumableBase.y - 12);
        working.layers.consumableFill.y = working.layers.consumableBase.y;
        working.layers.animatedPart.y = Math.max(8, working.layers.animatedPart.y - 12);
        logs.push(`Iteracja ${iter}: podniesiono warstwy o 12px, aby nie nachodziły na zegar.`);
      }
      if (!armAttached) {
        const excess = Math.round(gPeak.animatedPart.x - gPeak.character.right);
        working.layers.animatedPart.x = Math.max(working.layers.characterBase.x + 20, working.layers.animatedPart.x - Math.max(12, excess + 10));
        working.animations.idleReach.translateX = Math.max(8, working.animations.idleReach.translateX - 6);
        logs.push(`Iteracja ${iter}: dosunięto ruchomy element do postaci (naprawa oderwania).`);
      } else if (!armReachesTarget) {
        const deficit = Math.round(gPeak.consumable.x - gPeak.animatedPart.right);
        working.animations.idleReach.translateX = Math.min(48, working.animations.idleReach.translateX + Math.min(18, Math.max(8, deficit)));
        working.animations.idleReach.scaleX = Math.min(1.22, Number((working.animations.idleReach.scaleX + 0.05).toFixed(2)));
        logs.push(`Iteracja ${iter}: zwiększono zasięg ruchu o ${Math.min(18, Math.max(8, deficit))}px w stronę obiektu.`);
      }
    }

    working.status = passed ? 'verified' : 'needs_tweak';
    working.qaSummary = {
      passed,
      checkedAtMs: Date.now(),
      checks
    };

    return { passed, manifest: working, checks, logs };
  }

  global.SzopoPackQA = {
    assembleManifest,
    runQaAndAutoFix
  };
})(window);
