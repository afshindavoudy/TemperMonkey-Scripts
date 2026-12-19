// ==UserScript==
// @name         Vazirmatn for Selected Websites
// @namespace    local.persian.font
// @version      1.3.1
// @description  Apply Vazirmatn to Persian text on selected websites, without touching icon fonts
// @match        *://*/*
// @run-at       document-start
// @grant        GM_xmlhttpRequest
// @connect      fonts.googleapis.com
// @connect      fonts.gstatic.com
// @license      MIT
// @updateURL    https://raw.githubusercontent.com/afshindavoudy/TemperMonkey-Scripts/main/vazirmatn-selected-sites.user.js
// @downloadURL  https://raw.githubusercontent.com/afshindavoudy/TemperMonkey-Scripts/main/vazirmatn-selected-sites.user.js
// ==/UserScript==

(() => {
    "use strict";

    // ==========================================
    // SETTINGS
    // ==========================================

    const SITES = [
        "youtube.com",
        "reddit.com",
        "wikipedia.org",
        "google.com",
        "linkedin.com",
        "instagram.com",
        "x.com",
        "twitter.com",
        "facebook.com",
        "web.telegram.org",
        "web.whatsapp.com",
        "threads.com",
        "tiktok.com",
        "gemini.google.com",
        "perplexity.ai",
        "translate.google.com",
        "maps.google.com",
        "mail.google.com",
        "copilot.microsoft.com",
        "z.ai",
    ];

    const SETTINGS = {
        enabled: true,
        font: "Vazirmatn",
        excludeCode: true
    };

    // ==========================================
    // DOMAIN MATCHING
    // ==========================================

    function isAllowedSite(hostname) {
        return SITES.some(domain => {
            const normalized = domain
                .toLowerCase()
                .trim()
                .replace(/^https?:\/\//, "")
                .replace(/\/.*$/, "")
                .replace(/^\*\./, "");

            return (
                hostname === normalized ||
                hostname.endsWith("." + normalized)
            );
        });
    }

    if (!SETTINGS.enabled) return;

    if (!isAllowedSite(
        window.location.hostname.toLowerCase()
    )) return;

    // ==========================================
    // CONFIGURATION
    // ==========================================

    const FONT_ALIAS = "TM Persian Only";
    const STYLE_ID = "tm-vazirmatn-persian-only";
    const MARK = "data-tm-fa";
    const ORIGINAL_FONT_VAR = "--tm-original-font";

    const FONT_URL =
        "https://fonts.googleapis.com/css2?family=" +
        encodeURIComponent(SETTINGS.font).replace(/%20/g, "+") +
        ":wght@100..900&display=swap";

    const ARABIC_RANGES = [
        [0x0600, 0x06FF], [0x0750, 0x077F], [0x0870, 0x089F],
        [0x08A0, 0x08FF], [0xFB50, 0xFDFF], [0xFE70, 0xFEFF],
        [0x10E60, 0x10E7F], [0x1EE00, 0x1EEFF]
    ];

    const ARABIC_TEXT = /\p{Script=Arabic}/u;

    // ==========================================
    // WHICH ELEMENTS GET THE FONT
    // ==========================================
    // The font is applied ONLY to elements that directly contain Persian /
    // Arabic-script text, plus text fields. Icon fonts (Google Symbols,
    // Material Icons, Font Awesome, ...) never contain such text, so they are
    // never touched. No class-name list is needed, so it works on every site.
    //
    // The element's original font stack is kept as a fallback, so Latin text
    // inside the same element still uses the site's own font.

    const CODE_SELECTOR = "pre, code, kbd, samp, svg, math, script, style, noscript";

    const FIELD_SELECTOR = [
        'input:not([type])',
        'input[type="text"]', 'input[type="search"]', 'input[type="email"]',
        'input[type="url"]', 'input[type="tel"]',
        "textarea",
        '[contenteditable=""]', '[contenteditable="true"]',
        '[contenteditable="plaintext-only"]'
    ].join(",");

    function collect(root, out) {
        if (!root) return;

        if (root.nodeType === Node.TEXT_NODE) {
            const parent = root.parentElement;
            if (parent && ARABIC_TEXT.test(root.nodeValue || "")) out.add(parent);
            return;
        }

        if (root.nodeType !== Node.ELEMENT_NODE && root.nodeType !== Node.DOCUMENT_NODE) return;

        if (root.nodeType === Node.ELEMENT_NODE && root.matches(FIELD_SELECTOR)) out.add(root);
        root.querySelectorAll?.(FIELD_SELECTOR).forEach(el => out.add(el));

        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        while (walker.nextNode()) {
            const node = walker.currentNode;
            if (!ARABIC_TEXT.test(node.nodeValue || "")) continue;
            if (node.parentElement) out.add(node.parentElement);
        }
    }

    function apply(elements) {
        // Read every original font first, then write: avoids layout thrashing.
        const todo = [];
        for (const el of elements) {
            if (!el.isConnected || el.hasAttribute(MARK)) continue;
            if (SETTINGS.excludeCode && el.closest(CODE_SELECTOR)) continue;
            todo.push([el, getComputedStyle(el).fontFamily]);
        }
        for (const [el, original] of todo) {
            if (original) el.style.setProperty(ORIGINAL_FONT_VAR, original);
            el.setAttribute(MARK, "");
        }
    }

    // ==========================================
    // STYLE INJECTION
    // ==========================================

    function installStyle() {
        let style = document.getElementById(STYLE_ID);

        if (!style) {
            style = document.createElement("style");
            style.id = STYLE_ID;
            (document.head || document.documentElement).appendChild(style);
        }

        style.textContent = `
            [${MARK}] {
                font-family:
                    "${FONT_ALIAS}",
                    var(${ORIGINAL_FONT_VAR}, system-ui),
                    system-ui,
                    sans-serif !important;
            }
        `;
    }

    // ==========================================
    // GOOGLE FONTS LOADING
    // ==========================================
    // Faces are registered with the FontFace API from raw bytes. That is not a
    // URL fetch by the page, so a site's font-src policy cannot block it.
    // Each Google subset is clipped to the Arabic ranges. A subset that only
    // touches them at a stray code point (the Latin subset contains U+FEFF) is
    // rejected, otherwise it would take over Persian glyphs and fall back.

    function request(url, responseType) {
        return new Promise((resolve, reject) => {
            if (typeof GM_xmlhttpRequest !== "function") {
                reject(new Error("GM_xmlhttpRequest unavailable"));
                return;
            }
            GM_xmlhttpRequest({
                method: "GET",
                url,
                timeout: 15000,
                responseType,
                headers: responseType === "arraybuffer" ? {} : { Accept: "text/css" },
                onload(response) {
                    if (response.status >= 200 && response.status < 300) {
                        resolve(responseType === "arraybuffer"
                            ? response.response
                            : (response.responseText || ""));
                    } else {
                        reject(new Error("HTTP " + response.status + " for " + url));
                    }
                },
                onerror: () => reject(new Error("Request failed: " + url)),
                ontimeout: () => reject(new Error("Request timed out: " + url))
            });
        });
    }

    function parseSegments(spec) {
        return spec.split(",").map(segment => {
            const match = segment.trim().match(/^U\+([0-9A-F?]+)(?:-([0-9A-F]+))?$/i);
            if (!match) return null;
            return [
                parseInt(match[1].replace(/\?/g, "0"), 16),
                match[2]
                    ? parseInt(match[2], 16)
                    : parseInt(match[1].replace(/\?/g, "F"), 16)
            ];
        }).filter(Boolean);
    }

    function usableRange(spec) {
        const all = ARABIC_RANGES
            .map(([a, b]) => "U+" + a.toString(16) + "-" + b.toString(16))
            .join(", ");
        if (!spec) return all;

        const segments = parseSegments(spec);
        const [coreLow, coreHigh] = ARABIC_RANGES[0];
        if (!segments.some(([lo, hi]) => lo <= coreHigh && hi >= coreLow)) return "";

        const hex = n => n.toString(16);
        const clipped = [];
        for (const [lo, hi] of segments) {
            for (const [a, b] of ARABIC_RANGES) {
                const from = Math.max(lo, a);
                const to = Math.min(hi, b);
                if (from <= to) {
                    clipped.push(from === to
                        ? "U+" + hex(from)
                        : "U+" + hex(from) + "-" + hex(to));
                }
            }
        }
        return clipped.join(", ");
    }

    function parseFaces(css) {
        const blocks = css.match(/@font-face\s*\{[^}]*\}/g) || [];
        const faces = [];
        for (const block of blocks) {
            const range = block.match(/unicode-range\s*:\s*([^;]+);/i)?.[1];
            const unicodeRange = usableRange(range);
            if (!unicodeRange) continue;
            const url = block.match(/url\(\s*['"]?([^'")]+)['"]?\s*\)/i)?.[1];
            if (!url) continue;
            faces.push({
                url,
                unicodeRange,
                weight: block.match(/font-weight\s*:\s*([^;]+);/i)?.[1].trim() || "400",
                style: block.match(/font-style\s*:\s*([^;]+);/i)?.[1].trim() || "normal"
            });
        }
        return faces;
    }

    async function loadFont() {
        try {
            const css = await request(FONT_URL, "text");
            const faces = parseFaces(css);

            if (!faces.length) {
                console.warn("[Vazirmatn] No compatible font faces.");
                return;
            }

            for (const face of faces) {
                const data = await request(face.url, "arraybuffer");
                const fontFace = new FontFace(FONT_ALIAS, data, {
                    weight: face.weight,
                    style: face.style,
                    unicodeRange: face.unicodeRange
                });
                await fontFace.load();
                document.fonts.add(fontFace);
            }

            installStyle();
            console.info("[Vazirmatn] Enabled on:", location.hostname);
        } catch (error) {
            console.warn("[Vazirmatn] Could not load the font:", error);
        }
    }

    // ==========================================
    // OBSERVER
    // ==========================================

    const pending = new Set();
    let queued = false;

    function flush() {
        queued = false;
        const roots = [...pending];
        pending.clear();
        const elements = new Set();
        roots.forEach(root => collect(root, elements));
        apply(elements);
    }

    function queue(node) {
        pending.add(node);
        if (queued) return;
        queued = true;
        requestAnimationFrame(flush);
    }

    function start() {
        new MutationObserver(records => {
            for (const record of records) {
                if (record.type === "characterData") {
                    queue(record.target);
                    continue;
                }
                record.addedNodes.forEach(node => {
                    if (node.nodeType === Node.ELEMENT_NODE ||
                        node.nodeType === Node.TEXT_NODE) queue(node);
                });
            }
        }).observe(document.documentElement, {
            childList: true,
            subtree: true,
            characterData: true
        });

        queue(document.documentElement);
        document.addEventListener("DOMContentLoaded", () => queue(document.documentElement), { once: true });
    }

    start();
    loadFont();
})();