// SPDX-License-Identifier: MIT
// Copyright (c) 2026 agy-powerline contributors

"use strict";

// Interactive TUI & static CLI usage dashboard (`agy-powerline usage` / `agy-usage`).
// Inspired by GravityBox's usage panel: 2x2 KPI cards, vertical bar chart, and
// per-model breakdown, rendered in pure ANSI + Unicode with zero dependencies.

const { readConfigFile, setConfigDir } = require("../lib/config");
const { resolveInstallDir } = require("../lib/paths");
const { visibleWidth, clipText } = require("../lib/text-width");
const { formatTokens } = require("../lib/formatters");
const { fg, bg, setActiveDepth, getActiveDepth, resolveColorDepth } = require("../lib/colors");
const {
  PERIODS,
  METRICS,
  SOURCES,
  collectAllEvents,
  buildUsageReport,
} = require("../lib/usage-report");

const RESET = "\x1b[0m";
const BOLD = "\x1b[1m";
const BLOCKS = [" ", "▁", "▂", "▃", "▄", "▅", "▆", "▇", "█"];

const PERIOD_LABELS = {
  today: "今日",
  "7d": "近 7 天",
  "30d": "近 30 天",
  all: "全部",
};

const METRIC_LABELS = {
  token: "Token",
  req: "请求",
  cost: "费用",
};

const SOURCE_LABELS = {
  all: "CLI + App",
  cli: "仅 CLI",
  app: "仅 App",
};

function selectPalette(useColor, isLight) {
  if (!useColor) {
    return {
      border: "",
      title: "",
      text: "",
      muted: "",
      accent: "",
      accentBg: "",
      accentText: "",
      green: "",
      amber: "",
      purple: "",
      barFill: "",
      barEmpty: "",
      bold: "",
      reset: "",
    };
  }
  if (isLight) {
    return {
      border: fg([101, 115, 126]),
      title: fg([5, 80, 174]),
      text: fg([31, 35, 40]),
      muted: fg([95, 108, 120]),
      accent: fg([5, 80, 174]),
      accentBg: bg([5, 80, 174]),
      accentText: fg([255, 255, 255]),
      green: fg([17, 99, 41]),
      amber: fg([140, 79, 0]),
      purple: fg([110, 52, 168]),
      barFill: fg([29, 78, 216]),
      barEmpty: fg([155, 166, 175]),
      bold: BOLD,
      reset: RESET,
    };
  }
  return {
    border: fg([110, 123, 143]),
    title: fg([87, 202, 255]),
    text: fg([235, 240, 246]),
    muted: fg([148, 163, 184]),
    accent: fg([87, 202, 255]),
    accentBg: bg([37, 99, 235]),
    accentText: fg([255, 255, 255]),
    green: fg([92, 219, 109]),
    amber: fg([255, 212, 39]),
    purple: fg([192, 132, 252]),
    barFill: fg([87, 202, 255]),
    barEmpty: fg([71, 85, 105]),
    bold: BOLD,
    reset: RESET,
  };
}

function readUsageConfig() {
  try {
    setConfigDir(resolveInstallDir());
    const { config } = readConfigFile();
    const theme = String(config?.theme || "").toLowerCase();
    return {
      isLight: theme.startsWith("light") || theme === "colorblind-light",
      configColor: config?.color || "auto",
    };
  } catch {
    return { isLight: false, configColor: "auto" };
  }
}

function padRight(str, width) {
  const w = visibleWidth(str);
  return w >= width ? str : str + " ".repeat(width - w);
}

function fitWidth(str, width) {
  const w = visibleWidth(str);
  if (w > width) {
    return padRight(clipText(str, width), width);
  }
  return w === width ? str : str + " ".repeat(width - w);
}

function padLeft(str, width) {
  const w = visibleWidth(str);
  return w >= width ? str : " ".repeat(width - w) + str;
}

function formatMoney(v) {
  const n = Number(v);
  if (!Number.isFinite(n) || n <= 0) {
    return "$0.00";
  }
  if (n < 0.01) {
    return `$${n.toFixed(4)}`;
  }
  return `$${n.toFixed(2)}`;
}

function formatAxisValue(v, metric) {
  if (metric === "cost") {
    return formatMoney(v);
  }
  if (metric === "req") {
    return String(Math.round(v));
  }
  return formatTokens(v);
}

function formatUpdatedClock(ms) {
  const d = new Date(ms);
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return `${hh}:${mm}`;
}

