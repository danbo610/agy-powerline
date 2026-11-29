// SPDX-License-Identifier: MIT
// Copyright (c) 2026 agy-powerline contributors

"use strict";

// Detailed multi-period usage and API-equivalent cost analytics for the
// `agy-powerline usage` / `agy-usage` CLI dashboard. Reads local SQLite
// conversation databases from Antigravity CLI and Antigravity 2.0 App
// (read-only), deduplicates by response ID, and aggregates tokens, requests,
// cache hit rate, cache savings, hourly/daily trends, and per-model breakdown.

const fs = require("fs");
const os = require("os");
const path = require("path");
const { loadSqlite, decodeMessage, dayKey, recentDays } = require("./usage");
const {
  loadPricingFeed,
  matchPricingKey,
  resolvePricingForTimestamp,
  resolveContextTierPricing,
} = require("./pricing");
const { resolveInstallDir } = require("./paths");

const DAY_MS = 86400000;
const PERIODS = ["today", "7d", "30d", "all"];
const METRICS = ["token", "req", "cost"];
const SOURCES = ["all", "cli", "app"];

function readVarint(buf, pos) {
  let value = 0;
  for (let shift = 0; shift < 64; shift += 7) {
    if (pos >= buf.length) {
      throw new Error("truncated varint");
    }
    const byte = buf[pos++];
    value += (byte & 0x7f) * 2 ** shift;
    if (byte < 0x80) {
      return [value, pos];
    }
  }
  throw new Error("varint too long");
}

function nested(msg, field) {
  return (msg?.fields.get(field) ?? [])
    .filter((value) => value instanceof Uint8Array)
    .map((value) => decodeMessage(value, msg.depth + 1));
}

function child(msg, field) {
  return nested(msg, field)[0] ?? null;
}

function num(msg, field) {
  const value = msg?.fields.get(field)?.[0];
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

function txt(msg, field) {
  const value = msg?.fields.get(field)?.[0];
  return value instanceof Uint8Array ? Buffer.from(value).toString("utf8") : "";
}

function tsMs(msg) {
  const seconds = num(msg, 1);
  return seconds > 0 ? seconds * 1000 + Math.floor(num(msg, 2) / 1e6) : null;
}

function extractStepIndices(msg) {
  const raw = msg?.fields.get(2);
  if (!raw || raw.length === 0) {
    return [];
  }
  const out = [];
  for (const item of raw) {
    if (typeof item === "number" && Number.isInteger(item) && item >= 0) {
      out.push(item);
    } else if (item instanceof Uint8Array) {
      let pos = 0;
      while (pos < item.length && out.length < 10000) {
        let val;
        [val, pos] = readVarint(item, pos);
        if (Number.isInteger(val) && val >= 0) {
          out.push(val);
        }
      }
    }
  }
  return out;
}

function sourceDirectories(source = "all") {
  const home = os.homedir();
  const dirs = [];
  if (source === "all" || source === "cli") {
    dirs.push({
      source: "cli",
      dir: path.join(home, ".gemini", "antigravity-cli", "conversations"),
    });
  }
  if (source === "all" || source === "app") {
    dirs.push({
      source: "app",
      dir: path.join(home, ".gemini", "antigravity", "conversations"),
    });
  }
  return dirs;
}

function localHour(ms, timeZone = "") {
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: timeZone || undefined,
      hourCycle: "h23",
      hour: "numeric",
    }).formatToParts(new Date(ms));
    const h = Number(parts.find((p) => p.type === "hour")?.value);
    return Number.isFinite(h) ? h % 24 : new Date(ms).getHours();
  } catch {
    return new Date(ms).getHours();
  }
}

