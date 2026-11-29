#!/usr/bin/env node

import { spawn } from "node:child_process";
import {
  BRIDGE_HOST,
  BRIDGE_PORT,
  DATA_DIR,
  LATEST_MD_PATH,
  SERVICE_VERSION
} from "../src/config.js";
import { installDaemon, uninstallDaemon } from "../src/daemon.js";
import { formatCaptureSummaryList } from "../src/formatter.js";
import { startHttpReceiver } from "../src/http-server.js";
import { runMcpServer } from "../src/mcp-server.js";
import { startProxyServer } from "../src/proxy.js";
import { setupAgents } from "../src/setup.js";
import { CaptureStore } from "../src/store.js";

function openInBrowser(url) {
  const platform = process.platform;
  let cmd;
  let args;
  if (platform === "darwin") {
    cmd = "open";
    args = [url];
  } else if (platform === "win32") {
    cmd = "cmd";
    args = ["/c", "start", "", url];
  } else {
    cmd = "xdg-open";
    args = [url];
  }
  try {
    const child = spawn(cmd, args, { detached: true, stdio: "ignore" });
    child.unref();
  } catch {
    // Non-fatal if running in a headless environment
  }
}

function printHelp() {
  const help = `eyedom v${SERVICE_VERSION} — Zero-install browser DOM/CSS inspector & universal MCP/CLI bridge

Usage:
  eyedom setup [--all]            Auto-connect EyeDOM MCP to all installed AI CLIs & IDEs in one step
  eyedom open <url> [--no-open]   Open any local or live URL through the EyeDOM proxy with inspector auto-injected
  eyedom start                    Start the local dashboard & receiver at http://${BRIDGE_HOST}:${BRIDGE_PORT}
  eyedom daemon <install|remove>  Install or remove 24/7 background service (Linux systemd / macOS launchd)
  eyedom mcp                      Start the MCP server (stdio); auto-falls back to file mode on EADDRINUSE
  eyedom latest [--json]          Print the latest captured DOM bug to stdout (pipe-friendly)
  eyedom list                     List the last 10 captured elements
  eyedom clear                    Clear stored capture history
  eyedom status                   Check if the local EyeDOM server is running
  eyedom --help                   Show this help message

Examples:
  eyedom open http://localhost:3000
  eyedom open https://example.com
  eyedom latest | claude
  eyedom latest | aider --message-file -
  cat ${LATEST_MD_PATH}
`;
  process.stdout.write(help);
}

async function cmdOpen(args) {
  const noOpen = args.includes("--no-open");
  const targetUrl = args.find((a) => !a.startsWith("-"));
  if (!targetUrl) {
    process.stderr.write("Usage: eyedom open <url> [--no-open]\n");
    process.stderr.write("Example: eyedom open http://localhost:3000\n");
    process.exit(1);
  }

  const store = new CaptureStore();
  const onCapture = (capture) => {
    const selector = capture.element?.selector || capture.element?.tag || "element";
    process.stdout.write(
      `[${capture.timestamp}] Captured ${capture.id} (${selector}) -> ${store.latestMdPath}\n`
    );
  };

  // Ensure main dashboard/receiver on 4789 is also running (silent if already active)
  const mainResult = await startHttpReceiver({
    store,
    host: BRIDGE_HOST,
    port: BRIDGE_PORT,
    silentOnConflict: true,
    onCapture
  });

  try {
    const proxy = await startProxyServer({
      targetUrl,
      store,
      host: BRIDGE_HOST,
      port: 0,
      onCapture
    });

    process.stdout.write(`EyeDOM Proxy: ${proxy.entryUrl} -> ${proxy.targetUrl}\n`);
    process.stdout.write(`Dashboard:    http://${BRIDGE_HOST}:${BRIDGE_PORT}\n`);
    process.stdout.write(`Controls:     Click the bottom-right "Inspect" pill or press Alt+Shift+D\n`);
    process.stdout.write(`Press Ctrl+C to stop.\n`);

    if (!noOpen) {
      openInBrowser(proxy.entryUrl);
    }

    const shutdown = () => {
      process.stdout.write("\nShutting down EyeDOM proxy...\n");
      proxy.server.close(() => {
        if (mainResult.server) {
          mainResult.server.close(() => process.exit(0));
        } else {
          process.exit(0);
        }
      });
    };

    process.on("SIGINT", shutdown);
    process.on("SIGTERM", shutdown);
  } catch (err) {
    process.stderr.write(`Failed to open '${targetUrl}': ${err.message}\n`);
    if (mainResult.server) mainResult.server.close();
    process.exit(1);
  }
}

