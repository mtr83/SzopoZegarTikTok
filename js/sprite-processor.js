/**
 * 2x2 Sprite Sheet Cutter & 32-bit RGBA Background Remover (js/sprite-processor.js)
 * Pure Canvas 2D — zero external dependencies.
 * - Splits a 2x2 Nano Banana sprite sheet into 4 quadrants (character, arm, base, fill)
 * - Removes solid green/white/arbitrary background via edge flood-fill + anti-aliased de-fringe
 * - Auto-crops each sprite to its tight non-transparent bounding box
 * - Computes attachment point hints (left-edge vertical center for animatedPart) for Agent 2
 */
(function (global) {
  'use strict';

  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Nie udało się wczytać obrazu.'));
      img.src = src;
    });
  }

  function fileToDataUrl(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(new Error('Błąd odczytu pliku obrazu.'));
      reader.readAsDataURL(file);
    });
  }

  function colorDist(r1, g1, b1, r2, g2, b2) {
    const dr = r1 - r2;
    const dg = g1 - g2;
    const db = b1 - b2;
    return Math.sqrt(dr * dr + dg * dg + db * db);
  }

  function removeBackgroundAndCrop(sourceCanvas, tolerance) {
    const w = sourceCanvas.width;
    const h = sourceCanvas.height;
    const ctx = sourceCanvas.getContext('2d', { willReadFrequently: true });
    const imgData = ctx.getImageData(0, 0, w, h);
    const d = imgData.data;

    // Sample corners to detect dominant background color
    const sampleCoords = [
      [2, 2], [w - 3, 2], [2, h - 3], [w - 3, h - 3],
      [Math.floor(w / 2), 2], [2, Math.floor(h / 2)]
    ];
    let transparentCorners = 0;
    const samples = [];
    for (const [sx, sy] of sampleCoords) {
      const idx = (Math.max(0, Math.min(h - 1, sy)) * w + Math.max(0, Math.min(w - 1, sx))) * 4;
      if (d[idx + 3] < 20) {
        transparentCorners++;
      } else {
        samples.push([d[idx], d[idx + 1], d[idx + 2]]);
      }
    }

    // Only run flood-fill removal if image isn't already transparent
    if (transparentCorners < 4 && samples.length > 0) {
      // Pick median-like representative background color
      let bgR = 0, bgG = 0, bgB = 0;
      for (const s of samples) { bgR += s[0]; bgG += s[1]; bgB += s[2]; }
      bgR = Math.round(bgR / samples.length);
      bgG = Math.round(bgG / samples.length);
      bgB = Math.round(bgB / samples.length);

      const isGreenScreen = bgG > 140 && bgG > bgR + 40 && bgG > bgB + 40;
      const tol = Number(tolerance) || (isGreenScreen ? 95 : 52);
      const softBand = 24;

      const visited = new Uint8Array(w * h);
      const queue = new Int32Array(w * h);
      let head = 0, tail = 0;

      function tryPush(x, y) {
        const p = y * w + x;
        if (visited[p]) return;
        const idx = p * 4;
        if (d[idx + 3] < 16) {
          visited[p] = 1;
          queue[tail++] = p;
          return;
        }
        const dist = colorDist(d[idx], d[idx + 1], d[idx + 2], bgR, bgG, bgB);
        if (dist <= tol) {
          visited[p] = 1;
          d[idx + 3] = 0;
          queue[tail++] = p;
        }
      }

      for (let x = 0; x < w; x++) { tryPush(x, 0); tryPush(x, h - 1); }
      for (let y = 0; y < h; y++) { tryPush(0, y); tryPush(w - 1, y); }

      while (head < tail) {
        const p = queue[head++];
        const x = p % w;
        const y = (p - x) / w;
        if (x > 0) tryPush(x - 1, y);
        if (x < w - 1) tryPush(x + 1, y);
        if (y > 0) tryPush(x, y - 1);
        if (y < h - 1) tryPush(x, y + 1);
      }

      // Soft edge feathering + green spill suppression (de-fringe)
      for (let y = 1; y < h - 1; y++) {
        for (let x = 1; x < w - 1; x++) {
          const p = y * w + x;
          if (visited[p]) continue;
          const idx = p * 4;
          if (d[idx + 3] === 0) continue;
          const touchesBg = visited[p - 1] || visited[p + 1] || visited[p - w] || visited[p + w];
          if (touchesBg) {
            const dist = colorDist(d[idx], d[idx + 1], d[idx + 2], bgR, bgG, bgB);
            if (dist < tol + softBand) {
              const factor = Math.max(0, Math.min(1, (dist - tol * 0.75) / (softBand + tol * 0.25)));
              d[idx + 3] = Math.round(d[idx + 3] * factor);
            }
            if (isGreenScreen && d[idx + 1] > Math.max(d[idx], d[idx + 2])) {
              d[idx + 1] = Math.round((d[idx] + d[idx + 2]) * 0.5);
            }
          }
        }
      }
      ctx.putImageData(imgData, 0, 0);
    }

    // Find tight non-transparent bounding box
    let minX = w, minY = h, maxX = -1, maxY = -1, opaquePixels = 0;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (d[(y * w + x) * 4 + 3] > 20) {
          opaquePixels++;
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }

    if (maxX < minX || maxY < minY) {
      // Fallback: return original uncropped if everything was empty
      return {
        dataUrl: sourceCanvas.toDataURL('image/png'),
        width: w,
        height: h,
        opaqueRatio: 0,
        attachYRatio: 0.5
      };
    }

    const pad = 4;
    const cx = Math.max(0, minX - pad);
    const cy = Math.max(0, minY - pad);
    const cw = Math.min(w - cx, (maxX - minX + 1) + pad * 2);
    const ch = Math.min(h - cy, (maxY - minY + 1) + pad * 2);

    // Measure vertical center of mass near left 18% strip (useful for animatedPart pivot)
    const stripEnd = Math.min(maxX, minX + Math.max(4, Math.floor((maxX - minX) * 0.18)));
    let ySum = 0, yCount = 0;
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= stripEnd; x++) {
        if (d[(y * w + x) * 4 + 3] > 40) {
          ySum += (y - minY);
          yCount++;
        }
      }
    }
    const attachYRatio = yCount > 0 ? Math.max(0.15, Math.min(0.85, (ySum / yCount) / Math.max(1, maxY - minY))) : 0.5;

    // Downscale huge images cleanly to max 512px while keeping crisp 32-bit RGBA
    const maxDim = 512;
    const scale = Math.min(1, maxDim / Math.max(cw, ch));
    const outW = Math.max(1, Math.round(cw * scale));
    const outH = Math.max(1, Math.round(ch * scale));

    const outCanvas = document.createElement('canvas');
    outCanvas.width = outW;
    outCanvas.height = outH;
    const outCtx = outCanvas.getContext('2d');
    outCtx.imageSmoothingEnabled = true;
    outCtx.imageSmoothingQuality = 'high';
    outCtx.drawImage(sourceCanvas, cx, cy, cw, ch, 0, 0, outW, outH);

    return {
      dataUrl: outCanvas.toDataURL('image/png'),
      width: outW,
      height: outH,
      opaqueRatio: Number((opaquePixels / Math.max(1, w * h)).toFixed(3)),
      attachYRatio: Number(attachYRatio.toFixed(3))
    };
  }

  async function processSingleSprite(imageSource, tolerance) {
    const img = await loadImage(imageSource);
    const c = document.createElement('canvas');
    c.width = img.naturalWidth || img.width;
    c.height = img.naturalHeight || img.height;
    const ctx = c.getContext('2d');
    ctx.drawImage(img, 0, 0);
    return removeBackgroundAndCrop(c, tolerance);
  }

  async function processSpriteSheet2x2(imageSource, tolerance) {
    const img = await loadImage(imageSource);
    const iw = img.naturalWidth || img.width;
    const ih = img.naturalHeight || img.height;
    const halfW = Math.floor(iw / 2);
    const halfH = Math.floor(ih / 2);
    const insetX = Math.floor(halfW * 0.02);
    const insetY = Math.floor(halfH * 0.02);

    const specs = [
      { key: 'characterBase', file: 'character.png', sx: insetX, sy: insetY },
      { key: 'animatedPart',  file: 'arm.png',       sx: halfW + insetX, sy: insetY },
      { key: 'consumableBase',file: 'base.png',      sx: insetX, sy: halfH + insetY },
      { key: 'consumableFill',file: 'fill.png',      sx: halfW + insetX, sy: halfH + insetY }
    ];
    const sw = Math.max(16, halfW - insetX * 2);
    const sh = Math.max(16, halfH - insetY * 2);

    const results = {};
    for (const q of specs) {
      const c = document.createElement('canvas');
      c.width = sw;
      c.height = sh;
      const ctx = c.getContext('2d');
      ctx.drawImage(img, q.sx, q.sy, sw, sh, 0, 0, sw, sh);
      results[q.key] = Object.assign({ file: q.file }, removeBackgroundAndCrop(c, tolerance));
    }
    return results;
  }

  /**
   * Generates a crisp stylized 2x2 demo sprite sheet on pure #00FF00 green background
   * so users can test the entire 2x2 cutter + Agent 2 QA pipeline offline in 1 click.
   */
  function generateDemoSpriteSheet2x2(plan) {
    const c = document.createElement('canvas');
    c.width = 768;
    c.height = 768;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#00FF00';
    ctx.fillRect(0, 0, 768, 768);

    const arch = (plan && plan.archetype) || 'ramen';
    const primary = arch === 'drink' ? '#ff70a6' : (arch === 'melt' ? '#56cfe1' : (arch === 'pizza' ? '#ff9f1c' : '#ff8fab'));
    const secondary = arch === 'drink' ? '#70d6ff' : (arch === 'melt' ? '#80ffdb' : '#ffd166');

    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    // Q1 (top-left): Cute stylized character (cat / mascot)
    ctx.save();
    ctx.translate(192, 200);
    // Ears
    ctx.fillStyle = primary;
    ctx.strokeStyle = '#2b1b2f';
    ctx.lineWidth = 8;
    ctx.beginPath(); ctx.moveTo(-78, -45); ctx.lineTo(-96, -125); ctx.lineTo(-26, -82); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(78, -45); ctx.lineTo(96, -125); ctx.lineTo(26, -82); ctx.closePath(); ctx.fill(); ctx.stroke();
    // Body + head
    ctx.beginPath(); ctx.ellipse(0, 56, 86, 78, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(0, -18, 92, 76, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    // Belly
    ctx.fillStyle = '#fff5f8';
    ctx.beginPath(); ctx.ellipse(6, 64, 52, 46, 0, 0, Math.PI * 2); ctx.fill();
    // Eyes & smile
    ctx.fillStyle = '#2b1b2f';
    ctx.beginPath(); ctx.arc(-28, -24, 11, 0, Math.PI * 2); ctx.arc(32, -24, 11, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(-24, -28, 4, 0, Math.PI * 2); ctx.arc(36, -28, 4, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#2b1b2f'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.arc(4, -4, 14, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
    ctx.restore();

    // Q2 (top-right): Reaching arm + tool pointing right
    ctx.save();
    ctx.translate(576, 192);
    ctx.fillStyle = primary;
    ctx.strokeStyle = '#2b1b2f';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.roundRect(-110, -24, 130, 48, 22);
    ctx.fill(); ctx.stroke();
    // Chopsticks / wand / straw tip
    ctx.strokeStyle = '#8d5524';
    ctx.lineWidth = 9;
    ctx.beginPath(); ctx.moveTo(10, -10); ctx.lineTo(118, -26); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(10, 6); ctx.lineTo(120, 14); ctx.stroke();
    ctx.restore();

    // Q3 (bottom-left): Empty bowl / plate base
    ctx.save();
    ctx.translate(192, 600);
    ctx.fillStyle = '#f8f9fa';
    ctx.strokeStyle = '#2b1b2f';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.ellipse(0, 40, 120, 34, 0, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#e63946';
    ctx.beginPath();
    ctx.moveTo(-108, -20);
    ctx.quadraticCurveTo(-96, 56, 0, 56);
    ctx.quadraticCurveTo(96, 56, 108, -20);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ffe5ec';
    ctx.beginPath(); ctx.ellipse(0, -20, 108, 24, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.restore();

    // Q4 (bottom-right): Consumable fill (noodles / treat / drink)
    ctx.save();
    ctx.translate(576, 590);
    ctx.fillStyle = secondary;
    ctx.strokeStyle = '#2b1b2f';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.ellipse(0, -28, 96, 58, 0, Math.PI, 0);
    ctx.lineTo(96, 8);
    ctx.quadraticCurveTo(0, 32, -96, 8);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    // Toppings
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(-32, -46, 22, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ff9f1c';
    ctx.beginPath(); ctx.arc(-32, -46, 10, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ff4d6d';
    ctx.beginPath(); ctx.arc(34, -40, 18, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.restore();

    return c.toDataURL('image/png');
  }

  global.SzopoSpriteProcessor = {
    fileToDataUrl,
    processSingleSprite,
    processSpriteSheet2x2,
    generateDemoSpriteSheet2x2
  };
})(window);