function priceEvent({ input, output, cached, cacheWrite, model, modelEnum, tsSeconds }, feed) {
  const key = matchPricingKey(model, feed, modelEnum);
  const displayModel = key || model || "unknown";
  if (!key || !feed.prices[key]) {
    return { model: displayModel, usd: 0, savedUsd: 0 };
  }
  const resolved = resolvePricingForTimestamp(feed.prices[key], tsSeconds);
  if (!resolved) {
    return { model: displayModel, usd: 0, savedUsd: 0 };
  }
  const effective = resolveContextTierPricing(resolved, input + cached + cacheWrite);
  const inputRate = Number(effective.input) || 0;
  const outputRate = Number(effective.output) || 0;
  const cachedRate = Number(effective.cached) || 0;
  const writeRate = Number(effective.cacheWrite ?? 0) || 0;

  const usd =
    (input * inputRate + output * outputRate + cached * cachedRate + cacheWrite * writeRate) /
    1_000_000;
  const savedUsd = (cached * Math.max(0, inputRate - cachedRate)) / 1_000_000;
  return { model: displayModel, usd, savedUsd };
}

function scanDatabase(sqlite, file, source, timeZone, feed, seenIds, events) {
  let db;
  try {
    db = new sqlite.DatabaseSync(file, { readOnly: true });
  } catch {
    return false;
  }

  let hasEvents = false;
  try {
    const tables = new Set(
      db
        .prepare("SELECT name FROM sqlite_master WHERE type = 'table'")
        .all()
        .map((r) => r.name)
    );
    if (!tables.has("gen_metadata")) {
      return false;
    }

    let conversationTs = null;
    if (tables.has("trajectory_metadata_blob")) {
      for (const row of db.prepare("SELECT data FROM trajectory_metadata_blob").all()) {
        if (row.data instanceof Uint8Array) {
          conversationTs = tsMs(child(decodeMessage(row.data), 2)) ?? conversationTs;
        }
      }
    }

    const stat = fs.statSync(file);
    const fallbackMs = stat.mtimeMs;
    const convKey = `${source}:${path.basename(file, ".db")}`;

    const stepTsByIdx = new Map();
    const stepTsById = new Map();
    const stepEntries = [];

    if (tables.has("steps")) {
      for (const row of db.prepare("SELECT idx, metadata FROM steps ORDER BY idx ASC").all()) {
        if (!(row.metadata instanceof Uint8Array)) {
          continue;
        }
        try {
          const step = decodeMessage(row.metadata);
          const t = tsMs(child(step, 8)) ?? tsMs(child(step, 1));
          if (t) {
            stepTsByIdx.set(row.idx, t);
          }
          const usages = [child(step, 9), ...nested(step, 28).map((r) => child(r, 2))].filter(
            Boolean
          );
          for (const u of usages) {
            const id = txt(u, 11) || txt(u, 12) || txt(u, 7);
            if (id && t && !stepTsById.has(id)) {
              stepTsById.set(id, t);
            }
            stepEntries.push({
              id,
              ts: t,
              model: "",
              modelEnum: num(u, 1) || null,
              input: num(u, 2),
              output: num(u, 3),
              cacheWrite: num(u, 4),
              cached: num(u, 5),
            });
          }
        } catch {
          // Skip malformed step blob.
        }
      }
    }

    const genEntries = [];
    for (const row of db.prepare("SELECT idx, data FROM gen_metadata ORDER BY idx ASC").all()) {
      if (!(row.data instanceof Uint8Array)) {
        continue;
      }
      try {
        const top = decodeMessage(row.data);
        const chat = child(top, 1);
        if (!chat) {
          continue;
        }
        const genTs = tsMs(child(child(chat, 9), 4));
        let linkedTs = null;
        for (const sIdx of extractStepIndices(top)) {
          const candidate = stepTsByIdx.get(sIdx);
          if (candidate && (linkedTs === null || candidate > linkedTs)) {
            linkedTs = candidate;
          }
        }
        const model = txt(chat, 19) || txt(chat, 21);
        const chatEnum = num(chat, 3) || null;
        const usages = [child(chat, 4), ...nested(chat, 17).map((r) => child(r, 2))].filter(
          Boolean
        );
        for (const u of usages) {
          const id = txt(u, 11) || txt(u, 12) || txt(u, 7);
          const resolvedTs = genTs ?? (id ? stepTsById.get(id) ?? null : null) ?? linkedTs;
          genEntries.push({
            id,
            ts: resolvedTs,
            model,
            modelEnum: chatEnum ?? (num(u, 1) || null),
            input: num(u, 2),
            output: num(u, 3),
            cacheWrite: num(u, 4),
            cached: num(u, 5),
          });
        }
      } catch {
        // Skip malformed gen_metadata blob.
      }
    }

    for (const entry of [...genEntries, ...stepEntries]) {
      const total = entry.input + entry.output + entry.cached + entry.cacheWrite;
      if (total <= 0) {
        continue;
      }
      if (entry.id) {
        if (seenIds.has(entry.id)) {
          continue;
        }
        seenIds.add(entry.id);
      }
      const eventMs = entry.ts ?? conversationTs ?? fallbackMs;
      const priced = priceEvent(
        {
          input: entry.input,
          output: entry.output,
          cached: entry.cached,
          cacheWrite: entry.cacheWrite,
          model: entry.model,
          modelEnum: entry.modelEnum,
          tsSeconds: Math.floor(eventMs / 1000),
        },
        feed
      );
      events.push({
        ts: eventMs,
        day: dayKey(eventMs, timeZone),
        hour: localHour(eventMs, timeZone),
        source,
        convKey,
        model: priced.model,
        input: entry.input,
        output: entry.output,
        cached: entry.cached,
        cacheWrite: entry.cacheWrite,
        total,
        usd: priced.usd,
        savedUsd: priced.savedUsd,
      });
      hasEvents = true;
    }
  } finally {
    db.close();
  }
  return hasEvents;
}

