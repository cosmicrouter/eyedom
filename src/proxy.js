import http from "node:http";
import net from "node:net";
import tls from "node:tls";
import { BRIDGE_HOST, MAX_BODY_BYTES } from "./config.js";
import { buildInspectorScript } from "./inspector.js";

const STRIPPED_RESPONSE_HEADERS = new Set([
  "content-security-policy",
  "content-security-policy-report-only",
  "x-frame-options",
  "content-encoding",
  "content-length",
  "transfer-encoding",
  "connection",
  "keep-alive",
  "strict-transport-security",
  "cross-origin-opener-policy",
  "cross-origin-embedder-policy",
  "cross-origin-resource-policy"
]);

const STRIPPED_REQUEST_HEADERS = new Set([
  "host",
  "connection",
  "content-length",
  "accept-encoding",
  "origin",
  "referer"
]);

function isLocalHostInput(hostPart) {
  const lower = hostPart.toLowerCase();
  return (
    lower === "localhost" ||
    lower.startsWith("localhost:") ||
    lower.startsWith("127.") ||
    lower.startsWith("0.0.0.0") ||
    lower.startsWith("[::1]") ||
    lower.startsWith("192.168.") ||
    lower.startsWith("10.")
  );
}

export function normalizeTargetUrl(rawInput) {
  const trimmed = String(rawInput || "").trim();
  if (!trimmed) {
    throw new Error("URL is required (e.g., localhost:3000 or github.com)");
  }
  const hasProtocol = /^https?:\/\//i.test(trimmed);
  const withProtocol = hasProtocol
    ? trimmed
    : `${isLocalHostInput(trimmed) ? "http" : "https"}://${trimmed}`;
  const parsed = new URL(withProtocol);
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("Only http:// and https:// URLs are supported.");
  }
  return parsed;
}

function injectInspectorIntoHtml(html, targetOrigin) {
  const snippet = `<script>window.__EYEDOM_TARGET_ORIGIN__=${JSON.stringify(targetOrigin)};</script><script src="/__eyedom/eyedom.js"></script>`;
  if (/<\/body>/i.test(html)) {
    return html.replace(/<\/body>/i, `${snippet}</body>`);
  }
  if (/<\/head>/i.test(html)) {
    return html.replace(/<\/head>/i, `${snippet}</head>`);
  }
  return `${html}${snippet}`;
}

function readRawBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on("data", (chunk) => {
      total += chunk.length;
      if (total > MAX_BODY_BYTES * 5) {
        reject(new Error("Request body too large"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

function rewriteSetCookie(cookie) {
  return cookie
    .replace(/;\s*Domain=[^;]+/gi, "")
    .replace(/;\s*Secure/gi, "")
    .replace(/;\s*SameSite=None/gi, "; SameSite=Lax");
}

/**
 * Starts a local same-origin reverse proxy for targetUrl.
 * Strips CSP headers, injects EyeDOM inspector into HTML responses,
 * and serves /__eyedom/eyedom.js + /__eyedom/capture on the exact same origin
 * so Mixed Content, CORS, and CSP never block inspection.
 */
export function startProxyServer({
  targetUrl,
  store,
  host = BRIDGE_HOST,
  port = 0,
  onCapture
} = {}) {
  const parsedTarget = normalizeTargetUrl(targetUrl);
  let activeTargetOrigin = parsedTarget.origin;

  return new Promise((resolve, reject) => {
    const server = http.createServer(async (req, res) => {
      const method = (req.method || "GET").toUpperCase();
      const rawUrl = req.url || "/";
      const parsedReqUrl = new URL(rawUrl, "http://127.0.0.1");
      const addr = server.address();
      const activePort = typeof addr === "object" && addr ? addr.port : port;
      const proxyOrigin = `http://${host}:${activePort}`;

      // 1. Same-origin EyeDOM inspector bundle
      if (method === "GET" && parsedReqUrl.pathname === "/__eyedom/eyedom.js") {
        const script = buildInspectorScript({
          captureUrl: "/__eyedom/capture",
          showLauncher: true
        });
        res.writeHead(200, {
          "Content-Type": "application/javascript; charset=utf-8",
          "Content-Length": Buffer.byteLength(script),
          "Cache-Control": "no-store"
        });
        res.end(script);
        return;
      }

      // 2. Same-origin capture endpoint (writes directly to shared CaptureStore)
      if (method === "POST" && parsedReqUrl.pathname === "/__eyedom/capture") {
        try {
          const bodyBuf = await readRawBody(req);
          const payload = JSON.parse(bodyBuf.toString("utf8"));
          if (!payload || typeof payload !== "object" || !payload.element) {
            const errBody = JSON.stringify({ ok: false, error: "Invalid capture payload" });
            res.writeHead(400, { "Content-Type": "application/json; charset=utf-8" });
            res.end(errBody);
            return;
          }
          const saved = store.addCapture(payload);
          if (typeof onCapture === "function") onCapture(saved);

          const okBody = JSON.stringify({
            ok: true,
            id: saved.id,
            timestamp: saved.timestamp
          });
          res.writeHead(200, {
            "Content-Type": "application/json; charset=utf-8",
            "Content-Length": Buffer.byteLength(okBody)
          });
          res.end(okBody);
        } catch (err) {
          const errBody = JSON.stringify({ ok: false, error: err.message || "Capture failed" });
          res.writeHead(500, { "Content-Type": "application/json; charset=utf-8" });
          res.end(errBody);
        }
        return;
      }

      // 3. Proxy everything else to the target origin
      const upstreamUrl = new URL(rawUrl, activeTargetOrigin);
      const forwardHeaders = new Headers();
      for (const [key, val] of Object.entries(req.headers)) {
        if (!val || STRIPPED_REQUEST_HEADERS.has(key.toLowerCase())) continue;
        forwardHeaders.set(key, Array.isArray(val) ? val.join(", ") : val);
      }
      forwardHeaders.set("accept-encoding", "identity");

      try {
        const hasBody = method !== "GET" && method !== "HEAD";
        const reqBody = hasBody ? await readRawBody(req) : undefined;

        const upstreamRes = await fetch(upstreamUrl, {
          method,
          headers: forwardHeaders,
          body: reqBody,
          redirect: hasBody ? "manual" : "follow"
        });

        // If GET/HEAD followed a cross-origin redirect (e.g. http->https or apex->www),
        // keep proxying against the resolved origin so assets & navigation stay inside EyeDOM.
        if (!hasBody && upstreamRes.url) {
          try {
            const finalOrigin = new URL(upstreamRes.url).origin;
            if (finalOrigin) activeTargetOrigin = finalOrigin;
          } catch {}
        }

        const outHeaders = {};
        upstreamRes.headers.forEach((value, key) => {
          const lower = key.toLowerCase();
          if (STRIPPED_RESPONSE_HEADERS.has(lower)) return;
          if (lower === "location") {
            try {
              const locUrl = new URL(value, activeTargetOrigin);
              outHeaders[key] =
                locUrl.origin === activeTargetOrigin
                  ? `${proxyOrigin}${locUrl.pathname}${locUrl.search}${locUrl.hash}`
                  : value;
            } catch {
              outHeaders[key] = value;
            }
            return;
          }
          if (lower !== "set-cookie") {
            outHeaders[key] = value;
          }
        });

        if (typeof upstreamRes.headers.getSetCookie === "function") {
          const cookies = upstreamRes.headers.getSetCookie();
          if (cookies.length > 0) {
            outHeaders["set-cookie"] = cookies.map(rewriteSetCookie);
          }
        }

        const contentType = upstreamRes.headers.get("content-type") || "";
        if (contentType.toLowerCase().includes("text/html")) {
          const html = await upstreamRes.text();
          const injected = injectInspectorIntoHtml(html, activeTargetOrigin);
          const buf = Buffer.from(injected, "utf8");
          outHeaders["content-length"] = String(buf.length);
          outHeaders["cache-control"] = "no-store";
          res.writeHead(upstreamRes.status, outHeaders);
          res.end(buf);
          return;
        }

        const arrayBuf = await upstreamRes.arrayBuffer();
        const buf = Buffer.from(arrayBuf);
        outHeaders["content-length"] = String(buf.length);
        res.writeHead(upstreamRes.status, outHeaders);
        res.end(buf);
      } catch (err) {
        const errHtml = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>EyeDOM Proxy Error</title><style>body{background:#0A0A0B;color:#FAFAFA;font-family:Inter,-apple-system,sans-serif;padding:40px;line-height:1.6}code{font-family:ui-monospace,monospace;background:#141416;border:1px solid #27272A;padding:2px 6px;border-radius:4px;color:#F59E0B}</style></head><body><h2>EyeDOM could not reach target</h2><p>Upstream: <code>${upstreamUrl.href}</code></p><p>Error: <code>${String(err.message || err)}</code></p></body></html>`;
        res.writeHead(502, {
          "Content-Type": "text/html; charset=utf-8",
          "Content-Length": Buffer.byteLength(errHtml)
        });
        res.end(errHtml);
      }
    });

    server.on("upgrade", (req, clientSocket, head) => {
      try {
        const target = new URL(activeTargetOrigin);
        const isTls = target.protocol === "https:";
        const upstreamPort = target.port ? Number(target.port) : isTls ? 443 : 80;
        const upstreamHost = target.hostname;

        const upstreamSocket = isTls
          ? tls.connect({
              host: upstreamHost,
              port: upstreamPort,
              servername: upstreamHost
            })
          : net.connect({
              host: upstreamHost,
              port: upstreamPort
            });

        const cleanup = () => {
          if (!clientSocket.destroyed) clientSocket.destroy();
          if (!upstreamSocket.destroyed) upstreamSocket.destroy();
        };

        clientSocket.on("error", cleanup);
        upstreamSocket.on("error", cleanup);
        clientSocket.on("close", cleanup);
        upstreamSocket.on("close", cleanup);

        const onConnect = () => {
          const reqLine = `${req.method || "GET"} ${req.url || "/"} HTTP/${req.httpVersion || "1.1"}\r\n`;
          const headerLines = [];
          const rawHeaders = req.rawHeaders || [];
          let hasOrigin = false;

          for (let i = 0; i < rawHeaders.length; i += 2) {
            const name = rawHeaders[i];
            const val = rawHeaders[i + 1];
            const lower = name.toLowerCase();
            if (lower === "host") {
              headerLines.push(`Host: ${target.host}`);
            } else if (lower === "origin") {
              hasOrigin = true;
              headerLines.push(`Origin: ${target.origin}`);
            } else {
              headerLines.push(`${name}: ${val}`);
            }
          }
          if (!hasOrigin) {
            headerLines.push(`Origin: ${target.origin}`);
          }

          upstreamSocket.write(`${reqLine}${headerLines.join("\r\n")}\r\n\r\n`);
          if (head && head.length > 0) {
            upstreamSocket.write(head);
          }

          upstreamSocket.pipe(clientSocket);
          clientSocket.pipe(upstreamSocket);
        };

        if (isTls) {
          upstreamSocket.once("secureConnect", onConnect);
        } else {
          upstreamSocket.once("connect", onConnect);
        }
      } catch {
        if (!clientSocket.destroyed) clientSocket.destroy();
      }
    });

    server.once("error", reject);
    server.listen(port, host, () => {
      server.removeListener("error", reject);
      const addr = server.address();
      const activePort = typeof addr === "object" && addr ? addr.port : port;
      const proxyOrigin = `http://${host}:${activePort}`;
      const entryUrl = `${proxyOrigin}${parsedTarget.pathname}${parsedTarget.search}${parsedTarget.hash}`;
      resolve({
        server,
        host,
        port: activePort,
        proxyOrigin,
        entryUrl,
        targetUrl: parsedTarget.href,
        targetOrigin: activeTargetOrigin
      });
    });
  });
}
