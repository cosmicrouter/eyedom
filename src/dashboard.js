import { SERVICE_VERSION } from "./config.js";
import { EYEDOM_LOGO_SVG } from "./inspector.js";

const ICON_GLOBE = `<svg class="cmdbar-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>`;
const ICON_SEARCH = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>`;
const ICON_PLUG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22v-5"/><path d="M9 8V2"/><path d="M15 8V2"/><path d="M18 8v5a4 4 0 0 1-4 4h-4a4 4 0 0 1-4-4V8Z"/></svg>`;
const ICON_TRASH = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/></svg>`;
const ICON_COPY = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><rect width="14" height="14" x="8" y="8" rx="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg>`;

/**
 * Generates the modern monochrome EyeDOM DevTools workspace served at GET /.
 * Styles are served separately at GET /eyedom.css.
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
    <link rel="stylesheet" href="/eyedom.css" />
  </head>
  <body>
    <div class="app">
      <header class="topbar">
        <div class="brand">
          <span class="brand-logo">${EYEDOM_LOGO_SVG}</span>
          <span>EyeDOM</span>
          <span class="ver">v${SERVICE_VERSION}</span>
        </div>

        <form class="cmdbar" id="proxy-form">
          ${ICON_GLOBE}
          <input
            class="url-input"
            id="url-input"
            type="text"
            placeholder="Open URL — localhost:3000, github.com, ..."
            autocomplete="off"
            spellcheck="false"
            required
          />
          <span class="feedback" id="feedback"></span>
          <kbd>Ctrl+K</kbd>
          <button class="btn btn-primary" id="open-btn" type="submit">Open</button>
        </form>

        <div class="top-right">
          <span class="status-chip"><span class="dot" id="dot"></span>${host}:${port}</span>
          <button class="btn" id="setup-btn" type="button">${ICON_PLUG}<span>Connect Agents</span></button>
          <button class="btn" id="clear-btn" type="button" title="Clear captures">${ICON_TRASH}</button>
        </div>
      </header>

      <div class="workspace">
        <aside class="sidebar">
          <div class="sidebar-search">
            ${ICON_SEARCH}
            <input class="filter-input" id="filter-input" type="text" placeholder="Filter captures..." autocomplete="off" />
            <span class="count-pill" id="count">0</span>
          </div>
          <div class="list" id="list">
            <div class="empty">No captures yet</div>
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
              <span class="viewer-url" id="viewer-url"></span>
              <button class="btn" id="copy-btn" type="button">${ICON_COPY}<span>Copy</span><kbd>C</kbd></button>
            </div>
          </div>
          <div class="viewer-body" id="viewer-body">
            <div class="empty">
              <span>Open a URL in the command bar, press Alt+Shift+D, and click any element.</span>
              <span class="empty-sub">Tip: Hold Shift while clicking an element to attach a quick note.</span>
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
        const viewerUrl = document.getElementById("viewer-url");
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
            const span = btn.querySelector("span");
            if (span) {
              const prev = span.textContent;
              span.textContent = "Copied";
              setTimeout(() => { span.textContent = prev; }, 1100);
            }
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

        function renderCssLines(styles) {
          const entries = Object.entries(styles || {});
          if (!entries.length) return '<div class="quiet-ok">No computed styles</div>';
          return entries.map(([k, v]) => {
            const isHighlight = /^(flex|grid|absolute|fixed|sticky|hidden|scroll|0px|none)/.test(String(v)) || /px$/.test(String(v));
            return (
              '<div class="css-line">' +
                '<span class="css-prop">' + esc(k) + ':</span>' +
                '<span class="css-val' + (isHighlight ? " highlight" : "") + '">' + esc(v) + ';</span>' +
              '</div>'
            );
          }).join("");
        }

        function renderParents(parents) {
          if (!Array.isArray(parents) || !parents.length) {
            return '<div class="quiet-ok">Root element (no parent containers)</div>';
          }
          return parents.map((p, idx) => {
            const sel = (p.tag || "el") + (p.id ? "#" + p.id : "") + (p.classes?.length ? "." + p.classes.slice(0, 3).join(".") : "");
            const chips = Object.entries(p.styles || {})
              .filter(([, v]) => v && v !== "static" && v !== "visible")
              .concat(Object.entries(p.styles || {}).filter(([k]) => k === "display" || k === "width" || k === "height"))
              .filter((item, pos, arr) => arr.findIndex((x) => x[0] === item[0]) === pos)
              .map(([k, v]) => '<span class="style-chip">' + esc(k) + ': <strong>' + esc(v) + '</strong></span>')
              .join("");
            return (
              '<div class="parent-node">' +
                '<div class="parent-head">' +
                  '<span class="parent-lvl">L' + (idx + 1) + '</span>' +
                  '<span class="parent-sel">' + esc(sel) + '</span>' +
                '</div>' +
                '<div class="parent-chips">' + chips + '</div>' +
              '</div>'
            );
          }).join("");
        }

        function renderSummary(c) {
          const g = c.geometry || {};
          const r = g.rect || {};
          const el = c.element || {};
          const vp = c.viewport || {};

          const ovf = [];
          if (g.isOverflowingX) ovf.push("Overflow X");
          if (g.isOverflowingY) ovf.push("Overflow Y");
          if (g.exceedsViewportX) ovf.push("Viewport X");
          const hasOvf = ovf.length > 0;
          const ovfText = hasOvf ? ovf.join(" · ") : "None";
          const ratio = g.clientWidth ? Math.min(100, Math.round((g.clientWidth / Math.max(g.scrollWidth || g.clientWidth, 1)) * 100)) : 100;

          const inter = c.interactivity || {};
          let occText = "Clear";
          let occWarn = false;
          if (inter.occludedBy) { occText = "Occluded by " + inter.occludedBy.selector; occWarn = true; }
          else if (inter.pointerEvents === "none") { occText = "pointer-events: none"; occWarn = true; }
          else if (inter.isHidden) { occText = "Hidden"; occWarn = true; }

          const fwText = c.framework && c.framework.component
            ? "<" + c.framework.component + " />"
            : "Vanilla DOM";
          const fwSub = c.framework && c.framework.name ? c.framework.name : "No framework fiber";

          const cErrs = c.consoleErrors || [];
          const nErrs = c.networkErrors || [];

          const noteHtml = c.note
            ? '<div class="note-banner"><span class="note-tag">Note</span><span>' + esc(c.note) + '</span></div>'
            : "";

          const consoleHtml = cErrs.length
            ? cErrs.map((e) => '<div class="err-item"><span class="err-badge">' + esc(e.type) + '</span><span>' + esc(e.message) + '</span></div>').join("")
            : '<div class="quiet-ok">No console or runtime errors</div>';

          const netHtml = nErrs.length
            ? nErrs.map((n) => '<div class="err-item"><span class="err-badge">' + esc(n.method) + ' ' + esc(n.status || "ERR") + '</span><span>' + esc(n.url) + '<span class="err-dur">' + esc(n.durationMs) + 'ms</span></span></div>').join("")
            : '<div class="quiet-ok">No failed network requests</div>';

          return (
            '<div class="summary">' +
              '<div class="el-header">' +
                '<div class="el-title-wrap">' +
                  '<div class="el-selector">' + esc(el.selector || el.tag || "element") + '</div>' +
                  '<div class="el-meta">' +
                    '<span class="el-tag-pill">&lt;' + esc(el.tag || "el") + '&gt;</span>' +
                    '<span>' + esc(fmtHost(c.url)) + '</span>' +
                    '<span>' + esc((vp.width ?? "?") + "×" + (vp.height ?? "?") + "px") + '</span>' +
                    '<span>' + esc(fmtTime(c.timestamp)) + '</span>' +
                  '</div>' +
                '</div>' +
              '</div>' +
              noteHtml +
              '<div class="metrics">' +
                '<div class="metric">' +
                  '<span class="metric-k">Geometry</span>' +
                  '<span class="metric-v">' + esc((r.width ?? 0) + " × " + (r.height ?? 0) + "px") + '</span>' +
                  '<span class="metric-sub">scroll ' + esc((g.scrollWidth ?? 0) + "×" + (g.scrollHeight ?? 0)) + '</span>' +
                '</div>' +
                '<div class="metric">' +
                  '<span class="metric-k">Overflow</span>' +
                  '<span class="metric-v ' + (hasOvf ? "warn" : "ok") + '">' + esc(ovfText) + '</span>' +
                  '<div class="ovf-bar"><div class="ovf-fill ' + (hasOvf ? "warn" : "") + '" style="width:' + (hasOvf ? Math.max(25, 100 - ratio) : 100) + '%"></div></div>' +
                '</div>' +
                '<div class="metric">' +
                  '<span class="metric-k">Interactivity</span>' +
                  '<span class="metric-v ' + (occWarn ? "warn" : "ok") + '" title="' + esc(occText) + '">' + esc(occText) + '</span>' +
                  '<span class="metric-sub">pointer-events: ' + esc(inter.pointerEvents || "auto") + '</span>' +
                '</div>' +
                '<div class="metric">' +
                  '<span class="metric-k">Component</span>' +
                  '<span class="metric-v">' + esc(fwText) + '</span>' +
                  '<span class="metric-sub">' + esc(fwSub) + '</span>' +
                '</div>' +
              '</div>' +
              '<div class="cols-2">' +
                '<div class="block"><div class="block-head"><span>Computed Layout CSS</span><span class="block-count">' + Object.keys(c.computedStyles || {}).length + ' rules</span></div><div class="block-body">' + renderCssLines(c.computedStyles) + '</div></div>' +
                '<div class="block"><div class="block-head"><span>Parent Layout Chain</span><span class="block-count">' + (c.parents || []).length + ' levels</span></div><div class="block-body">' + renderParents(c.parents) + '</div></div>' +
              '</div>' +
              '<div class="cols-2">' +
                '<div class="block"><div class="block-head"><span>Console Errors</span><span class="block-count ' + (cErrs.length ? "has-err" : "") + '">' + cErrs.length + '</span></div><div class="block-body">' + consoleHtml + '</div></div>' +
                '<div class="block"><div class="block-head"><span>Failed Network (4xx/5xx)</span><span class="block-count ' + (nErrs.length ? "has-err" : "") + '">' + nErrs.length + '</span></div><div class="block-body">' + netHtml + '</div></div>' +
              '</div>' +
              '<div class="block"><div class="block-head"><span>outerHTML</span><span class="block-count">' + esc((el.outerHTML || "").length) + ' chars</span></div><div class="block-body html-code">' + esc(el.outerHTML || "") + '</div></div>' +
            '</div>'
          );
        }

        function renderViewer() {
          const visible = getFiltered();
          const item = visible.find((c) => c.id === selectedId) || visible[0];
          if (!item) {
            viewerUrl.textContent = "";
            viewerBody.innerHTML =
              '<div class="empty"><span>Open a URL in the command bar, press Alt+Shift+D, and click any element.</span><span class="empty-sub">Tip: Hold Shift while clicking an element to attach a quick note.</span></div>';
            return;
          }
          selectedId = item.id;
          viewerUrl.textContent = item.id;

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
            listEl.innerHTML = '<div class="empty">No captures yet</div>';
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
            flash("Copied");
          });
        });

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
