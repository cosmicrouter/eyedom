import { SERVICE_VERSION } from "./config.js";
import { EYEDOM_LOGO_SVG } from "./inspector.js";

/**
 * Generates the modern monochrome EyeDOM DevTools workspace served at GET /.
 * Linear / Raycast / Vercel aesthetic — zero gradients, zero clutter, keyboard-first.
 */
export function buildDashboardHtml({ host = "127.0.0.1", port = 4789 } = {}) {
  const faviconDataUri = `data:image/svg+xml,${encodeURIComponent(EYEDOM_LOGO_SVG)}`;

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>EyeDOM</title>
    <link rel="icon" type="image/svg+xml" href="${faviconDataUri}" />
    <style>
      :root {
        color-scheme: dark;
        --bg: #09090B;
        --surface: #111113;
        --surface-2: #161619;
        --hover: #1A1A1E;
        --border: #232326;
        --border-strong: #34343A;
        --text: #FAFAFA;
        --muted: #A1A1AA;
        --dim: #63636E;
        --accent: #F59E0B;
        --accent-soft: rgba(245, 158, 11, 0.1);
        --ok: #10B981;
        --err: #EF4444;
        --err-soft: rgba(239, 68, 68, 0.1);
        --sans: Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
        --mono: "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      }

      * { box-sizing: border-box; margin: 0; padding: 0; }

      html, body {
        height: 100%;
        background: var(--bg);
        color: var(--text);
        font-family: var(--sans);
        font-size: 13px;
        -webkit-font-smoothing: antialiased;
        overflow: hidden;
      }

      .app {
        height: 100vh;
        display: grid;
        grid-template-rows: 46px 50px 1fr 30px;
      }

      /* Topbar */
      .topbar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 0 16px;
        border-bottom: 1px solid var(--border);
        background: var(--bg);
      }

      .brand {
        display: flex;
        align-items: center;
        gap: 9px;
        font-weight: 600;
        font-size: 13.5px;
        letter-spacing: -0.02em;
      }

      .brand-logo { width: 18px; height: 18px; display: inline-flex; }

      .ver {
        font-family: var(--mono);
        font-size: 10.5px;
        color: var(--dim);
        border: 1px solid var(--border);
        border-radius: 4px;
        padding: 1px 5px;
      }

      .top-right { display: flex; align-items: center; gap: 8px; }

      .status {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        font-family: var(--mono);
        font-size: 11px;
        color: var(--dim);
        padding: 0 6px;
      }

      .dot { width: 6px; height: 6px; border-radius: 50%; background: var(--ok); }
      .dot.off { background: var(--err); }

      .btn {
        height: 27px;
        padding: 0 10px;
        border-radius: 5px;
        border: 1px solid var(--border);
        background: var(--surface);
        color: var(--muted);
        font-family: var(--sans);
        font-size: 12px;
        font-weight: 500;
        cursor: pointer;
        transition: color 120ms, border-color 120ms, background 120ms;
      }

      .btn:hover { color: var(--text); border-color: var(--border-strong); background: var(--hover); }
      .btn:disabled { opacity: 0.45; cursor: default; }

      .btn-primary {
        background: var(--text);
        border-color: var(--text);
        color: #09090B;
        font-weight: 600;
      }
      .btn-primary:hover { background: #E4E4E7; border-color: #E4E4E7; color: #09090B; }

      kbd {
        font-family: var(--mono);
        font-size: 10px;
        color: var(--dim);
        background: var(--bg);
        border: 1px solid var(--border);
        border-radius: 3px;
        padding: 1px 5px;
      }

      /* Command Bar */
      .cmdbar {
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 0 16px;
        border-bottom: 1px solid var(--border);
        background: var(--surface);
      }

      .cmdbar-prefix {
        font-family: var(--mono);
        font-size: 11.5px;
        color: var(--accent);
        user-select: none;
      }

      .url-input {
        flex: 1;
        height: 32px;
        background: transparent;
        border: 0;
        outline: none;
        color: var(--text);
        font-family: var(--mono);
        font-size: 12.5px;
      }
      .url-input::placeholder { color: var(--dim); }

      .feedback {
        font-family: var(--mono);
        font-size: 11px;
        color: var(--accent);
        white-space: nowrap;
      }

      /* Split Workspace */
      .workspace {
        display: grid;
        grid-template-columns: 310px 1fr;
        min-height: 0;
      }

      @media (max-width: 820px) {
        .workspace { grid-template-columns: 1fr; grid-template-rows: 220px 1fr; }
      }

      .sidebar {
        border-right: 1px solid var(--border);
        display: flex;
        flex-direction: column;
        min-height: 0;
        background: var(--bg);
      }

      .sidebar-top {
        display: flex;
        align-items: center;
        gap: 8px;
        height: 36px;
        padding: 0 12px;
        border-bottom: 1px solid var(--border);
        flex-shrink: 0;
      }

      .filter-input {
        flex: 1;
        background: transparent;
        border: 0;
        outline: none;
        color: var(--text);
        font-family: var(--mono);
        font-size: 11.5px;
      }
      .filter-input::placeholder { color: var(--dim); }

      .count-pill {
        font-family: var(--mono);
        font-size: 10.5px;
        color: var(--dim);
      }

      .list { flex: 1; overflow-y: auto; }

      .row {
        width: 100%;
        text-align: left;
        background: transparent;
        border: 0;
        border-bottom: 1px solid var(--border);
        padding: 10px 12px;
        color: var(--text);
        cursor: pointer;
        display: flex;
        flex-direction: column;
        gap: 5px;
      }
      .row:hover { background: var(--hover); }
      .row.active {
        background: var(--surface);
        box-shadow: inset 2px 0 0 var(--accent);
      }

      .row-top { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
      .sel {
        font-family: var(--mono);
        font-size: 12px;
        color: var(--text);
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .time { font-family: var(--mono); font-size: 10.5px; color: var(--dim); flex-shrink: 0; }

      .row-sub { display: flex; align-items: center; justify-content: space-between; gap: 6px; }
      .host {
        font-family: var(--mono);
        font-size: 10.5px;
        color: var(--dim);
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .flags { display: flex; gap: 4px; flex-shrink: 0; }
      .flag {
        font-family: var(--mono);
        font-size: 9.5px;
        padding: 1px 4px;
        border-radius: 3px;
        color: var(--accent);
        background: var(--accent-soft);
      }
      .flag.err { color: #FCA5A5; background: var(--err-soft); }

      /* Viewer */
      .viewer {
        display: flex;
        flex-direction: column;
        min-height: 0;
        background: var(--bg);
      }

      .viewer-bar {
        height: 36px;
        padding: 0 14px;
        border-bottom: 1px solid var(--border);
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        flex-shrink: 0;
      }

      .seg {
        display: inline-flex;
        border: 1px solid var(--border);
        border-radius: 5px;
        overflow: hidden;
        background: var(--surface);
      }

      .seg-btn {
        background: transparent;
        border: 0;
        border-right: 1px solid var(--border);
        color: var(--dim);
        font-family: var(--mono);
        font-size: 11px;
        padding: 4px 10px;
        cursor: pointer;
      }
      .seg-btn:last-child { border-right: 0; }
      .seg-btn:hover { color: var(--text); }
      .seg-btn.active { background: var(--hover); color: var(--text); }

      .viewer-actions { display: flex; align-items: center; gap: 8px; }
      .viewer-sel {
        font-family: var(--mono);
        font-size: 11.5px;
        color: var(--muted);
        max-width: 340px;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }

      .viewer-body { flex: 1; overflow-y: auto; padding: 16px 20px; }

      .raw-pre {
        font-family: var(--mono);
        font-size: 12px;
        line-height: 1.65;
        color: #D4D4D8;
        white-space: pre-wrap;
        word-break: break-word;
      }

      /* Structured Summary View */
      .summary { display: flex; flex-direction: column; gap: 14px; max-width: 980px; }

      .note-banner {
        border: 1px solid var(--border);
        border-left: 2px solid var(--accent);
        background: var(--surface);
        border-radius: 5px;
        padding: 9px 12px;
        font-size: 12.5px;
        color: var(--text);
      }
      .note-banner span { font-family: var(--mono); font-size: 10.5px; color: var(--accent); margin-right: 8px; text-transform: uppercase; }

      .metrics {
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        gap: 8px;
      }
      @media (max-width: 900px) { .metrics { grid-template-columns: repeat(2, 1fr); } }

      .metric {
        background: var(--surface);
        border: 1px solid var(--border);
        border-radius: 5px;
        padding: 10px 12px;
        display: flex;
        flex-direction: column;
        gap: 4px;
      }
      .metric-k { font-family: var(--mono); font-size: 10px; color: var(--dim); text-transform: uppercase; letter-spacing: 0.04em; }
      .metric-v { font-family: var(--mono); font-size: 12px; color: var(--text); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .metric-v.warn { color: var(--accent); }
      .metric-v.ok { color: var(--ok); }

      .cols-2 {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 10px;
      }
      @media (max-width: 900px) { .cols-2 { grid-template-columns: 1fr; } }

      .block {
        background: var(--surface);
        border: 1px solid var(--border);
        border-radius: 5px;
        overflow: hidden;
      }

      .block-head {
        padding: 7px 12px;
        border-bottom: 1px solid var(--border);
        font-family: var(--mono);
        font-size: 10.5px;
        color: var(--dim);
        text-transform: uppercase;
        letter-spacing: 0.04em;
        display: flex;
        justify-content: space-between;
      }

      .block-body {
        padding: 11px 12px;
        font-family: var(--mono);
        font-size: 11.5px;
        line-height: 1.6;
        color: #D4D4D8;
        white-space: pre-wrap;
        word-break: break-word;
        max-height: 240px;
        overflow: auto;
      }

      .err-item {
        padding: 6px 0;
        border-bottom: 1px solid var(--border);
        font-family: var(--mono);
        font-size: 11.5px;
        color: #FCA5A5;
      }
      .err-item:last-child { border-bottom: 0; }
      .err-code { color: var(--accent); margin-right: 6px; }

      .empty {
        height: 100%;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 8px;
        color: var(--dim);
        font-family: var(--mono);
        font-size: 12px;
        padding: 24px;
        text-align: center;
      }

      /* Footer */
      .footer {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 0 16px;
        border-top: 1px solid var(--border);
        background: var(--surface);
        font-family: var(--mono);
        font-size: 10.5px;
        color: var(--dim);
      }

      .cli-hints { display: flex; align-items: center; gap: 14px; }
      .cli-cmd {
        background: transparent;
        border: 0;
        color: var(--muted);
        font-family: var(--mono);
        font-size: 10.5px;
        cursor: pointer;
      }
      .cli-cmd:hover { color: var(--text); }
    </style>
  </head>
  <body>
    <div class="app">
      <header class="topbar">
        <div class="brand">
          <span class="brand-logo">${EYEDOM_LOGO_SVG}</span>
          <span>EyeDOM</span>
          <span class="ver">v${SERVICE_VERSION}</span>
        </div>
        <div class="top-right">
          <span class="status"><span class="dot" id="dot"></span>${host}:${port}</span>
          <button class="btn" id="setup-btn" type="button">Connect Agents</button>
          <button class="btn" id="clear-btn" type="button">Clear</button>
        </div>
      </header>

      <form class="cmdbar" id="proxy-form">
        <span class="cmdbar-prefix">open</span>
        <input
          class="url-input"
          id="url-input"
          type="text"
          placeholder="Any URL — localhost:3000, github.com, ..."
          autocomplete="off"
          spellcheck="false"
          required
        />
        <span class="feedback" id="feedback"></span>
        <kbd>Ctrl+K</kbd>
        <button class="btn btn-primary" id="open-btn" type="submit">Open</button>
      </form>

      <div class="workspace">
        <aside class="sidebar">
          <div class="sidebar-top">
            <input class="filter-input" id="filter-input" type="text" placeholder="Filter selector or URL..." autocomplete="off" />
            <span class="count-pill" id="count">0</span>
          </div>
          <div class="list" id="list">
            <div class="empty">No captures</div>
          </div>
        </aside>

        <section class="viewer">
          <div class="viewer-bar">
            <div class="seg" role="tablist">
              <button class="seg-btn active" data-view="summary" type="button">Summary</button>
              <button class="seg-btn" data-view="markdown" type="button">Markdown</button>
              <button class="seg-btn" data-view="json" type="button">JSON</button>
            </div>
            <div class="viewer-actions">
              <span class="viewer-sel" id="viewer-sel"></span>
              <button class="btn" id="copy-btn" type="button" style="height:24px;font-size:11px;padding:0 9px;">Copy <kbd style="margin-left:4px;">C</kbd></button>
            </div>
          </div>
          <div class="viewer-body" id="viewer-body">
            <div class="empty">
              <span>Open a URL above, click Inspect (or Alt+Shift+D), and click any element.</span>
              <span>Tip: Shift+Click an element to attach a quick note for your AI agent.</span>
            </div>
          </div>
        </section>
      </div>

      <footer class="footer">
        <div class="cli-hints">
          <button class="cli-cmd" data-copy="eyedom open http://localhost:3000" type="button">eyedom open &lt;url&gt;</button>
          <button class="cli-cmd" data-copy="eyedom setup" type="button">eyedom setup</button>
          <button class="cli-cmd" data-copy="eyedom daemon install" type="button">eyedom daemon install</button>
          <button class="cli-cmd" data-copy="eyedom latest" type="button">eyedom latest</button>
        </div>
        <span>↑/↓ navigate · 1/2/3 view · C copy</span>
      </footer>
    </div>

    <script>
      (() => {
        let captures = [];
        let selectedId = null;
        let viewMode = "summary";
        let filterQuery = "";

        const dot = document.getElementById("dot");
        const listEl = document.getElementById("list");
        const countEl = document.getElementById("count");
        const viewerBody = document.getElementById("viewer-body");
        const viewerSel = document.getElementById("viewer-sel");
        const feedbackEl = document.getElementById("feedback");
        const urlInput = document.getElementById("url-input");
        const filterInput = document.getElementById("filter-input");
        const openBtn = document.getElementById("open-btn");
        const setupBtn = document.getElementById("setup-btn");
        const copyBtn = document.getElementById("copy-btn");

        function esc(s) {
          return String(s || "")
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;");
        }

        function flash(msg) {
          feedbackEl.textContent = msg;
          setTimeout(() => { if (feedbackEl.textContent === msg) feedbackEl.textContent = ""; }, 2800);
        }

        async function copy(text, btn) {
          try { await navigator.clipboard.writeText(text); }
          catch {
            const ta = document.createElement("textarea");
            ta.value = text;
            document.body.appendChild(ta);
            ta.select();
            document.execCommand("copy");
            ta.remove();
          }
          if (btn) {
            const prev = btn.innerHTML;
            btn.textContent = "Copied";
            setTimeout(() => { btn.innerHTML = prev; }, 1100);
          }
        }

        function fmtTime(iso) {
          try { return new Date(iso).toLocaleTimeString("en-US", { hour12: false }); }
          catch { return ""; }
        }

        function fmtHost(url) {
          try { const u = new URL(url); return u.host + u.pathname; }
          catch { return url || ""; }
        }

        function getFiltered() {
          const q = filterQuery.trim().toLowerCase();
          if (!q) return captures;
          return captures.filter((c) => {
            const hay = ((c.element?.selector || "") + " " + (c.url || "") + " " + (c.note || "")).toLowerCase();
            return hay.includes(q);
          });
        }

        function renderSummary(c) {
          const g = c.geometry || {};
          const r = g.rect || {};
          const ovf = [];
          if (g.isOverflowingX) ovf.push("OVF-X");
          if (g.isOverflowingY) ovf.push("OVF-Y");
          if (g.exceedsViewportX) ovf.push("VP-X");
          const ovfText = ovf.length ? ovf.join(", ") : "None";

          const inter = c.interactivity || {};
          let occText = "Clear";
          let occWarn = false;
          if (inter.occludedBy) { occText = "Occluded by " + inter.occludedBy.selector; occWarn = true; }
          else if (inter.pointerEvents === "none") { occText = "pointer-events: none"; occWarn = true; }
          else if (inter.isHidden) { occText = "Hidden"; occWarn = true; }

          const fwText = c.framework && c.framework.component
            ? c.framework.name + " <" + c.framework.component + " />"
            : "Vanilla DOM";

          const cssText = Object.entries(c.computedStyles || {})
            .map(([k, v]) => k + ": " + v + ";")
            .join("\\n") || "/* none */";

          const parentText = (c.parents || []).length
            ? c.parents.map((p, i) => {
                const st = Object.entries(p.styles || {}).map(([k, v]) => k + ": " + v).join("; ");
                return "L" + (i + 1) + " " + p.tag + (p.id ? "#" + p.id : "") + (p.classes?.length ? "." + p.classes.join(".") : "") + "\\n   " + st;
              }).join("\\n\\n")
            : "Root level";

          const cErrs = c.consoleErrors || [];
          const nErrs = c.networkErrors || [];

          const noteHtml = c.note
            ? '<div class="note-banner"><span>Note</span>' + esc(c.note) + "</div>"
            : "";

          const consoleHtml = cErrs.length
            ? cErrs.map((e) => '<div class="err-item"><span class="err-code">' + esc(e.type) + "</span>" + esc(e.message) + "</div>").join("")
            : '<div style="color:var(--dim)">No console errors</div>';

          const netHtml = nErrs.length
            ? nErrs.map((n) => '<div class="err-item"><span class="err-code">' + esc(n.method) + " " + esc(n.status || "ERR") + "</span>" + esc(n.url) + " (" + esc(n.durationMs) + "ms)</div>").join("")
            : '<div style="color:var(--dim)">No failed network requests</div>';

          return (
            '<div class="summary">' +
              noteHtml +
              '<div class="metrics">' +
                '<div class="metric"><span class="metric-k">Geometry</span><span class="metric-v">' + esc((r.width ?? 0) + "×" + (r.height ?? 0) + "px") + '</span></div>' +
                '<div class="metric"><span class="metric-k">Overflow</span><span class="metric-v ' + (ovf.length ? "warn" : "ok") + '">' + esc(ovfText) + '</span></div>' +
                '<div class="metric"><span class="metric-k">Interactivity</span><span class="metric-v ' + (occWarn ? "warn" : "ok") + '" title="' + esc(occText) + '">' + esc(occText) + '</span></div>' +
                '<div class="metric"><span class="metric-k">Framework</span><span class="metric-v">' + esc(fwText) + '</span></div>' +
              '</div>' +
              '<div class="cols-2">' +
                '<div class="block"><div class="block-head"><span>Computed Layout CSS</span></div><div class="block-body">' + esc(cssText) + '</div></div>' +
                '<div class="block"><div class="block-head"><span>Parent Context</span></div><div class="block-body">' + esc(parentText) + '</div></div>' +
              '</div>' +
              '<div class="cols-2">' +
                '<div class="block"><div class="block-head"><span>Console Errors</span><span>' + cErrs.length + '</span></div><div class="block-body">' + consoleHtml + '</div></div>' +
                '<div class="block"><div class="block-head"><span>Failed Network (4xx/5xx)</span><span>' + nErrs.length + '</span></div><div class="block-body">' + netHtml + '</div></div>' +
              '</div>' +
              '<div class="block"><div class="block-head"><span>outerHTML</span><span>' + esc(fmtHost(c.url)) + '</span></div><div class="block-body">' + esc(c.element?.outerHTML || "") + '</div></div>' +
            '</div>'
          );
        }

        function renderViewer() {
          const visible = getFiltered();
          const item = visible.find((c) => c.id === selectedId) || visible[0];
          if (!item) {
            viewerSel.textContent = "";
            viewerBody.innerHTML =
              '<div class="empty"><span>Open a URL above, click Inspect (or Alt+Shift+D), and click any element.</span><span>Tip: Shift+Click an element to attach a quick note for your AI agent.</span></div>';
            return;
          }
          selectedId = item.id;
          viewerSel.textContent = item.element?.selector || item.id;

          if (viewMode === "summary") {
            viewerBody.innerHTML = renderSummary(item);
          } else if (viewMode === "markdown") {
            viewerBody.innerHTML = '<pre class="raw-pre">' + esc(item.markdown || "") + "</pre>";
          } else {
            const { markdown, ...rest } = item;
            viewerBody.innerHTML = '<pre class="raw-pre">' + esc(JSON.stringify(rest, null, 2)) + "</pre>";
          }
        }

        function render() {
          const visible = getFiltered();
          countEl.textContent = String(visible.length);
          if (!visible.length) {
            selectedId = null;
            listEl.innerHTML = '<div class="empty">No captures</div>';
            renderViewer();
            return;
          }
          if (!selectedId || !visible.some((c) => c.id === selectedId)) {
            selectedId = visible[0].id;
          }
          listEl.innerHTML = visible.map((c) => {
            const g = c.geometry || {};
            const flags = [];
            if (g.isOverflowingX) flags.push('<span class="flag">OVF-X</span>');
            if (g.isOverflowingY) flags.push('<span class="flag">OVF-Y</span>');
            if (c.interactivity?.occludedBy) flags.push('<span class="flag">OCC</span>');
            if ((c.networkErrors || []).length > 0) flags.push('<span class="flag err">NET</span>');
            const active = c.id === selectedId ? " active" : "";
            return (
              '<button class="row' + active + '" data-id="' + esc(c.id) + '" type="button">' +
                '<div class="row-top">' +
                  '<span class="sel">' + esc(c.element?.selector || c.element?.tag || "element") + '</span>' +
                  '<span class="time">' + esc(fmtTime(c.timestamp)) + '</span>' +
                '</div>' +
                '<div class="row-sub">' +
                  '<span class="host">' + esc(fmtHost(c.url)) + '</span>' +
                  '<span class="flags">' + flags.join("") + '</span>' +
                '</div>' +
              '</button>'
            );
          }).join("");

          listEl.querySelectorAll(".row").forEach((el) => {
            el.addEventListener("click", () => {
              selectedId = el.getAttribute("data-id");
              render();
            });
          });
          renderViewer();
        }

        async function poll() {
          try {
            const res = await fetch("/api/captures");
            if (!res.ok) throw new Error();
            const data = await res.json();
            const next = Array.isArray(data.captures) ? data.captures : [];
            const prevTop = captures[0]?.id;
            captures = next;
            if (next[0]?.id && next[0].id !== prevTop) {
              selectedId = next[0].id;
            }
            dot.className = "dot";
            render();
          } catch {
            dot.className = "dot off";
          }
        }

        function setView(mode) {
          viewMode = mode;
          document.querySelectorAll(".seg-btn").forEach((b) => {
            b.classList.toggle("active", b.getAttribute("data-view") === mode);
          });
          renderViewer();
        }

        document.querySelectorAll(".seg-btn").forEach((b) => {
          b.addEventListener("click", () => setView(b.getAttribute("data-view")));
        });

        filterInput.addEventListener("input", () => {
          filterQuery = filterInput.value;
          render();
        });

        document.getElementById("proxy-form").addEventListener("submit", async (e) => {
          e.preventDefault();
          const url = urlInput.value.trim();
          if (!url) return;
          openBtn.disabled = true;
          openBtn.textContent = "...";
          try {
            const res = await fetch("/api/proxy", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ url })
            });
            const data = await res.json();
            if (!res.ok || !data.ok) throw new Error(data.error || "Failed");
            window.open(data.entryUrl, "_blank", "noopener");
            flash("Opened");
          } catch (err) {
            flash(err.message || "Error");
          } finally {
            openBtn.disabled = false;
            openBtn.textContent = "Open";
          }
        });

        setupBtn.addEventListener("click", async () => {
          setupBtn.disabled = true;
          try {
            const res = await fetch("/api/setup", { method: "POST" });
            const data = await res.json();
            const names = (data.configured || []).map((x) => x.name);
            flash(names.length ? "Connected: " + names.join(", ") : "No agent configs found");
          } catch {
            flash("Setup failed");
          } finally {
            setupBtn.disabled = false;
          }
        });

        document.getElementById("clear-btn").addEventListener("click", async () => {
          await fetch("/api/captures", { method: "DELETE" });
          captures = [];
          selectedId = null;
          render();
        });

        copyBtn.addEventListener("click", () => {
          const item = captures.find((c) => c.id === selectedId) || captures[0];
          if (!item) return;
          const text = viewMode === "json" ? JSON.stringify(item, null, 2) : (item.markdown || "");
          copy(text, copyBtn);
        });

        document.querySelectorAll(".cli-cmd").forEach((btn) => {
          btn.addEventListener("click", () => {
            copy(btn.getAttribute("data-copy"));
            flash("Copied: " + btn.getAttribute("data-copy"));
          });
        });

        // Keyboard-first DevTools shortcuts
        window.addEventListener("keydown", (e) => {
          const inInput = document.activeElement && (document.activeElement.tagName === "INPUT" || document.activeElement.tagName === "TEXTAREA");
          if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
            e.preventDefault();
            urlInput.focus();
            urlInput.select();
            return;
          }
          if (inInput) return;
          if (e.key === "1") setView("summary");
          else if (e.key === "2") setView("markdown");
          else if (e.key === "3") setView("json");
          else if (e.key.toLowerCase() === "c") copyBtn.click();
          else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            const visible = getFiltered();
            if (!visible.length) return;
            e.preventDefault();
            const idx = visible.findIndex((c) => c.id === selectedId);
            const nextIdx = e.key === "ArrowDown"
              ? Math.min(visible.length - 1, idx + 1)
              : Math.max(0, idx - 1);
            selectedId = visible[nextIdx].id;
            render();
          }
        });

        poll();
        setInterval(poll, 2000);
      })();
    </script>
  </body>
</html>
`;
}
