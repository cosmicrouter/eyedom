/**
 * Converts a captured DOM/CSS payload into a clean, token-efficient Markdown report
 * optimized for LLM and AI coding agent consumption.
 */

function formatRect(rect) {
  if (!rect || typeof rect !== "object") return "N/A";
  const round = (v) => (typeof v === "number" ? Math.round(v * 100) / 100 : v ?? 0);
  return `x=${round(rect.x)}px, y=${round(rect.y)}px, width=${round(rect.width)}px, height=${round(rect.height)}px (top=${round(rect.top)}, right=${round(rect.right)}, bottom=${round(rect.bottom)}, left=${round(rect.left)})`;
}

function formatStylesBlock(styles) {
  if (!styles || typeof styles !== "object") return "_No computed styles captured._";
  const entries = Object.entries(styles).filter(
    ([, val]) => val !== undefined && val !== null && val !== ""
  );
  if (entries.length === 0) return "_No computed styles captured._";

  const lines = ["```css"];
  for (const [prop, val] of entries) {
    lines.push(`${prop}: ${val};`);
  }
  lines.push("```");
  return lines.join("\n");
}

function formatParents(parents) {
  if (!Array.isArray(parents) || parents.length === 0) {
    return "_No parent elements (root level)._";
  }

  return parents
    .map((parent, idx) => {
      const label = idx === 0 ? "Direct Parent (L1)" : `Grandparent (L${idx + 1})`;
      const idPart = parent.id ? `#${parent.id}` : "";
      const classPart =
        Array.isArray(parent.classes) && parent.classes.length > 0
          ? `.${parent.classes.join(".")}`
          : "";
      const header = `- **${label}:** \`${parent.tag || "unknown"}${idPart}${classPart}\``;
      const styles = parent.styles || {};
      const stylePairs = Object.entries(styles)
        .filter(([, v]) => v !== undefined && v !== null && v !== "")
        .map(([k, v]) => `${k}: ${v}`)
        .join("; ");
      return stylePairs ? `${header}\n  - Layout: \`${stylePairs}\`` : header;
    })
    .join("\n");
}

function formatFramework(framework) {
  if (!framework || (!framework.name && !framework.component)) {
    return "None detected (vanilla DOM or stripped production metadata)";
  }
  const parts = [];
  if (framework.name) parts.push(framework.name);
  if (framework.component) parts.push(`\`<${framework.component} />\``);
  if (Array.isArray(framework.tree) && framework.tree.length > 1) {
    parts.push(`(tree: ${framework.tree.map((c) => `\`${c}\``).join(" -> ")})`);
  }
  return parts.join(" ");
}

function formatConsoleErrors(errors) {
  if (!Array.isArray(errors) || errors.length === 0) {
    return "_No recent console or runtime errors captured._";
  }
  return errors
    .slice(-5)
    .map((err, i) => {
      const time = err.timestamp ? `[${err.timestamp}] ` : "";
      const type = err.type ? `(${err.type}) ` : "";
      const loc = err.source ? ` @ ${err.source}${err.line ? `:${err.line}` : ""}` : "";
      return `${i + 1}. ${time}${type}${err.message || "Unknown error"}${loc}`;
    })
    .join("\n");
}

function formatNetworkErrors(networkErrors) {
  if (!Array.isArray(networkErrors) || networkErrors.length === 0) {
    return "_No recent failed network requests (4xx/5xx)._";
  }
  return networkErrors
    .slice(-5)
    .map((req, i) => {
      const status = req.status ? `HTTP ${req.status}` : "NETWORK_ERR";
      const dur = typeof req.durationMs === "number" ? ` (${req.durationMs}ms)` : "";
      const detail = req.statusText ? ` — ${req.statusText}` : "";
      return `${i + 1}. \`${req.method || "GET"} ${req.url || ""}\` -> **${status}**${dur}${detail}`;
    })
    .join("\n");
}

function formatInteractivity(interactivity) {
  if (!interactivity || typeof interactivity !== "object") return "Clear";
  const issues = [];
  if (interactivity.pointerEvents === "none") issues.push("pointer-events: none");
  if (interactivity.isHidden) issues.push("hidden (opacity:0 / visibility:hidden / zero-size)");
  if (interactivity.occludedBy) {
    const z = interactivity.occludedBy.zIndex && interactivity.occludedBy.zIndex !== "auto"
      ? ` (z-index: ${interactivity.occludedBy.zIndex})`
      : "";
    issues.push(`occluded by \`${interactivity.occludedBy.selector}\`${z}`);
  }
  return issues.length > 0 ? issues.join("; ") : "Clear (interactive & unobstructed)";
}