function modelIcon(model, pal) {
  const m = String(model).toLowerCase();
  if (m.includes("claude")) return `${pal.amber}◈${pal.reset}`;
  if (m.includes("gpt") || m.includes("o1") || m.includes("o3")) return `${pal.green}●${pal.reset}`;
  return `${pal.accent}◆${pal.reset}`;
}

function renderTrendChart(report, metric, innerWidth, pal) {
  const { kind, labels, values } = report.trend;
  const series = values[metric] || [];
  const maxVal = Math.max(0, ...series);
  const chartHeight = 5;
  const axisWidth = 7;
  const plotAvail = Math.max(24, innerWidth - axisWidth - 4);

  const count = series.length || 1;
  let barW = 2;
  let gapW = 0;
  if (kind === "hourly") {
    // 24 bars * 2 = 48 cols fits cleanly inside 57+ plotAvail
    barW = plotAvail >= 52 ? 2 : 1;
    gapW = plotAvail >= 72 ? 1 : 0;
  } else if (count <= 7) {
    barW = 4;
    gapW = Math.max(2, Math.floor((plotAvail - count * barW) / Math.max(1, count)));
  } else if (count <= 15) {
    barW = 2;
    gapW = Math.max(1, Math.floor((plotAvail - count * barW) / Math.max(1, count)));
  } else {
    barW = plotAvail >= count * 2 ? 2 : 1;
    gapW = 0;
  }

  const slotW = barW + gapW;
  const totalPlotW = count * slotW;
  const peakText = maxVal > 0 ? formatAxisValue(maxVal, metric) : "0";
  const rows = [];

  for (let row = chartHeight - 1; row >= 0; row--) {
    const yLabel = row === chartHeight - 1 ? padLeft(peakText, axisWidth) : " ".repeat(axisWidth);
    let bars = "";
    for (let i = 0; i < count; i++) {
      const val = series[i] || 0;
      const scaled = maxVal > 0 ? (val / maxVal) * chartHeight : 0;
      const cellFill = Math.max(0, Math.min(1, scaled - row));
      let idx = Math.round(cellFill * 8);
      if (val > 0 && row === 0 && idx === 0) {
        idx = 1;
      }
      const ch = BLOCKS[idx];
      const cell =
        idx > 0
          ? `${pal.barFill}${ch.repeat(barW)}${pal.reset}`
          : row === 0
            ? `${pal.barEmpty}${"▁".repeat(barW)}${pal.reset}`
            : " ".repeat(barW);
      bars += cell + " ".repeat(gapW);
    }
    rows.push(`${pal.muted}${yLabel} ┤${pal.reset} ${bars}`);
  }

  const axisLine = `${pal.muted}${padLeft("0", axisWidth)} └${"─".repeat(Math.min(plotAvail, Math.max(totalPlotW + 1, 48)))}${pal.reset}`;
  rows.push(axisLine);

  // Build aligned X-axis tick labels.
  const tickBuf = Array(Math.max(totalPlotW + 6, 54)).fill(" ");
  const placeLabel = (col, text) => {
    for (let k = 0; k < text.length && col + k < tickBuf.length; k++) {
      tickBuf[col + k] = text[k];
    }
  };

  if (kind === "hourly") {
    for (const h of [0, 6, 12, 18, 23]) {
      const lbl = `${String(h).padStart(2, "0")}h`;
      const pos = Math.min(h * slotW, totalPlotW - lbl.length);
      placeLabel(Math.max(0, pos), lbl);
    }
  } else {
    const step = count <= 7 ? 1 : Math.ceil(count / 6);
    for (let i = 0; i < count; i += step) {
      placeLabel(i * slotW, labels[i] || "");
    }
    if (count > 1 && (count - 1) % step !== 0) {
      const lastLbl = labels[count - 1] || "";
      const lastPos = Math.max(0, (count - 1) * slotW);
      if (lastPos >= (count - 1 - ((count - 1) % step)) * slotW + 6) {
        placeLabel(lastPos, lastLbl);
      }
    }
  }
  rows.push(`${" ".repeat(axisWidth + 2)}${pal.muted}${tickBuf.join("").trimEnd()}${pal.reset}`);

  return rows;
}

