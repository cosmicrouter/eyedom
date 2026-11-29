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
  <a href="#whats-captured">What's Captured</a> ·
  <a href="#supported-agents">Supported Agents</a> ·
  <a href="#workspace">Workspace</a> ·
  <a href="#cli--mcp-reference">CLI &amp; MCP</a>
</p>

**EyeDOM** is a local browser DOM/CSS bug inspector and universal **MCP (Model Context Protocol) + CLI** bridge for AI coding agents.

Open any local dev server or live website with `eyedom open <url>`, click the broken element, and stream a compact, high-signal Markdown report directly into **Claude Code, Antigravity, Cursor, Windsurf, VS Code, Gemini CLI, Codex CLI, OpenCode, Zed, Aider**, or any shell workflow. Works across **Chrome, Firefox, Safari, Edge, and Brave**.

---

## Demo

<p align="center">
  <img src="assets/demo.gif" alt="EyeDOM — Real Chromium capture, Shadow DOM inspector, and workspace preview" width="100%" />
</p>

> Full-resolution HD recording: [`assets/demo.mp4`](assets/demo.mp4)

---

## Quick Start

```bash
npm install -g github:cosmicrouter/eyedom

# 1. Auto-connect EyeDOM MCP to every installed AI CLI & IDE
eyedom setup

# 2. Open any local or live URL with the inspector injected
eyedom open http://localhost:3000
```

Or run directly without installing globally:

```bash
npx github:cosmicrouter/eyedom setup
npx github:cosmicrouter/eyedom open http://localhost:3000
```

### Daily Flow

1. Run `eyedom open <url>` (or open a URL from the local workspace at `http://127.0.0.1:4789`).
2. Click **Inspect** (or press **`Alt + Shift + D`**).
   - **Click** any element for instant 1-click capture.
   - **Shift + Click** to attach a quick note for your agent (e.g. *"wraps awkwardly on mobile"*).
3. Tell your AI agent: *"Fix the latest captured DOM bug."*

> Want EyeDOM running 24/7 in the background? Run `eyedom daemon install` (Linux `systemd --user` & macOS `launchd`).

---

## What's Captured

Instead of dumping a massive DOM tree, every capture collects only the signals an AI coding agent actually needs:

| Signal | Details |
|---|---|
| **Element Identity** | Tag, ID, classes, unique CSS selector, trimmed `outerHTML` (max 1,500 chars), original URL & viewport |
| **Computed Layout CSS** | Filtered to layout-critical rules (`display`, `position`, box model, `flex*`, `grid*`, `gap`, `overflow*`, `z-index`, `transform`, `opacity`) |
| **Overflow & Geometry** | Exact `getBoundingClientRect()`, `scrollWidth/clientWidth`, and automatic `HORIZONTAL/VERTICAL OVERFLOW` + `EXCEEDS VIEWPORT` flags |
| **Occlusion & Interactivity** | Detects `pointer-events: none`, hidden states, and any overlapping element blocking clicks (`elementsFromPoint` + `z-index`) |
| **Parent Layout Context** | Immediate 2 ancestor containers (`L1`, `L2`) with their `display`, `position`, `overflow`, `width`, `height` |
| **Framework Trace** | React Fiber (`__reactFiber$`) and Vue 2/3 component name + ancestor tree (`PricingCard -> BillingPage`) |
| **Console & Runtime Errors** | Last 5 `console.error`, `window.onerror`, and `unhandledrejection` logs |
| **Failed Network Requests** | Last 5 failed `fetch` / `XMLHttpRequest` calls (`4xx`, `5xx`, network errors with status & duration) |
| **Optional User Note** | Attached via `Shift + Click` and placed right at the top of the report |

<details>
<summary>View a real captured Markdown report</summary>

