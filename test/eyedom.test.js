import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { installDaemon, uninstallDaemon } from "../src/daemon.js";
import { formatCaptureToMarkdown } from "../src/formatter.js";
import { startHttpReceiver } from "../src/http-server.js";
import { setupAgents } from "../src/setup.js";
import { CaptureStore } from "../src/store.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const cliBin = path.resolve(__dirname, "../bin/eyedom.js");

function makeSampleCapture(index = 1) {
  return {
    url: `https://app.example.com/dashboard?item=${index}`,
    viewport: { width: 1440, height: 900, devicePixelRatio: 2 },
    element: {
      tag: "div",
      id: `card-${index}`,
      classes: ["pricing-card", "overflow-bug"],
      selector: `#card-${index}`,
      outerHTML: `<div id="card-${index}" class="pricing-card overflow-bug">Hello ${index}</div>`
    },
    computedStyles: {
      display: "flex",
      position: "relative",
      width: "320px",
      height: "180px",
      "overflow-x": "visible",
      "justify-content": "space-between"
    },
    geometry: {
      rect: { x: 100, y: 200, width: 320, height: 180, top: 200, right: 420, bottom: 380, left: 100 },
      scrollWidth: 480,
      scrollHeight: 180,
      clientWidth: 320,
      clientHeight: 180,
      isOverflowingX: true,
      isOverflowingY: false,
      exceedsViewportX: false,
      exceedsViewportY: false
    },
    parents: [
      {
        tag: "section",
        id: "grid-wrap",
        classes: ["cards-grid"],
        selector: "#grid-wrap",
        styles: { display: "grid", position: "relative", overflow: "hidden", width: "960px", height: "400px" }
      }
    ],
    framework: { name: "React", component: "PricingCard", tree: ["PricingCard", "DashboardPage"] },
    consoleErrors: [
      { type: "console.error", message: "Warning: Each child in a list should have a unique key prop." }
    ]
  };
}