function renderDashboard(
  report,
  {
    metric = "token",
    interactive = false,
    useColor = true,
    isLight = false,
    colorDepth,
    termWidth = 80,
  } = {}
) {
  const depth =
    !useColor || colorDepth === "none"
      ? "none"
      : colorDepth || resolveColorDepth({ env: process.env });
  const hasColor = depth !== "none";
  const prevDepth = getActiveDepth();
  setActiveDepth(depth);
  let pal;
  try {
    pal = selectPalette(hasColor, isLight);
  } finally {
    setActiveDepth(prevDepth);
  }
  const boxWidth = Math.max(66, Math.min(82, termWidth - 2));
  const inner = boxWidth - 2;
  const leftCol = Math.floor((inner - 1) / 2);
  const rightCol = inner - 1 - leftCol;

  const B = (s) => `${pal.border}${s}${pal.reset}`;
  const row = (content) => `${B("│")}${fitWidth(content, inner)}${B("│")}`;
  const splitRow = (left, right) =>
    `${B("│")}${fitWidth(left, leftCol)}${B("│")}${fitWidth(right, rightCol)}${B("│")}`;

  const topBorder = B(`╭${"─".repeat(inner)}╮`);
  const midFull = B(`├${"─".repeat(inner)}┤`);
  const midSplitTop = B(`├${"─".repeat(leftCol)}┬${"─".repeat(rightCol)}┤`);
  const midSplitMid = B(`├${"─".repeat(leftCol)}┼${"─".repeat(rightCol)}┤`);
  const midSplitBot = B(`├${"─".repeat(leftCol)}┴${"─".repeat(rightCol)}┤`);
  const botBorder = B(`╰${"─".repeat(inner)}╯`);

  // Header
  const leftTitle = `  ${pal.title}${pal.bold}◆ Agy Usage${pal.reset}  ${pal.muted}(${SOURCE_LABELS[report.source] || report.source})${pal.reset}`;
  const rightClock = `${pal.muted}更新于 ${formatUpdatedClock(report.updatedAt)}${pal.reset}  `;
  const headerGap = Math.max(1, inner - visibleWidth(leftTitle) - visibleWidth(rightClock));
  const headerLine = `${leftTitle}${" ".repeat(headerGap)}${rightClock}`;

  // Period tabs
  const tabs = PERIODS.map((p, idx) => {
    const label = PERIOD_LABELS[p];
    if (p === report.period) {
      return hasColor
        ? `${pal.accentBg}${pal.accentText}${pal.bold} ${idx + 1}.${label} ${pal.reset}`
        : `[${idx + 1}.${label}]`;
    }
    return `${pal.muted} ${idx + 1}.${label} ${pal.reset}`;
  }).join("  ");
  const tabLine = `  ${tabs}`;

  // 2x2 KPI Cards
  const kpiTokenTitle = `  ${pal.muted}✨ Token 用量${pal.reset}`;
  const kpiTokenVal = `  ${pal.text}${pal.bold}${formatTokens(report.total)}${pal.reset}`;
  const kpiTokenSub = `  ${pal.muted}入 ${formatTokens(report.input)} · 缓存 ${formatTokens(report.cached)} · 出 ${formatTokens(report.output)}${pal.reset}`;

  const kpiReqTitle = `  ${pal.muted}🚀 请求数${pal.reset}`;
  const kpiReqVal = `  ${pal.text}${pal.bold}${report.reqs}${pal.reset}`;
  const convBreakdown =
    report.source === "all" && report.appConversations > 0
      ? `${report.conversations} 个会话 (CLI ${report.cliConversations} / App ${report.appConversations})`
      : `${report.conversations} 个会话`;
  const kpiReqSub = `  ${pal.muted}${convBreakdown}${pal.reset}`;

  const kpiCostTitle = `  ${pal.muted}💵 API 费用估算${pal.reset}`;
  const kpiCostVal = `  ${pal.green}${pal.bold}${formatMoney(report.usd)}${pal.reset}`;
  const kpiCostSub = `  ${pal.muted}均价 ${formatMoney(report.avgUsdPerReq)} / 次${pal.reset}`;

  const kpiCacheTitle = `  ${pal.muted}⚡ 缓存命中率${pal.reset}`;
  const kpiCacheVal = `  ${pal.accent}${pal.bold}${report.cacheHitPct.toFixed(1)}%${pal.reset}`;
  const kpiCacheSub = `  ${pal.muted}缓存省下约 ${formatMoney(report.savedUsd)}${pal.reset}`;

  // Trend header
  const trendTitle = `  ${pal.text}${pal.bold}${PERIOD_LABELS[report.period]}趋势${pal.reset}`;
  const metricTabs = METRICS.map((m) =>
    m === metric
      ? hasColor
        ? `${pal.accentBg}${pal.accentText}${pal.bold} ${METRIC_LABELS[m]} ${pal.reset}`
        : `[${METRIC_LABELS[m]}]`
      : `${pal.muted} ${METRIC_LABELS[m]} ${pal.reset}`
  ).join(" ");
  const trendRight = `${metricTabs}  `;
  const trendGap = Math.max(1, inner - visibleWidth(trendTitle) - visibleWidth(trendRight));
  const trendHeader = `${trendTitle}${" ".repeat(trendGap)}${trendRight}`;

  const chartLines = renderTrendChart(report, metric, inner - 2, pal).map((l) => `  ${l}`);

  // Model breakdown
  const modelTitle = `  ${pal.text}${pal.bold}模型用量${pal.reset}`;
  const modelCount = `${pal.muted}${report.models.length} 个模型${pal.reset}  `;
  const modelGap = Math.max(1, inner - visibleWidth(modelTitle) - visibleWidth(modelCount));
  const modelHeader = `${modelTitle}${" ".repeat(modelGap)}${modelCount}`;

  const modelRows = [];
  const barWidth = inner - 4;
  if (report.models.length === 0) {
    modelRows.push(row(`  ${pal.muted}当前时间范围内暂无用量记录${pal.reset}`));
  } else {
    for (const m of report.models) {
      const mLeft = `  ${modelIcon(m.model, pal)} ${pal.text}${pal.bold}${m.model}${pal.reset}`;
      const mRight = `${pal.text}${formatTokens(m.total)}${pal.reset} ${pal.muted}· ${m.reqs} 次 · ${pal.green}${formatMoney(m.usd)}${pal.reset} ${pal.muted}(${m.sharePct.toFixed(1)}%)${pal.reset}  `;
      const gap = Math.max(1, inner - visibleWidth(mLeft) - visibleWidth(mRight));
      modelRows.push(row(`${mLeft}${" ".repeat(gap)}${mRight}`));

      const filled = Math.max(m.total > 0 ? 1 : 0, Math.round((m.sharePct / 100) * barWidth));
      const empty = Math.max(0, barWidth - filled);
      const bar = `  ${pal.barFill}${"█".repeat(filled)}${pal.barEmpty}${"░".repeat(empty)}${pal.reset}`;
      modelRows.push(row(bar));
    }
  }

  // Footer
  const footerText = interactive
    ? `  ${pal.muted}定价表 ${report.pricingVersion} │ [1-4/←→]周期 [t]趋势 [s]来源 [r]刷新 [q]退出${pal.reset}`
    : `  ${pal.muted}定价表 ${report.pricingVersion} │ 提示: 直接运行 agy-usage 进入交互切换模式${pal.reset}`;

  return [
    topBorder,
    row(headerLine),
    row(tabLine),
    midSplitTop,
    splitRow(kpiTokenTitle, kpiReqTitle),
    splitRow(kpiTokenVal, kpiReqVal),
    splitRow(kpiTokenSub, kpiReqSub),
    midSplitMid,
    splitRow(kpiCostTitle, kpiCacheTitle),
    splitRow(kpiCostVal, kpiCacheVal),
    splitRow(kpiCostSub, kpiCacheSub),
    midSplitBot,
    row(trendHeader),
    row(""),
    ...chartLines.map((l) => row(l)),
    midFull,
    row(modelHeader),
    ...modelRows,
    midFull,
    row(footerText),
    botBorder,
  ].join("\n");
}

