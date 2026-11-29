import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  BRIDGE_HOST,
  BRIDGE_PORT,
  MAX_BODY_BYTES,
  SERVICE_NAME,
  SERVICE_VERSION
} from "./config.js";
import { buildDashboardHtml } from "./dashboard.js";
import { buildInspectorScript } from "./inspector.js";
import { normalizeTargetUrl, startProxyServer } from "./proxy.js";
import { setupAgents } from "./setup.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const STYLES_CSS_PATH = path.join(__dirname, "styles.css");

function setCorsHeaders(res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, X-Requested-With");
  res.setHeader("Access-Control-Allow-Private-Network", "true");
}

function sendJson(res, statusCode, payload) {
  setCorsHeaders(res);
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(body)
  });
  res.end(body);
}

function sendText(res, statusCode, contentType, body) {
  setCorsHeaders(res);
  res.writeHead(statusCode, {
    "Content-Type": contentType,
    "Content-Length": Buffer.byteLength(body),
    "Cache-Control": "no-store"
  });
  res.end(body);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let totalBytes = 0;

    req.on("data", (chunk) => {
      totalBytes += chunk.length;
      if (totalBytes > MAX_BODY_BYTES) {
        reject(Object.assign(new Error("Payload too large"), { statusCode: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });

    req.on("end", () => {
      const raw = Buffer.concat(chunks).toString("utf8");
      if (!raw.trim()) {
        reject(Object.assign(new Error("Empty request body"), { statusCode: 400 }));
        return;
      }
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(Object.assign(new Error("Invalid JSON payload"), { statusCode: 400 }));
      }
    });

    req.on("error", (err) => reject(err));
  });
}

export function createHttpServer({
  store,
  host = BRIDGE_HOST,
  port = BRIDGE_PORT,
  onCapture
} = {}) {
  const activeProxies = new Map(); // targetOrigin -> proxyInfo

  const server = http.createServer(async (req, res) => {
    const method = (req.method || "GET").toUpperCase();
    const urlPath = new URL(req.url || "/", "http://127.0.0.1").pathname;
    const addr = server.address();
    const activePort = typeof addr === "object" && addr ? addr.port : port;
    const requestOrigin = req.headers.host
      ? `http://${req.headers.host}`
      : `http://${host}:${activePort}`;

    if (method === "OPTIONS") {
      setCorsHeaders(res);
      res.writeHead(204);
      res.end();
      return;
    }

    if (method === "GET" && urlPath === "/") {
      const html = buildDashboardHtml({ host, port: activePort });
      sendText(res, 200, "text/html; charset=utf-8", html);
      return;
    }

    if (method === "GET" && urlPath === "/eyedom.css") {
      const css = fs.readFileSync(STYLES_CSS_PATH, "utf8");
      sendText(res, 200, "text/css; charset=utf-8", css);
      return;
    }

    if (method === "GET" && urlPath === "/eyedom.js") {
      const script = buildInspectorScript(requestOrigin);
      sendText(res, 200, "application/javascript; charset=utf-8", script);
      return;
    }

    if (method === "GET" && urlPath === "/health") {
      const captures = store.getAll();
      sendJson(res, 200, {
        status: "ok",
        service: SERVICE_NAME,
        version: SERVICE_VERSION,
        pid: process.pid,
        capturesCount: captures.length,
        latestCaptureId: captures[0]?.id || null
      });
      return;
    }

    if (method === "POST" && urlPath === "/capture") {
      try {
        const payload = await readJsonBody(req);
        if (!payload || typeof payload !== "object" || !payload.element) {
          sendJson(res, 400, {
            ok: false,
            error: "Missing required 'element' field in capture payload."
          });
          return;
        }

        const saved = store.addCapture(payload);
        if (typeof onCapture === "function") {
          onCapture(saved);
        }

        sendJson(res, 200, {
          ok: true,
          id: saved.id,
          timestamp: saved.timestamp,
          latestMdPath: store.latestMdPath,
          latestJsonPath: store.latestJsonPath
        });
      } catch (err) {
        const status = err.statusCode || 500;
        sendJson(res, status, {
          ok: false,
          error: err.message || "Failed to process capture"
        });
      }
      return;
    }

    if (method === "GET" && (urlPath === "/api/captures" || urlPath === "/captures")) {
      sendJson(res, 200, {
        ok: true,
        captures: store.getAll()
      });
      return;
    }

    if (method === "DELETE" && (urlPath === "/api/captures" || urlPath === "/captures")) {
      store.clear();
      sendJson(res, 200, { ok: true, cleared: true });
      return;
    }

    if (method === "POST" && urlPath === "/api/proxy") {
      try {
        const body = await readJsonBody(req);
        const parsed = normalizeTargetUrl(body?.url);
        let proxyInfo = activeProxies.get(parsed.origin);

        if (!proxyInfo) {
          proxyInfo = await startProxyServer({
            targetUrl: parsed.href,
            store,
            host,
            port: 0,
            onCapture
          });
          activeProxies.set(parsed.origin, proxyInfo);
        }

        const entryUrl = `${proxyInfo.proxyOrigin}${parsed.pathname}${parsed.search}${parsed.hash}`;
        sendJson(res, 200, {
          ok: true,
          targetUrl: parsed.href,
          proxyOrigin: proxyInfo.proxyOrigin,
          entryUrl
        });
      } catch (err) {
        sendJson(res, 400, {
          ok: false,
          error: err.message || "Invalid target URL"
        });
      }
      return;
    }

    if (method === "POST" && urlPath === "/api/setup") {
      try {
        const result = setupAgents();
        sendJson(res, 200, { ok: true, ...result });
      } catch (err) {
        sendJson(res, 500, { ok: false, error: err.message || "Setup failed" });
      }
      return;
    }

    sendJson(res, 404, { ok: false, error: `Not found: ${method} ${urlPath}` });
  });

  server.on("close", () => {
    for (const proxyInfo of activeProxies.values()) {
      try {
        if (typeof proxyInfo.server.closeAllConnections === "function") {
          proxyInfo.server.closeAllConnections();
        }
        proxyInfo.server.close();
      } catch {
        // Ignore close errors
      }
    }
    activeProxies.clear();
  });

  return server;
}

/**
 * Starts the local EyeDOM HTTP server on 127.0.0.1:4789.
 * When silentOnConflict is true and port 4789 is already occupied (EADDRINUSE),
 * resolves gracefully with { server: null, started: false, reason: "EADDRINUSE" }.
 */
export function startHttpReceiver({
  store,
  host = BRIDGE_HOST,
  port = BRIDGE_PORT,
  silentOnConflict = false,
  onCapture
} = {}) {
  return new Promise((resolve, reject) => {
    const server = createHttpServer({ store, host, port, onCapture });

    const handleError = (err) => {
      if (err && err.code === "EADDRINUSE" && silentOnConflict) {
        server.removeAllListeners();
        resolve({
          server: null,
          started: false,
          reason: "EADDRINUSE",
          host,
          port
        });
        return;
      }
      reject(err);
    };

    server.once("error", handleError);
    server.listen(port, host, () => {
      server.removeListener("error", handleError);
      const addr = server.address();
      resolve({
        server,
        started: true,
        host,
        port: typeof addr === "object" && addr ? addr.port : port
      });
    });
  });
}