test("GET / serves EyeDOM dashboard and GET /eyedom.js serves syntactically valid inspector script", async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "eyedom-web-"));
  const store = new CaptureStore({ dataDir: tmpDir });
  const serverInfo = await startHttpReceiver({ store, host: "127.0.0.1", port: 0 });
  const baseUrl = `http://127.0.0.1:${serverInfo.port}`;

  try {
    const dashRes = await fetch(`${baseUrl}/`);
    assert.equal(dashRes.status, 200);
    assert.match(dashRes.headers.get("content-type") || "", /text\/html/);
    const dashHtml = await dashRes.text();
    assert.match(dashHtml, /EyeDOM/);
    assert.match(dashHtml, /<svg[^>]+viewBox="0 0 24 24"/);
    assert.match(dashHtml, /id="url-input"/);
    assert.match(dashHtml, /id="setup-btn"/);
    // Ensure inline dashboard <script> does not prematurely close on </script>
    const scriptMatches = [...dashHtml.matchAll(/<script>([\s\S]*?)<\/script>/g)];
    assert.equal(scriptMatches.length, 1);
    assert.doesNotThrow(() => new Function(scriptMatches[0][1]));

    const jsRes = await fetch(`${baseUrl}/eyedom.js`);
    assert.equal(jsRes.status, 200);
    assert.match(jsRes.headers.get("content-type") || "", /application\/javascript/);
    assert.equal(jsRes.headers.get("access-control-allow-origin"), "*");
    const jsBody = await jsRes.text();
    assert.match(jsBody, /__EYEDOM_API__/);
    assert.match(jsBody, /eyedom-shadow-host/);
    // Validate JS syntax of served client bundle
    assert.doesNotThrow(() => new Function(jsBody));

    const cssRes = await fetch(`${baseUrl}/eyedom.css`);
    assert.equal(cssRes.status, 200);
    assert.match(cssRes.headers.get("content-type") || "", /text\/css/);
    const cssBody = await cssRes.text();
    assert.match(cssBody, /\.workspace/);
  } finally {
    await new Promise((resolve) => serverInfo.server.close(resolve));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("HTTP API handles /health, /capture, /api/captures, 10-item cap, and EADDRINUSE gracefully", async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "eyedom-api-"));
  const store = new CaptureStore({ dataDir: tmpDir });

  const primary = await startHttpReceiver({ store, host: "127.0.0.1", port: 0 });
  assert.equal(primary.started, true);
  const port = primary.port;
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // 1. EADDRINUSE conflict protection
    const secondary = await startHttpReceiver({
      store,
      host: "127.0.0.1",
      port,
      silentOnConflict: true
    });
    assert.equal(secondary.started, false);
    assert.equal(secondary.reason, "EADDRINUSE");

    // 2. GET /health
    const healthRes = await fetch(`${baseUrl}/health`);
    assert.equal(healthRes.status, 200);
    assert.equal(healthRes.headers.get("access-control-allow-origin"), "*");
    const healthJson = await healthRes.json();
    assert.equal(healthJson.status, "ok");
    assert.equal(healthJson.service, "eyedom");

    // 3. POST /capture x12 -> rolling cap of 10
    let lastId = null;
    for (let i = 1; i <= 12; i++) {
      const res = await fetch(`${baseUrl}/capture`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(makeSampleCapture(i))
      });
      assert.equal(res.status, 200);
      const data = await res.json();
      assert.equal(data.ok, true);
      lastId = data.id;
    }

    // 4. GET /api/captures
    const listRes = await fetch(`${baseUrl}/api/captures`);
    assert.equal(listRes.status, 200);
    const listJson = await listRes.json();
    assert.equal(listJson.captures.length, 10);
    assert.equal(listJson.captures[0].id, lastId);

    assert.equal(fs.existsSync(path.join(tmpDir, "latest.md")), true);
    assert.equal(fs.existsSync(path.join(tmpDir, "latest.json")), true);
    const latestMd = fs.readFileSync(path.join(tmpDir, "latest.md"), "utf8");
    assert.match(latestMd, /# EyeDOM Element Bug Report/);
    assert.match(latestMd, /#card-12/);
    assert.match(latestMd, /HORIZONTAL OVERFLOW \(X\)/);

    // 5. DELETE /api/captures
    const delRes = await fetch(`${baseUrl}/api/captures`, { method: "DELETE" });
    assert.equal(delRes.status, 200);
    assert.equal(store.getAll().length, 0);
  } finally {
    await new Promise((resolve) => primary.server.close(resolve));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("MCP stdio server runs cleanly in file-backed mode on EADDRINUSE and serves all 4 tools", async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "eyedom-mcp-"));
  const store = new CaptureStore({ dataDir: tmpDir });

  const occupied = await startHttpReceiver({ store, host: "127.0.0.1", port: 0 });
  const port = occupied.port;
  const saved = store.addCapture(makeSampleCapture(42));

  const child = spawn(process.execPath, [cliBin, "mcp"], {
    env: {
      ...process.env,
      EYEDOM_DIR: tmpDir,
      EYEDOM_PORT: String(port)
    },
    stdio: ["pipe", "pipe", "pipe"]
  });

  let stderrBuf = "";
  child.stderr.on("data", (d) => {
    stderrBuf += d.toString("utf8");
  });

  const responses = new Map();
  let stdoutBuf = "";
  child.stdout.on("data", (chunk) => {
    stdoutBuf += chunk.toString("utf8");
    const lines = stdoutBuf.split("\n");
    stdoutBuf = lines.pop() || "";
    for (const line of lines) {
      if (!line.trim()) continue;
      const msg = JSON.parse(line);
      if (msg.id !== undefined && responses.has(msg.id)) {
        responses.get(msg.id)(msg);
        responses.delete(msg.id);
      }
    }
  });

  const sendRpc = (id, method, params = {}) =>
    new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`RPC timeout for ${method}`)), 5000);
      responses.set(id, (msg) => {
        clearTimeout(timer);
        resolve(msg);
      });
      child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id, method, params })}\n`);
    });

  try {
    const initRes = await sendRpc(1, "initialize", {
      protocolVersion: "2024-11-05",
      capabilities: {},
      clientInfo: { name: "test-client", version: "1.0.0" }
    });
    assert.equal(initRes.result?.serverInfo?.name, "eyedom");
    child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" })}\n`);

    const listToolsRes = await sendRpc(2, "tools/list", {});
    const toolNames = listToolsRes.result.tools.map((t) => t.name).sort();
    assert.deepEqual(toolNames, [
      "clear_dom_captures",
      "get_dom_capture_by_id",
      "get_latest_dom_bug",
      "list_dom_captures"
    ]);

    const latestRes = await sendRpc(3, "tools/call", { name: "get_latest_dom_bug", arguments: {} });
    assert.match(latestRes.result.content[0].text, /#card-42/);

    const listRes = await sendRpc(4, "tools/call", { name: "list_dom_captures", arguments: {} });
    assert.match(listRes.result.content[0].text, new RegExp(saved.id));

    const byIdRes = await sendRpc(5, "tools/call", {
      name: "get_dom_capture_by_id",
      arguments: { id: saved.id }
    });
    assert.match(byIdRes.result.content[0].text, /PricingCard/);

    const clearRes = await sendRpc(6, "tools/call", { name: "clear_dom_captures", arguments: {} });
    assert.match(clearRes.result.content[0].text, /Cleared/);

    assert.equal(store.getAll().length, 0);
    assert.match(stderrBuf, /file-backed mode/);
  } finally {
    child.kill("SIGTERM");
    await new Promise((resolve) => occupied.server.close(resolve));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("POST /api/proxy launches same-origin reverse proxy, strips CSP, injects EyeDOM, and captures", async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "eyedom-proxy-"));
  const store = new CaptureStore({ dataDir: tmpDir });

  // Upstream mock site with strict CSP header
  const upstream = http.createServer((_req, res) => {
    res.writeHead(200, {
      "Content-Type": "text/html; charset=utf-8",
      "Content-Security-Policy": "default-src 'none'; script-src 'self'"
    });
    res.end("<!doctype html><html><body><h1 id='hero'>Strict CSP App</h1></body></html>");
  });
  await new Promise((resolve) => upstream.listen(0, "127.0.0.1", resolve));
  const upstreamPort = upstream.address().port;

  const mainServer = await startHttpReceiver({ store, host: "127.0.0.1", port: 0 });
  const mainUrl = `http://127.0.0.1:${mainServer.port}`;

  try {
    const proxyRes = await fetch(`${mainUrl}/api/proxy`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url: `http://127.0.0.1:${upstreamPort}/` })
    });
    assert.equal(proxyRes.status, 200);
    const proxyData = await proxyRes.json();
    assert.equal(proxyData.ok, true);
    assert.ok(proxyData.entryUrl.startsWith("http://127.0.0.1:"));

    // Fetch proxied HTML: CSP must be stripped & EyeDOM script injected
    const pageRes = await fetch(proxyData.entryUrl);
    assert.equal(pageRes.status, 200);
    assert.equal(pageRes.headers.get("content-security-policy"), null);
    const html = await pageRes.text();
    assert.match(html, /Strict CSP App/);
    assert.match(html, /\/__eyedom\/eyedom\.js/);

    // Fetch same-origin inspector script
    const scriptRes = await fetch(`${proxyData.proxyOrigin}/__eyedom/eyedom.js`);
    assert.equal(scriptRes.status, 200);
    const scriptBody = await scriptRes.text();
    assert.doesNotThrow(() => new Function(scriptBody));

    // Post same-origin capture through proxy
    const capRes = await fetch(`${proxyData.proxyOrigin}/__eyedom/capture`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(makeSampleCapture(7))
    });
    assert.equal(capRes.status, 200);
    assert.equal(store.getAll().length, 1);
    assert.equal(store.getLatest().element.id, "card-7");
  } finally {
    if (typeof mainServer.server.closeAllConnections === "function") mainServer.server.closeAllConnections();
    if (typeof upstream.closeAllConnections === "function") upstream.closeAllConnections();
    await new Promise((resolve) => mainServer.server.close(resolve));
    await new Promise((resolve) => upstream.close(resolve));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("setupAgents auto-detects installed agent configs and writes JSON, TOML, VS Code, OpenCode, and Zed entries safely", () => {
  const fakeHome = fs.mkdtempSync(path.join(os.tmpdir(), "eyedom-setup-"));
  try {
    fs.mkdirSync(path.join(fakeHome, ".claude"), { recursive: true });
    fs.mkdirSync(path.join(fakeHome, ".cursor"), { recursive: true });
    fs.mkdirSync(path.join(fakeHome, ".codex"), { recursive: true });
    fs.mkdirSync(path.join(fakeHome, ".config", "opencode"), { recursive: true });
    fs.mkdirSync(path.join(fakeHome, ".config", "Code", "User"), { recursive: true });
    fs.mkdirSync(path.join(fakeHome, ".config", "zed"), { recursive: true });
    fs.writeFileSync(
      path.join(fakeHome, ".claude.json"),
      JSON.stringify({ existingKey: true, mcpServers: { other: { command: "echo" } } }, null, 2)
    );

    const { configured } = setupAgents({ homeDir: fakeHome, platform: "linux" });
    const ids = configured.map((c) => c.id).sort();
    assert.deepEqual(ids, ["claude-code", "codex-cli", "cursor", "opencode", "vscode", "zed"]);

    const claudeCfg = JSON.parse(fs.readFileSync(path.join(fakeHome, ".claude.json"), "utf8"));
    assert.equal(claudeCfg.existingKey, true);
    assert.equal(claudeCfg.mcpServers.other.command, "echo");
    assert.equal(claudeCfg.mcpServers.eyedom.args[1], "mcp");

    const codexToml = fs.readFileSync(path.join(fakeHome, ".codex", "config.toml"), "utf8");
    assert.match(codexToml, /\[mcp_servers\.eyedom\]/);

    const opencodeCfg = JSON.parse(
      fs.readFileSync(path.join(fakeHome, ".config", "opencode", "opencode.json"), "utf8")
    );
    assert.equal(opencodeCfg.mcp.eyedom.type, "local");
    assert.equal(opencodeCfg.mcp.eyedom.enabled, true);

    const vscodeCfg = JSON.parse(
      fs.readFileSync(path.join(fakeHome, ".config", "Code", "User", "mcp.json"), "utf8")
    );
    assert.equal(vscodeCfg.servers.eyedom.type, "stdio");

    const zedCfg = JSON.parse(
      fs.readFileSync(path.join(fakeHome, ".config", "zed", "settings.json"), "utf8")
    );
    assert.ok(Array.isArray(zedCfg.context_servers.eyedom.command.args));
  } finally {
    fs.rmSync(fakeHome, { recursive: true, force: true });
  }
});

test("EyeDOM reverse proxy tunnels WebSocket upgrades for Vite/Next.js HMR", async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "eyedom-ws-"));
  const store = new CaptureStore({ dataDir: tmpDir });

  // Mock HMR upstream supporting HTTP Upgrade -> WebSocket echo
  const upstream = http.createServer((_req, res) => {
    res.writeHead(200, { "Content-Type": "text/plain" });
    res.end("ok");
  });

  const upgradedSockets = new Set();
  upstream.on("upgrade", (req, socket) => {
    upgradedSockets.add(socket);
    socket.on("close", () => upgradedSockets.delete(socket));
    const key = req.headers["sec-websocket-key"] || "";
    socket.write(
      "HTTP/1.1 101 Switching Protocols\r\n" +
        "Upgrade: websocket\r\n" +
        "Connection: Upgrade\r\n" +
        `X-Echo-Key: ${key}\r\n` +
        `X-Echo-Url: ${req.url}\r\n\r\n`
    );
    socket.on("data", (chunk) => socket.write(chunk));
  });

  await new Promise((resolve) => upstream.listen(0, "127.0.0.1", resolve));
  const upstreamPort = upstream.address().port;

  const mainServer = await startHttpReceiver({ store, host: "127.0.0.1", port: 0 });
  const mainUrl = `http://127.0.0.1:${mainServer.port}`;

  try {
    const proxyRes = await fetch(`${mainUrl}/api/proxy`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url: `http://127.0.0.1:${upstreamPort}/` })
    });
    const { proxyOrigin } = await proxyRes.json();
    const proxyUrl = new URL(proxyOrigin);

    const responseText = await new Promise((resolve, reject) => {
      const sock = net.connect(Number(proxyUrl.port), proxyUrl.hostname, () => {
        sock.write(
          "GET /_next/webpack-hmr HTTP/1.1\r\n" +
            `Host: ${proxyUrl.host}\r\n` +
            "Upgrade: websocket\r\n" +
            "Connection: Upgrade\r\n" +
            "Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\n" +
            "Sec-WebSocket-Version: 13\r\n\r\n"
        );
      });

      let received = "";
      const timer = setTimeout(() => {
        sock.destroy();
        reject(new Error("WebSocket upgrade timeout"));
      }, 4000);

      sock.on("data", (chunk) => {
        received += chunk.toString("utf8");
        if (received.includes("\r\n\r\n") && !received.includes("HMR_PING")) {
          sock.write("HMR_PING");
        }
        if (received.includes("HMR_PING")) {
          clearTimeout(timer);
          sock.destroy();
          resolve(received);
        }
      });
      sock.on("error", (err) => {
        clearTimeout(timer);
        reject(err);
      });
    });

    assert.match(responseText, /101 Switching Protocols/);
    assert.match(responseText, /X-Echo-Key: dGhlIHNhbXBsZSBub25jZQ==/);
    assert.match(responseText, /X-Echo-Url: \/_next\/webpack-hmr/);
    assert.match(responseText, /HMR_PING/);
  } finally {
    for (const s of upgradedSockets) s.destroy();
    if (typeof mainServer.server.closeAllConnections === "function") mainServer.server.closeAllConnections();
    if (typeof upstream.closeAllConnections === "function") upstream.closeAllConnections();
    await new Promise((resolve) => mainServer.server.close(resolve));
    await new Promise((resolve) => upstream.close(resolve));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("v1.1 formatter includes User Note, Occlusion diagnostics, and Failed Network Requests", () => {
  const sample = {
    ...makeSampleCapture(5),
    note: "Button cannot be clicked on mobile",
    interactivity: {
      pointerEvents: "auto",
      isHidden: false,
      occludedBy: { selector: "div.modal-backdrop", zIndex: "50" }
    },
    networkErrors: [
      { method: "POST", url: "https://api.example.com/checkout", status: 500, statusText: "Internal Server Error", durationMs: 245 }
    ]
  };
  const md = formatCaptureToMarkdown(sample);
  assert.match(md, /> \*\*User Note:\*\* Button cannot be clicked on mobile/);
  assert.match(md, /occluded by `div\.modal-backdrop` \(z-index: 50\)/);
  assert.match(md, /POST https:\/\/api\.example\.com\/checkout` -> \*\*HTTP 500\*\* \(245ms\)/);
});

test("daemon install/uninstall writes and removes systemd unit and launchd plist in dryRun", () => {
  const fakeHome = fs.mkdtempSync(path.join(os.tmpdir(), "eyedom-daemon-"));
  try {
    const linuxRes = installDaemon({ platform: "linux", homeDir: fakeHome, dryRun: true });
    assert.equal(fs.existsSync(linuxRes.servicePath), true);
    const unit = fs.readFileSync(linuxRes.servicePath, "utf8");
    assert.match(unit, /ExecStart=.*bin\/eyedom\.js start/);
    uninstallDaemon({ platform: "linux", homeDir: fakeHome, dryRun: true });
    assert.equal(fs.existsSync(linuxRes.servicePath), false);

    const macRes = installDaemon({ platform: "darwin", homeDir: fakeHome, dryRun: true });
    assert.equal(fs.existsSync(macRes.servicePath), true);
    uninstallDaemon({ platform: "darwin", homeDir: fakeHome, dryRun: true });
    assert.equal(fs.existsSync(macRes.servicePath), false);
  } finally {
    fs.rmSync(fakeHome, { recursive: true, force: true });
  }
});