function normalizePeriod(arg) {
  if (!arg) {
    return null;
  }
  const v = String(arg).trim().toLowerCase();
  if (v === "today" || v === "1d" || v === "day") return "today";
  if (v === "7d" || v === "week" || v === "7") return "7d";
  if (v === "30d" || v === "month" || v === "30") return "30d";
  if (v === "all" || v === "total") return "all";
  return undefined;
}

function normalizeMetric(val) {
  if (!val) return "token";
  const v = String(val).trim().toLowerCase();
  if (v === "token" || v === "tokens") return "token";
  if (v === "req" || v === "reqs" || v === "requests") return "req";
  if (v === "cost" || v === "usd" || v === "money") return "cost";
  return null;
}

function normalizeSource(val) {
  if (!val) return "all";
  const v = String(val).trim().toLowerCase();
  if (SOURCES.includes(v)) return v;
  return null;
}

async function runInteractive({
  initialPeriod,
  initialMetric,
  initialSource,
  useColor,
  isLight,
  colorDepth,
}) {
  let periodIdx = Math.max(0, PERIODS.indexOf(initialPeriod));
  let metricIdx = Math.max(0, METRICS.indexOf(initialMetric));
  let sourceIdx = Math.max(0, SOURCES.indexOf(initialSource));
  let snapshot = collectAllEvents();

  const draw = () => {
    const report = buildUsageReport(snapshot, {
      period: PERIODS[periodIdx],
      source: SOURCES[sourceIdx],
    });
    const output = renderDashboard(report, {
      metric: METRICS[metricIdx],
      interactive: true,
      useColor,
      isLight,
      colorDepth,
      termWidth: process.stdout.columns || 80,
    });
    process.stdout.write("\x1b[H\x1b[2J" + output + "\n");
  };

  return new Promise((resolve) => {
    const onResize = () => draw();
    const cleanup = () => {
      process.stdout.off("resize", onResize);
      process.stdin.off("data", onData);
      if (process.stdin.isTTY) {
        process.stdin.setRawMode(false);
      }
      process.stdin.pause();
      process.stdout.write("\x1b[?25h\x1b[?1049l");
      resolve();
    };

    const onData = (buf) => {
      const key = buf.toString("utf8");
      if (key === "q" || key === "Q" || key === "\u0003" || key === "\x1b") {
        cleanup();
        return;
      }
      if (key === "1") periodIdx = 0;
      else if (key === "2") periodIdx = 1;
      else if (key === "3") periodIdx = 2;
      else if (key === "4") periodIdx = 3;
      else if (key === "\x1b[C" || key === "l" || key === "\t") {
        periodIdx = (periodIdx + 1) % PERIODS.length;
      } else if (key === "\x1b[D" || key === "h") {
        periodIdx = (periodIdx - 1 + PERIODS.length) % PERIODS.length;
      } else if (key === "t" || key === "T" || key === " ") {
        metricIdx = (metricIdx + 1) % METRICS.length;
      } else if (key === "s" || key === "S") {
        sourceIdx = (sourceIdx + 1) % SOURCES.length;
      } else if (key === "r" || key === "R") {
        snapshot = collectAllEvents();
      } else {
        return;
      }
      draw();
    };

    process.stdout.write("\x1b[?1049h\x1b[?25l");
    process.stdin.setRawMode(true);
    process.stdin.resume();
    process.stdin.on("data", onData);
    process.stdout.on("resize", onResize);
    draw();
  });
}

