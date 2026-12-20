/**
 * Adaptive Dropdown & 2-Agent AI Animation Pack Wizard Controller (js/config-pack-wizard.js)
 * Connects the SzopoZegar mode dropdown in config.html to:
 * - Default Classic Raccoon mode
 * - Agent 1 (Animation Planner) -> Nano Banana (Free 2x2 Assistant OR Optional Google AI Studio API)
 * - 2x2 Sprite Sheet Cutter & 32-bit RGBA Background Remover
 * - Agent 2 (Assembler & 5-state Sandboxed Iframe QA Tester)
 * - Saved Packs Library (/api/v2/packs) with live switching & quick fine-tune sliders
 */
(function () {
  'use strict';

  const bus = window.SzopoState.createBus('config-pack-wizard');
  const { escapeHtml } = window.SzopoSanitize;
  const planner = window.SzopoPackPlanner;
  const processor = window.SzopoSpriteProcessor;
  const qaAgent = window.SzopoPackQA;

  const selMode = document.getElementById('sel-widget-mode');
  const optgrpSaved = document.getElementById('optgrp-saved-packs');
  const viewDefault = document.getElementById('pack-view-default');
  const viewSaved = document.getElementById('pack-view-saved');
  const viewWizard = document.getElementById('pack-view-wizard');
  const guideManual = document.getElementById('wizard-guide-manual');
  const guideAuto = document.getElementById('wizard-guide-auto');
  const autoGenWrap = document.getElementById('pack-auto-gen-wrap');
  const btnAutoGen = document.getElementById('btn-pack-auto-gen');
  const lblAutoGenHint = document.getElementById('lbl-auto-gen-hint');
  const inpGeminiKey = document.getElementById('inp-gemini-key');
  const btnSaveKey = document.getElementById('btn-save-gemini-key');

  const inpPrompt = document.getElementById('inp-pack-prompt');
  const btnPlan = document.getElementById('btn-pack-plan');
  const planOutput = document.getElementById('pack-plan-output');
  const planSummary = document.getElementById('pack-plan-summary');
  const txtNbPrompt = document.getElementById('txt-nb-prompt');
  const btnCopyPrompt = document.getElementById('btn-copy-nb-prompt');

  const dropZone = document.getElementById('drop-nb-sheet');
  const inpFile = document.getElementById('inp-nb-file');
  const btnDemoSheet = document.getElementById('btn-pack-demo-sheet');
  const lblSpriteStatus = document.getElementById('lbl-sprite-status');
  const wizardThumbs = document.getElementById('wizard-sprite-thumbs');

  const btnQaRun = document.getElementById('btn-pack-qa-run');
  const lblQaProgress = document.getElementById('lbl-qa-progress');
  const qaChecksList = document.getElementById('qa-checks-list');
  const qaSandboxFrame = document.getElementById('qa-sandbox-frame');

  const lblSavedName = document.getElementById('lbl-saved-pack-name');
  const badgeSavedQa = document.getElementById('badge-saved-pack-qa');
  const lblSavedMeta = document.getElementById('lbl-saved-pack-meta');
  const savedThumbs = document.getElementById('saved-pack-thumbs');
  const rngArmX = document.getElementById('rng-pack-arm-x');
  const rngArmY = document.getElementById('rng-pack-arm-y');
  const valArmX = document.getElementById('val-pack-arm-x');
  const valArmY = document.getElementById('val-pack-arm-y');
  const btnSavedApplyLabels = document.getElementById('btn-saved-pack-apply-labels');
  const btnSavedDelete = document.getElementById('btn-saved-pack-delete');

  let savedPacks = [];
  let currentPlan = null;
  let processedSprites = null;
  let savedBaseArmPos = { x: 0, y: 0 };

  function updateAutoApiButtonState() {
    const key = String((bus.getState().aiStudio && bus.getState().aiStudio.apiKey) || inpGeminiKey.value || '').trim();
    const hasKey = key.length >= 10;
    const hasPlan = !!currentPlan;
    btnAutoGen.disabled = !(hasKey && hasPlan);
    if (!hasKey) {
      lblAutoGenHint.textContent = 'Opcja wyszarzona — wklej opcjonalny klucz Google AI Studio powyżej lub użyj darmowego wklejenia poniżej.';
    } else if (!hasPlan) {
      lblAutoGenHint.textContent = 'Klucz zapisany ✓ — najpierw kliknij „Zaplanuj” w Kroku 1, aby odblokować generowanie.';
    } else {
      lblAutoGenHint.textContent = 'Gotowe! Kliknij, aby wygenerować siatkę 2×2 przez Nano Banana API (w razie limitu użyj wklejenia poniżej).';
    }
  }

  function renderSpriteThumbs(container, layersOrSprites) {
    const items = [
      { key: 'characterBase', label: 'Postać' },
      { key: 'animatedPart', label: 'Ruch' },
      { key: 'consumableBase', label: 'Podstawka' },
      { key: 'consumableFill', label: 'Ubywający' }
    ];
    container.innerHTML = items.map((it) => {
      const obj = layersOrSprites[it.key] || {};
      const src = obj.dataUrl || obj.src || '';
      return `<div class="sprite-cell"><img src="${escapeHtml(src)}" alt="${it.label}"><span>${it.label}</span></div>`;
    }).join('');
    container.style.display = 'grid';
  }

  function renderAdaptiveView(val) {
    viewDefault.style.display = 'none';
    viewSaved.style.display = 'none';
    viewWizard.style.display = 'none';

    if (val === 'default') {
      viewDefault.style.display = 'block';
    } else if (val === 'ai_manual' || val === 'ai_auto') {
      viewWizard.style.display = 'block';
      guideManual.style.display = val === 'ai_manual' ? 'block' : 'none';
      guideAuto.style.display = val === 'ai_auto' ? 'block' : 'none';
      autoGenWrap.style.display = val === 'ai_auto' ? 'block' : 'none';
      updateAutoApiButtonState();
    } else if (val.startsWith('pack:')) {
      const id = val.slice(5);
      const pack = savedPacks.find((p) => p.id === id);
      if (pack) {
        viewSaved.style.display = 'block';
        lblSavedName.textContent = pack.name || pack.id;
        badgeSavedQa.textContent = pack.status === 'verified' ? '✓ Zweryfikowany QA' : '⚠ Wymaga dostrojenia';
        badgeSavedQa.className = 'badge ' + (pack.status === 'verified' ? 'ok' : 'warn');
        const mode = (pack.layers && pack.layers.consumableFill && pack.layers.consumableFill.depleteMode) || 'bite-left-to-right';
        lblSavedMeta.textContent = `Tryb ubytku: ${mode} · Aktywny na żywo w layer-szopozegar.html`;
        renderSpriteThumbs(savedThumbs, pack.layers || {});
        savedBaseArmPos = {
          x: Number(pack.layers && pack.layers.animatedPart && pack.layers.animatedPart.x) || 140,
          y: Number(pack.layers && pack.layers.animatedPart && pack.layers.animatedPart.y) || 110
        };
        rngArmX.value = '0';
        rngArmY.value = '0';
        valArmX.textContent = '0';
        valArmY.textContent = '0';
      } else {
        viewDefault.style.display = 'block';
      }
    }
  }

  function refreshSavedDropdown(selectValueAfter) {
    optgrpSaved.innerHTML = '';
    if (!savedPacks.length) {
      const opt = document.createElement('option');
      opt.disabled = true;
      opt.textContent = '(Brak zapisanych motywów AI)';
      optgrpSaved.appendChild(opt);
    } else {
      savedPacks.forEach((p) => {
        const opt = document.createElement('option');
        opt.value = 'pack:' + p.id;
        opt.textContent = `🎨 ${p.name || p.id}${p.status === 'verified' ? ' ✓' : ''}`;
        optgrpSaved.appendChild(opt);
      });
    }
    if (selectValueAfter) {
      selMode.value = selectValueAfter;
      renderAdaptiveView(selectValueAfter);
    }
  }

  async function loadSavedPacksFromServer() {
    try {
      const resp = await fetch('/api/v2/packs', { cache: 'no-store' });
      if (resp.ok) {
        const data = await resp.json();
        savedPacks = Array.isArray(data.packs) ? data.packs : [];
      }
    } catch (_) {
      savedPacks = [];
    }
    const wp = bus.getState().widgetPack || {};
    const targetVal = (wp.mode === 'ai_pack' && wp.activePackId && savedPacks.some((p) => p.id === wp.activePackId))
      ? 'pack:' + wp.activePackId
      : 'default';
    refreshSavedDropdown(targetVal);
  }

  function activatePackInState(pack) {
    if (!pack || pack.id === 'classic-raccoon') {
      bus.updateState((st) => {
        st.widgetPack = { mode: 'default', activePackId: 'classic-raccoon', activeManifest: null };
      }, { immediate: true });
      return;
    }
    bus.updateState((st) => {
      st.widgetPack = { mode: 'ai_pack', activePackId: pack.id, activeManifest: pack };
    }, { immediate: true });
  }

  selMode.addEventListener('change', () => {
    const val = selMode.value;
    renderAdaptiveView(val);
    if (val === 'default') {
      activatePackInState(null);
    } else if (val.startsWith('pack:')) {
      const pack = savedPacks.find((p) => p.id === val.slice(5));
      if (pack) activatePackInState(pack);
    }
  });

  // Optional API Key save
  btnSaveKey.addEventListener('click', () => {
    const k = inpGeminiKey.value.trim();
    bus.updateState((st) => {
      if (!st.aiStudio) st.aiStudio = {};
      st.aiStudio.apiKey = k;
    }, { immediate: true });
    updateAutoApiButtonState();
    const old = btnSaveKey.textContent;
    btnSaveKey.textContent = k ? '✓ Zapisano' : 'Wyczyszczono';
    setTimeout(() => { btnSaveKey.textContent = old; }, 1400);
  });

  // Quick idea chips
  document.querySelectorAll('.pack-idea-chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      inpPrompt.value = chip.dataset.idea || '';
      btnPlan.click();
    });
  });

  // ==================== STEP 1: AGENT 1 (PLANNER) ====================
  btnPlan.addEventListener('click', async () => {
    const promptText = inpPrompt.value.trim() || 'uroczy kotek jedzący gorący ramen';
    inpPrompt.value = promptText;
    btnPlan.disabled = true;
    btnPlan.textContent = 'Planuję…';
    try {
      const st = bus.getState();
      const apiKey = selMode.value === 'ai_auto' ? ((st.aiStudio && st.aiStudio.apiKey) || inpGeminiKey.value.trim()) : '';
      const { plan, usedGemini } = await planner.createPlanWithOptionalGemini(promptText, st.theme, apiKey);
      currentPlan = plan;
      planOutput.style.display = 'block';
      planSummary.innerHTML = `<strong>Plan gotowy (${usedGemini ? 'Gemini Flash' : 'Lokalny Agent 1'}):</strong> „${escapeHtml(plan.name)}” · Tryb ubytku: <code>${escapeHtml(plan.depleteMode)}</code> · Elementy: ${plan.elements.map((e) => escapeHtml(e.labelPl)).join(', ')}.`;
      txtNbPrompt.value = plan.nanoBananaSheetPrompt;
      updateAutoApiButtonState();
      updateQaButtonState();
    } finally {
      btnPlan.disabled = false;
      btnPlan.innerHTML = '&#10024; Zaplanuj';
    }
  });

  btnCopyPrompt.addEventListener('click', async () => {
    if (!txtNbPrompt.value) return;
    try { await navigator.clipboard.writeText(txtNbPrompt.value); }
    catch (_) { txtNbPrompt.select(); document.execCommand('copy'); }
    const old = btnCopyPrompt.innerHTML;
    btnCopyPrompt.textContent = '✓ Skopiowano prompt!';
    setTimeout(() => { btnCopyPrompt.innerHTML = old; }, 1500);
  });

  // ==================== STEP 2: NANO BANANA IMAGE + 2x2 PROCESSOR ====================
  function updateQaButtonState() {
    btnQaRun.disabled = !(currentPlan && processedSprites);
    if (currentPlan && processedSprites) {
      lblQaProgress.textContent = '4 przezroczyste grafiki PNG gotowe! Kliknij przycisk powyżej, aby Agent 2 złożył i przetestował animację.';
    }
  }

  async function handleIncomingSheetDataUrl(dataUrl, label) {
    if (!currentPlan) {
      // Auto-run Agent 1 if user pasted an image right away
      const res = await planner.createPlanWithOptionalGemini(inpPrompt.value.trim() || 'własna animacja AI', bus.getState().theme, '');
      currentPlan = res.plan;
      planOutput.style.display = 'block';
      planSummary.innerHTML = `<strong>Automatyczny plan:</strong> „${escapeHtml(currentPlan.name)}” · Tryb ubytku: <code>${escapeHtml(currentPlan.depleteMode)}</code>.`;
      txtNbPrompt.value = currentPlan.nanoBananaSheetPrompt;
    }
    lblSpriteStatus.textContent = 'Wycinam tło i tnę siatkę 2×2…';
    try {
      processedSprites = await processor.processSpriteSheet2x2(dataUrl);
      renderSpriteThumbs(wizardThumbs, processedSprites);
      lblSpriteStatus.textContent = `✓ Gotowe (${label}) — 4 czyste PNG 32-bit RGBA!`;
      updateQaButtonState();
    } catch (err) {
      lblSpriteStatus.textContent = '⚠ Błąd przetwarzania obrazu: ' + (err && err.message ? err.message : err);
    }
  }

  dropZone.addEventListener('click', () => inpFile.click());
  inpFile.addEventListener('change', async () => {
    const f = inpFile.files && inpFile.files[0];
    if (!f) return;
    const url = await processor.fileToDataUrl(f);
    await handleIncomingSheetDataUrl(url, f.name);
    inpFile.value = '';
  });

  dropZone.addEventListener('dragover', (e) => { e.preventDefault(); dropZone.classList.add('drag-over'); });
  dropZone.addEventListener('dragleave', () => dropZone.classList.remove('drag-over'));
  dropZone.addEventListener('drop', async (e) => {
    e.preventDefault();
    dropZone.classList.remove('drag-over');
    const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    if (!f) return;
    const url = await processor.fileToDataUrl(f);
    await handleIncomingSheetDataUrl(url, f.name);
  });

  // Global Ctrl+V paste support when wizard is visible
  window.addEventListener('paste', async (e) => {
    if (viewWizard.style.display === 'none') return;
    const items = (e.clipboardData && e.clipboardData.items) || [];
    for (const item of items) {
      if (item.type && item.type.startsWith('image/')) {
        const blob = item.getAsFile();
        if (blob) {
          e.preventDefault();
          const url = await processor.fileToDataUrl(blob);
          await handleIncomingSheetDataUrl(url, 'wklejony ze schowka');
          return;
        }
      }
    }
  });

  // Offline 1-click demo sheet generator (great for immediate testing!)
  btnDemoSheet.addEventListener('click', async () => {
    if (!currentPlan) {
      const res = await planner.createPlanWithOptionalGemini(inpPrompt.value.trim() || 'uroczy kotek jedzący gorący ramen', bus.getState().theme, '');
      currentPlan = res.plan;
      planOutput.style.display = 'block';
      planSummary.innerHTML = `<strong>Plan gotowy (Lokalny Agent 1):</strong> „${escapeHtml(currentPlan.name)}” · Tryb ubytku: <code>${escapeHtml(currentPlan.depleteMode)}</code>.`;
      txtNbPrompt.value = currentPlan.nanoBananaSheetPrompt;
    }
    const demoUrl = processor.generateDemoSpriteSheet2x2(currentPlan);
    await handleIncomingSheetDataUrl(demoUrl, 'arkusz demo');
  });

  // Optional Google AI Studio Auto Image Generation
  btnAutoGen.addEventListener('click', async () => {
    const key = String((bus.getState().aiStudio && bus.getState().aiStudio.apiKey) || inpGeminiKey.value || '').trim();
    if (!key || !currentPlan) return;
    btnAutoGen.disabled = true;
    lblSpriteStatus.textContent = 'Wysyłam prompt do Nano Banana (Google AI Studio)…';
    try {
      const resp = await fetch('/api/v2/gemini/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ apiKey: key, task: 'image', prompt: currentPlan.nanoBananaSheetPrompt })
      });
      const data = await resp.json();
      if (data && data.ok && data.imageDataUrl) {
        await handleIncomingSheetDataUrl(data.imageDataUrl, 'Nano Banana API');
      } else {
        lblSpriteStatus.textContent = '⚠ ' + (data && data.error ? data.error : 'Nie udało się wygenerować obrazu przez API — użyj darmowego wklejenia poniżej.');
      }
    } catch (err) {
      lblSpriteStatus.textContent = '⚠ Błąd połączenia z API: ' + (err && err.message ? err.message : err);
    } finally {
      updateAutoApiButtonState();
    }
  });

  // ==================== STEP 3: AGENT 2 (ASSEMBLER & QA TESTER) ====================
  btnQaRun.addEventListener('click', async () => {
    if (!currentPlan || !processedSprites) return;
    btnQaRun.disabled = true;
    qaChecksList.style.display = 'none';
    qaChecksList.innerHTML = '';

    try {
      lblQaProgress.textContent = 'Agent 2 składa scenę i kalibruje punkty obrotu…';
      const draftManifest = qaAgent.assembleManifest(currentPlan, processedSprites, false);

      const qaResult = await qaAgent.runQaAndAutoFix({
        iframeEl: qaSandboxFrame,
        manifest: draftManifest,
        onProgress: (msg) => { lblQaProgress.textContent = msg; }
      });

      qaChecksList.innerHTML = qaResult.checks.map((c) => (
        `<li class="${c.ok ? 'ok' : 'fail'}">${c.ok ? '✓' : '⚠'} ${escapeHtml(c.label)}</li>`
      )).join('');
      qaChecksList.style.display = 'flex';

      // Save assets + verified manifest to local server packs/<id>/
      lblQaProgress.textContent = 'Zapisuję zweryfikowaną paczkę w packs/' + currentPlan.id + '/…';
      const serverManifest = JSON.parse(JSON.stringify(qaResult.manifest));
      serverManifest.layers.characterBase.src = `packs/${currentPlan.id}/character.png`;
      serverManifest.layers.animatedPart.src = `packs/${currentPlan.id}/arm.png`;
      serverManifest.layers.consumableBase.src = `packs/${currentPlan.id}/base.png`;
      serverManifest.layers.consumableFill.src = `packs/${currentPlan.id}/fill.png`;

      const saveResp = await fetch('/api/v2/packs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          manifest: serverManifest,
          assets: {
            'character.png': processedSprites.characterBase.dataUrl,
            'arm.png': processedSprites.animatedPart.dataUrl,
            'base.png': processedSprites.consumableBase.dataUrl,
            'fill.png': processedSprites.consumableFill.dataUrl
          }
        })
      });
      const saveData = await saveResp.json();
      const finalManifest = (saveData && saveData.ok && saveData.manifest) ? saveData.manifest : serverManifest;

      // Update saved packs list & activate live!
      savedPacks = [finalManifest].concat(savedPacks.filter((p) => p.id !== finalManifest.id));
      activatePackInState(finalManifest);
      refreshSavedDropdown('pack:' + finalManifest.id);

      lblQaProgress.textContent = qaResult.passed
        ? '✓ Wszystkie 5 testów QA zaliczone! Motyw został zapisany i aktywowany na żywo.'
        : '⚠ Paczka zapisana i aktywowana (możesz ją ręcznie dostroić suwakami poniżej).';
    } catch (err) {
      lblQaProgress.textContent = '⚠ Błąd Agenta 2: ' + (err && err.message ? err.message : err);
    } finally {
      btnQaRun.disabled = false;
    }
  });

  // ==================== SAVED PACK FINE-TUNE & DELETE ====================
  let fineTuneTimer = null;
  function applySavedFineTune() {
    if (!selMode.value.startsWith('pack:')) return;
    const id = selMode.value.slice(5);
    const pack = savedPacks.find((p) => p.id === id);
    if (!pack || !pack.layers || !pack.layers.animatedPart) return;
    const dx = parseInt(rngArmX.value, 10) || 0;
    const dy = parseInt(rngArmY.value, 10) || 0;
    valArmX.textContent = String(dx);
    valArmY.textContent = String(dy);
    pack.layers.animatedPart.x = savedBaseArmPos.x + dx;
    pack.layers.animatedPart.y = savedBaseArmPos.y + dy;
    pack.updatedAtMs = Date.now();
    activatePackInState(pack);

    clearTimeout(fineTuneTimer);
    fineTuneTimer = setTimeout(() => {
      fetch('/api/v2/packs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ manifest: pack })
      }).catch(() => {});
    }, 350);
  }
  rngArmX.addEventListener('input', applySavedFineTune);
  rngArmY.addEventListener('input', applySavedFineTune);

  btnSavedApplyLabels.addEventListener('click', () => {
    if (!selMode.value.startsWith('pack:')) return;
    const pack = savedPacks.find((p) => p.id === selMode.value.slice(5));
    if (!pack || !pack.timerDefaults) return;
    bus.updateState((st) => {
      if (pack.timerDefaults.statusLabel) st.timer.statusLabel = pack.timerDefaults.statusLabel;
      if (pack.timerDefaults.endText) st.timer.endText = pack.timerDefaults.endText;
    }, { immediate: true });
    const old = btnSavedApplyLabels.textContent;
    btnSavedApplyLabels.textContent = '✓ Zastosowano!';
    setTimeout(() => { btnSavedApplyLabels.textContent = old; }, 1400);
  });

  btnSavedDelete.addEventListener('click', async () => {
    if (!selMode.value.startsWith('pack:')) return;
    const id = selMode.value.slice(5);
    try {
      await fetch('/api/v2/packs/delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id })
      });
    } catch (_) {}
    savedPacks = savedPacks.filter((p) => p.id !== id);
    activatePackInState(null);
    refreshSavedDropdown('default');
  });

  // Init
  const initState = bus.getState();
  if (initState.aiStudio && initState.aiStudio.apiKey) {
    inpGeminiKey.value = initState.aiStudio.apiKey;
  }
  loadSavedPacksFromServer();
})();
