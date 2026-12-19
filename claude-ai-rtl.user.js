// ==UserScript==
// @name         RTL Style for Claude.ai
// @name:fa      تنظیم جهت و فونت فارسی Claude
// @name:ar      تنسيق اتجاه النص والخط في Claude
// @name:he      עיצוב כיווניות טקסט וגופנים ב-Claude
// @name:ur      Claude کے متن کی سمت اور فونٹ کی ترتیب
// @namespace    local.claudeai.persian
// @version      1.0.1
// @description  Multilingual RTL/LTR layout, script-specific fonts, and customizable backgrounds for claude.ai.
// @description:fa تنظیم جهت متن، فونت فارسی و رنگ پس‌زمینه در Claude.ai
// @description:ar تخصيص اتجاه النص والخطوط وألوان الخلفية في Claude.ai
// @description:he התאמת כיווניות טקסט, גופנים וצבעי רקע ב-Claude.ai
// @description:ur Claude.ai میں متن کی سمت، فونٹس اور پس منظر کے رنگ کی تخصیص
// @match        https://claude.ai/*
// @run-at       document-idle
// @grant        GM_xmlhttpRequest
// @connect      fonts.googleapis.com
// @connect      fonts.gstatic.com
// @license      MIT
// @updateURL    https://raw.githubusercontent.com/afshindavoudy/TemperMonkey-Scripts/main/claude-ai-rtl.user.js
// @downloadURL  https://raw.githubusercontent.com/afshindavoudy/TemperMonkey-Scripts/main/claude-ai-rtl.user.js
// ==/UserScript==

