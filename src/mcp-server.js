import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { BRIDGE_HOST, BRIDGE_PORT, SERVICE_NAME, SERVICE_VERSION } from "./config.js";
import { formatCaptureSummaryList, formatCaptureToMarkdown } from "./formatter.js";
import { startHttpReceiver } from "./http-server.js";
import { CaptureStore } from "./store.js";

export function createMcpServer(store) {
  const server = new McpServer({
    name: SERVICE_NAME,
    version: SERVICE_VERSION
  });

  server.tool(
    "get_latest_dom_bug",
    "Returns the most recently captured broken DOM element from EyeDOM (HTML, computed CSS, bounding box, overflow flags, parent layout context, React/Vue component name, and last 5 console errors) in clean Markdown.",
    {},
    async () => {
      const latest = store.getLatest();
      if (!latest) {
        return {
          content: [
            {
              type: "text",
              text: "No DOM bug has been captured yet. Open a URL at http://127.0.0.1:4789 or run 'eyedom open <url>', click Inspect (or Alt+Shift+D), and select the broken element."
            }
          ]
        };
      }

      const markdown = latest.markdown || formatCaptureToMarkdown(latest);
      return {
        content: [{ type: "text", text: markdown }]
      };
    }
  );

  server.tool(
    "list_dom_captures",
    "Lists a concise summary (ID, timestamp, URL, selector, overflow flags) of the last 10 captured DOM elements.",
    {},
    async () => {
      const captures = store.getAll();
      return {
        content: [{ type: "text", text: formatCaptureSummaryList(captures) }]
      };
    }
  );

  server.tool(
    "get_dom_capture_by_id",
    "Returns the full Markdown DOM/CSS/layout bug report for a specific capture ID from list_dom_captures.",
    {
      id: z.string().min(1).describe("The capture ID (e.g., cap_...) returned by list_dom_captures")
    },
    async ({ id }) => {
      const capture = store.getById(id);
      if (!capture) {
        return {
          isError: true,
          content: [
            {
              type: "text",
              text: `Capture '${id}' not found. Call list_dom_captures to see available IDs.`
            }
          ]
        };
      }

      const markdown = capture.markdown || formatCaptureToMarkdown(capture);
      return {
        content: [{ type: "text", text: markdown }]
      };
    }
  );

  server.tool(
    "clear_dom_captures",
    "Clears all stored EyeDOM capture history from memory and ~/.eyedom/.",
    {},
    async () => {
      store.clear();
      return {
        content: [
          {
            type: "text",
            text: "Cleared all EyeDOM capture history."
          }
        ]
      };
    }
  );

  return server;
}

export async function runMcpServer({
  store = new CaptureStore(),
  host = BRIDGE_HOST,
  port = BRIDGE_PORT
} = {}) {
  const httpResult = await startHttpReceiver({
    store,
    host,
    port,
    silentOnConflict: true
  });

  if (httpResult.started) {
    process.stderr.write(
      `[eyedom] MCP server ready (stdio) + dashboard & HTTP receiver at http://${httpResult.host}:${httpResult.port}\n`
    );
  } else {
    process.stderr.write(
      `[eyedom] MCP server ready (stdio) in file-backed mode (port ${port} already active; reading from ${store.dataDir})\n`
    );
  }

  const mcpServer = createMcpServer(store);
  const transport = new StdioServerTransport();
  await mcpServer.connect(transport);

  const cleanup = () => {
    if (httpResult.server) {
      httpResult.server.close();
    }
    process.exit(0);
  };

  process.on("SIGINT", cleanup);
  process.on("SIGTERM", cleanup);

  return { mcpServer, httpResult };
}
