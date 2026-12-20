/**
 * Strict SVG sanitizer for SzopoZegar 2.0.
 * Parses SVG markup with DOMParser and strips <script>, <foreignObject>,
 * inline on* event handlers, and unsafe URI attributes before DOM injection.
 */
(function (global) {
  'use strict';

  const FORBIDDEN_TAGS = new Set([
    'script', 'foreignobject', 'iframe', 'object', 'embed', 'applet',
    'link', 'meta', 'base', 'form', 'input', 'button', 'textarea', 'audio', 'video'
  ]);

  const ALLOWED_SVG_TAGS = new Set([
    'svg', 'g', 'path', 'circle', 'ellipse', 'rect', 'polygon', 'polyline',
    'line', 'defs', 'lineargradient', 'radialgradient', 'stop', 'clippath',
    'mask', 'pattern', 'filter', 'fegaussianblur', 'feoffset', 'femerge',
    'femergenode', 'symbol', 'use', 'title'
  ]);

  function isSafeHref(val) {
    const clean = String(val || '').trim().toLowerCase();
    if (!clean) return true;
    // Allow only internal fragment references (#id) inside SVGs
    return clean.startsWith('#');
  }

  function sanitizeSvg(rawSvg) {
    if (!rawSvg || typeof rawSvg !== 'string') return '';
    const trimmed = rawSvg.trim();
    if (!trimmed.toLowerCase().includes('<svg')) return '';

    try {
      const parser = new DOMParser();
      const doc = parser.parseFromString(trimmed, 'image/svg+xml');
      if (doc.querySelector('parsererror')) return '';
      const root = doc.documentElement;
      if (!root || root.tagName.toLowerCase() !== 'svg') return '';

      const walk = (node) => {
        const children = Array.from(node.childNodes);
        for (const child of children) {
          if (child.nodeType === Node.COMMENT_NODE) {
            child.remove();
            continue;
          }
          if (child.nodeType === Node.ELEMENT_NODE) {
            const tag = child.tagName.toLowerCase();
            if (FORBIDDEN_TAGS.has(tag) || !ALLOWED_SVG_TAGS.has(tag)) {
              child.remove();
              continue;
            }
            // Strip dangerous attributes
            for (const attr of Array.from(child.attributes)) {
              const name = attr.name.toLowerCase();
              const val = String(attr.value || '');
              if (name.startsWith('on')) {
                child.removeAttribute(attr.name);
              } else if (name === 'href' || name === 'xlink:href') {
                if (!isSafeHref(val)) child.removeAttribute(attr.name);
              } else if (/javascript\s*:|data\s*:\s*text\/html/i.test(val)) {
                child.removeAttribute(attr.name);
              } else if (name === 'style' && /expression\s*\(|javascript\s*:|url\s*\(\s*['"]?\s*javascript/i.test(val)) {
                child.removeAttribute(attr.name);
              }
            }
            walk(child);
          }
        }
      };

      // Also sanitize root <svg> attributes
      for (const attr of Array.from(root.attributes)) {
        const name = attr.name.toLowerCase();
        if (name.startsWith('on') || /javascript\s*:/i.test(String(attr.value || ''))) {
          root.removeAttribute(attr.name);
        }
      }
      walk(root);

      const serializer = new XMLSerializer();
      return serializer.serializeToString(root);
    } catch (_) {
      return '';
    }
  }

  function escapeHtml(s) {
    return String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  global.SzopoSanitize = { sanitizeSvg, escapeHtml };
})(window);
