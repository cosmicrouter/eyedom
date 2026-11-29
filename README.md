<p align="center">
  <img src="assets/banner.svg" alt="EyeDOM — Click any broken DOM element. Stream it straight to your AI coding agent." width="100%" />
</p>

<p align="center">
  <a href="https://glama.ai/mcp/servers/cosmicrouter/eyedom"><img src="https://glama.ai/mcp/servers/cosmicrouter/eyedom/badges/score.svg" alt="EyeDOM MCP Glama Score" /></a>
  <a href="https://github.com/cosmicrouter/eyedom/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/cosmicrouter/eyedom/ci.yml?style=flat-square&label=CI&labelColor=141416" alt="CI status" /></a>
  <a href="https://github.com/cosmicrouter/eyedom/releases/latest"><img src="https://img.shields.io/github/v/release/cosmicrouter/eyedom?style=flat-square&color=F59E0B&labelColor=141416" alt="Release" /></a>
  <a href="https://github.com/cosmicrouter/eyedom/blob/main/LICENSE"><img src="https://img.shields.io/badge/license-MIT-FAFAFA?style=flat-square&labelColor=141416" alt="MIT License" /></a>
  <img src="https://img.shields.io/badge/node-%3E%3D18-10B981?style=flat-square&labelColor=141416" alt="Node.js >= 18" />
</p>

<p align="center">
  <a href="#demo">Demo</a> ·
  <a href="#quick-start">Quick Start</a> ·
  <a href="#workspace">Workspace</a> ·
  <a href="#whats-captured">What's Captured</a> ·
  <a href="#supported-agents">Supported Agents</a> ·
  <a href="#architecture">Architecture</a> ·
  <a href="#cli--mcp-reference">CLI &amp; MCP</a> ·
  <a href="#faq">FAQ</a>
</p>

**EyeDOM** is a local browser DOM/CSS bug inspector and universal **MCP (Model Context Protocol) + CLI** bridge for AI coding agents.

Open any local dev server or live website with `eyedom open <url>`, click the broken element (or `Shift + Click` to attach a quick note), and stream a compact, high-signal Markdown report directly into **Claude Code, Antigravity, Cursor, Windsurf, VS Code, Gemini CLI, Codex CLI, OpenCode, Zed, Aider**, or any shell workflow. Works across **Chrome, Firefox, Safari, Edge, and Brave**.

---

## Demo

Real Chromium recording showing `eyedom open`, Shadow DOM hover highlight, `Shift + Click` quick note, automatic `HTTP 500` network + `console.error` + `HORIZONTAL OVERFLOW (X)` + React `<EnterpriseCard />` capture, and the EyeDOM v1.1 Workspace:

<p align="center">
  <img src="assets/demo.gif?v=1.1.1" alt="EyeDOM v1.1 Demo — Shadow DOM Inspector, Shift+Click Quick Note, Failed Network Capture, and DevTools Workspace" width="100%" />
</p>

> Full-resolution 1280×720 HD MP4: [`assets/demo.mp4`](assets/demo.mp4)

---

## Quick Start

### Install globally from GitHub

```bash
npm install -g github:cosmicrouter/eyedom

# 1. Auto-connect EyeDOM MCP to every installed AI CLI & IDE
eyedom setup

# 2. Open any local or live URL with the inspector injected
eyedom open http://localhost:3000
```

### Or run directly without installing

```bash
npx github:cosmicrouter/eyedom setup
npx github:cosmicrouter/eyedom open http://localhost:3000
```

### Daily Flow

1. Run `eyedom open <url>` (e.g. `localhost:3000`, `localhost:5173`, or `https://staging.yourapp.com`).
2. Click the bottom-right **Inspect** pill (or press **`Alt + Shift + D`**):
   - **Click** any element for instant 1-click capture.
   - **Shift + Click** to attach a one-line note right at the top of the report.
3. Ask your AI coding agent: *"Fix the latest captured DOM bug."*

### Run 24/7 in the Background (Optional)