export function formatCaptureToMarkdown(capture) {
  if (!capture || typeof capture !== "object") {
    return "# EyeDOM Bug Report\n\n_No capture data available._\n";
  }

  const el = capture.element || {};
  const geo = capture.geometry || {};
  const viewport = capture.viewport || {};
  const overflowFlags = [];
  if (geo.isOverflowingX) overflowFlags.push("HORIZONTAL OVERFLOW (X)");
  if (geo.isOverflowingY) overflowFlags.push("VERTICAL OVERFLOW (Y)");
  if (geo.exceedsViewportX) overflowFlags.push("EXCEEDS VIEWPORT X");
  if (geo.exceedsViewportY) overflowFlags.push("EXCEEDS VIEWPORT Y");

  const overflowSummary =
    overflowFlags.length > 0 ? overflowFlags.join(", ") : "None detected";

  const classesStr =
    Array.isArray(el.classes) && el.classes.length > 0
      ? el.classes.map((c) => `\`${c}\``).join(", ")
      : "_none_";

  const sections = [
    "# EyeDOM Element Bug Report",
    ""
  ];

  if (capture.note && String(capture.note).trim()) {
    sections.push(`> **User Note:** ${String(capture.note).trim()}`, "");
  }

  sections.push(
    `- **Capture ID:** \`${capture.id || "local"}\``,
    `- **Captured At:** ${capture.timestamp || new Date().toISOString()}`,
    `- **Page URL:** ${capture.url || "unknown"}`,
    `- **Viewport:** ${viewport.width ?? "?"}x${viewport.height ?? "?"}px (DPR: ${viewport.devicePixelRatio ?? 1})`,
    `- **Framework:** ${formatFramework(capture.framework)}`,
    "",
    "## 1. Element Identity",
    `- **Tag:** \`<${el.tag || "unknown"}>\``,
    `- **ID:** ${el.id ? `\`#${el.id}\`` : "_none_"}`,
    `- **Classes:** ${classesStr}`,
    `- **Unique Selector:** \`${el.selector || "unknown"}\``,
    "",
    "### outerHTML",
    "```html",
    el.outerHTML || "<!-- empty -->",
    "```",
    "",
    "## 2. Geometry, Overflow & Interactivity",
    `- **Bounding Rect:** ${formatRect(geo.rect)}`,
    `- **Scroll vs Client:** scroll=${geo.scrollWidth ?? "?"}x${geo.scrollHeight ?? "?"}px, client=${geo.clientWidth ?? "?"}x${geo.clientHeight ?? "?"}px`,
    `- **Overflow Status:** ${overflowSummary}`,
    `- **Interactivity / Occlusion:** ${formatInteractivity(capture.interactivity)}`,
    "",
    "## 3. Computed Layout Styles",
    formatStylesBlock(capture.computedStyles),
    "",
    "## 4. Parent Context",
    formatParents(capture.parents),
    "",
    "## 5. Recent Console & Runtime Errors (Last 5)",
    formatConsoleErrors(capture.consoleErrors),
    "",
    "## 6. Failed Network Requests (Last 5)",
    formatNetworkErrors(capture.networkErrors),
    ""
  );

  return sections.join("\n");
}

export function formatCaptureSummaryList(captures) {
  if (!Array.isArray(captures) || captures.length === 0) {
    return "No DOM captures recorded yet. Open http://127.0.0.1:4789 or press Alt+Shift+D on an EyeDOM-enabled page and click a broken element.";
  }

  const lines = [
    `# Recent EyeDOM Captures (${captures.length})`,
    "",
    "| # | ID | Time | Tag / Selector | Overflow | URL |",
    "|---|---|---|---|---|---|"
  ];

  captures.forEach((c, idx) => {
    const geo = c.geometry || {};
    const flags = [];
    if (geo.isOverflowingX) flags.push("X");
    if (geo.isOverflowingY) flags.push("Y");
    if (geo.exceedsViewportX) flags.push("VP-X");
    const overflow = flags.length > 0 ? flags.join(",") : "ok";
    const selector = (c.element?.selector || c.element?.tag || "unknown").replace(/\|/g, "\\|");
    const url = (c.url || "").replace(/\|/g, "\\|");
    lines.push(
      `| ${idx + 1} | \`${c.id}\` | ${c.timestamp} | \`${selector}\` | ${overflow} | ${url} |`
    );
  });

  lines.push("");
  lines.push("Use `get_dom_capture_by_id` with an ID above to inspect full details.");
  return lines.join("\n");
}