```markdown
# EyeDOM Element Bug Report

> **User Note:** Button cannot be clicked on mobile

- **Capture ID:** `cap_m9x4k2_a1f0`
- **Captured At:** 2026-11-29T08:15:11.885Z
- **Page URL:** http://localhost:3000/billing
- **Viewport:** 1440x900px (DPR: 2)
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
- **Interactivity / Occlusion:** occluded by `div.modal-backdrop` (z-index: 50)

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
1. (console.error) Warning: Horizontal overflow detected in EnterpriseCard

## 6. Failed Network Requests (Last 5)
1. `POST https://api.example.com/checkout` -> **HTTP 500** (245ms) — Internal Server Error
```

</details>

---

## Core Architecture

- **Same-Origin Local Reverse Proxy + HMR Tunnel:** `eyedom open <url>` strips restrictive CSP headers, follows `http -> https` and `www` redirects cleanly, tunnels WebSocket `Upgrade` connections so **Vite and Next.js HMR** keep working, and serves `/__eyedom/eyedom.js` + `/__eyedom/capture` on the same origin.
- **Isolated Shadow DOM Overlay:** Hover frame, dimension badge, note prompt, and toasts live inside an isolated Shadow DOM (`z-index: 2147483647`).
- **Multi-Agent Safe (`EADDRINUSE`):** Run Claude Code, Antigravity, Cursor, and OpenCode simultaneously without port `4789` collisions — secondary `eyedom mcp` processes automatically fall back to atomic file-backed reads from `~/.eyedom/`.
- **Offline Clipboard Fallback:** If the local receiver is stopped, EyeDOM automatically formats the capture as Markdown and copies it to your clipboard.

```mermaid
flowchart LR
  Browser["Browser (eyedom open)"] -->|"Same-origin POST /__eyedom/capture"| Proxy["EyeDOM Proxy + Receiver (127.0.0.1:4789)"]
  Proxy -->|"Atomic write (last 10)"| Store["~/.eyedom/ (latest.md, latest.json, history.json)"]
  Store -->|"MCP stdio (EADDRINUSE-safe)"| Agents["Claude Code · Antigravity · Cursor · Windsurf · VS Code · Codex · OpenCode · Zed"]
  Store -->|"eyedom latest | ..."| CLI["Aider & Shell Pipelines"]
```

---

## Workspace

Open **`http://127.0.0.1:4789`** for the keyboard-first monochrome DevTools workspace:

- **Command bar (`Ctrl+K`):** Launch any local or live URL directly in a new tab.
- **3 inspection views (`1` / `2` / `3`):** Structured **Summary** (metrics, CSS, parents, console & failed network errors), raw **Markdown**, and **JSON**.
- **Live filtering & keyboard navigation:** Filter captures by selector/URL, step through captures with `↑`/`↓`, press `C` to copy, and click **Connect Agents** for one-click MCP setup.

---

## Supported Agents

`eyedom setup` detects installed agents across **Linux, macOS, and Windows** and safely merges the MCP config without touching existing settings:

| Agent | Config Path | Auto-Setup |
|---|---|---|
| **Claude Code** | `~/.claude.json` | `eyedom setup` |
| **Claude Desktop** | `Claude/claude_desktop_config.json` | `eyedom setup` |
| **Antigravity** | `~/.gemini/antigravity/mcp_config.json` | `eyedom setup` |
| **Cursor** | `~/.cursor/mcp.json` | `eyedom setup` |
| **Windsurf** | `~/.codeium/windsurf/mcp_config.json` | `eyedom setup` |
| **VS Code (Copilot MCP)** | `Code/User/mcp.json` | `eyedom setup` |
| **Gemini CLI** | `~/.gemini/settings.json` | `eyedom setup` |
| **Codex CLI** | `~/.codex/config.toml` | `eyedom setup` |
| **OpenCode** | `~/.config/opencode/opencode.json` | `eyedom setup` |
| **Zed** | `~/.config/zed/settings.json` | `eyedom setup` |
| **Aider / Any Pipe CLI** | `stdout` / `~/.eyedom/latest.md` | `eyedom latest \| aider --message-file -` |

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

| Tool | Description |
|---|---|
| `get_latest_dom_bug` | Returns the full Markdown report for the most recently captured element |
| `list_dom_captures` | Lists a summary table of the last 10 captures (ID, time, URL, selector, overflow) |
| `get_dom_capture_by_id` | Returns the full Markdown report for a specific capture ID |
| `clear_dom_captures` | Clears all stored capture history from memory and `~/.eyedom/` |

### Environment Variables

| Variable | Default | Description |
|---|---|---|
| `EYEDOM_HOST` | `127.0.0.1` | Bind host for the local HTTP server and proxies |
| `EYEDOM_PORT` | `4789` | Port for the main EyeDOM workspace and receiver |
| `EYEDOM_DIR` | `~/.eyedom` | Directory for `latest.md`, `latest.json`, and `history.json` |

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