Keep `http://127.0.0.1:4789` running automatically across reboots on Linux (`systemd --user`) and macOS (`launchd`):

```bash
eyedom daemon install
# To remove later:
eyedom daemon remove
```

---

## Workspace

Open **`http://127.0.0.1:4789`** for the keyboard-first monochrome DevTools workspace:

<p align="center">
  <img src="assets/workspace.png?v=1.1.1" alt="EyeDOM v1.1 Local DevTools Workspace — Summary View" width="100%" />
</p>

- **Command bar (`Ctrl + K`):** Launch any local or live URL directly in a new proxied tab.
- **3 inspection views (`1` / `2` / `3`):**
  - `Summary` — Geometry, Overflow, Interactivity/Occlusion, Framework, Computed Layout CSS, Parent Context, Console Errors, Failed Network Requests (`4xx`/`5xx`), and `outerHTML` at a glance.
  - `Markdown` — Exact token-optimized report sent to MCP agents.
  - `JSON` — Full structured capture payload.
- **Keyboard-first workflow:** Filter captures by selector or URL, step with `↑`/`↓`, copy with `C`, and connect local AI agents in one click via **Connect Agents**.

---

## What's Captured

Instead of dumping a 10,000-token DOM tree, every capture collects only the signals an AI coding agent actually needs to diagnose and patch frontend + API issues on the first try:

| Signal | Details |
|---|---|
| **Element Identity** | Tag, ID, classes, unique CSS selector, trimmed `outerHTML` (max 1,500 chars), original URL & viewport |
| **Computed Layout CSS** | Filtered to layout-critical rules (`display`, `position`, box model, `flex*`, `grid*`, `gap`, `overflow*`, `z-index`, `transform`, `opacity`) |
| **Overflow & Geometry** | Exact `getBoundingClientRect()`, `scrollWidth/clientWidth`, and automatic `HORIZONTAL/VERTICAL OVERFLOW` + `EXCEEDS VIEWPORT` flags |
| **Occlusion & Interactivity** | Detects `pointer-events: none`, hidden elements, and any overlapping element blocking clicks (`elementsFromPoint` + `z-index`) |
| **Parent Layout Context** | Immediate 2 ancestor containers (`L1`, `L2`) with `display`, `position`, `overflow`, `width`, `height` |
| **Framework Trace** | React Fiber (`__reactFiber$`) and Vue 2/3 component name + ancestor tree (`EnterpriseCard -> BillingPage`) |
| **Console & Runtime Errors** | Last 5 `console.error`, `window.onerror`, and `unhandledrejection` logs |
| **Failed Network Requests** | Last 5 failed `fetch` / `XMLHttpRequest` calls (`4xx`, `5xx`, network errors with HTTP status & duration) |
| **Optional User Note** | Attached via `Shift + Click` and pinned at the top of the report |

<details>
<summary>View a real captured Markdown report</summary>

```markdown
# EyeDOM Element Bug Report

> **User Note:** Card overflows grid & checkout returns 500

- **Capture ID:** `cap_m9x4k2_a1f0`
- **Captured At:** 2026-11-29T08:15:11.885Z
- **Page URL:** http://localhost:3000/billing
- **Viewport:** 1280x720px (DPR: 1)
- **Framework:** React `<EnterpriseCard />` (tree: `EnterpriseCard` -> `BillingPage`)

## 1. Element Identity
- **Tag:** `<div>`
- **ID:** `#enterprise-card`
- **Classes:** `card`, `featured`
- **Unique Selector:** `#enterprise-card`

## 2. Geometry, Overflow & Interactivity
- **Bounding Rect:** x=416px, y=236px, width=340px, height=232px
- **Scroll vs Client:** scroll=454x232px, client=340x232px
- **Overflow Status:** HORIZONTAL OVERFLOW (X)
- **Interactivity / Occlusion:** Clear (interactive & unobstructed)

## 3. Computed Layout Styles
```css
display: flex;
position: relative;
box-sizing: border-box;
width: 340px;
height: 232px;
overflow-x: visible;
```

