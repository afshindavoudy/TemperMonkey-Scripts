// ==UserScript==
// @name         RTL Style for ChatGPT Web
// @name:fa      تنظیم جهت و فونت فارسی ChatGPT
// @name:ar      تنسيق اتجاه النص والخط في ChatGPT
// @name:he      עיצוב כיווניות טקסט וגופנים ב-ChatGPT
// @name:ur      ChatGPT کے متن کی سمت اور فونٹ کی ترتیب
// @namespace    local.chatgpt.persian
// @version      3.9.1
// @description  Multilingual RTL/LTR layout, script-specific fonts, and customizable backgrounds.
// @description:fa تنظیم جهت متن، فونت فارسی و رنگ پس‌زمینه در ChatGPT
// @description:ar تخصيص اتجاه النص والخطوط وألوان الخلفية في ChatGPT
// @description:he התאמת כיווניות טקסט, גופנים וצבעי רקע ב-ChatGPT
// @description:ur ChatGPT میں متن کی سمت، فونٹس اور پس منظر کے رنگ کی تخصیص
// @match        https://chatgpt.com/*
// @run-at       document-idle
// @grant        GM_xmlhttpRequest
// @connect      fonts.googleapis.com
// @connect      fonts.gstatic.com
// @license      MIT
// @updateURL    https://raw.githubusercontent.com/afshindavoudy/TemperMonkey-Scripts/main/chatgpt-rtl.user.js
// @downloadURL  https://raw.githubusercontent.com/afshindavoudy/TemperMonkey-Scripts/main/chatgpt-rtl.user.js
// ==/UserScript==

 (() => {
   'use strict';

   // ===== USER SETTINGS =====
   // Supported: fa, ar, ur, ps, ckb, he, syr
   const LANGUAGE = 'fa';
   // Main chat + the strip surrounding the composer (not the composer itself).
   const PAGE_BACKGROUND = { enabled: false, color: '#10141C' };
   // Top app header + entire sidebar, including the profile/footer area.
   const UI_BACKGROUND = { enabled: false, color: '#0d1118' };
   const CODE_BACKGROUND = { enabled: false, color: '#242729' };
   const TEXT_COLOR = { enabled: false, color: '#E4E4E7' };
   // Empty family chooses the default for LANGUAGE.
   const FONT = { enabled: true, family: '', loadWebFont: true };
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
   const FONT_OPTIONS = Object.freeze({
     fa: ['Vazirmatn', 'Noto Naskh Arabic', 'Noto Sans Arabic'],
     ar: ['Noto Naskh Arabic', 'Noto Sans Arabic', 'Amiri'],
     ur: ['Noto Nastaliq Urdu', 'Noto Naskh Arabic'],
     ps: ['Noto Naskh Arabic', 'Noto Sans Arabic'],
     ckb: ['Noto Sans Arabic', 'Noto Naskh Arabic'],
     he: ['Noto Sans Hebrew', 'Noto Serif Hebrew'],
     syr: ['Noto Sans Syriac', 'Noto Sans Syriac Eastern']
   });
   const PRESET = LANGUAGE_PRESETS[LANGUAGE] || LANGUAGE_PRESETS.fa;
   const chosenFont = FONT.family.trim().replace(/^['"]|['"]$/g, '') || PRESET.font;
   const SCRIPT_FONT = 'CGPT Script Only';
   const IDS = { css: 'cgpt-rtl-style', font: 'cgpt-script-only-font' };
   const A = {
     direction: 'data-cgpt-dir', table: 'data-cgpt-table-dir',
     column: 'data-cgpt-col-align', code: 'data-cgpt-code-block',
     button: 'data-cgpt-persian-button',
     choiceGroup: 'data-cgpt-choice-group', choiceRow: 'data-cgpt-choice-row',
     choiceControl: 'data-cgpt-choice-control'
   };
   const SELECT = {
     composer: '#prompt-textarea, [class*="AdaptiveFooterInput-"] [contenteditable="true"]',
     writing: '.ProseMirror[contenteditable="true"]:not(#prompt-textarea)',
     messages: [
       '[data-message-author-role="assistant"]', '[data-message-author-role="user"]',
       '.bg-user-message', '[class*="DilResponseRoot-"]', '[class*="DiIResponseRoot-"]',
       '[class*="MarkdownRoot-"]', '[class*="Renderer-"]'
     ].join(','),
     blocks: [
       'p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'li', 'blockquote',
       'dt', 'dd', 'figcaption', '[class*="Paragraph-"]',
       '[class*="Title-"]', '[class*="Heading-"]',
       '[data-d-text-flow]', '[role="heading"]'
     ].join(','),
     footer: '[class*="thread-scroll-container"] > div[class*="footer-"][class*="shiftWithTranscript-"]',
     codePre: '[class*="Renderer-"] pre, [class*="transcriptContent-"] pre',
     forbidden: 'pre, code, svg, math, script, style, noscript, input, textarea, select'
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

   // ===== CSS =====
   const css = [
     PAGE_BACKGROUND.enabled ? `
       :root {
         --cgpt-page-bg: ${PAGE_BACKGROUND.color};
         --main-surface-primary: var(--cgpt-page-bg) !important;
         --main-surface-secondary: var(--cgpt-page-bg) !important;
       }
       html, body, main, [class*="WorkspaceContent-"],
       [class*="thread-scroll-container"], [class*="transcriptContent-"],
       [class*="shiftWithTranscript-"],
       [class*="footer-"][class*="shiftWithTranscript-"],
       ${SELECT.footer}, #thread-bottom-container, #thread-bottom {
         background-color: var(--cgpt-page-bg) !important;
       }
       /* Verified black overlay at the bottom of the composer strip. */
       div[aria-hidden="true"].bg-surface.pointer-events-none.absolute.bottom-0,
       [data-thread-scroll-footer="true"] > div[aria-hidden="true"].bg-surface {
         background-color: var(--cgpt-page-bg) !important;
         background-image: none !important;
       }
       #thread-bottom-container, #thread-bottom,
       [class*="thread-scroll-container"] > [class*="footer-"] {
         background-image: none !important;
       }
     ` : '',
     UI_BACKGROUND.enabled ? `
       :root { --cgpt-ui-bg: ${UI_BACKGROUND.color}; }
       /* Header is transparent by default; its color comes from main underneath. */
       header.draggable.fixed,
       header.draggable.fixed [class*="group/titlebar"] {
         background-color: var(--cgpt-ui-bg) !important;
       }
       /* Sidebar containers only: preserve selected rows, hover styles and buttons. */
       aside[class*="app-shell"], .sidebar-navigation,
       .sidebar-navigation > nav,
       .sidebar-navigation > nav > div[class*="sidebar-footer"],
       aside[class*="app-shell"] > nav,
       /* Collapsed sidebar rail (verified in Chrome DevTools). */
       nav.group\\/sidebar-rail {
         background-color: var(--cgpt-ui-bg) !important;
       }
     ` : '',
     /* Remove only the confirmed Voice Mode composer shadow gradient. */
     `
       .uNUrfYUR.AcMqqjT2 { background-image: none !important; }
     `,
     CODE_BACKGROUND.enabled ? `
       :root { --cgpt-code-bg: ${CODE_BACKGROUND.color}; }
       [${A.code}] { background-color: var(--cgpt-code-bg) !important; border-color: var(--cgpt-code-bg) !important; }
       [${A.code}] div:has(pre), [${A.code}] pre,
       [${A.code}] :is([class*="overflow-x-auto"],[class*="overflow-y-auto"],[class*="overflow-auto"]),
       [${A.code}] :is([class*="ActionBar-"],[class*="StickyActionBar-"]) {
         background-color: var(--cgpt-code-bg) !important;
         background-image: none !important; border-color: var(--cgpt-code-bg) !important;
       }
     ` : '',
     TEXT_COLOR.enabled ? `
       :root { --cgpt-text: ${TEXT_COLOR.color}; --text-primary: var(--cgpt-text) !important; }
       :is(${contentRoots}) :is(p,h1,h2,h3,h4,h5,h6,li,blockquote,dt,dd,figcaption,th,td):not(:is(pre *,code *)),
       .bg-user-message { color: var(--cgpt-text) !important; }
     ` : '',
     FONT.enabled ? `
       /* A synthetic family contains only the selected RTL script's glyphs.
          Latin text falls through to the app's regular fonts. */
       html, body, body :not(:is(pre, pre *, code, code *, svg, svg *, math, math *,
         [class*="cm-editor"], [class*="cm-editor"] *, .monaco-editor, .monaco-editor *)) {
         font-family: "${SCRIPT_FONT}", var(--font-sans, ui-sans-serif),
           -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif !important;
       }
       #prompt-textarea, #prompt-textarea *,
       [contenteditable="true"], [contenteditable="true"] *,
       input, textarea, select, button, input::placeholder, textarea::placeholder {
         font-family: "${SCRIPT_FONT}", var(--font-sans, ui-sans-serif),
           -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif !important;
       }
     ` : '',
     DIRECTION.enabled ? `
       [${A.direction}="rtl"] { direction: rtl !important; text-align: right !important; }
       [${A.direction}="ltr"] { direction: ltr !important; text-align: left !important; }
       /* Heading direction belongs to the actual heading, not a message-wide wrapper. */
       :is(h1,h2,h3,h4,h5,h6,[role="heading"],[class*="Heading-"],[class*="Title-"])[${A.direction}] {
         width: 100% !important;
         min-width: 0 !important;
         align-self: stretch !important;
         justify-self: stretch !important;
       }
       :is(h1,h2,h3,h4,h5,h6,[role="heading"],[class*="Heading-"],[class*="Title-"])[${A.direction}="ltr"] {
         direction: ltr !important; text-align: left !important;
       }
       :is(h1,h2,h3,h4,h5,h6,[role="heading"],[class*="Heading-"],[class*="Title-"])[${A.direction}="rtl"] {
         direction: rtl !important; text-align: right !important;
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
         /* Keep the marker on the list's side, not on the item's language side. */
         direction: inherit !important;
         text-align: var(--cgpt-list-align) !important;
       }
       :is(ul,ol)[${A.direction}] > li :is(p,div,span,[data-d-text-flow]) {
         text-align: var(--cgpt-list-align) !important;
       }
       :is(ul,ol)[${A.direction}] > li > :is(p,div,[data-d-text-flow]) {
         min-width: 0;
         flex: 1 1 auto;
       }
       /* A single choice GROUP owns the side of all its options. The option
          ROW is the layout boundary even when UI components insert wrappers. */
       [${A.choiceGroup}="rtl"] { direction: rtl !important; text-align: right !important; }
       [${A.choiceGroup}="ltr"] { direction: ltr !important; text-align: left !important; }
       [${A.choiceGroup}="rtl"] [${A.choiceRow}] {
         direction: rtl !important; text-align: right !important;
       }
       [${A.choiceGroup}="ltr"] [${A.choiceRow}] {
         direction: ltr !important; text-align: left !important;
       }
       /* A row is not necessarily a DIRECT child of the group. */
       [${A.choiceGroup}] [${A.choiceRow}] {
         display: flex !important;
         flex-direction: row !important;
         align-items: center !important;
         justify-content: flex-start !important;
         gap: .6em !important;
         width: 100% !important;
         min-width: 0 !important;
         list-style: none !important;
       }
       /* Text wrappers must not consume the entire row and push the control
          to the opposite edge. This is the critical 3.7.9 layout conflict. */
       [${A.choiceGroup}] [${A.choiceRow}] > * {
         flex: 0 1 auto !important;
         width: auto !important;
         min-width: 0 !important;
         max-width: 100% !important;
       }
       [${A.choiceGroup}] [${A.choiceRow}] > [${A.choiceControl}] {
         order: -1 !important;
         flex: 0 0 auto !important;
         width: auto !important;
       }
       /* Reading direction is independently set on the text node; the whole
          row must nevertheless align to the group-selected side. */
       [${A.choiceGroup}="rtl"] [${A.choiceRow}] :is(p,span,div,label,[data-d-text-flow],[${A.direction}]) {
         text-align: right !important;
       }
       [${A.choiceGroup}="ltr"] [${A.choiceRow}] :is(p,span,div,label,[data-d-text-flow],[${A.direction}]) {
         text-align: left !important;
       }
       [${A.choiceGroup}] [${A.choiceRow}] :is(input[type="checkbox"],input[type="radio"],
         [role="checkbox"],[role="radio"]) {
         flex-shrink: 0 !important;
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
     'pre, pre *, code, code * { font-family: ui-monospace, Menlo, monospace !important; direction: ltr !important; text-align: left !important; }'
   ].join('\n');
   function installCSS() {
     let style = document.getElementById(IDS.css);
     if (!style) { style = document.createElement('style'); style.id = IDS.css; document.head.append(style); }
     if (style.textContent !== css) style.textContent = css;
   }

   // ===== FONT ENGINE: fixed @font-face parsing & script glyph coverage =====
   let fontReady = false;
   const buttonOriginalSize = new WeakMap();
   function overlapsRange(spec) {
     if (!spec) return true;
     return spec.split(',').some(segment => {
       const match = segment.trim().match(/^U\+([0-9A-F?]+)(?:-([0-9A-F]+))?$/i);
       if (!match) return false;
       const lo = parseInt(match[1].replace(/\?/g, '0'), 16);
       const hi = match[2] ? parseInt(match[2], 16) : parseInt(match[1].replace(/\?/g, 'F'), 16);
       return ranges.some(([a,b]) => lo <= b && hi >= a);
     });
   }
   const FONT_TEST_TEXT = { fa:'سلام', ar:'مرحبا', ur:'سلام', ps:'سلام', ckb:'سڵاو', he:'שלום', syr:'ܫܠܡܐ' };
   const fontTestText = FONT_TEST_TEXT[LANGUAGE] || FONT_TEST_TEXT.fa;
   function installFontCSS(value) {
     let style = document.getElementById(IDS.font);
     if (!style) { style = document.createElement('style'); style.id = IDS.font; document.head.append(style); }
     style.textContent = value;
     fontReady = false;
   }
   function fontCSSFromGoogle(cssText) {
     // Correct regexes: single escaping in regex literals, not double escaping.
     const blocks = cssText.match(/@font-face\s*\{[^}]*\}/g) || [];
     return blocks.filter(block => {
       const spec = block.match(/unicode-range\s*:\s*([^;]+);/i)?.[1];
       return overlapsRange(spec);
     }).map(block => {
       if (!/src\s*:/i.test(block) || !/font-family\s*:/i.test(block)) return '';
       let renamed = block.replace(/font-family\s*:\s*[^;]+;/i, `font-family: "${SCRIPT_FONT}";`);
       // Keep Google's own subset ranges. Replacing every Latin and Arabic
       // subset with the same range can make a Latin-only font file win.
       // For unsplit faces, restrict usage to the selected RTL script.
       if (!/unicode-range\s*:/i.test(renamed)) {
         renamed = renamed.replace(/}\s*$/, `unicode-range: ${unicodeRanges()}; }`);
       }
       return renamed;
     }).filter(Boolean).join('\n');
   }
   function requestFontCSS(url) {
     return new Promise((resolve, reject) => {
       if (typeof GM_xmlhttpRequest !== 'function') { reject(new Error('GM_xmlhttpRequest unavailable')); return; }
       GM_xmlhttpRequest({
         method: 'GET', url, timeout: 15000, headers: { Accept: 'text/css' },
         onload(res) {
           if (res.status >= 200 && res.status < 300) resolve(res.responseText || '');
           else reject(new Error(`Google Fonts HTTP ${res.status}`));
         },
         onerror: () => reject(new Error('Google Fonts stylesheet request failed')),
         ontimeout: () => reject(new Error('Google Fonts stylesheet request timed out'))
       });
     });
   }
   async function verifyFontLoaded() {
     if (!document.fonts?.load) throw new Error('Font Loading API unavailable');
     const faces = await Promise.race([
       document.fonts.load(`400 16px "${SCRIPT_FONT}"`, fontTestText),
       new Promise((_, reject) => setTimeout(() => reject(new Error('Font file loading timed out')), 15000))
     ]);
     if (!faces.length || !faces.some(face => face.status === 'loaded')) {
       throw new Error('No matching font face was loaded');
     }
     fontReady = true;
     schedule(document.body);
   }
   async function loadFont() {
     if (!FONT.enabled) return;
     if (!FONT.loadWebFont) {
       installFontCSS(`@font-face { font-family: "${SCRIPT_FONT}"; src: local(${JSON.stringify(chosenFont)}); font-weight: 100 900; unicode-range: ${unicodeRanges()}; }`);
       try { await verifyFontLoaded(); console.info('[CGPT] Local font loaded:', chosenFont); }
       catch (err) { console.warn('[CGPT] Local font unavailable:', chosenFont, err); }
       return;
     }
     const family = encodeURIComponent(chosenFont).replace(/%20/g, '+');
     const base = `https://fonts.googleapis.com/css2?family=${family}`;
     const attempts = [
       { label: 'variable weights', url: `${base}:wght@100..900&display=swap` },
       { label: 'regular weight', url: `${base}:wght@400&display=swap` }
     ];
     for (const attempt of attempts) {
       try {
         const rawCSS = await requestFontCSS(attempt.url);
         const fontCSS = fontCSSFromGoogle(rawCSS);
         if (!fontCSS) throw new Error('No usable @font-face rules');
         installFontCSS(fontCSS);
         await verifyFontLoaded();
         console.info(`[CGPT] Google Font loaded (${attempt.label}):`, chosenFont);
         return;
       } catch (error) {
         console.warn(`[CGPT] Font attempt failed (${attempt.label}):`, chosenFont, error);
       }
     }
     console.warn('[CGPT] Font unavailable; app fonts remain as fallback:', chosenFont);
   }
   // Original 3.2 behavior: slightly reduce entirely Persian labels on buttons.
   // Do not repeatedly shrink on incremental DOM updates.
   function adjustButtonSize(el) {
     const button = el.closest('button,[role="button"]');
     if (!button) return;
     const label = button.textContent?.trim() || '';
     const eligibleButton = LANGUAGE === 'fa' && !FONT.family.trim() &&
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
     if (!fontReady || !scope?.isConnected) return;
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

   // ===== CODE / FOOTER =====
   function markCodeBlocks(scope = document) {
     if (!CODE_BACKGROUND.enabled) return;
     const pres = scope.matches?.(SELECT.codePre) ? [scope] : [...(scope.querySelectorAll?.(SELECT.codePre) || [])];
     pres.forEach(pre => {
       const boundary = pre.closest('[class*="Renderer-"],[class*="transcriptContent-"]');
       if (!boundary) return;
       let container = pre.parentElement;
       while (container && container !== boundary) {
         if (container.querySelector('[class*="ActionBar-"]')) break;
         container = container.parentElement;
       }
       if (!container || container === boundary) container = pre.parentElement;
       container?.setAttribute(A.code, '');
     });
   }
   function updateFooter(scope = document) {
     if (!PAGE_BACKGROUND.enabled) return;
     const footers = scope.matches?.(SELECT.footer) ? [scope] : [...(scope.querySelectorAll?.(SELECT.footer) || [])];
     footers.forEach(el => el.style.setProperty('background-color', PAGE_BACKGROUND.color, 'important'));
   }

   // ===== STREAMING GUARD =====
   // Avoid modifying the assistant reply while the app is composing it.
   // React can replace text nodes / wrappers repeatedly during generation;
   // direction or alignment writes then compete with scroll anchoring.
   const assistantSelector = '[data-message-author-role="assistant"]';
   const stopSelector = [
     '[data-testid="stop-button"]',
     'button[aria-label="Stop"]',
     'button[aria-label="Stop generating"]',
     'button[aria-label="Stop streaming"]',
     'button[aria-label="توقف"]',
     'button[aria-label="توقف تولید"]'
   ].join(',');
   const streamingReplies = new Set();
   const lastStreamMutation = new WeakMap();
   const STREAM_IDLE_MS = 1800;
   let streamFinishTimer = null;
   function isGenerating() {
     return !!document.querySelector(stopSelector);
   }
   function newestAssistant() {
     const messages = document.querySelectorAll(assistantSelector);
     return messages[messages.length - 1] || null;
   }
   function assistantFor(node) {
     const el = node?.nodeType === Node.ELEMENT_NODE ? node : node?.parentElement;
     return el?.closest(assistantSelector) || null;
   }
   function isActiveReply(el) {
     if (!el || !isGenerating()) return false;
     const active = newestAssistant();
     return !!active && (active === el || active.contains(el));
   }
   function shouldHold(el) {
     const reply = assistantFor(el);
     if (!reply) return false;
     if (isActiveReply(el)) return true;
     return streamingReplies.has(reply) &&
       performance.now() - (lastStreamMutation.get(reply) || 0) < STREAM_IDLE_MS;
   }
   function rememberStreamingMutation(node) {
     const reply = assistantFor(node);
     if (!reply) return false;
     if (isGenerating() && reply !== newestAssistant()) return false;
     streamingReplies.add(reply);
     lastStreamMutation.set(reply, performance.now());
     queueStreamFinalize();
     return true;
   }
   function queueStreamFinalize() {
     clearTimeout(streamFinishTimer);
     if (!streamingReplies.size) return;
     streamFinishTimer = setTimeout(() => {
       const now = performance.now();
       for (const reply of [...streamingReplies]) {
         if (!reply.isConnected) { streamingReplies.delete(reply); continue; }
         if (isActiveReply(reply) || now - (lastStreamMutation.get(reply) || 0) < STREAM_IDLE_MS) continue;
         streamingReplies.delete(reply);
         schedule(reply); // One layout pass, after generation/DOM stabilization.
       }
       if (streamingReplies.size) queueStreamFinalize();
     }, 450);
   }
   // ===== SHARED LAYOUT ENGINE =====
   const structuralChildren = 'p,h1,h2,h3,h4,h5,h6,li,ul,ol,table,blockquote,[role="heading"]';
   function processBlock(el) {
     if (shouldHold(el)) return;
     if (!eligible(el) || el.matches('li,ul,ol') || el.querySelector('table,pre')) return;
     // Generic renderer containers may include multiple independent blocks.
     // Never assign them a common direction based on their first paragraph.
     if (el.querySelector(structuralChildren)) {
       if (el.hasAttribute(A.direction)) el.removeAttribute(A.direction);
       return;
     }
     const value = textOf(el);
     if (value) setAttr(el, A.direction, detect(value));
   }
   function listItemText(item) {
     // Do not include children of a nested list when determining the language
     // of an item at the current level. The nested list votes independently.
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
   // Checkbox / radio groups may be rendered with divs, labels, list items,
   // or custom role-based controls. Only group sibling options, not headings.
   const CHOICE_CONTROL = [
     'input[type="checkbox"]', 'input[type="radio"]',
     '[role="checkbox"]', '[role="radio"]',
     'button[aria-checked="true"]', 'button[aria-checked="false"]'
   ].join(',');
   const choiceKind = el => {
     if (el.matches('input[type="radio"],[role="radio"]')) return 'radio';
     if (el.matches('input[type="checkbox"],[role="checkbox"]')) return 'checkbox';
     // Generic custom button: look for an explicitly named option control.
     const host = el.closest('[role="radiogroup"],[role="group"],[class*="Radio"],[class*="Checkbox"]');
     return host?.matches('[role="radiogroup"],[class*="Radio"]') ? 'radio' :
       host?.matches('[class*="Checkbox"]') ? 'checkbox' : null;
   };
   function optionRowFor(control) {
     // Prefer an actual label or an enclosing row with exactly one control.
     // Do not promote a parent containing the whole form to an option row.
     let best = null;
     for (let node = control; node && node !== document.body; node = node.parentElement) {
       if (node.matches?.(SELECT.messages)) break;
       const n = node.matches?.(CHOICE_CONTROL) ? 1 : node.querySelectorAll?.(CHOICE_CONTROL).length || 0;
       if (n !== 1) break;
       const content = textOf(node);
       if (FIRST_LETTER.test(content)) {
         best = node;
         // Prefer meaningful semantic boundaries, before traversing into
         // unrelated surrounding divs that may include a heading.
         if (node.matches('label,li,[role="radio"],[role="checkbox"],[role="option"]')) return node;
         if (node.matches('[class*="Choice-"],[class*="Checkbox-"],[class*="Radio-"]')) return node;
       }
     }
     return best;
   }
   function choiceGroupFor(control) {
     const kind = choiceKind(control);
     if (!kind) return null;
     const root = control.closest(SELECT.messages);
     // Use the nearest ancestor containing at least two SAME-KIND options.
     // This supports nested wrappers and does not require immediate siblings.
     for (let node = control.parentElement, depth = 0;
          node && node !== document.body && depth < 18;
          node = node.parentElement, depth++) {
       if (node.matches(SELECT.writing)) break;
       const related = [...node.querySelectorAll(CHOICE_CONTROL)]
         .filter(candidate => choiceKind(candidate) === kind);
       if (related.length < 2 || related.length > 60) {
         if (node === root) break;
         continue;
       }
       // Each individual option needs its own row. Refuse groups whose rows
       // overlap: that is a sign of an unrecognized/ambiguous DOM structure.
       const rows = related.map(optionRowFor);
       if (rows.some(row => !row) || new Set(rows).size !== related.length ||
           rows.some(row => rows.some(other => other !== row && (row.contains(other) || other.contains(row))))) {
         if (node === root) break;
         continue;
       }
       if (rows.some(row => !node.contains(row))) {
         if (node === root) break;
         continue;
       }
       // Avoid combining separate question groups inside a broad message.
       // If the only common ancestor is the whole assistant message, leave it
       // unchanged rather than silently joining unrelated options.
       if (node === root) break;
       return { group: node, rows, kind };
     }
     return null;
   }
   function processChoiceGroup(info) {
     const { group, rows } = info;
     if (!eligible(group) || shouldHold(group)) return;
     let rtl = 0, ltr = 0, first = null;
     for (const row of rows) {
       const value = textOf(row);
       if (!FIRST_LETTER.test(value)) continue;
       const dir = detect(value);
       if (!first) first = dir;
       if (dir === 'rtl') rtl++; else ltr++;
     }
     if (!first) return;
     const majority = rtl === ltr ? first : rtl > ltr ? 'rtl' : 'ltr';
     setAttr(group, A.choiceGroup, majority);
     for (const row of rows) {
       setAttr(row, A.choiceRow, '');
       const control = row.matches(CHOICE_CONTROL) ? row : row.querySelector(CHOICE_CONTROL);
       if (!control || control === row) continue;
       const child = [...row.children].find(el => el === control || el.contains(control));
       // Reorder ONLY a control-exclusive direct child. Moving a label with
       // its text would reverse the text/control relation in unpredictable ways.
       if (child && !FIRST_LETTER.test(textOf(child))) setAttr(child, A.choiceControl, '');
     }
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
     const blocks = new Set(), lists = new Set(), userRoots = new Set(), tables = new Set(), choiceGroups = new Map();
     const add = el => {
       if (!el || el.nodeType !== Node.ELEMENT_NODE) return;
       if (el.matches(SELECT.blocks)) blocks.add(el);
       if (el.matches('ul,ol')) lists.add(el);
       if (el.matches('table')) tables.add(el);
       if (el.matches('.bg-user-message,[data-message-author-role="user"]')) userRoots.add(el);
     };
     add(scope);
     scope.querySelectorAll?.(`${SELECT.blocks},ul,ol,table,.bg-user-message,[data-message-author-role="user"]`).forEach(add);
     // Re-evaluate each containing list after an item or nested wrapper changes.
     // Also recheck the nearest paragraph/heading and enclosing user message.
     for (let parent = scope.parentElement; parent && parent !== document.body; parent = parent.parentElement) {
       if (parent.matches('table,ul,ol,.bg-user-message,[data-message-author-role="user"]')) add(parent);
       else if (parent.matches(SELECT.blocks)) add(parent);
     }
     // Find checkbox and radio groups in the changed subtree and ancestors.
     const controls = new Set();
     if (scope.matches?.(CHOICE_CONTROL)) controls.add(scope);
     scope.querySelectorAll?.(CHOICE_CONTROL).forEach(el => controls.add(el));
     for (let ancestor = scope.parentElement; ancestor && ancestor !== document.body; ancestor = ancestor.parentElement) {
       if (ancestor.matches(SELECT.messages)) break;
       const control = ancestor.querySelector(CHOICE_CONTROL);
       if (control) controls.add(control);
     }
     controls.forEach(control => {
       const info = choiceGroupFor(control);
       if (info) choiceGroups.set(info.group, info);
     });
     blocks.forEach(processBlock);
     lists.forEach(processList);
     choiceGroups.forEach(processChoiceGroup);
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
   // Streaming content changes many times per second. Repeatedly measuring and
   // restyling it during auto-scroll can cause visible scroll oscillation.
   // Keep synchronous initial/page-restore audits, but coalesce live mutations
   // until the DOM has been quiet briefly.
   const STREAM_SETTLE_MS = 350;
   let mutationTimer = null;
   const mutationPending = new Set();
   const relevantSelector = `${SELECT.messages},${SELECT.writing},${SELECT.composer},${SELECT.footer},${SELECT.codePre}`;
   function updateScope(scope) {
     if (!scope?.isConnected) return;
     if (PAGE_BACKGROUND.enabled && (scope.matches?.(SELECT.footer) || scope.querySelector?.(SELECT.footer))) updateFooter(scope);
     if (CODE_BACKGROUND.enabled && (scope.matches?.(SELECT.codePre) || scope.querySelector?.(SELECT.codePre))) markCodeBlocks(scope);
     processFonts(scope); processLayout(scope);
   }
   function schedule(scope) {
     if (!scope?.isConnected) return;
     if (shouldHold(scope)) {
       rememberStreamingMutation(scope);
       return;
     }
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
     if (assistantFor(scope)) {
       rememberStreamingMutation(scope);
       return;
     }
     mutationPending.add(scope);
     clearTimeout(mutationTimer);
     mutationTimer = setTimeout(() => {
       mutationTimer = null;
       const batch = [...mutationPending];
       mutationPending.clear();
       // One pass after streaming settles: never reflow the same content for
       // each character or each newly appended line.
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
     installCSS();
     loadFont();
     updateFooter(); markCodeBlocks(); processFonts(document.body); processLayout(document.body);
     new MutationObserver(records => {
       for (const record of records) {
         const ancestor = mutationScope(record.target);
         if (ancestor) scheduleMutation(ancestor);
         if (record.type !== 'childList') continue;
         for (const node of record.addedNodes) {
           if (node.nodeType !== Node.ELEMENT_NODE) continue;
           if (node.matches(relevantSelector) || node.matches(`${SELECT.blocks},ul,ol,table,${CHOICE_CONTROL}`)) scheduleMutation(node);
           node.querySelectorAll?.(relevantSelector).forEach(scheduleMutation);
           // Newly hydrated content can be wrapped in unclassified divs.
           if (node.querySelector?.(`${SELECT.blocks},ul,ol,table,${CHOICE_CONTROL}`)) scheduleMutation(node);
         }
       }
       // A stop button may disappear without further changes in the message.
       // Keep finalization armed so the completed response receives one pass.
       if (streamingReplies.size && !streamFinishTimer) queueStreamFinalize();
     }).observe(document.body, { childList: true, subtree: true, characterData: true });
     // BFCache restore and SPA navigation may replace/reuse entire message trees.
     // These are event-driven audits, not recurring scans or fixed delays.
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