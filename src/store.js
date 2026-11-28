import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import {
  DATA_DIR,
  HISTORY_JSON_PATH,
  LATEST_JSON_PATH,
  LATEST_MD_PATH,
  MAX_CAPTURES
} from "./config.js";
import { formatCaptureToMarkdown } from "./formatter.js";

function writeFileAtomic(filePath, content) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmpPath = `${filePath}.${process.pid}.${crypto.randomBytes(4).toString("hex")}.tmp`;
  fs.writeFileSync(tmpPath, content, "utf8");
  fs.renameSync(tmpPath, filePath);
}

function safeReadJson(filePath, fallback) {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    const raw = fs.readFileSync(filePath, "utf8");
    if (!raw.trim()) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

export class CaptureStore {
  constructor(options = {}) {
    this.dataDir = options.dataDir || DATA_DIR;
    this.latestMdPath =
      options.latestMdPath || path.join(this.dataDir, path.basename(LATEST_MD_PATH));
    this.latestJsonPath =
      options.latestJsonPath || path.join(this.dataDir, path.basename(LATEST_JSON_PATH));
    this.historyJsonPath =
      options.historyJsonPath || path.join(this.dataDir, path.basename(HISTORY_JSON_PATH));
    this.maxCaptures = options.maxCaptures || MAX_CAPTURES;
    this.memoryCache = this.loadHistoryFromDisk();
  }

  ensureDir() {
    fs.mkdirSync(this.dataDir, { recursive: true });
  }

  loadHistoryFromDisk() {
    const history = safeReadJson(this.historyJsonPath, null);
    if (Array.isArray(history)) {
      return history.slice(0, this.maxCaptures);
    }
    const latest = safeReadJson(this.latestJsonPath, null);
    if (latest && typeof latest === "object") {
      return [latest];
    }
    return [];
  }

  getAll() {
    this.memoryCache = this.loadHistoryFromDisk();
    return this.memoryCache;
  }

  getLatest() {
    const history = this.getAll();
    if (history.length > 0) return history[0];
    return safeReadJson(this.latestJsonPath, null);
  }

  getLatestMarkdown() {
    const latest = this.getLatest();
    if (!latest) return null;
    if (typeof latest.markdown === "string" && latest.markdown.trim()) {
      return latest.markdown;
    }
    return formatCaptureToMarkdown(latest);
  }

  getById(id) {
    if (!id) return null;
    const history = this.getAll();
    return history.find((item) => item.id === id) || null;
  }

  addCapture(rawPayload) {
    this.ensureDir();

    const now = new Date();
    const id =
      rawPayload?.id ||
      `cap_${now.getTime().toString(36)}_${crypto.randomBytes(2).toString("hex")}`;

    const capture = {
      ...rawPayload,
      id,
      timestamp: rawPayload?.timestamp || now.toISOString()
    };

    const markdown = formatCaptureToMarkdown(capture);
    const enrichedCapture = {
      ...capture,
      markdown
    };

    const current = this.loadHistoryFromDisk();
    const nextHistory = [enrichedCapture, ...current].slice(0, this.maxCaptures);
    this.memoryCache = nextHistory;

    writeFileAtomic(this.historyJsonPath, JSON.stringify(nextHistory, null, 2));
    writeFileAtomic(this.latestJsonPath, JSON.stringify(enrichedCapture, null, 2));
    writeFileAtomic(this.latestMdPath, markdown);

    return enrichedCapture;
  }

  clear() {
    this.memoryCache = [];
    this.ensureDir();
    writeFileAtomic(this.historyJsonPath, "[]\n");
    for (const filePath of [this.latestJsonPath, this.latestMdPath]) {
      try {
        if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
      } catch {
        // Ignore cleanup races
      }
    }
  }
}