## 4. Parent Context
- **Direct Parent (L1):** `section#pricing-grid.pricing-grid`
  - Layout: `display: grid; position: relative; overflow: visible; width: 1060px; height: 232px`

## 5. Recent Console & Runtime Errors (Last 5)
1. (console.error) Warning: Horizontal overflow detected in EnterpriseCard (scrollWidth > clientWidth)

## 6. Failed Network Requests (Last 5)
1. `POST /api/checkout` -> **HTTP 500** (14ms) — Internal Server Error
```

</details>

---

## Real-World Workflows

- **Local dev server (Vite, Next.js, Remix, SvelteKit, Astro):** `eyedom open http://localhost:3000` — WebSocket upgrades are tunneled automatically so Hot Module Replacement (HMR) keeps working live.
- **Live staging / production HTTPS site:** `eyedom open https://staging.example.com` — strips restrictive CSP headers, follows `http -> https` and `www` redirects, and still reports the real target URL in captures.
- **Pipe into any CLI agent:** `eyedom latest | claude`, `eyedom latest | aider --message-file -`, or `eyedom latest --json | jq '.networkErrors'`.
- **Direct script mode (optional, no proxy):** Start `eyedom start` and add `<script src="http://127.0.0.1:4789/eyedom.js"></script>` to your local dev HTML.

---

## Supported Agents

`eyedom setup` auto-detects installed agents across **Linux, macOS, and Windows** and safely merges the MCP config without overwriting your existing settings:

| Agent | Config Path | Format | Auto-Setup |
|---|---|---|---|
| **Claude Code** | `~/.claude.json` | `mcpServers` JSON | `eyedom setup` |
| **Claude Desktop** | `Claude/claude_desktop_config.json` | `mcpServers` JSON | `eyedom setup` |
| **Antigravity** | `~/.gemini/antigravity/mcp_config.json` | `mcpServers` JSON | `eyedom setup` |
| **Cursor** | `~/.cursor/mcp.json` | `mcpServers` JSON | `eyedom setup` |
| **Windsurf** | `~/.codeium/windsurf/mcp_config.json` | `mcpServers` JSON | `eyedom setup` |
| **VS Code (Copilot MCP)** | `Code/User/mcp.json` | `servers` JSON | `eyedom setup` |
| **Gemini CLI** | `~/.gemini/settings.json` | `mcpServers` JSON | `eyedom setup` |
| **Codex CLI** | `~/.codex/config.toml` | `[mcp_servers]` TOML | `eyedom setup` |
| **OpenCode** | `~/.config/opencode/opencode.json` | `mcp` JSON | `eyedom setup` |
| **Zed** | `~/.config/zed/settings.json` | `context_servers` JSON | `eyedom setup` |
| **Aider / Any Pipe CLI** | `stdout` / `~/.eyedom/latest.md` | Pipe (`\|`) | `eyedom latest \| aider --message-file -` |

<details>
<summary>Manual MCP configuration snippets</summary>

**Claude Code:**
```bash
claude mcp add eyedom -- eyedom mcp
```

**Antigravity / Cursor / Windsurf / Claude Desktop:**
```json
{
  "mcpServers": {
    "eyedom": {
      "command": "eyedom",
      "args": ["mcp"]
    }
  }
}
```

**VS Code (`mcp.json`):**
```json
{
  "servers": {
    "eyedom": {
      "type": "stdio",
      "command": "eyedom",
      "args": ["mcp"]
    }
  }
}
```

**Codex CLI (`~/.codex/config.toml`):**
```toml
[mcp_servers.eyedom]
command = "eyedom"
args = ["mcp"]
```

**OpenCode (`~/.config/opencode/opencode.json`):**
```json
{
  "mcp": {
    "eyedom": {
      "type": "local",
      "command": ["eyedom", "mcp"],
      "enabled": true
    }
  }
}
```

</details>

---

## Architecture