async function usageCommand(periodArg, options = {}) {
  const parsedPeriod = normalizePeriod(periodArg);
  if (periodArg && parsedPeriod === undefined) {
    console.error(`error: Unknown period "${periodArg}". Expected one of: today, 7d, 30d, all.`);
    process.exitCode = 1;
    return;
  }

  const metric = normalizeMetric(options.by);
  if (!metric) {
    console.error(`error: Unknown metric "${options.by}". Expected one of: token, req, cost.`);
    process.exitCode = 1;
    return;
  }

  const source = normalizeSource(options.source);
  if (!source) {
    console.error(`error: Unknown source "${options.source}". Expected one of: all, cli, app.`);
    process.exitCode = 1;
    return;
  }

  const period = parsedPeriod || "today";
  const { isLight, configColor } = readUsageConfig();
  const noColor = options["no-color"] === true || "NO_COLOR" in process.env;
  const colorDepth = resolveColorDepth({
    configColor,
    cliColor: noColor ? "none" : "",
    env: process.env,
  });
  const useColor = colorDepth !== "none";

  // Enter interactive TUI by default when invoked with no period arg in a TTY.
  const interactive =
    !periodArg &&
    !options.once &&
    !options.json &&
    Boolean(process.stdin.isTTY && process.stdout.isTTY);

  if (interactive) {
    await runInteractive({
      initialPeriod: period,
      initialMetric: metric,
      initialSource: source,
      useColor,
      isLight,
      colorDepth,
    });
    return;
  }

  const snapshot = collectAllEvents();
  const report = buildUsageReport(snapshot, { period, source });

  if (options.json) {
    process.stdout.write(JSON.stringify(report, null, 2) + "\n");
    return;
  }

  const output = renderDashboard(report, {
    metric,
    interactive: false,
    useColor,
    isLight,
    colorDepth,
    termWidth: process.stdout.columns || 80,
  });
  process.stdout.write(output + "\n");
}

module.exports = {
  usageCommand,
  renderDashboard,
};
