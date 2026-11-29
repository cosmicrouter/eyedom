export const EYEDOM_LOGO_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M8.5 6.5L3 12l5.5 5.5" stroke="#FAFAFA" stroke-width="1.85" stroke-linecap="square" stroke-linejoin="miter"/><path d="M15.5 6.5L21 12l-5.5 5.5" stroke="#FAFAFA" stroke-width="1.85" stroke-linecap="square" stroke-linejoin="miter"/><path d="M7.5 8.2C9 7.2 10.5 6.75 12 6.75s3 .45 4.5 1.45" stroke="#71717A" stroke-width="1.25" stroke-linecap="round"/><path d="M7.5 15.8c1.5 1 3 1.45 4.5 1.45s3-.45 4.5-1.45" stroke="#71717A" stroke-width="1.25" stroke-linecap="round"/><circle cx="12" cy="12" r="2.6" fill="#F59E0B"/></svg>`;

/**
 * Generates the standalone, zero-dependency browser inspector script.
 * Works both via EyeDOM reverse proxy (same-origin /__eyedom/capture)
 * and via direct <script src="http://127.0.0.1:4789/eyedom.js"></script>.
 */
export function buildInspectorScript(options = {}) {
  const opts =
    typeof options === "string"
      ? { captureUrl: `${options}/capture`, showLauncher: true }
      : options;

  const captureUrl = opts.captureUrl || "http://127.0.0.1:4789/capture";
  const showLauncher = opts.showLauncher !== false;
  const safeCaptureUrl = JSON.stringify(captureUrl);
  const safeShowLauncher = JSON.stringify(showLauncher);
  const safeLogo = JSON.stringify(EYEDOM_LOGO_SVG);

  return `(() => {
  const CAPTURE_URL = ${safeCaptureUrl};
  const SHOW_LAUNCHER = ${safeShowLauncher};
  const LOGO_SVG = ${safeLogo};
  const MAX_OUTER_HTML = 1500;
  const MAX_ERRORS = 5;
  const HOST_ID = "eyedom-shadow-host";

  if (window.__EYEDOM_API__) {
    window.__EYEDOM_API__.toggle();
    return;
  }

  // --- 1. Console & Runtime Error Ring Buffer (Last 5) ---
  const errorBuffer = [];

  function serializeArg(arg) {
    if (arg instanceof Error) {
      return arg.stack ? arg.name + ": " + arg.message : String(arg);
    }
    if (typeof arg === "string") return arg;
    if (arg === null || arg === undefined) return String(arg);
    if (typeof arg === "object") {
      try {
        return JSON.stringify(arg);
      } catch {
        return Object.prototype.toString.call(arg);
      }
    }
    return String(arg);
  }

  function pushError(entry) {
    errorBuffer.push({
      type: entry.type || "error",
      message: String(entry.message || "Unknown error").slice(0, 500),
      source: entry.source || "",
      line: entry.line || 0,
      timestamp: new Date().toISOString()
    });
    if (errorBuffer.length > MAX_ERRORS) {
      errorBuffer.splice(0, errorBuffer.length - MAX_ERRORS);
    }
  }

  const origConsoleError = console.error;
  console.error = function (...args) {
    try {
      pushError({
        type: "console.error",
        message: args.map(serializeArg).join(" ")
      });
    } catch {}
    return origConsoleError.apply(this, args);
  };

  window.addEventListener(
    "error",
    (event) => {
      try {
        pushError({
          type: "window.onerror",
          message: event.message || (event.error && event.error.message) || "Uncaught error",
          source: event.filename || "",
          line: event.lineno || 0
        });
      } catch {}
    },
    true
  );

  window.addEventListener("unhandledrejection", (event) => {
    try {
      pushError({
        type: "unhandledrejection",
        message: serializeArg(event.reason)
      });
    } catch {}
  });

  // --- 1b. Failed Network Requests Ring Buffer (Last 5 4xx/5xx/Network errors) ---
  const networkBuffer = [];

  function isEyeDomInternalUrl(urlStr) {
    const s = String(urlStr || "");
    return s.includes("/__eyedom/") || s.includes("127.0.0.1:4789") || s.includes("localhost:4789");
  }

  function pushNetworkError(entry) {
    if (isEyeDomInternalUrl(entry.url)) return;
    networkBuffer.push({
      method: String(entry.method || "GET").toUpperCase(),
      url: String(entry.url || "").slice(0, 300),
      status: entry.status || 0,
      statusText: String(entry.statusText || "").slice(0, 160),
      durationMs: typeof entry.durationMs === "number" ? Math.round(entry.durationMs) : 0,
      timestamp: new Date().toISOString()
    });
    if (networkBuffer.length > MAX_ERRORS) {
      networkBuffer.splice(0, networkBuffer.length - MAX_ERRORS);
    }
  }

  if (typeof window.fetch === "function") {
    const origFetch = window.fetch.bind(window);
    window.fetch = function (input, init) {
      const url = typeof input === "string" ? input : (input && input.url) || "";
      const method = (init && init.method) || (input && input.method) || "GET";
      const started = performance.now();
      return origFetch(input, init).then(
        (res) => {
          if (res && !res.ok && res.status >= 400) {
            pushNetworkError({
              method,
              url,
              status: res.status,
              statusText: res.statusText || "",
              durationMs: performance.now() - started
            });
          }
          return res;
        },
        (err) => {
          pushNetworkError({
            method,
            url,
            status: 0,
            statusText: (err && err.message) || "Network request failed",
            durationMs: performance.now() - started
          });
          throw err;
        }
      );
    };
  }

  if (typeof window.XMLHttpRequest === "function") {
    const origOpen = XMLHttpRequest.prototype.open;
    const origSend = XMLHttpRequest.prototype.send;
    XMLHttpRequest.prototype.open = function (method, url, ...rest) {
      this.__eyedomMethod = method;
      this.__eyedomUrl = url;
      return origOpen.call(this, method, url, ...rest);
    };
    XMLHttpRequest.prototype.send = function (...args) {
      const started = performance.now();
      this.addEventListener("loadend", () => {
        if (this.status === 0 || this.status >= 400) {
          pushNetworkError({
            method: this.__eyedomMethod || "GET",
            url: this.__eyedomUrl || "",
            status: this.status || 0,
            statusText: this.statusText || (this.status === 0 ? "XHR network error" : ""),
            durationMs: performance.now() - started
          });
        }
      });
      return origSend.apply(this, args);
    };
  }

  // --- 2. Framework Detection (React Fiber / Vue 2 & 3) ---
  function getReactComponentName(type) {
    if (!type || typeof type === "string") return null;
    if (typeof type === "function") return type.displayName || type.name || null;
    if (typeof type === "object") {
      if (type.displayName) return type.displayName;
      if (type.render) return type.render.displayName || type.render.name || null;
      if (type.type) return getReactComponentName(type.type);
    }
    return null;
  }

  function detectReact(el) {
    let node = el;
    let fiber = null;
    for (let depth = 0; node && depth < 5 && !fiber; depth++) {
      const key = Object.keys(node).find(
        (k) => k.startsWith("__reactFiber$") || k.startsWith("__reactInternalInstance$")
      );
      if (key) {
        fiber = node[key];
        break;
      }
      node = node.parentElement;
    }
    if (!fiber) return null;

    const tree = [];
    let curr = fiber;
    let hops = 0;
    while (curr && hops < 40 && tree.length < 4) {
      const name = getReactComponentName(curr.type);
      if (name && !name.startsWith("_") && tree[tree.length - 1] !== name) {
        tree.push(name);
      }
      curr = curr.return;
      hops++;
    }
    return {
      name: "React",
      component: tree[0] || "Anonymous",
      tree
    };
  }

  function detectVue(el) {
    let node = el;
    for (let depth = 0; node && depth < 5; depth++) {
      if (node.__vueParentComponent) {
        const tree = [];
        let comp = node.__vueParentComponent;
        let hops = 0;
        while (comp && hops < 25 && tree.length < 4) {
          const name = comp.type && (comp.type.name || comp.type.__name);
          if (name && tree[tree.length - 1] !== name) tree.push(name);
          comp = comp.parent;
          hops++;
        }
        return { name: "Vue 3", component: tree[0] || "Anonymous", tree };
      }
      if (node.__vue__) {
        const tree = [];
        let vm = node.__vue__;
        let hops = 0;
        while (vm && hops < 25 && tree.length < 4) {
          const name = vm.$options && (vm.$options.name || vm.$options._componentTag);
          if (name && tree[tree.length - 1] !== name) tree.push(name);
          vm = vm.$parent;
          hops++;
        }
        return { name: "Vue 2", component: tree[0] || "Anonymous", tree };
      }
      node = node.parentElement;
    }
    return null;
  }

  // --- 3. Shadow DOM Inspector UI (Monochrome DevTools Aesthetic) ---
  let inspectorActive = false;
  let hoveredEl = null;
  let rafId = null;
  let toastTimer = null;

  let hostEl = null;
  let shadowRoot = null;
  let highlightBox = null;
  let labelEl = null;
  let statusBarEl = null;
  let toastEl = null;
  let launcherBtn = null;
  let noteModalEl = null;
  let noteInputEl = null;

  function ensureShadowUI() {
    if (hostEl && document.contains(hostEl)) return;

    hostEl = document.createElement("div");
    hostEl.id = HOST_ID;
    hostEl.style.cssText =
      "all: initial; position: fixed; inset: 0; width: 0; height: 0; pointer-events: none; z-index: 2147483647;";

    shadowRoot = hostEl.attachShadow({ mode: "open" });
    shadowRoot.innerHTML = \`
      <style>
        :host {
          all: initial;
          font-family: Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
        }
        .highlight {
          position: fixed;
          top: 0;
          left: 0;
          width: 0;
          height: 0;
          display: none;
          pointer-events: none;
          box-sizing: border-box;
          border: 1.5px solid #F59E0B;
          background: rgba(245, 158, 11, 0.08);
          border-radius: 2px;
        }
        .label {
          position: fixed;
          display: none;
          pointer-events: none;
          background: #0A0A0B;
          color: #FAFAFA;
          border: 1px solid #27272A;
          border-radius: 4px;
          padding: 3px 7px;
          font-size: 11px;
          line-height: 1.35;
          font-family: "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
          white-space: nowrap;
          max-width: 440px;
          overflow: hidden;
          text-overflow: ellipsis;
          box-shadow: 0 4px 12px rgba(0, 0, 0, 0.45);
        }
        .label .tag { color: #F59E0B; font-weight: 600; }
        .label .dim { color: #A1A1AA; margin-left: 8px; }
        .status-bar {
          position: fixed;
          top: 12px;
          left: 50%;
          transform: translateX(-50%);
          display: none;
          align-items: center;
          gap: 8px;
          pointer-events: none;
          background: #0A0A0B;
          color: #FAFAFA;
          border: 1px solid #27272A;
          border-radius: 6px;
          padding: 6px 12px;
          font-size: 12px;
          font-weight: 500;
          letter-spacing: -0.01em;
          box-shadow: 0 8px 24px rgba(0, 0, 0, 0.5);
        }
        .status-bar .logo, .toast .logo, .launcher .logo {
          width: 15px;
          height: 15px;
          display: inline-flex;
          flex-shrink: 0;
        }
        .status-bar .sep { color: #3F3F46; }
        .status-bar .muted { color: #A1A1AA; font-size: 11px; }
        .status-bar kbd, .launcher kbd {
          font-family: "JetBrains Mono", ui-monospace, monospace;
          font-size: 10px;
          background: #141416;
          border: 1px solid #27272A;
          color: #A1A1AA;
          border-radius: 3px;
          padding: 1px 5px;
        }
        .launcher {
          position: fixed;
          right: 16px;
          bottom: 16px;
          display: \${SHOW_LAUNCHER ? "inline-flex" : "none"};
          align-items: center;
          gap: 7px;
          pointer-events: auto;
          background: #0A0A0B;
          color: #FAFAFA;
          border: 1px solid #27272A;
          border-radius: 6px;
          padding: 7px 11px;
          font-family: Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
          font-size: 12px;
          font-weight: 500;
          cursor: pointer;
          box-shadow: 0 8px 24px rgba(0, 0, 0, 0.45);
          transition: border-color 120ms ease, background 120ms ease;
        }
        .launcher:hover {
          background: #141416;
          border-color: #3F3F46;
        }
        .launcher.active {
          border-color: #F59E0B;
          color: #F59E0B;
        }
        .toast {
          position: fixed;
          right: 16px;
          bottom: 58px;
          display: none;
          align-items: center;
          gap: 9px;
          pointer-events: none;
          background: #0A0A0B;
          color: #FAFAFA;
          border: 1px solid #27272A;
          border-radius: 6px;
          padding: 9px 13px;
          font-size: 12.5px;
          font-weight: 500;
          box-shadow: 0 10px 28px rgba(0, 0, 0, 0.55);
          max-width: 380px;
        }
        .toast.success { border-left: 2px solid #10B981; }
        .toast.fallback { border-left: 2px solid #F59E0B; }
        .note-modal {
          position: fixed;
          top: 56px;
          left: 50%;
          transform: translateX(-50%);
          display: none;
          align-items: center;
          gap: 8px;
          pointer-events: auto;
          background: #0A0A0B;
          border: 1px solid #3F3F46;
          border-radius: 6px;
          padding: 7px 10px;
          width: 460px;
          max-width: calc(100vw - 32px);
          box-shadow: 0 14px 36px rgba(0, 0, 0, 0.65);
        }
        .note-modal input {
          flex: 1;
          background: transparent;
          border: 0;
          outline: none;
          color: #FAFAFA;
          font-family: Inter, -apple-system, sans-serif;
          font-size: 12.5px;
        }
        .note-modal input::placeholder { color: #71717A; }
        .note-modal kbd {
          font-family: "JetBrains Mono", ui-monospace, monospace;
          font-size: 10px;
          background: #141416;
          border: 1px solid #27272A;
          color: #A1A1AA;
          border-radius: 3px;
          padding: 1px 5px;
        }
      </style>
      <div class="highlight" id="highlight"></div>
      <div class="label" id="label"></div>
      <div class="status-bar" id="status-bar">
        <span class="logo">\${LOGO_SVG}</span>
        <span>EyeDOM</span>
        <span class="sep">|</span>
        <span class="muted">Click to capture · Shift+Click to add note</span>
        <kbd>ESC</kbd>
      </div>
      <div class="note-modal" id="note-modal">
        <span class="logo" style="width:15px;height:15px;display:inline-flex;">\${LOGO_SVG}</span>
        <input id="note-input" type="text" placeholder="Add a note for your AI agent (e.g. wraps on mobile)..." />
        <kbd>Enter</kbd>
      </div>
      <div class="toast" id="toast">
        <span class="logo">\${LOGO_SVG}</span>
        <span id="toast-text"></span>
      </div>
      <button class="launcher" id="launcher" type="button" title="Toggle EyeDOM Inspector (Alt+Shift+D)">
        <span class="logo">\${LOGO_SVG}</span>
        <span id="launcher-label">Inspect</span>
        <kbd>Alt+Shift+D</kbd>
      </button>
    \`;

    (document.body || document.documentElement).appendChild(hostEl);
    highlightBox = shadowRoot.getElementById("highlight");
    labelEl = shadowRoot.getElementById("label");
    statusBarEl = shadowRoot.getElementById("status-bar");
    toastEl = shadowRoot.getElementById("toast");
    launcherBtn = shadowRoot.getElementById("launcher");
    noteModalEl = shadowRoot.getElementById("note-modal");
    noteInputEl = shadowRoot.getElementById("note-input");

    launcherBtn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      setInspectorActive(!inspectorActive);
    });
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function showToast(message, variant = "success") {
    ensureShadowUI();
    if (toastTimer) clearTimeout(toastTimer);
    shadowRoot.getElementById("toast-text").textContent = message;
    toastEl.className = "toast " + variant;
    toastEl.style.display = "flex";
    toastTimer = setTimeout(() => {
      if (toastEl) toastEl.style.display = "none";
    }, 3200);
  }

  function updateHighlight(el) {
    if (!inspectorActive || !el || el === hostEl || el === document.documentElement || el === document.body) {
      if (highlightBox) highlightBox.style.display = "none";
      if (labelEl) labelEl.style.display = "none";
      return;
    }

    ensureShadowUI();
    const rect = el.getBoundingClientRect();
    highlightBox.style.display = "block";
    highlightBox.style.top = rect.top + "px";
    highlightBox.style.left = rect.left + "px";
    highlightBox.style.width = Math.max(rect.width, 2) + "px";
    highlightBox.style.height = Math.max(rect.height, 2) + "px";

    const tag = el.tagName.toLowerCase();
    const idPart = el.id ? "#" + el.id : "";
    const classes = Array.from(el.classList || []).slice(0, 3);
    const classPart = classes.length ? "." + classes.join(".") : "";
    const dims = Math.round(rect.width) + "x" + Math.round(rect.height);

    labelEl.innerHTML =
      '<span class="tag">' + escapeHtml(tag + idPart + classPart) + '</span>' +
      '<span class="dim">' + dims + "</span>";
    labelEl.style.display = "block";

    const labelHeight = 26;
    const topPos = rect.top > labelHeight + 8 ? rect.top - labelHeight - 6 : rect.bottom + 6;
    const leftPos = Math.max(8, Math.min(rect.left, window.innerWidth - 260));
    labelEl.style.top = Math.max(8, Math.min(topPos, window.innerHeight - 32)) + "px";
    labelEl.style.left = leftPos + "px";
  }

  // --- 4. DOM/CSS Extraction ---
  function cssEscapeIdent(ident) {
    if (typeof CSS !== "undefined" && typeof CSS.escape === "function") {
      return CSS.escape(ident);
    }
    return String(ident).replace(/[^a-zA-Z0-9_-]/g, "\\\\$&");
  }

  function buildUniqueSelector(el) {
    if (!el || el.nodeType !== 1) return "";
    if (el.id) {
      const idSel = "#" + cssEscapeIdent(el.id);
      try {
        if (document.querySelectorAll(idSel).length === 1) return idSel;
      } catch {}
    }

    const parts = [];
    let curr = el;
    let depth = 0;

    while (curr && curr.nodeType === 1 && depth < 6) {
      let part = curr.tagName.toLowerCase();
      if (curr.id) {
        parts.unshift("#" + cssEscapeIdent(curr.id));
        break;
      }

      const testId = curr.getAttribute("data-testid") || curr.getAttribute("data-cy");
      if (testId) {
        parts.unshift(part + '[data-testid="' + testId.replace(/"/g, '\\\\"') + '"]');
        break;
      }

      const classes = Array.from(curr.classList || [])
        .filter((c) => c && !c.startsWith("eyedom"))
        .slice(0, 2);
      if (classes.length > 0) {
        part += "." + classes.map(cssEscapeIdent).join(".");
      }

      const parent = curr.parentElement;
      if (parent) {
        const sameTag = Array.from(parent.children).filter((c) => c.tagName === curr.tagName);
        if (sameTag.length > 1) {
          part += ":nth-of-type(" + (sameTag.indexOf(curr) + 1) + ")";
        }
      }

      parts.unshift(part);
      const candidate = parts.join(" > ");
      try {
        if (document.querySelectorAll(candidate).length === 1) return candidate;
      } catch {}

      curr = parent;
      depth++;
    }
    return parts.join(" > ");
  }

  function extractFilteredComputedStyles(el) {
    const cs = window.getComputedStyle(el);
    const alwaysProps = [
      "display", "position", "box-sizing", "width", "height",
      "margin", "padding", "overflow", "overflow-x", "overflow-y",
      "opacity", "visibility"
    ];
    const conditionalProps = [
      ["top", "auto"], ["right", "auto"], ["bottom", "auto"], ["left", "auto"],
      ["z-index", "auto"], ["min-width", "0px"], ["max-width", "none"],
      ["flex-direction", "row"], ["flex-wrap", "nowrap"], ["flex-grow", "0"],
      ["flex-shrink", "1"], ["flex-basis", "auto"], ["justify-content", "normal"],
      ["align-items", "normal"], ["grid-template-columns", "none"],
      ["grid-template-rows", "none"], ["grid-column", "auto"], ["grid-row", "auto"],
      ["grid-auto-flow", "row"], ["gap", "normal"], ["transform", "none"]
    ];

    const styles = {};
    for (const prop of alwaysProps) {
      const val = cs.getPropertyValue(prop);
      if (val) styles[prop] = val.trim();
    }

    const isFlex = styles.display && styles.display.includes("flex");
    const isGrid = styles.display && styles.display.includes("grid");

    for (const [prop, def] of conditionalProps) {
      const val = (cs.getPropertyValue(prop) || "").trim();
      if (!val) continue;
      if (prop.startsWith("flex-") && isFlex) { styles[prop] = val; continue; }
      if (prop.startsWith("grid-") && isGrid) { styles[prop] = val; continue; }
      if (val !== def && val !== "auto" && val !== "none" && val !== "normal") {
        styles[prop] = val;
      }
    }
    return styles;
  }

  function extractParentContext(el) {
    const parents = [];
    let curr = el.parentElement;
    for (let i = 0; i < 2 && curr && curr.nodeType === 1; i++) {
      const cs = window.getComputedStyle(curr);
      parents.push({
        tag: curr.tagName.toLowerCase(),
        id: curr.id || "",
        classes: Array.from(curr.classList || []),
        selector: buildUniqueSelector(curr),
        styles: {
          display: cs.display,
          position: cs.position,
          overflow: cs.overflow,
          "overflow-x": cs.overflowX,
          "overflow-y": cs.overflowY,
          width: cs.width,
          height: cs.height
        }
      });
      curr = curr.parentElement;
    }
    return parents;
  }

  function resolveReportedUrl() {
    if (window.__EYEDOM_TARGET_ORIGIN__) {
      return window.__EYEDOM_TARGET_ORIGIN__ + window.location.pathname + window.location.search + window.location.hash;
    }
    return window.location.href;
  }

  function inspectInteractivity(el, rect) {
    const cs = window.getComputedStyle(el);
    const pointerEvents = cs.pointerEvents || "auto";
    const isHidden =
      cs.visibility === "hidden" ||
      cs.display === "none" ||
      parseFloat(cs.opacity || "1") === 0 ||
      (rect.width === 0 && rect.height === 0);

    let occludedBy = null;
    try {
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      if (
        cx >= 0 && cy >= 0 &&
        cx <= window.innerWidth && cy <= window.innerHeight &&
        typeof document.elementsFromPoint === "function"
      ) {
        const stack = document.elementsFromPoint(cx, cy);
        for (const topEl of stack) {
          if (!topEl || topEl === hostEl || (hostEl && hostEl.contains(topEl))) continue;
          if (topEl === el || el.contains(topEl)) break;
          const topCs = window.getComputedStyle(topEl);
          if (topCs.pointerEvents === "none") continue;
          occludedBy = {
            selector: buildUniqueSelector(topEl),
            zIndex: topCs.zIndex || "auto"
          };
          break;
        }
      }
    } catch {}

    return { pointerEvents, isHidden, occludedBy };
  }

  function captureElementPayload(el, note = "") {
    const rawOuterHtml = el.outerHTML || "";
    const outerHTML =
      rawOuterHtml.length > MAX_OUTER_HTML
        ? rawOuterHtml.slice(0, MAX_OUTER_HTML) + "\\n<!-- ... [truncated " + (rawOuterHtml.length - MAX_OUTER_HTML) + " chars] -->"
        : rawOuterHtml;

    const r = el.getBoundingClientRect();
    const round = (n) => Math.round(n * 100) / 100;

    return {
      timestamp: new Date().toISOString(),
      url: resolveReportedUrl(),
      note: note ? String(note).trim().slice(0, 400) : "",
      viewport: {
        width: window.innerWidth,
        height: window.innerHeight,
        devicePixelRatio: window.devicePixelRatio || 1
      },
      element: {
        tag: el.tagName.toLowerCase(),
        id: el.id || "",
        classes: Array.from(el.classList || []),
        selector: buildUniqueSelector(el),
        outerHTML
      },
      computedStyles: extractFilteredComputedStyles(el),
      geometry: {
        rect: {
          x: round(r.x), y: round(r.y), width: round(r.width), height: round(r.height),
          top: round(r.top), right: round(r.right), bottom: round(r.bottom), left: round(r.left)
        },
        scrollWidth: el.scrollWidth,
        scrollHeight: el.scrollHeight,
        clientWidth: el.clientWidth,
        clientHeight: el.clientHeight,
        isOverflowingX: el.scrollWidth > el.clientWidth + 1,
        isOverflowingY: el.scrollHeight > el.clientHeight + 1,
        exceedsViewportX: r.right > window.innerWidth + 1 || r.left < -1,
        exceedsViewportY: r.bottom > window.innerHeight + 1 || r.top < -1
      },
      interactivity: inspectInteractivity(el, r),
      parents: extractParentContext(el),
      framework: detectReact(el) || detectVue(el),
      consoleErrors: errorBuffer.slice(-MAX_ERRORS),
      networkErrors: networkBuffer.slice(-MAX_ERRORS)
    };
  }

  function formatFallbackMarkdown(capture) {
    const el = capture.element;
    const geo = capture.geometry;
    const vp = capture.viewport;
    const overflow = [];
    if (geo.isOverflowingX) overflow.push("HORIZONTAL OVERFLOW (X)");
    if (geo.isOverflowingY) overflow.push("VERTICAL OVERFLOW (Y)");
    if (geo.exceedsViewportX) overflow.push("EXCEEDS VIEWPORT X");
    if (geo.exceedsViewportY) overflow.push("EXCEEDS VIEWPORT Y");

    const cssLines = Object.entries(capture.computedStyles)
      .map(([k, v]) => k + ": " + v + ";")
      .join("\\n");

    const parentLines = capture.parents.length
      ? capture.parents
          .map((p, i) => {
            const id = p.id ? "#" + p.id : "";
            const cls = p.classes.length ? "." + p.classes.join(".") : "";
            const st = Object.entries(p.styles).map(([k, v]) => k + ": " + v).join("; ");
            return "- **Parent L" + (i + 1) + ":** \`" + p.tag + id + cls + "\` — \`" + st + "\`";
          })
          .join("\\n")
      : "_None_";

    const fw = capture.framework
      ? capture.framework.name + " \`<" + capture.framework.component + " />\`"
      : "None detected";

    const errLines = capture.consoleErrors.length
      ? capture.consoleErrors.map((e, i) => (i + 1) + ". (" + e.type + ") " + e.message).join("\\n")
      : "_None_";

    return [
      "# EyeDOM Element Bug Report",
      "",
      "- **URL:** " + capture.url,
      "- **Viewport:** " + vp.width + "x" + vp.height + "px (DPR: " + vp.devicePixelRatio + ")",
      "- **Framework:** " + fw,
      "- **Selector:** \`" + el.selector + "\`",
      "",
      "## outerHTML",
      "\`\`\`html",
      el.outerHTML,
      "\`\`\`",
      "",
      "## Geometry & Overflow",
      "- **Rect:** x=" + geo.rect.x + "px, y=" + geo.rect.y + "px, width=" + geo.rect.width + "px, height=" + geo.rect.height + "px",
      "- **Scroll vs Client:** scroll=" + geo.scrollWidth + "x" + geo.scrollHeight + "px, client=" + geo.clientWidth + "x" + geo.clientHeight + "px",
      "- **Overflow:** " + (overflow.length ? overflow.join(", ") : "None detected"),
      "",
      "## Computed Styles",
      "\`\`\`css",
      cssLines,
      "\`\`\`",
      "",
      "## Parent Context",
      parentLines,
      "",
      "## Recent Console Errors (Last 5)",
      errLines,
      ""
    ].join("\\n");
  }

  async function copyToClipboard(text) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch {}
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.cssText = "position:fixed;left:-9999px;top:-9999px;opacity:0;";
      (document.body || document.documentElement).appendChild(ta);
      ta.select();
      const ok = document.execCommand("copy");
      ta.remove();
      return ok;
    } catch {
      return false;
    }
  }

  // --- 5. Inspector Events ---
  function isOwnElement(node) {
    return !node || node === hostEl || (hostEl && hostEl.contains(node));
  }

  function onMouseMove(event) {
    if (!inspectorActive) return;
    if (isOwnElement(event.target)) return;
    hoveredEl = event.target;
    if (rafId) cancelAnimationFrame(rafId);
    rafId = requestAnimationFrame(() => updateHighlight(hoveredEl));
  }

  function blockPointer(event) {
    if (!inspectorActive) return;
    if (isOwnElement(event.target)) return;
    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();
  }

  function promptQuickNote() {
    ensureShadowUI();
    return new Promise((resolve) => {
      noteInputEl.value = "";
      noteModalEl.style.display = "flex";
      noteInputEl.focus();

      const finish = (val) => {
        noteModalEl.style.display = "none";
        noteInputEl.removeEventListener("keydown", onKey);
        noteInputEl.removeEventListener("blur", onBlur);
        resolve(val);
      };
      const onKey = (ev) => {
        ev.stopPropagation();
        if (ev.key === "Enter") {
          ev.preventDefault();
          finish(noteInputEl.value.trim());
        } else if (ev.key === "Escape") {
          ev.preventDefault();
          finish("");
        }
      };
      const onBlur = () => finish(noteInputEl.value.trim());

      noteInputEl.addEventListener("keydown", onKey);
      noteInputEl.addEventListener("blur", onBlur);
    });
  }

  async function onClickCapture(event) {
    if (!inspectorActive) return;
    if (isOwnElement(event.target)) return;
    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();

    const target = event.target;
    const wantsNote = Boolean(event.shiftKey);
    setInspectorActive(false);

    const note = wantsNote ? await promptQuickNote() : "";
    const payload = captureElementPayload(target, note);

    let sent = false;
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 2500);
      const res = await fetch(CAPTURE_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal: controller.signal
      });
      clearTimeout(timer);
      sent = res.ok;
    } catch {
      sent = false;
    }

    if (sent) {
      showToast("Sent to AI Agent (MCP + CLI)", "success");
    } else {
      await copyToClipboard(formatFallbackMarkdown(payload));
      showToast("Server offline — Copied to clipboard", "fallback");
    }
  }

  function onGlobalKeyDown(event) {
    if (event.altKey && event.shiftKey && (event.code === "KeyD" || String(event.key).toLowerCase() === "d")) {
      event.preventDefault();
      event.stopPropagation();
      setInspectorActive(!inspectorActive);
      return;
    }
    if (inspectorActive && event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      setInspectorActive(false);
    }
  }

  function setInspectorActive(nextState) {
    inspectorActive = Boolean(nextState);
    ensureShadowUI();

    const launcherLabel = shadowRoot.getElementById("launcher-label");
    if (inspectorActive) {
      statusBarEl.style.display = "flex";
      launcherBtn.classList.add("active");
      if (launcherLabel) launcherLabel.textContent = "Inspecting...";
      document.documentElement.style.cursor = "crosshair";
      window.addEventListener("mousemove", onMouseMove, true);
      window.addEventListener("pointerdown", blockPointer, true);
      window.addEventListener("mousedown", blockPointer, true);
      window.addEventListener("click", onClickCapture, true);
    } else {
      statusBarEl.style.display = "none";
      highlightBox.style.display = "none";
      labelEl.style.display = "none";
      launcherBtn.classList.remove("active");
      if (launcherLabel) launcherLabel.textContent = "Inspect";
      hoveredEl = null;
      if (rafId) cancelAnimationFrame(rafId);
      document.documentElement.style.cursor = "";
      window.removeEventListener("mousemove", onMouseMove, true);
      window.removeEventListener("pointerdown", blockPointer, true);
      window.removeEventListener("mousedown", blockPointer, true);
      window.removeEventListener("click", onClickCapture, true);
    }
  }

  window.addEventListener("keydown", onGlobalKeyDown, true);

  window.__EYEDOM_API__ = {
    start: () => setInspectorActive(true),
    stop: () => setInspectorActive(false),
    toggle: () => setInspectorActive(!inspectorActive),
    isActive: () => inspectorActive
  };

  const mountLauncher = () => {
    ensureShadowUI();
    const currentScript = document.currentScript;
    const src = currentScript && currentScript.src ? currentScript.src : "";
    if (src.includes("auto=1")) {
      setInspectorActive(true);
    }
  };

  if (document.body) mountLauncher();
  else document.addEventListener("DOMContentLoaded", mountLauncher, { once: true });
})();
`;
}
