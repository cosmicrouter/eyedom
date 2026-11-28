import { EYEDOM_LOGO_SVG } from "./inspector.js";

/**
 * Generates the ultra-minimal local EyeDOM workspace served at GET /.
 * Zero fluff, monochrome high-contrast layout inspired by Linear / Raycast / Vercel.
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
        --bg: #0A0A0B;
        --surface: #111113;
        --hover: #18181B;
        --border: #232326;
        --border-strong: #34343A;
        --text: #FAFAFA;
        --muted: #A1A1AA;
        --dim: #63636E;
        --accent: #F59E0B;
        --ok: #10B981;
        --err: #EF4444;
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
        grid-template-rows: 48px 52px 1fr 32px;
      }

      /* 1. Topbar */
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

      .brand-logo {
        width: 18px;
        height: 18px;
        display: inline-flex;
      }

      .top-right {
        display: flex;
        align-items: center;
        gap: 8px;
      }

      .status {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        font-family: var(--mono);
        font-size: 11px;
        color: var(--dim);
        padding: 0 8px;
      }

      .dot {
        width: 6px;
        height: 6px;
        border-radius: 50%;
        background: var(--ok);
      }

      .dot.off { background: var(--err); }

      .btn {
        height: 28px;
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

      .btn:hover {
        color: var(--text);
        border-color: var(--border-strong);
        background: var(--hover);
      }

      .btn:disabled {
        opacity: 0.5;
        cursor: default;
      }

      .btn-primary {
        background: var(--text);
        border-color: var(--text);
        color: #0A0A0B;
        font-weight: 600;
      }

      .btn-primary:hover {
        background: #E4E4E7;
        border-color: #E4E4E7;
        color: #0A0A0B;
      }

      /* 2. Command Bar */
      .cmdbar {
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 0 16px;
        border-bottom: 1px solid var(--border);
        background: var(--surface);
      }

      .cmdbar-prefix {
        font-family: var(--mono);
        font-size: 12px;
        color: var(--dim);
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

      /* 3. Split Workspace */
      .workspace {
        display: grid;
        grid-template-columns: 310px 1fr;
        min-height: 0;
      }

      @media (max-width: 760px) {
        .workspace { grid-template-columns: 1fr; grid-template-rows: 220px 1fr; }
      }

      .sidebar {
        border-right: 1px solid var(--border);
        display: flex;
        flex-direction: column;
        min-height: 0;
        background: var(--bg);
      }

      .pane-head {
        height: 34px;
        padding: 0 14px;
        border-bottom: 1px solid var(--border);
        display: flex;
        align-items: center;
        justify-content: space-between;
        font-family: var(--mono);
        font-size: 11px;
        color: var(--dim);
        flex-shrink: 0;
      }

      .list {
        flex: 1;
        overflow-y: auto;
      }

      .row {
        width: 100%;
        text-align: left;
        background: transparent;
        border: 0;
        border-bottom: 1px solid var(--border);
        padding: 10px 14px;
        color: var(--text);
        cursor: pointer;
        display: flex;
        flex-direction: column;
        gap: 4px;
      }

      .row:hover { background: var(--hover); }
      .row.active {
        background: var(--surface);
        box-shadow: inset 2px 0 0 var(--accent);
      }

      .row-top {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }

      .sel {
        font-family: var(--mono);
        font-size: 12px;
        color: var(--text);
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }

      .time {
        font-family: var(--mono);
        font-size: 10.5px;
        color: var(--dim);
        flex-shrink: 0;
      }

      .row-sub {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }

      .host {
        font-family: var(--mono);
        font-size: 10.5px;
        color: var(--dim);
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }

      .flag {
        font-family: var(--mono);
        font-size: 10px;
        color: var(--accent);
        flex-shrink: 0;
      }

      .viewer {
        display: flex;
        flex-direction: column;
        min-height: 0;
        background: var(--bg);
      }

      .preview {
        flex: 1;
        overflow: auto;
        padding: 18px 20px;
        font-family: var(--mono);
        font-size: 12px;
        line-height: 1.65;
        color: #D4D4D8;
        white-space: pre-wrap;
        word-break: break-word;
      }

      .empty {
        height: 100%;
        display: flex;
        align-items: center;
        justify-content: center;
        color: var(--dim);
        font-family: var(--mono);
        font-size: 12px;
        padding: 24px;
        text-align: center;
      }

      /* 4. Footer */
      .footer {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 0 16px;
        border-top: 1px solid var(--border);
        background: var(--surface);
        font-family: var(--mono);
        font-size: 11px;
        color: var(--dim);
      }

      .cli-hints {
        display: flex;
        align-items: center;
        gap: 14px;
      }

      .cli-cmd {
        background: transparent;
        border: 0;
        color: var(--muted);
        font-family: var(--mono);
        font-size: 11px;
        cursor: pointer;
        padding: 0;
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
        <button class="btn btn-primary" id="open-btn" type="submit">Open</button>
      </form>

      <div class="workspace">
        <aside class="sidebar">
          <div class="pane-head">
            <span>CAPTURES</span>
            <span id="count">0</span>
          </div>
          <div class="list" id="list">
            <div class="empty">No captures</div>
          </div>
        </aside>

        <section class="viewer">
          <div class="pane-head">
            <span id="preview-label">REPORT</span>
            <button class="btn" id="copy-btn" type="button" style="height:22px;font-size:11px;padding:0 8px;">Copy</button>
          </div>
          <pre class="preview" id="preview">Open a URL above, click Inspect (or Alt+Shift+D), and select any element.</pre>
        </section>
      </div>

      <footer class="footer">
        <div class="cli-hints">
          <button class="cli-cmd" data-copy="eyedom open http://localhost:3000" type="button">eyedom open &lt;url&gt;</button>
          <button class="cli-cmd" data-copy="eyedom setup" type="button">eyedom setup</button>
          <button class="cli-cmd" data-copy="eyedom latest" type="button">eyedom latest</button>
        </div>
        <span>~/.eyedom/latest.md</span>
      </footer>
    </div>

    <script>
      (() => {
        let captures = [];
        let selectedId = null;

        const dot = document.getElementById("dot");
        const listEl = document.getElementById("list");
        const countEl = document.getElementById("count");
        const previewEl = document.getElementById("preview");
        const previewLabel = document.getElementById("preview-label");
        const feedbackEl = document.getElementById("feedback");
        const urlInput = document.getElementById("url-input");
        const openBtn = document.getElementById("open-btn");
        const setupBtn = document.getElementById("setup-btn");

        function esc(s) {
          return String(s || "")
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;");
        }

        function flash(msg) {
          feedbackEl.textContent = msg;
          setTimeout(() => {
            if (feedbackEl.textContent === msg) feedbackEl.textContent = "";
          }, 3000);
        }

        async function copy(text, btn) {
          try {
            await navigator.clipboard.writeText(text);
          } catch {
            const ta = document.createElement("textarea");
            ta.value = text;
            document.body.appendChild(ta);
            ta.select();
            document.execCommand("copy");
            ta.remove();
          }
          if (btn) {
            const prev = btn.textContent;
            btn.textContent = "Copied";
            setTimeout(() => { btn.textContent = prev; }, 1200);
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

        function renderPreview() {
          const item = captures.find((c) => c.id === selectedId) || captures[0];
          if (!item) {
            previewLabel.textContent = "REPORT";
            previewEl.textContent = "Open a URL above, click Inspect (or Alt+Shift+D), and select any element.";
            return;
          }
          selectedId = item.id;
          previewLabel.textContent = item.element?.selector || item.id;
          previewEl.textContent = item.markdown || JSON.stringify(item, null, 2);
        }

        function render() {
          countEl.textContent = String(captures.length);
          if (!captures.length) {
            selectedId = null;
            listEl.innerHTML = '<div class="empty">No captures</div>';
            renderPreview();
            return;
          }
          if (!selectedId || !captures.some((c) => c.id === selectedId)) {
            selectedId = captures[0].id;
          }
          listEl.innerHTML = captures.map((c) => {
            const g = c.geometry || {};
            const flags = [];
            if (g.isOverflowingX) flags.push("OVF-X");
            if (g.isOverflowingY) flags.push("OVF-Y");
            const active = c.id === selectedId ? " active" : "";
            return (
              '<button class="row' + active + '" data-id="' + esc(c.id) + '" type="button">' +
                '<div class="row-top">' +
                  '<span class="sel">' + esc(c.element?.selector || c.element?.tag || "element") + '</span>' +
                  '<span class="time">' + esc(fmtTime(c.timestamp)) + '</span>' +
                '</div>' +
                '<div class="row-sub">' +
                  '<span class="host">' + esc(fmtHost(c.url)) + '</span>' +
                  (flags.length ? '<span class="flag">' + flags.join(" ") + '</span>' : '') +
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
          renderPreview();
        }

        async function poll() {
          try {
            const res = await fetch("/api/captures");
            if (!res.ok) throw new Error();
            const data = await res.json();
            captures = Array.isArray(data.captures) ? data.captures : [];
            dot.className = "dot";
            render();
          } catch {
            dot.className = "dot off";
          }
        }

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

        document.getElementById("copy-btn").addEventListener("click", (e) => {
          const item = captures.find((c) => c.id === selectedId) || captures[0];
          if (item && item.markdown) copy(item.markdown, e.currentTarget);
        });

        document.querySelectorAll(".cli-cmd").forEach((btn) => {
          btn.addEventListener("click", () => {
            copy(btn.getAttribute("data-copy"));
            flash("Copied: " + btn.getAttribute("data-copy"));
          });
        });

        poll();
        setInterval(poll, 2000);
      })();
    </script>
  </body>
</html>
`;
}
