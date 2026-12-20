/**
 * Agent 1 — Animation Planner (js/ai-pack-planner.js)
 * Designs a complete animation plan (pack-spec), 4 modular layer definitions,
 * a single 2x2 sprite-sheet prompt optimized for Nano Banana (Gemini Image Gen),
 * and QA criteria for Agent 2. Works 100% locally without an API key, and can
 * optionally refine the plan via Google AI Studio (Gemini Flash) if a key is set.
 */
(function (global) {
  'use strict';

  function slugify(str) {
    const norm = (global.SzopoPresets && global.SzopoPresets.normalizePolish)
      ? global.SzopoPresets.normalizePolish(str)
      : String(str || '').toLowerCase();
    const cleaned = norm.replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 32);
    return cleaned || 'motyw-ai';
  }

  function detectArchetype(prompt) {
    const p = (global.SzopoPresets && global.SzopoPresets.normalizePolish)
      ? global.SzopoPresets.normalizePolish(prompt)
      : String(prompt || '').toLowerCase();

    if (/ramen|zup|makaron|noodle|pho|ros[oó]l/.test(p)) {
      return {
        key: 'ramen',
        characterEn: 'cute kawaii character sitting behind a cozy wooden counter, facing right, smiling happily, without its right reaching arm',
        partEn: 'cute right paw/hand holding wooden chopsticks reaching horizontally to the right',
        baseEn: 'empty ceramic Japanese ramen bowl on a small saucer, side-3/4 view',
        fillEn: 'steaming ramen noodles with egg, narutomaki and broth that fits inside a ramen bowl',
        characterPl: 'Postać główna (np. kotek/zwierzak przy ladzie)',
        partPl: 'Ruchoma łapka z pałeczkami',
        basePl: 'Pusta miska (podstawka — nie znika)',
        fillPl: 'Makaron ramen i dodatki (ubywają z czasem)',
        depleteMode: 'drain-top-to-bottom',
        statusLabel: 'Pozostały czas ramenu',
        endText: 'RAMEN ZJEDZONY!'
      };
    }
    if (/bubble|boba|herbata|kawa|coffee|napoj|drink|sok|eliksir|potion|milkshake/.test(p)) {
      return {
        key: 'drink',
        characterEn: 'cute kawaii character peeking cheerfully from the left side, facing right, without its reaching right arm',
        partEn: 'cute right hand/paw reaching horizontally to the right holding a colorful straw',
        baseEn: 'transparent empty drink cup with lid and rim outline, side view',
        fillEn: 'colorful beverage liquid with boba pearls / foam layer filling the cup',
        characterPl: 'Postać główna (po lewej)',
        partPl: 'Ruchoma rączka / łapka ze słomką',
        basePl: 'Pusty kubek / szklanka (nie znika)',
        fillPl: 'Napój w środku (ubywający od góry w dół)',
        depleteMode: 'drain-top-to-bottom',
        statusLabel: 'Pozostały czas napoju',
        endText: 'WYPITE DO DNA!'
      };
    }
    if (/lod|ice|swiec|candle|snieg|snow|smok|dragon|ogien|fire|topi|melt/.test(p)) {
      return {
        key: 'melt',
        characterEn: 'cute stylized character on the left facing right, puffing warm air/magic, without its front reaching arm/wing',
        partEn: 'cute reaching paw/claw or magic wand pointing horizontally to the right',
        baseEn: 'small decorative stone coaster / metal tray, side-3/4 view',
        fillEn: 'glowing ice cube / frosty dessert / melting crystal sitting on a tray',
        characterPl: 'Postać główna (np. smoczek / mag)',
        partPl: 'Ruchoma łapka / różdżka',
        basePl: 'Podstawka / tacka (nie znika)',
        fillPl: 'Topniejący obiekt (kurczy się z czasem)',
        depleteMode: 'melt-shrink',
        statusLabel: 'Czas do stopienia',
        endText: 'STOPIONE!'
      };
    }
    if (/pizza|pizz|tarta|pie|sernik|tort/.test(p)) {
      return {
        key: 'pizza',
        characterEn: 'cute kawaii character peeking happily on the left facing right, without its right reaching paw',
        partEn: 'cute right paw/hand reaching horizontally to the right ready to grab a slice',
        baseEn: 'round wooden pizza board / serving tray, slight top-3/4 view',
        fillEn: 'delicious whole round pizza with melted cheese and toppings, matching slight top-3/4 view',
        characterPl: 'Postać główna (po lewej)',
        partPl: 'Ruchoma łapka sięgająca po kawałek',
        basePl: 'Drewniana deska / talerz (nie znika)',
        fillPl: 'Cała pizza / tarta (znika kawałkami po okręgu)',
        depleteMode: 'radial-slices',
        statusLabel: 'Pozostały czas pizzy',
        endText: 'PIZZA ZJEDZONA!'
      };
    }
    return {
      key: 'snack',
      characterEn: 'cute kawaii character peeking cheerfully from a cozy prop on the left, facing right, without its right reaching arm',
      partEn: 'cute right paw/hand extending horizontally to the right in a reaching pose',
      baseEn: 'clean decorative plate or serving dish, side-3/4 view',
      fillEn: 'delicious stylized treat / snack / cake matching the user theme, side-3/4 view',
      characterPl: 'Postać główna (po lewej)',
      partPl: 'Ruchoma łapka / rączka',
      basePl: 'Talerzyk / podstawka (nie znika)',
      fillPl: 'Smakołyk (znika ze śladami ugryzień)',
      depleteMode: 'bite-left-to-right',
      statusLabel: 'Pozostały czas smakołyku',
      endText: 'ZJEDZONE!'
    };
  }

  function buildNanoBananaSheetPrompt(userPrompt, arch, theme) {
    const colors = (theme && theme.colors) || {};
    const paletteHint = colors.primary
      ? `Color accent harmony: ${colors.primary}, ${colors.secondary || '#ff85b3'}, ${colors.accent || '#ffe066'}.`
      : 'Warm vibrant kawaii sticker color palette.';

    return [
      `Create a clean 2x2 sprite sheet on a SINGLE SOLID PURE BRIGHT GREEN (#00FF00) CHROMAKEY BACKGROUND for a TikTok Live stream timer widget.`,
      `Theme idea: "${userPrompt}".`,
      `Art style: crisp 2D kawaii cartoon illustration, bold clean dark brown/black outlines, cel-shading, consistent lighting across all 4 quadrants, NO text, NO numbers, NO grid lines, NO borders, NO cast shadows on the green background.`,
      paletteHint,
      `Arrange exactly 4 isolated objects with generous green margin around each one:`,
      `- TOP-LEFT quadrant: ${arch.characterEn} (adapted to "${userPrompt}").`,
      `- TOP-RIGHT quadrant: ${arch.partEn} (adapted to "${userPrompt}"), left edge cleanly cut for attaching to the character body.`,
      `- BOTTOM-LEFT quadrant: ${arch.baseEn} (adapted to "${userPrompt}").`,
      `- BOTTOM-RIGHT quadrant: ${arch.fillEn} (adapted to "${userPrompt}"), same scale and perspective as the bottom-left base.`
    ].join('\n');
  }

  function createLocalPlan(userPrompt, theme) {
    const cleanPrompt = String(userPrompt || '').trim() || 'uroczy kotek jedzący gorący ramen';
    const arch = detectArchetype(cleanPrompt);
    const shortTs = String(Date.now()).slice(-5);
    const id = `${slugify(cleanPrompt)}-${shortTs}`;
    const niceName = cleanPrompt.charAt(0).toUpperCase() + cleanPrompt.slice(1, 42);

    return {
      id,
      name: niceName,
      prompt: cleanPrompt,
      archetype: arch.key,
      depleteMode: arch.depleteMode,
      timerDefaults: {
        statusLabel: arch.statusLabel,
        endText: arch.endText
      },
      elements: [
        { key: 'characterBase', file: 'character.png', quadrant: 'Lewy-górny (1/4)', labelPl: arch.characterPl },
        { key: 'animatedPart',  file: 'arm.png',       quadrant: 'Prawy-górny (2/4)', labelPl: arch.partPl },
        { key: 'consumableBase',file: 'base.png',      quadrant: 'Lewy-dolny (3/4)',  labelPl: arch.basePl },
        { key: 'consumableFill',file: 'fill.png',      quadrant: 'Prawy-dolny (4/4)', labelPl: arch.fillPl }
      ],
      nanoBananaSheetPrompt: buildNanoBananaSheetPrompt(cleanPrompt, arch, theme),
      qaCriteria: [
        'Wszystkie 4 grafiki PNG załadowane (32-bit RGBA, czyste przezroczyste tło)',
        'Brak nachodzenia sceny na licznik czasu i brak wyjścia poza kadr',
        'Ruchomy element (łapka/narzędzie) połączony z postacią i sięgający obiektu w szczycie ruchu',
        `Poprawny ubytek obiektu przy 50% czasu (tryb: ${arch.depleteMode})`,
        'Poprawna reakcja na prezent (excited), pauza oraz komunikat końcowy 0:00'
      ],
      createdAtMs: Date.now()
    };
  }

  async function createPlanWithOptionalGemini(userPrompt, theme, apiKey) {
    const local = createLocalPlan(userPrompt, theme);
    const key = String(apiKey || '').trim();
    if (!key) return { plan: local, usedGemini: false };

    const sysPrompt = [
      'You are an Animation Director for a TikTok Live countdown widget (4 sprites in a 2x2 sheet).',
      `User idea (Polish/English): "${local.prompt}".`,
      'Return ONLY a valid JSON object with fields:',
      '{"name":"short Polish title","depleteMode":"bite-left-to-right|drain-top-to-bottom|melt-shrink|radial-slices","statusLabel":"Polish timer label","endText":"SHORT POLISH END TEXT","nanoBananaSheetPrompt":"detailed English prompt for a 2x2 sprite sheet on pure #00FF00 green background with TOP-LEFT character without reaching arm, TOP-RIGHT reaching arm/tool pointing right, BOTTOM-LEFT empty plate/bowl/base, BOTTOM-RIGHT consumable item that depletes over time. No text, no grid lines, bold cartoon outlines."}'
    ].join('\n');

    try {
      const resp = await fetch('/api/v2/gemini/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ apiKey: key, task: 'plan', prompt: sysPrompt })
      });
      const data = await resp.json();
      if (data && data.ok && data.text) {
        const parsed = JSON.parse(data.text);
        if (parsed && typeof parsed === 'object') {
          if (parsed.name) local.name = String(parsed.name).slice(0, 48);
          if (['bite-left-to-right', 'drain-top-to-bottom', 'melt-shrink', 'radial-slices'].includes(parsed.depleteMode)) {
            local.depleteMode = parsed.depleteMode;
          }
          if (parsed.statusLabel) local.timerDefaults.statusLabel = String(parsed.statusLabel).slice(0, 40);
          if (parsed.endText) local.timerDefaults.endText = String(parsed.endText).slice(0, 32);
          if (parsed.nanoBananaSheetPrompt) local.nanoBananaSheetPrompt = String(parsed.nanoBananaSheetPrompt);
          return { plan: local, usedGemini: true };
        }
      }
    } catch (_) {
      // Fallback seamlessly to local planner
    }
    return { plan: local, usedGemini: false };
  }

  global.SzopoPackPlanner = {
    createLocalPlan,
    createPlanWithOptionalGemini
  };
})(window);