async function cmdStart() {
  const store = new CaptureStore();
  try {
    const result = await startHttpReceiver({
      store,
      host: BRIDGE_HOST,
      port: BRIDGE_PORT,
      silentOnConflict: false,
      onCapture: (capture) => {
        const selector = capture.element?.selector || capture.element?.tag || "element";
        process.stdout.write(
          `[${capture.timestamp}] Captured ${capture.id} (${selector}) -> ${store.latestMdPath}\n`
        );
      }
    });

    const baseUrl = `http://${result.host}:${result.port}`;
    process.stdout.write(`EyeDOM running at ${baseUrl}\n`);
    process.stdout.write(`Dashboard:        ${baseUrl}\n`);
    process.stdout.write(`Inspector script: ${baseUrl}/eyedom.js\n`);
    process.stdout.write(`Data directory:   ${DATA_DIR}\n`);
    process.stdout.write(`Press Ctrl+C to stop.\n`);

    const shutdown = () => {
      process.stdout.write("\nShutting down EyeDOM...\n");
      result.server.close(() => process.exit(0));
    };

    process.on("SIGINT", shutdown);
    process.on("SIGTERM", shutdown);
  } catch (err) {
    if (err && err.code === "EADDRINUSE") {
      process.stderr.write(
        `EyeDOM is already running at http://${BRIDGE_HOST}:${BRIDGE_PORT}.\n`
      );
      process.exit(0);
    }
    process.stderr.write(`Failed to start EyeDOM: ${err.message}\n`);
    process.exit(1);
  }
}

async function cmdMcp() {
  try {
    await runMcpServer();
  } catch (err) {
    process.stderr.write(`[eyedom] Fatal MCP server error: ${err.message}\n`);
    process.exit(1);
  }
}

function cmdLatest(args) {
  const store = new CaptureStore();
  const asJson = args.includes("--json");

  if (asJson) {
    const latest = store.getLatest();
    if (!latest) {
      process.stderr.write("No EyeDOM captures found. Capture an element in the browser first.\n");
      process.exit(1);
    }
    process.stdout.write(`${JSON.stringify(latest, null, 2)}\n`);
    return;
  }

  const markdown = store.getLatestMarkdown();
  if (!markdown) {
    process.stderr.write("No EyeDOM captures found. Capture an element in the browser first.\n");
    process.exit(1);
  }
  process.stdout.write(markdown);
}

function cmdList() {
  const store = new CaptureStore();
  process.stdout.write(`${formatCaptureSummaryList(store.getAll())}\n`);
}

function cmdClear() {
  const store = new CaptureStore();
  store.clear();
  process.stdout.write(`Cleared EyeDOM captures in ${DATA_DIR}\n`);
}

async function cmdStatus() {
  const url = `http://${BRIDGE_HOST}:${BRIDGE_PORT}/health`;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(1500) });
    if (!res.ok) {
      process.stdout.write(`EyeDOM responded with HTTP ${res.status} at ${url}\n`);
      process.exit(1);
    }
    const data = await res.json();
    process.stdout.write(
      `Running: http://${BRIDGE_HOST}:${BRIDGE_PORT} (pid=${data.pid}, captures=${data.capturesCount})\n`
    );
  } catch {
    process.stdout.write(`Stopped: no listener on http://${BRIDGE_HOST}:${BRIDGE_PORT}\n`);
    process.exit(1);
  }
}

function cmdSetup(args) {
  const all = args.includes("--all");
  const { configured, results } = setupAgents({ all });

  if (configured.length === 0) {
    process.stdout.write("No supported AI CLI/IDE config directories detected.\n");
    process.stdout.write("Run 'eyedom setup --all' to create configs for all supported agents.\n");
    return;
  }

  process.stdout.write(`Connected EyeDOM MCP to ${configured.length} agent(s):\n`);
  for (const item of configured) {
    process.stdout.write(`  + ${item.name} -> ${item.configPath}\n`);
  }

  const errors = results.filter((r) => r.status === "error");
  for (const err of errors) {
    process.stderr.write(`  ! ${err.name} failed: ${err.error}\n`);
  }
}

function cmdDaemon(args) {
  const action = args[0];
  try {
    if (action === "install") {
      const res = installDaemon();
      process.stdout.write(`Installed EyeDOM background service (${res.platform}): ${res.servicePath}\n`);
      process.stdout.write(`EyeDOM is now running in the background at http://${BRIDGE_HOST}:${BRIDGE_PORT}\n`);
      return;
    }
    if (action === "remove" || action === "uninstall") {
      const res = uninstallDaemon();
      process.stdout.write(`Removed EyeDOM background service (${res.platform}): ${res.servicePath}\n`);
      return;
    }
    process.stderr.write("Usage: eyedom daemon <install|remove>\n");
    process.exit(1);
  } catch (err) {
    process.stderr.write(`Daemon error: ${err.message}\n`);
    process.exit(1);
  }
}

async function main() {
  const [, , command, ...rest] = process.argv;

  switch (command) {
    case "setup":
      cmdSetup(rest);
      break;
    case "daemon":
      cmdDaemon(rest);
      break;
    case "open":
      await cmdOpen(rest);
      break;
    case "start":
      await cmdStart();
      break;
    case "mcp":
      await cmdMcp();
      break;
    case "latest":
      cmdLatest(rest);
      break;
    case "list":
      cmdList();
      break;
    case "clear":
      cmdClear();
      break;
    case "status":
      await cmdStatus();
      break;
    case "-h":
    case "--help":
      printHelp();
      break;
    case undefined:
      if (!process.stdin.isTTY) {
        await cmdMcp();
      } else {
        printHelp();
      }
      break;
    default:
      process.stderr.write(`Unknown command: ${command}\n\n`);
      printHelp();
      process.exit(1);
  }
}

main();