function collectAllEvents({ timeZone = "" } = {}) {
  const sqlite = loadSqlite();
  if (!sqlite?.DatabaseSync) {
    throw new Error("Node.js 22.13+ (node:sqlite) is required to read Antigravity conversation databases.");
  }
  const feed = loadPricingFeed(resolveInstallDir());
  const events = [];
  const seenIds = new Set();

  for (const { source, dir } of sourceDirectories("all")) {
    let names;
    try {
      names = fs.readdirSync(dir);
    } catch {
      continue;
    }
    for (const name of names) {
      if (!name.endsWith(".db")) {
        continue;
      }
      scanDatabase(sqlite, path.join(dir, name), source, timeZone, feed, seenIds, events);
    }
  }

  events.sort((a, b) => a.ts - b.ts);
  return { events, pricingVersion: feed.version || "unknown", collectedAt: Date.now() };
}

function shortDateLabel(dayStr) {
  const parts = String(dayStr).split("-");
  return parts.length === 3 ? `${parts[1]}/${parts[2]}` : dayStr;
}

function buildTrend(filtered, period, now, timeZone) {
  if (period === "today") {
    const labels = Array.from({ length: 24 }, (_, h) => String(h).padStart(2, "0"));
    const token = Array(24).fill(0);
    const req = Array(24).fill(0);
    const cost = Array(24).fill(0);
    for (const e of filtered) {
      const h = Math.max(0, Math.min(23, e.hour));
      token[h] += e.total;
      req[h] += 1;
      cost[h] += e.usd;
    }
    return { kind: "hourly", labels, values: { token, req, cost } };
  }

  let days;
  if (period === "7d") {
    days = recentDays(now, 7, timeZone).reverse();
  } else if (period === "30d") {
    days = recentDays(now, 30, timeZone).reverse();
  } else {
    if (filtered.length === 0) {
      days = recentDays(now, 7, timeZone).reverse();
    } else {
      const firstDayMs = filtered[0].ts;
      const spanDays = Math.max(
        7,
        Math.min(90, Math.ceil((now - firstDayMs) / DAY_MS) + 1)
      );
      days = recentDays(now, spanDays, timeZone).reverse();
    }
  }

  const byDay = new Map(days.map((d) => [d, { token: 0, req: 0, cost: 0 }]));
  for (const e of filtered) {
    let bucket = byDay.get(e.day);
    if (!bucket && period === "all") {
      bucket = { token: 0, req: 0, cost: 0 };
      byDay.set(e.day, bucket);
      days.push(e.day);
    }
    if (bucket) {
      bucket.token += e.total;
      bucket.req += 1;
      bucket.cost += e.usd;
    }
  }

  if (period === "all") {
    days = [...new Set(days)].sort();
  }

  // If more than 30 days in `all`, group into up to 24 evenly sized multi-day buckets.
  if (days.length > 30) {
    const bucketSize = Math.ceil(days.length / 24);
    const labels = [];
    const token = [];
    const req = [];
    const cost = [];
    for (let i = 0; i < days.length; i += bucketSize) {
      const slice = days.slice(i, i + bucketSize);
      labels.push(shortDateLabel(slice[0]));
      let tSum = 0;
      let rSum = 0;
      let cSum = 0;
      for (const d of slice) {
        const b = byDay.get(d);
        if (b) {
          tSum += b.token;
          rSum += b.req;
          cSum += b.cost;
        }
      }
      token.push(tSum);
      req.push(rSum);
      cost.push(cSum);
    }
    return { kind: "daily", labels, values: { token, req, cost } };
  }

  return {
    kind: "daily",
    labels: days.map(shortDateLabel),
    values: {
      token: days.map((d) => byDay.get(d)?.token ?? 0),
      req: days.map((d) => byDay.get(d)?.req ?? 0),
      cost: days.map((d) => byDay.get(d)?.cost ?? 0),
    },
  };
}