```mermaid
flowchart LR
  Browser["Browser (eyedom open)"] -->|"Same-origin POST /__eyedom/capture + WS HMR"| Proxy["EyeDOM Reverse Proxy + Receiver (127.0.0.1:4789)"]
  Proxy -->|"Atomic write (last 10)"| Store["~/.eyedom/ (latest.md, latest.json, history.json)"]
  Store -->|"MCP stdio (EADDRINUSE-safe)"| Agents["Claude Code · Antigravity · Cursor · Windsurf · VS Code · Codex · OpenCode · Zed"]
  Store -->|"eyedom latest | ..."| CLI["Aider & Shell Pipelines"]
```

- **Same-origin proxy:** Serves `/__eyedom/eyedom.js` and `/__eyedom/capture` on the proxied origin, eliminating CORS, Mixed Content, and CSP errors.
- **Multi-agent `EADDRINUSE` safety:** Run Claude Code, Cursor, Antigravity, and OpenCode concurrently — secondary `eyedom mcp` processes detect `EADDRINUSE` on port `4789` and seamlessly switch to atomic file-backed reads from `~/.eyedom/`.
- **Offline fallback:** If the local receiver is stopped, EyeDOM automatically formats the capture as clean Markdown and copies it to your clipboard.

---

## CLI & MCP Reference

### CLI Commands

| Command | Description |
|---|---|
| `eyedom setup [--all]` | Auto-connect EyeDOM MCP to all installed AI CLIs & IDEs |
| `eyedom open <url> [--no-open]` | Open any local or live URL through the local reverse proxy |
| `eyedom start` | Start the local workspace & HTTP receiver at `http://127.0.0.1:4789` |
| `eyedom daemon <install\|remove>` | Install or remove 24/7 background service (Linux `systemd` / macOS `launchd`) |
| `eyedom mcp` | Run the stdio MCP server (auto-falls back to file-backed mode on `EADDRINUSE`) |
| `eyedom latest [--json]` | Print the latest capture to `stdout` (`eyedom latest \| claude`) |
| `eyedom list` / `status` / `clear` | Manage stored captures and check receiver status |

### MCP Tools

| Tool | Parameters | Description |
|---|---|---|
| `get_latest_dom_bug` | _none_ | Full Markdown report for the most recently captured element |
| `list_dom_captures` | _none_ | Summary table of the last 10 captures (ID, time, URL, selector, overflow) |
| `get_dom_capture_by_id` | `{ id: string }` | Full Markdown report for a specific capture ID |
| `clear_dom_captures` | _none_ | Clears all stored capture history from memory and `~/.eyedom/` |

### HTTP API (`127.0.0.1:4789`)

`GET /` (Workspace) · `POST /api/proxy` · `POST /api/setup` · `GET /eyedom.js` · `POST /capture` · `GET /api/captures` · `DELETE /api/captures` · `GET /health`

### Environment Variables

| Variable | Default | Description |
|---|---|---|
| `EYEDOM_HOST` | `127.0.0.1` | Bind host for the local HTTP server and proxies |
| `EYEDOM_PORT` | `4789` | Port for the main EyeDOM workspace and receiver |
| `EYEDOM_DIR` | `~/.eyedom` | Directory for `latest.md`, `latest.json`, and `history.json` |

---

## FAQ

**My AI agent doesn't see EyeDOM tools right after `eyedom setup`.**
Restart your AI CLI or IDE session once so it reloads its MCP server config.

**Can I run Claude Code, Antigravity, and Cursor at the same time?**
Yes. Only the first process binds port `4789`; every additional `eyedom mcp` instance reads the shared atomic files in `~/.eyedom/`.

**Does Vite / Next.js Hot Module Replacement (HMR) work through `eyedom open`?**
Yes. EyeDOM tunnels WebSocket `Upgrade` connections directly over TCP/TLS to your upstream dev server.

---

## Privacy & Development

100% local on `127.0.0.1`, zero telemetry, only 2 runtime dependencies (`@modelcontextprotocol/sdk` and `zod`).

```bash
git clone https://github.com/cosmicrouter/eyedom.git
cd eyedom
npm install
npm test
```

## License

[MIT](LICENSE) © 2026 [cosmicrouter](https://github.com/cosmicrouter)