(() => {
  'use strict';

  // ===== USER SETTINGS =====
  // Supported: fa, ar, ur, ps, ckb, he, syr
  const LANGUAGE = 'fa';
  // Main chat area + the strip behind the composer (not the composer card itself).
  const PAGE_BACKGROUND = { enabled: true, color: '#10141C' };
  // Sidebar + top chat header.
  const UI_BACKGROUND = { enabled: true, color: '#0d1118' };
  const CODE_BACKGROUND = { enabled: true, color: '#242729' };
  const TEXT_COLOR = { enabled: false, color: '#E4E4E7' };
  // Empty family chooses the default for LANGUAGE.
  // universal: also force the font on every element (changes Latin text too).
  //            Default false: the script font is prepended to Claude's own
  //            font variables, so Latin text keeps Claude's fonts.
  const FONT = { enabled: true, family: '', loadWebFont: true, universal: false, shrinkButtons: true };
  const DIRECTION = { enabled: true, composer: true };

  const LANGUAGE_PRESETS = Object.freeze({
    fa:  { label: 'Persian', script: 'Arabic', font: 'Vazirmatn' },
    ar:  { label: 'Arabic', script: 'Arabic', font: 'Noto Naskh Arabic' },
    ur:  { label: 'Urdu', script: 'Arabic', font: 'Noto Nastaliq Urdu' },
    ps:  { label: 'Pashto', script: 'Arabic', font: 'Noto Naskh Arabic' },
    ckb: { label: 'Central Kurdish', script: 'Arabic', font: 'Noto Sans Arabic' },
    he:  { label: 'Hebrew', script: 'Hebrew', font: 'Noto Sans Hebrew' },
    syr: { label: 'Syriac', script: 'Syriac', font: 'Noto Sans Syriac' }
  });
  const PRESET = LANGUAGE_PRESETS[LANGUAGE] || LANGUAGE_PRESETS.fa;
  const chosenFont = FONT.family.trim().replace(/^['"]|['"]$/g, '') || PRESET.font;
  const SCRIPT_FONT = 'CGPT Script Only';
  const IDS = { css: 'claude-rtl-style' };
  const A = {
    direction: 'data-cgpt-dir', table: 'data-cgpt-table-dir',
    column: 'data-cgpt-col-align', code: 'data-cgpt-code-block',
    button: 'data-cgpt-persian-button'
  };

  // ===== CLAUDE.AI DOM CONTRACT =====
  // Only semantic hooks are used. Hashed class names (e.g. "_yiw04") change
  // on every deploy and are never referenced.
  //   data-testid="assistant-message"  data-is-streaming="true|false"
  //   data-testid="user-message"
  //   data-testid="chat-input"         (ProseMirror composer)
  //   data-testid="sidebar" / "chat-header"
  //   [role="group"] wrapping <pre>    (code block box)
  //   --cds-surface-1 / --cds-surface-sidebar / --cds-text-primary (theme vars)
  const SELECT = {
    composer: '[data-testid="chat-input"], [data-composer-editor], [data-testid="static-composer-input"] [contenteditable="true"]',
    writing: '.ProseMirror[contenteditable="true"]:not([data-testid="chat-input"]):not([data-composer-editor])',
    assistant: '[data-testid="assistant-message"]',
    user: '[data-testid="user-message"]',
    messages: [
      '[data-testid="assistant-message"]', '[data-testid="user-message"]',
      '[data-cds="AssistantMessage"]', '[data-cds="UserMessage"]',
      '[data-cds="Prose"]', '.standard-markdown'
    ].join(','),
    blocks: 'p,h1,h2,h3,h4,h5,h6,li,blockquote,dt,dd,figcaption,[role="heading"]',
    forbidden: 'pre, code, svg, math, script, style, noscript, input, textarea, select, .sr-only'
  };
  const contentRoots = `${SELECT.messages},${SELECT.writing}`;
  const isComposer = el => !!el?.closest(SELECT.composer);
  const isWriting = el => !!el?.closest(SELECT.writing) && !isComposer(el);
  const isCode = el => !!el?.closest(`pre,code,[${A.code}]`);
  function eligible(el) {
    if (!el?.isConnected || el.closest(SELECT.forbidden) || isCode(el)) return false;
    const editable = el.closest('[contenteditable="true"]');
    return !editable || isWriting(el);
  }

  // ===== UNICODE SCRIPTS =====
  const RTL_LETTER = /(?:(?=\p{L})[\p{Script=Arabic}\p{Script=Hebrew}\p{Script=Syriac}])/u;
  const FIRST_LETTER = /\p{L}/u;
  const isRTLLetter = char => RTL_LETTER.test(char);
  const hasLTRLetter = word => [...word].some(char => FIRST_LETTER.test(char) && !isRTLLetter(char));
  const SCRIPT_PATTERNS = {
    Arabic: /\p{Script=Arabic}/u, Hebrew: /\p{Script=Hebrew}/u, Syriac: /\p{Script=Syriac}/u
  };
  const scriptPattern = SCRIPT_PATTERNS[PRESET.script];
  const FONT_RANGES = {
    Arabic: [[0x0600,0x06FF],[0x0750,0x077F],[0x0870,0x089F],[0x08A0,0x08FF],[0xFB50,0xFDFF],[0xFE70,0xFEFF],[0x10E60,0x10E7F],[0x1EE00,0x1EEFF]],
    Hebrew: [[0x0590,0x05FF],[0xFB1D,0xFB4F]],
    Syriac: [[0x0700,0x074F],[0x0860,0x086F]]
  };
  const ranges = FONT_RANGES[PRESET.script];
  const unicodeRanges = () => ranges.map(([a,b]) => `U+${a.toString(16)}-${b.toString(16)}`).join(', ');
  const rowNumberHeaders = new Set(['row', 'no', 'number', '#', 'ردیف', 'شماره ردیف']);

  // ===== SIMPLE RTL/LTR DETECTION =====
  // A single Arabic, Hebrew or Syriac letter anywhere in the text makes it RTL.
  function detect(text) {
    return RTL_LETTER.test(text || '') ? 'rtl' : 'ltr';
  }

  function setAttr(el, attribute, value) {
    if (el.getAttribute(attribute) !== value) el.setAttribute(attribute, value);
  }
  function textOf(el) {
    const clone = el.cloneNode(true);
    clone.querySelectorAll('table,pre,code,button,input,textarea,select,svg,script,style').forEach(node => node.remove());
    return clone.textContent?.trim() || '';
  }

  // ===== FONT VARIABLES =====
  // Claude sets its fonts through CSS custom properties (--font-sans,
  // --font-user-message, --font-claude-response, ...). Prepending the
  // script-only font to each keeps Latin text on Claude's own fonts and
  // needs no knowledge of which element uses which variable.
  function collectFontVars() {
    const names = new Set();
    const walk = rules => {
      for (const rule of rules) {
        try {
          if (rule.style) for (const name of rule.style) if (/^--(?:cds-)?font-/.test(name)) names.add(name);
          if (rule.cssRules) walk(rule.cssRules);
        } catch { /* ignore unreadable rule */ }
      }
    };
    for (const sheet of document.styleSheets) { try { walk(sheet.cssRules); } catch { /* cross-origin sheet */ } }
    const cs = getComputedStyle(document.querySelector('.cds-root') || document.documentElement);
    const skip = /axis|cjk|mono|code|fallback|script|dyslexic|weight|size|feature|variation/i;
    const out = [];
    names.forEach(name => {
      if (skip.test(name)) return;
      const value = cs.getPropertyValue(name).trim();
      if (!value || value.startsWith('"wght"') || !/[,"']|serif|sans|system-ui/i.test(value)) return;
      out.push(`${name}: "${SCRIPT_FONT}", ${value} !important;`);
    });
    return out.join('\n');
  }

  // ===== CSS =====
  const ROOTS = ':root, .cds-root, .dframe-root, [data-mode]';
  function buildCSS(fontVarCSS) {
    return [
      PAGE_BACKGROUND.enabled ? `
        ${ROOTS} { --cgpt-page-bg: ${PAGE_BACKGROUND.color}; --cds-surface-1: var(--cgpt-page-bg) !important; }
        html, body, main, [data-testid="primary-pane"], [data-testid="pane-scroller"] {
          background-color: var(--cgpt-page-bg) !important;
        }
        /* Gradient strip that fades the transcript into the composer. */
        #dock { background-image: linear-gradient(transparent 24px, var(--cgpt-page-bg) 60%) !important; }
      ` : '',
      UI_BACKGROUND.enabled ? `
        ${ROOTS} { --cgpt-ui-bg: ${UI_BACKGROUND.color}; --cds-surface-sidebar: var(--cgpt-ui-bg) !important; }
        [data-testid="sidebar"], aside[data-app-frame-sidebar],
        header[data-sidebar-top-bar], [data-testid="chat-header"] {
          background-color: var(--cgpt-ui-bg) !important;
        }
      ` : '',
      CODE_BACKGROUND.enabled ? `
        :root { --cgpt-code-bg: ${CODE_BACKGROUND.color}; }
        [${A.code}] { background-color: var(--cgpt-code-bg) !important; border-color: var(--cgpt-code-bg) !important; }
        [${A.code}] > div, [${A.code}] pre { background-color: transparent !important; background-image: none !important; }
      ` : '',
      TEXT_COLOR.enabled ? `
        ${ROOTS} { --cgpt-text: ${TEXT_COLOR.color}; --cds-text-primary: var(--cgpt-text) !important; }
        :is(${contentRoots}) :is(p,h1,h2,h3,h4,h5,h6,li,blockquote,dt,dd,figcaption,th,td):not(:is(pre *,code *)),
        ${SELECT.user} { color: var(--cgpt-text) !important; }
      ` : '',
      FONT.enabled ? `
        ${ROOTS} {
          ${fontVarCSS}
        }
      ` : '',
      FONT.enabled && FONT.universal ? `
        body :not(:is(pre, pre *, code, code *, svg, svg *, math, math *,
          [class*="cm-editor"], [class*="cm-editor"] *, .monaco-editor, .monaco-editor *)) {
          font-family: "${SCRIPT_FONT}", var(--font-sans, ui-sans-serif),
            -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif !important;
        }
      ` : '',
      DIRECTION.enabled ? `
        [${A.direction}="rtl"] { direction: rtl !important; text-align: right !important; }
        [${A.direction}="ltr"] { direction: ltr !important; text-align: left !important; }
        /* Heading direction belongs to the actual heading. */
        :is(h1,h2,h3,h4,h5,h6,[role="heading"])[${A.direction}] {
          width: 100% !important; min-width: 0 !important;
          align-self: stretch !important; justify-self: stretch !important;
        }
        /* A list owns marker placement and majority alignment. Its text
           descendants may have an independent reading direction. */
        :is(ul,ol)[${A.direction}="rtl"] {
          --cgpt-list-align: right;
          direction: rtl !important; text-align: right !important;
          padding-right: 1.5em !important; padding-left: 0 !important;
        }
        :is(ul,ol)[${A.direction}="ltr"] {
          --cgpt-list-align: left;
          direction: ltr !important; text-align: left !important;
          padding-left: 1.5em !important; padding-right: 0 !important;
        }
        :is(ul,ol)[${A.direction}] > li {
          direction: inherit !important;
          text-align: var(--cgpt-list-align) !important;
        }
        :is(ul,ol)[${A.direction}] > li :is(p,div,span) {
          text-align: var(--cgpt-list-align) !important;
        }
        table[${A.table}="rtl"] { direction: rtl !important; }
        table[${A.table}="ltr"] { direction: ltr !important; }
        table[${A.table}] :is(th,td)[${A.direction}="rtl"] { direction: rtl !important; unicode-bidi: normal !important; }
        table[${A.table}] :is(th,td)[${A.direction}="ltr"] { direction: ltr !important; unicode-bidi: normal !important; }
        table[${A.table}] :is(th,td)[${A.column}="rtl"],
        table[${A.table}] :is(th,td)[${A.column}="rtl"] :is(p,div,span) { text-align: right !important; }
        table[${A.table}] :is(th,td)[${A.column}="ltr"],
        table[${A.table}] :is(th,td)[${A.column}="ltr"] :is(p,div,span) { text-align: left !important; }
        table[${A.table}] :is(th,td) { line-height: 1.8 !important; }
      ` : '',
      'pre, pre *, code, code * { direction: ltr !important; text-align: left !important; }'
    ].join('\n');
  }
  function installCSS(fontVarCSS) {
    const css = buildCSS(fontVarCSS);
    let style = document.getElementById(IDS.css);
    if (!style) { style = document.createElement('style'); style.id = IDS.css; document.head.append(style); }
    if (style.textContent !== css) style.textContent = css;
  }

  // ===== FONT ENGINE =====
  // claude.ai sends "font-src 'self' assets.claude.ai assets-proxy.anthropic.com".
  // An @font-face pointing at fonts.gstatic.com, or at a blob:/data: URL, is
  // blocked by that policy. The FontFace constructor with a raw ArrayBuffer is
  // not a URL fetch, so it is not subject to font-src. The woff2 bytes are
  // downloaded through GM_xmlhttpRequest and registered that way.
  let fontReady = false;
  const buttonOriginalSize = new WeakMap();
  function parseSegments(spec) {
    return spec.split(',').map(segment => {
      const match = segment.trim().match(/^U\+([0-9A-F?]+)(?:-([0-9A-F]+))?$/i);
      if (!match) return null;
      return [parseInt(match[1].replace(/\?/g, '0'), 16),
              match[2] ? parseInt(match[2], 16) : parseInt(match[1].replace(/\?/g, 'F'), 16)];
    }).filter(Boolean);
  }
  // A Google subset (e.g. "latin") can touch the script's ranges at a single
  // stray code point such as U+FEFF. Such a face is rejected: it must cover
  // the script's main block. Accepted faces are clipped to the script ranges,
  // so Latin glyphs of the web font are never used.
  function usableRange(spec) {
    if (!spec) return unicodeRanges();
    const segments = parseSegments(spec);
    const [coreLo, coreHi] = ranges[0];
    if (!segments.some(([lo, hi]) => lo <= coreHi && hi >= coreLo)) return '';
    const hex = n => n.toString(16);
    const clipped = [];
    for (const [lo, hi] of segments) {
      for (const [a, b] of ranges) {
        const from = Math.max(lo, a), to = Math.min(hi, b);
        if (from <= to) clipped.push(from === to ? `U+${hex(from)}` : `U+${hex(from)}-${hex(to)}`);
      }
    }
    return clipped.join(', ');
  }
  function request(url, responseType) {
    return new Promise((resolve, reject) => {
      if (typeof GM_xmlhttpRequest !== 'function') { reject(new Error('GM_xmlhttpRequest unavailable')); return; }
      GM_xmlhttpRequest({
        method: 'GET', url, timeout: 15000, responseType,
        headers: responseType === 'arraybuffer' ? {} : { Accept: 'text/css' },
        onload(res) {
          if (res.status >= 200 && res.status < 300) resolve(responseType === 'arraybuffer' ? res.response : (res.responseText || ''));
          else reject(new Error(`HTTP ${res.status} for ${url}`));
        },
        onerror: () => reject(new Error(`Request failed: ${url}`)),
        ontimeout: () => reject(new Error(`Request timed out: ${url}`))
      });
    });
  }
  // Turn Google's stylesheet into FontFace descriptors for the selected script.
  function parseGoogleFaces(cssText) {
    const blocks = cssText.match(/@font-face\s*\{[^}]*\}/g) || [];
    const faces = [];
    for (const block of blocks) {
      const range = block.match(/unicode-range\s*:\s*([^;]+);/i)?.[1];
      const unicodeRange = usableRange(range);
      if (!unicodeRange) continue;
      const url = block.match(/url\(\s*['"]?([^'")]+)['"]?\s*\)/i)?.[1];
      if (!url) continue;
      faces.push({
        url, unicodeRange,
        weight: block.match(/font-weight\s*:\s*([^;]+);/i)?.[1].trim() || '400',
        style: block.match(/font-style\s*:\s*([^;]+);/i)?.[1].trim() || 'normal'
      });
    }
    return faces;
  }
  async function registerFaces(faces) {
    let count = 0;
    for (const face of faces) {
      const data = await request(face.url, 'arraybuffer');
      const fontFace = new FontFace(SCRIPT_FONT, data, { weight: face.weight, style: face.style, unicodeRange: face.unicodeRange });
      await fontFace.load();
      document.fonts.add(fontFace);
      count++;
    }
    if (!count) throw new Error('No font faces registered');
  }
  async function registerLocalFont() {
    // local() is a font lookup on the user's machine, not a network fetch.
    const fontFace = new FontFace(SCRIPT_FONT, `local(${JSON.stringify(chosenFont)})`, { weight: '100 900', unicodeRange: unicodeRanges() });
    await fontFace.load();
    document.fonts.add(fontFace);
  }
  async function loadFont() {
    if (!FONT.enabled) return;
    if (!document.fonts || typeof FontFace !== 'function') { console.warn('[CGPT] Font Loading API unavailable'); return; }
    if (FONT.loadWebFont) {
      const family = encodeURIComponent(chosenFont).replace(/%20/g, '+');
      const base = `https://fonts.googleapis.com/css2?family=${family}`;
      const attempts = [
        { label: 'variable weights', url: `${base}:wght@100..900&display=swap` },
        { label: 'regular weight', url: `${base}:wght@400&display=swap` }
      ];
      for (const attempt of attempts) {
        try {
          const faces = parseGoogleFaces(await request(attempt.url, 'text'));
          if (!faces.length) throw new Error('No usable @font-face rules');
          await registerFaces(faces);
          fontReady = true; schedule(document.body);
          console.info(`[CGPT] Google Font loaded (${attempt.label}):`, chosenFont);
          return;
        } catch (error) {
          console.warn(`[CGPT] Font attempt failed (${attempt.label}):`, chosenFont, error);
        }
      }
    }
    try {
      await registerLocalFont();
      fontReady = true; schedule(document.body);
      console.info('[CGPT] Local font loaded:', chosenFont);
    } catch (error) {
      console.warn('[CGPT] Font unavailable; app fonts remain as fallback:', chosenFont, error);
    }
  }
  // Slightly reduce entirely Persian labels on buttons (Vazirmatn runs large).
  // Do not repeatedly shrink on incremental DOM updates.
  function adjustButtonSize(el) {
    const button = el.closest('button,[role="button"]');
    if (!button) return;
    const label = button.textContent?.trim() || '';
    const eligibleButton = FONT.shrinkButtons && LANGUAGE === 'fa' && !FONT.family.trim() &&
      chosenFont === 'Vazirmatn' && scriptPattern.test(label) && !hasLTRLetter(label);
    const prior = buttonOriginalSize.get(el);
    if (!eligibleButton) {
      if (!prior) return;
      if (prior.value) el.style.setProperty('font-size', prior.value, prior.priority);
      else el.style.removeProperty('font-size');
      el.removeAttribute(A.button); buttonOriginalSize.delete(el);
      return;
    }
    if (prior) return;
    const computed = parseFloat(getComputedStyle(el).fontSize);
    if (!Number.isFinite(computed)) return;
    buttonOriginalSize.set(el, { value: el.style.getPropertyValue('font-size'), priority: el.style.getPropertyPriority('font-size') });
    el.style.setProperty('font-size', `${Math.max(1, computed - 2)}px`, 'important');
    el.setAttribute(A.button, 'true');
  }
  function processFonts(scope = document.body) {
    if (!FONT.shrinkButtons || !fontReady || !scope?.isConnected) return;
    const walker = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT);
    const targets = new Set();
    if (scope.nodeType === Node.TEXT_NODE && scriptPattern.test(scope.nodeValue || '') && scope.parentElement) targets.add(scope.parentElement);
    while (walker.nextNode()) {
      const node = walker.currentNode;
      if (!scriptPattern.test(node.nodeValue || '')) continue;
      const el = node.parentElement;
      if (!el || el.closest(SELECT.forbidden) || isCode(el) || isWriting(el)) continue;
      targets.add(el);
    }
    targets.forEach(el => { if (!shouldHold(el)) adjustButtonSize(el); });
  }

  // ===== CODE =====
  // The code box is the [role="group"] element that wraps a <pre>.
  function markCodeBlocks(scope = document) {
    if (!CODE_BACKGROUND.enabled) return;
    const pres = scope.matches?.('pre') ? [scope] : [...(scope.querySelectorAll?.('pre') || [])];
    pres.forEach(pre => pre.closest('[role="group"]')?.setAttribute(A.code, ''));
  }

  // ===== STREAMING GUARD =====
  // Claude marks the reply being generated with data-is-streaming="true".
  // Never touch that reply while it streams: React replaces nodes constantly
  // and layout writes would fight scroll anchoring. One pass runs when the
  // attribute flips to "false".
  const streamingReplies = new Set();
  let streamFinishTimer = null;
  const assistantFor = node => {
    const el = node?.nodeType === Node.ELEMENT_NODE ? node : node?.parentElement;
    return el?.closest(SELECT.assistant) || null;
  };
  const isStreamingReply = reply => reply?.getAttribute('data-is-streaming') === 'true';
  function shouldHold(el) {
    return isStreamingReply(assistantFor(el));
  }
  function rememberStreamingMutation(node) {
    const reply = assistantFor(node);
    if (!isStreamingReply(reply)) return false;
    streamingReplies.add(reply);
    queueStreamFinalize();
    return true;
  }
  function queueStreamFinalize() {
    clearTimeout(streamFinishTimer);
    streamFinishTimer = null;
    if (!streamingReplies.size) return;
    streamFinishTimer = setTimeout(() => {
      streamFinishTimer = null;
      for (const reply of [...streamingReplies]) {
        if (!reply.isConnected) { streamingReplies.delete(reply); continue; }
        if (isStreamingReply(reply)) continue;
        streamingReplies.delete(reply);
        schedule(reply); // One layout pass, after generation has finished.
      }
      if (streamingReplies.size) queueStreamFinalize();
    }, 450);
  }

  // ===== SHARED LAYOUT ENGINE =====
  const structuralChildren = 'p,h1,h2,h3,h4,h5,h6,li,ul,ol,table,blockquote,[role="heading"]';
  function processBlock(el) {
    if (shouldHold(el)) return;
    if (!eligible(el) || el.matches('li,ul,ol') || el.querySelector('table,pre')) return;
    // Generic containers may include multiple independent blocks.
    // Never assign them a common direction based on their first paragraph.
    if (el.querySelector(structuralChildren)) {
      if (el.hasAttribute(A.direction)) el.removeAttribute(A.direction);
      return;
    }
    const value = textOf(el);
    if (value) setAttr(el, A.direction, detect(value));
  }
  function listItemText(item) {
    // Children of a nested list vote independently.
    const clone = item.cloneNode(true);
    clone.querySelectorAll('ul,ol,table,pre,code,button,input,textarea,select,svg,script,style')
      .forEach(node => node.remove());
    return clone.textContent?.trim() || '';
  }
  function processList(list) {
    if (shouldHold(list)) return;
    if (!eligible(list) || list.querySelector('table')) return;
    const items = [...list.children].filter(el => el.tagName === 'LI');
    let rtl = 0, ltr = 0, first = null;
    for (const item of items) {
      const value = listItemText(item);
      if (!value) continue;
      const direction = detect(value);
      if (!first) first = direction;
      if (direction === 'rtl') rtl++; else ltr++;
    }
    if (first) setAttr(list, A.direction, rtl === ltr ? first : rtl > ltr ? 'rtl' : 'ltr');
  }
  const normalizeHeader = value => (value || '').trim().toLowerCase().replace(/\s+/g, ' ').replace(/[.:،؛]+$/u, '').trim();
  const isNumberHeader = value => {
    const normalized = normalizeHeader(value);
    return [...normalized].length <= 2 || rowNumberHeaders.has(normalized);
  };
  const cells = row => [...row.children].filter(el => el.matches('th,td'));
  function processTable(table) {
    if (shouldHold(table)) return;
    if (!table.isConnected || isCode(table)) return;
    const rows = [...table.querySelectorAll('tr')].filter(row => row.closest('table') === table);
    if (!rows.length) return;
    const headerRow = table.querySelector('thead tr') || rows.find(row => row.querySelector('th')) || rows[0];
    const headers = cells(headerRow);
    const main = isNumberHeader(headers[0]?.textContent || '') && headers[1] ? headers[1] : headers.find(cell => cell.textContent?.trim());
    const sample = main?.textContent?.trim() || cells(rows[0])[0]?.textContent?.trim() || '';
    const tableDirection = sample ? detect(sample) : 'ltr';
    setAttr(table, A.table, tableDirection);
    const count = Math.max(0, headers.length, ...rows.map(row => cells(row).length));
    const alignments = Array.from({ length: count }, (_, index) => {
      const title = headers[index]?.textContent?.trim() || '';
      if (normalizeHeader(title) && !isNumberHeader(title)) return detect(title);
      for (const row of rows) {
        if (row === headerRow) continue;
        const cell = cells(row)[index];
        if (!cell) continue;
        const value = textOf(cell);
        if (value && FIRST_LETTER.test(value)) return detect(value);
      }
      return tableDirection;
    });
    rows.forEach(row => cells(row).forEach((cell, index) => {
      const value = textOf(cell);
      if (value) setAttr(cell, A.direction, detect(value));
      else cell.removeAttribute(A.direction);
      setAttr(cell, A.column, alignments[index] || tableDirection);
    }));
  }
  function processComposerDirection(scope = document) {
    if (!DIRECTION.composer) return;
    const inputs = new Set();
    if (scope.nodeType === Node.ELEMENT_NODE && scope.matches(SELECT.composer)) inputs.add(scope);
    scope.querySelectorAll?.(SELECT.composer).forEach(el => inputs.add(el));
    inputs.forEach(el => {
      const value = el.textContent?.trim() || '';
      if (value) setAttr(el, A.direction, detect(value));
      else el.removeAttribute(A.direction);
    });
  }
  function processLayout(scope = document.body) {
    if (!DIRECTION.enabled || !scope?.isConnected) return;
    const blocks = new Set(), lists = new Set(), userRoots = new Set(), tables = new Set();
    const add = el => {
      if (!el || el.nodeType !== Node.ELEMENT_NODE) return;
      if (el.matches(SELECT.blocks)) blocks.add(el);
      if (el.matches('ul,ol')) lists.add(el);
      if (el.matches('table')) tables.add(el);
      if (el.matches(SELECT.user)) userRoots.add(el);
    };
    add(scope);
    scope.querySelectorAll?.(`${SELECT.blocks},ul,ol,table,${SELECT.user}`).forEach(add);
    // Re-evaluate each containing list/table/block after an inner change.
    for (let parent = scope.parentElement; parent && parent !== document.body; parent = parent.parentElement) {
      if (parent.matches(`table,ul,ol,${SELECT.user}`)) add(parent);
      else if (parent.matches(SELECT.blocks)) add(parent);
    }
    blocks.forEach(processBlock);
    lists.forEach(processList);
    tables.forEach(table => {
      try { processTable(table); }
      catch (error) { console.error('[CGPT] Table processing failed:', error, table); }
    });
    userRoots.forEach(root => {
      if (!eligible(root) || root.querySelector(`${SELECT.blocks},ul,ol,table`)) {
        if (root.hasAttribute(A.direction)) root.removeAttribute(A.direction);
        return;
      }
      const value = textOf(root);
      if (value) setAttr(root, A.direction, detect(value));
    });
    processComposerDirection(scope);
  }

  // ===== INCREMENTAL UPDATE COORDINATOR =====
  let scheduled = false;
  const pending = new Set();
  const STREAM_SETTLE_MS = 350;
  let mutationTimer = null;
  const mutationPending = new Set();
  const relevantSelector = `${SELECT.messages},${SELECT.writing},${SELECT.composer}`;
  function updateScope(scope) {
    if (!scope?.isConnected) return;
    if (CODE_BACKGROUND.enabled) markCodeBlocks(scope);
    processFonts(scope); processLayout(scope);
  }
  function schedule(scope) {
    if (!scope?.isConnected) return;
    if (shouldHold(scope)) { rememberStreamingMutation(scope); return; }
    pending.add(scope);
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(() => {
      scheduled = false;
      const batch = [...pending]; pending.clear();
      const selected = batch.filter(node => !batch.some(other => other !== node && other.contains(node)));
      selected.forEach(node => {
        try { updateScope(node); }
        catch (error) { console.error('[CGPT] Incremental update failed:', error, node); }
      });
    });
  }
  function scheduleMutation(scope) {
    if (!scope?.isConnected) return;
    if (rememberStreamingMutation(scope)) return;
    mutationPending.add(scope);
    clearTimeout(mutationTimer);
    mutationTimer = setTimeout(() => {
      mutationTimer = null;
      const batch = [...mutationPending];
      mutationPending.clear();
      const connected = batch.filter(node => node.isConnected);
      connected.filter(node => !connected.some(other => other !== node && other.contains(node)))
        .forEach(schedule);
    }, STREAM_SETTLE_MS);
  }
  function mutationScope(target) {
    const el = target.nodeType === Node.ELEMENT_NODE ? target : target.parentElement;
    if (!el) return null;
    return el.closest(`${SELECT.blocks},ul,ol,td,th,${SELECT.composer}`) ||
      el.closest(`${SELECT.messages},${SELECT.writing}`) || null;
  }
  function start() {
    const fontVarCSS = FONT.enabled ? collectFontVars() : '';
    installCSS(fontVarCSS);
    loadFont();
    markCodeBlocks(); processFonts(document.body); processLayout(document.body);
    new MutationObserver(records => {
      for (const record of records) {
        if (record.type === 'attributes') {
          // data-is-streaming flipped: arm (true) or finish (false) the reply.
          const reply = record.target;
          if (isStreamingReply(reply)) streamingReplies.add(reply);
          queueStreamFinalize();
          continue;
        }
        const ancestor = mutationScope(record.target);
        if (ancestor) scheduleMutation(ancestor);
        if (record.type !== 'childList') continue;
        for (const node of record.addedNodes) {
          if (node.nodeType !== Node.ELEMENT_NODE) continue;
          if (node.matches(relevantSelector) || node.matches(`${SELECT.blocks},ul,ol,table`)) scheduleMutation(node);
          node.querySelectorAll?.(relevantSelector).forEach(scheduleMutation);
          // Newly hydrated content can be wrapped in unclassified divs.
          if (node.querySelector?.(`${SELECT.blocks},ul,ol,table`)) scheduleMutation(node);
        }
      }
    }).observe(document.body, {
      childList: true, subtree: true, characterData: true,
      attributes: true, attributeFilter: ['data-is-streaming']
    });
    // SPA navigation and BFCache restore may reuse entire message trees.
    window.addEventListener('pageshow', () => schedule(document.body));
    window.addEventListener('popstate', () => schedule(document.body));
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) schedule(document.body);
    });
    document.addEventListener('input', event => {
      if (event.target?.closest?.(SELECT.composer)) schedule(event.target.closest(SELECT.composer));
    }, true);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
  else start();
})();
