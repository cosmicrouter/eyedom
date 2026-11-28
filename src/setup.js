import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BIN_PATH = path.resolve(__dirname, "../bin/eyedom.js");

function writeAtomic(filePath, content) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmp = `${filePath}.${process.pid}.${crypto.randomBytes(3).toString("hex")}.tmp`;
  fs.writeFileSync(tmp, content, "utf8");
  fs.renameSync(tmp, filePath);
}

/**
 * When invoked via ephemeral `npx`, write `npx -y eyedom mcp` so configs
 * survive cache cleanup. Otherwise write the direct node + bin path.
 */
export function getMcpEntry(binPath = BIN_PATH) {
  if (binPath.includes("_npx") || binPath.includes("npm-cache")) {
    return {
      command: "npx",
      args: ["-y", "github:cosmicrouter/eyedom", "mcp"]
    };
  }
  return {
    command: process.execPath,
    args: [binPath, "mcp"]
  };
}

function readJsonObject(filePath) {
  if (!fs.existsSync(filePath)) return {};
  const raw = fs.readFileSync(filePath, "utf8").trim();
  if (!raw) return {};
  const parsed = JSON.parse(raw);
  return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
}

function upsertJsonKey(filePath, rootKey, value) {
  const data = readJsonObject(filePath);
  if (!data[rootKey] || typeof data[rootKey] !== "object") {
    data[rootKey] = {};
  }
  data[rootKey].eyedom = value;
  writeAtomic(filePath, `${JSON.stringify(data, null, 2)}\n`);
}

function upsertCodexToml(filePath, entry) {
  const existing = fs.existsSync(filePath) ? fs.readFileSync(filePath, "utf8") : "";
  const block = [
    "[mcp_servers.eyedom]",
    `command = ${JSON.stringify(entry.command)}`,
    `args = [${entry.args.map((a) => JSON.stringify(a)).join(", ")}]`
  ].join("\n");

  const sectionRegex = /\[mcp_servers\.eyedom\][\s\S]*?(?=\n\[|$)/;
  let next;
  if (sectionRegex.test(existing)) {
    next = existing.replace(sectionRegex, block);
  } else {
    const sep = existing.trim().length > 0 ? "\n\n" : "";
    next = `${existing.trimEnd()}${sep}${block}\n`;
  }
  writeAtomic(filePath, next);
}

function getAppConfigRoot(homeDir, platform) {
  if (platform === "darwin") return path.join(homeDir, "Library", "Application Support");
  if (platform === "win32") return process.env.APPDATA || path.join(homeDir, "AppData", "Roaming");
  return path.join(homeDir, ".config");
}

export function getAgentTargets(homeDir = os.homedir(), platform = process.platform) {
  const appConfig = getAppConfigRoot(homeDir, platform);

  return [
    {
      id: "claude-code",
      name: "Claude Code",
      format: "mcpServers",
      configPath: path.join(homeDir, ".claude.json"),
      detectPaths: [path.join(homeDir, ".claude"), path.join(homeDir, ".claude.json")]
    },
    {
      id: "claude-desktop",
      name: "Claude Desktop",
      format: "mcpServers",
      configPath: path.join(appConfig, "Claude", "claude_desktop_config.json"),
      detectPaths: [path.join(appConfig, "Claude")]
    },
    {
      id: "antigravity",
      name: "Antigravity",
      format: "mcpServers",
      configPath: path.join(homeDir, ".gemini", "antigravity", "mcp_config.json"),
      detectPaths: [path.join(homeDir, ".gemini", "antigravity")]
    },
    {
      id: "cursor",
      name: "Cursor",
      format: "mcpServers",
      configPath: path.join(homeDir, ".cursor", "mcp.json"),
      detectPaths: [path.join(homeDir, ".cursor")]
    },
    {
      id: "windsurf",
      name: "Windsurf",
      format: "mcpServers",
      configPath: path.join(homeDir, ".codeium", "windsurf", "mcp_config.json"),
      detectPaths: [path.join(homeDir, ".codeium", "windsurf")]
    },
    {
      id: "vscode",
      name: "VS Code",
      format: "vscode",
      configPath: path.join(appConfig, "Code", "User", "mcp.json"),
      detectPaths: [path.join(appConfig, "Code", "User")]
    },
    {
      id: "gemini-cli",
      name: "Gemini CLI",
      format: "mcpServers",
      configPath: path.join(homeDir, ".gemini", "settings.json"),
      detectPaths: [path.join(homeDir, ".gemini", "settings.json")]
    },
    {
      id: "codex-cli",
      name: "Codex CLI",
      format: "codex-toml",
      configPath: path.join(homeDir, ".codex", "config.toml"),
      detectPaths: [path.join(homeDir, ".codex")]
    },
    {
      id: "opencode",
      name: "OpenCode",
      format: "opencode",
      configPath: path.join(homeDir, ".config", "opencode", "opencode.json"),
      detectPaths: [path.join(homeDir, ".config", "opencode"), path.join(homeDir, ".opencode")]
    },
    {
      id: "zed",
      name: "Zed",
      format: "zed",
      configPath: path.join(homeDir, ".config", "zed", "settings.json"),
      detectPaths: [path.join(homeDir, ".config", "zed")]
    }
  ];
}

/**
 * Auto-detects installed AI CLIs/IDEs across Linux, macOS, and Windows
 * and configures EyeDOM MCP in one step.
 */
export function setupAgents({
  homeDir = os.homedir(),
  platform = process.platform,
  all = false
} = {}) {
  const entry = getMcpEntry();
  const targets = getAgentTargets(homeDir, platform);
  const results = [];

  for (const target of targets) {
    const detected = all || target.detectPaths.some((p) => fs.existsSync(p));
    if (!detected) {
      results.push({
        id: target.id,
        name: target.name,
        status: "skipped",
        configPath: target.configPath
      });
      continue;
    }

    try {
      if (target.format === "codex-toml") {
        upsertCodexToml(target.configPath, entry);
      } else if (target.format === "opencode") {
        upsertJsonKey(target.configPath, "mcp", {
          type: "local",
          command: [entry.command, ...entry.args],
          enabled: true
        });
      } else if (target.format === "vscode") {
        upsertJsonKey(target.configPath, "servers", {
          type: "stdio",
          command: entry.command,
          args: entry.args
        });
      } else if (target.format === "zed") {
        upsertJsonKey(target.configPath, "context_servers", {
          command: {
            path: entry.command,
            args: entry.args
          }
        });
      } else {
        upsertJsonKey(target.configPath, "mcpServers", entry);
      }

      results.push({
        id: target.id,
        name: target.name,
        status: "configured",
        configPath: target.configPath
      });
    } catch (err) {
      results.push({
        id: target.id,
        name: target.name,
        status: "error",
        configPath: target.configPath,
        error: err.message
      });
    }
  }

  return {
    entry,
    configured: results.filter((r) => r.status === "configured"),
    results
  };
}
