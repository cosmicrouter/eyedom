import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BIN_PATH = path.resolve(__dirname, "../bin/eyedom.js");

function getLinuxUnitPath(homeDir = os.homedir()) {
  return path.join(homeDir, ".config", "systemd", "user", "eyedom.service");
}

function getMacPlistPath(homeDir = os.homedir()) {
  return path.join(homeDir, "Library", "LaunchAgents", "com.eyedom.server.plist");
}

export function buildSystemdUnit({ nodePath = process.execPath, binPath = BIN_PATH } = {}) {
  return `[Unit]
Description=EyeDOM Local Inspector & MCP Receiver
After=network.target

[Service]
Type=simple
ExecStart=${nodePath} ${binPath} start
Restart=on-failure
RestartSec=3
Environment=EYEDOM_HOST=127.0.0.1
Environment=EYEDOM_PORT=4789

[Install]
WantedBy=default.target
`;
}

export function buildLaunchdPlist({ nodePath = process.execPath, binPath = BIN_PATH, homeDir = os.homedir() } = {}) {
  const logPath = path.join(homeDir, ".eyedom", "daemon.log");
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>com.eyedom.server</string>
  <key>ProgramArguments</key>
  <array>
    <string>${nodePath}</string>
    <string>${binPath}</string>
    <string>start</string>
  </array>
  <key>RunAtLoad</key>
  <true/>
  <key>KeepAlive</key>
  <true/>
  <key>StandardOutPath</key>
  <string>${logPath}</string>
  <key>StandardErrorPath</key>
  <string>${logPath}</string>
</dict>
</plist>
`;
}

export function installDaemon({ platform = process.platform, homeDir = os.homedir(), dryRun = false } = {}) {
  if (platform === "linux") {
    const unitPath = getLinuxUnitPath(homeDir);
    fs.mkdirSync(path.dirname(unitPath), { recursive: true });
    fs.writeFileSync(unitPath, buildSystemdUnit(), "utf8");
    if (!dryRun) {
      execFileSync("systemctl", ["--user", "daemon-reload"], { stdio: "ignore" });
      execFileSync("systemctl", ["--user", "enable", "--now", "eyedom.service"], { stdio: "ignore" });
    }
    return { platform: "linux", servicePath: unitPath, status: "installed" };
  }

  if (platform === "darwin") {
    const plistPath = getMacPlistPath(homeDir);
    fs.mkdirSync(path.dirname(plistPath), { recursive: true });
    fs.mkdirSync(path.join(homeDir, ".eyedom"), { recursive: true });
    fs.writeFileSync(plistPath, buildLaunchdPlist({ homeDir }), "utf8");
    if (!dryRun) {
      try {
        execFileSync("launchctl", ["unload", plistPath], { stdio: "ignore" });
      } catch {}
      execFileSync("launchctl", ["load", "-w", plistPath], { stdio: "ignore" });
    }
    return { platform: "darwin", servicePath: plistPath, status: "installed" };
  }

  throw new Error(`Background daemon install is currently supported on Linux (systemd) and macOS (launchd).`);
}

export function uninstallDaemon({ platform = process.platform, homeDir = os.homedir(), dryRun = false } = {}) {
  if (platform === "linux") {
    const unitPath = getLinuxUnitPath(homeDir);
    if (!dryRun) {
      try {
        execFileSync("systemctl", ["--user", "disable", "--now", "eyedom.service"], { stdio: "ignore" });
      } catch {}
    }
    if (fs.existsSync(unitPath)) fs.unlinkSync(unitPath);
    if (!dryRun) {
      try {
        execFileSync("systemctl", ["--user", "daemon-reload"], { stdio: "ignore" });
      } catch {}
    }
    return { platform: "linux", servicePath: unitPath, status: "uninstalled" };
  }

  if (platform === "darwin") {
    const plistPath = getMacPlistPath(homeDir);
    if (!dryRun) {
      try {
        execFileSync("launchctl", ["unload", "-w", plistPath], { stdio: "ignore" });
      } catch {}
    }
    if (fs.existsSync(plistPath)) fs.unlinkSync(plistPath);
    return { platform: "darwin", servicePath: plistPath, status: "uninstalled" };
  }

  throw new Error(`Background daemon uninstall is currently supported on Linux and macOS.`);
}
