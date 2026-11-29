import os from "node:os";
import path from "node:path";

export const BRIDGE_HOST = process.env.EYEDOM_HOST || "127.0.0.1";
export const BRIDGE_PORT = Number.parseInt(process.env.EYEDOM_PORT || "4789", 10);
export const MAX_CAPTURES = 10;
export const MAX_BODY_BYTES = 1024 * 1024; // 1 MB safety limit

export const DATA_DIR =
  process.env.EYEDOM_DIR || path.join(os.homedir(), ".eyedom");
export const LATEST_MD_PATH = path.join(DATA_DIR, "latest.md");
export const LATEST_JSON_PATH = path.join(DATA_DIR, "latest.json");
export const HISTORY_JSON_PATH = path.join(DATA_DIR, "history.json");

export const SERVICE_NAME = "eyedom";
export const SERVICE_VERSION = "1.1.0";