function buildUsageReport(snapshot, { period = "today", source = "all", timeZone = "" } = {}) {
  const now = snapshot.collectedAt || Date.now();
  const sourceFiltered =
    source === "all"
      ? snapshot.events
      : snapshot.events.filter((e) => e.source === source);

  let daySet = null;
  if (period === "today") {
    daySet = new Set(recentDays(now, 1, timeZone));
  } else if (period === "7d") {
    daySet = new Set(recentDays(now, 7, timeZone));
  } else if (period === "30d") {
    daySet = new Set(recentDays(now, 30, timeZone));
  }

  const filtered = daySet
    ? sourceFiltered.filter((e) => daySet.has(e.day))
    : sourceFiltered;

  let input = 0;
  let output = 0;
  let cached = 0;
  let cacheWrite = 0;
  let total = 0;
  let usd = 0;
  let savedUsd = 0;
  const convAll = new Set();
  const convCli = new Set();
  const convApp = new Set();
  const modelMap = new Map();

  for (const e of filtered) {
    input += e.input;
    output += e.output;
    cached += e.cached;
    cacheWrite += e.cacheWrite;
    total += e.total;
    usd += e.usd;
    savedUsd += e.savedUsd;
    convAll.add(e.convKey);
    if (e.source === "cli") convCli.add(e.convKey);
    if (e.source === "app") convApp.add(e.convKey);

    let m = modelMap.get(e.model);
    if (!m) {
      m = {
        model: e.model,
        input: 0,
        output: 0,
        cached: 0,
        cacheWrite: 0,
        total: 0,
        reqs: 0,
        usd: 0,
      };
      modelMap.set(e.model, m);
    }
    m.input += e.input;
    m.output += e.output;
    m.cached += e.cached;
    m.cacheWrite += e.cacheWrite;
    m.total += e.total;
    m.reqs += 1;
    m.usd += e.usd;
  }

  const promptTotal = input + cached + cacheWrite;
  const cacheHitPct = promptTotal > 0 ? (cached * 100) / promptTotal : 0;
  const reqs = filtered.length;
  const avgUsdPerReq = reqs > 0 ? usd / reqs : 0;

  const models = [...modelMap.values()]
    .sort((a, b) => b.total - a.total || b.usd - a.usd)
    .map((m) => ({
      ...m,
      sharePct: total > 0 ? (m.total * 100) / total : 0,
    }));

  return {
    period,
    source,
    pricingVersion: snapshot.pricingVersion,
    updatedAt: now,
    reqs,
    conversations: convAll.size,
    cliConversations: convCli.size,
    appConversations: convApp.size,
    input,
    output,
    cached,
    cacheWrite,
    total,
    cacheHitPct,
    usd,
    avgUsdPerReq,
    savedUsd,
    trend: buildTrend(filtered, period, now, timeZone),
    models,
  };
}

module.exports = {
  PERIODS,
  METRICS,
  SOURCES,
  collectAllEvents,
  buildUsageReport,
};
