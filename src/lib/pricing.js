// SPDX-License-Identifier: MIT
// Copyright (c) 2026 agy-powerline contributors
// Ported from Enzoo404/gravitybox pricing engine for local API-equivalent USD estimation.

"use strict";

const fs = require("fs");
const path = require("path");
const BUILTIN_FEED = require("./pricing-data");

const PRICING_CACHE_NAME = ".pricing-feed.json";

const DEFAULT_PRICING_FEED_URLS = [
  "https://raw.githubusercontent.com/Enzoo404/gravitybox/main/assets/pricing-feed.json",
  "https://cdn.jsdelivr.net/gh/Enzoo404/gravitybox@main/assets/pricing-feed.json",
  "https://api.github.com/repos/Enzoo404/gravitybox/contents/assets/pricing-feed.json?ref=main",
];

// Fallback map for numeric model enums seen in Antigravity conversation protobufs.
const MODEL_ENUM_MAP = {
  1427: "gemini-4-carbon",
  1468: "gemini-4-neon",
  1532: "gemini-4-neon",
  1535: "gemini-4-neon",
};

const SUFFIX_VARIANT_RE =
  /^(?:tiered(?:-(?:extra-high|extra-low|xhigh|extra|high|medium|low|minimal|max|thinking|latest|preview|trial))?|(?:extra-high|extra-low|xhigh|extra|high|medium|low|minimal|max|thinking|latest|preview|trial|\d{8}|\d{4}-\d{2}-\d{2}|\d{3}))(?:-thinking)?(?:-(?:\d{8}|\d{4}-\d{2}-\d{2}|\d{2}-\d{2}))?$/;

const NON_CODENAME_GEMINI_TOKENS = new Set([
  "pro",
  "flash",
  "ultra",
  "nano",
  "omni",
  "live",
  "exp",
  "experimental",
  "latest",
  "preview",
  "trial",
  "default",
  "thinking",
  "robotics",
  "code",
  "vision",
  "chat",
  "text",
  "base",
  "mini",
  "lite",
  "fast",
  "plus",
  "max",
  "high",
  "medium",
  "low",
  "extra",
  "xhigh",
  "xlow",
  "tiered",
  "control",
  "batch",
  "audio",
  "realtime",
  "image",
  "video",
  "tts",
  "stt",
  "transcribe",
  "embed",
  "search",
  "moderation",
  "computer",
  "cyber",
  "deep",
  "grounding",
  "learnlm",
  "imagen",
  "veo",
  "lyria",
  "gemma",
]);

const GEMINI_VERSION_SEGMENT_RE = /^\d+(?:\.\d+)?$/;
const GEMINI_CODENAME_SEGMENT_RE = /^[a-z]{3,20}$/;

function resolveUniqueGeminiCodenameCandidate(lower, sortedCandidateKeys) {
  if (!lower.startsWith("gemini-")) {
    return null;
  }
  const parts = lower.split("-");
  if (parts.length < 2) {
    return null;
  }

  let isVersioned = false;
  let codename = "";
  let suffix = "";
  if (
    parts.length >= 3 &&
    GEMINI_VERSION_SEGMENT_RE.test(parts[1]) &&
    GEMINI_CODENAME_SEGMENT_RE.test(parts[2])
  ) {
    isVersioned = true;
    codename = parts[2];
    suffix = parts.slice(3).join("-");
  } else if (GEMINI_CODENAME_SEGMENT_RE.test(parts[1])) {
    codename = parts[1];
    suffix = parts.slice(2).join("-");
  } else {
    return null;
  }

  if (NON_CODENAME_GEMINI_TOKENS.has(codename)) {
    return null;
  }
  if (suffix && !SUFFIX_VARIANT_RE.test(suffix)) {
    return null;
  }

  if (isVersioned) {
    const unversionedKey = `gemini-${codename}`;
    return sortedCandidateKeys.includes(unversionedKey) ? unversionedKey : null;
  }

  let uniqueMatch = null;
  for (const key of sortedCandidateKeys) {
    const kp = key.split("-");
    if (
      kp.length === 3 &&
      kp[0] === "gemini" &&
      GEMINI_VERSION_SEGMENT_RE.test(kp[1]) &&
      kp[2] === codename
    ) {
      if (uniqueMatch !== null && uniqueMatch !== key) {
        return null;
      }
      uniqueMatch = key;
    }
  }
  return uniqueMatch;
}

let cachedFeed = null;
let cachedFeedDir = null;

function normalizeModelId(raw) {
  if (typeof raw !== "string") {
    return "";
  }
  return raw
    .trim()
    .toLowerCase()
    .replace(/\s*\([^)]*\)\s*/g, " ")
    .replace(/[\s_]+/g, "-")
    .replace(/[^a-z0-9.-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

function compareDatedFeedVersion(left, right) {
  const pattern = /^(\d{4}-\d{2}-\d{2})(?:[.-]r?(\d+))?$/i;
  const lm = String(left || "").trim().match(pattern);
  const rm = String(right || "").trim().match(pattern);
  if (!lm || !rm) {
    return null;
  }
  const dateDiff = lm[1].localeCompare(rm[1]);
  if (dateDiff !== 0) {
    return dateDiff;
  }
  const lr = lm[2] ? Number.parseInt(lm[2], 10) : 0;
  const rr = rm[2] ? Number.parseInt(rm[2], 10) : 0;
  return lr - rr;
}

function isNewerFeed(incoming, baseline) {
  const cmp = compareDatedFeedVersion(incoming?.version, baseline?.version);
  if (cmp !== null) {
    if (cmp !== 0) {
      return cmp > 0;
    }
  }
  const inMs = Date.parse(String(incoming?.updatedAt || ""));
  const baseMs = Date.parse(String(baseline?.updatedAt || ""));
  if (Number.isFinite(inMs) && Number.isFinite(baseMs)) {
    return inMs > baseMs;
  }
  return false;
}

function loadPricingFeed(installDir = "") {
  if (cachedFeed && cachedFeedDir === installDir) {
    return cachedFeed;
  }

  let feed = {
    version: BUILTIN_FEED.version,
    updatedAt: BUILTIN_FEED.updatedAt,
    aliases: { ...BUILTIN_FEED.aliases },
    prices: { ...BUILTIN_FEED.prices },
  };

  if (installDir) {
    try {
      const file = path.join(installDir, PRICING_CACHE_NAME);
      const parsed = JSON.parse(fs.readFileSync(file, "utf8"));
      if (parsed && typeof parsed === "object" && parsed.prices && isNewerFeed(parsed, feed)) {
        feed = {
          version: parsed.version || feed.version,
          updatedAt: parsed.updatedAt || feed.updatedAt,
          aliases: { ...feed.aliases, ...(parsed.aliases || {}) },
          prices: { ...feed.prices, ...parsed.prices },
        };
      }
    } catch {
      // Missing or unreadable remote cache: fall back to bundled pricing snapshot.
    }
  }

  const normalizedAliases = {};
  for (const [k, v] of Object.entries(feed.aliases)) {
    if (typeof v === "string" && v.trim()) {
      normalizedAliases[k] = v.trim();
      const norm = normalizeModelId(k);
      if (norm) {
        normalizedAliases[norm] = v.trim();
      }
    }
  }
  feed._normalizedAliases = normalizedAliases;
  feed._sortedKeys = Object.keys(feed.prices).sort((a, b) => b.length - a.length);

  cachedFeed = feed;
  cachedFeedDir = installDir;
  return feed;
}

function clearPricingCache() {
  cachedFeed = null;
  cachedFeedDir = null;
}

function matchPricingKey(modelName, feed, modelEnum = null) {
  const table = feed || loadPricingFeed();
  const raw = typeof modelName === "string" ? modelName.trim() : "";
  if (raw && !raw.includes("未知模型") && !raw.toLowerCase().includes("unknown")) {
    const directAlias = table._normalizedAliases[raw];
    if (directAlias && table.prices[directAlias]) {
      return directAlias;
    }
    const lower = normalizeModelId(raw);
    const lowerAlias = table._normalizedAliases[lower];
    if (lowerAlias && table.prices[lowerAlias]) {
      return lowerAlias;
    }
    for (const key of table._sortedKeys) {
      if (lower === key) {
        return key;
      }
      if (lower.startsWith(`${key}-`) && SUFFIX_VARIANT_RE.test(lower.slice(key.length + 1))) {
        return key;
      }
    }
    const codenameMatch = resolveUniqueGeminiCodenameCandidate(lower, table._sortedKeys);
    if (codenameMatch && table.prices[codenameMatch]) {
      return codenameMatch;
    }
  }

  if (Number.isInteger(modelEnum) && MODEL_ENUM_MAP[modelEnum]) {
    return MODEL_ENUM_MAP[modelEnum];
  }
  return "";
}

function resolvePricingForTimestamp(entry, timestampSeconds) {
  if (!entry) {
    return null;
  }
  const intervals = Array.isArray(entry)
    ? entry
    : Array.isArray(entry.intervals) && entry.intervals.length > 0
      ? entry.intervals
      : null;

  if (!intervals) {
    return Array.isArray(entry) ? null : entry;
  }
  if (intervals.length === 0) {
    return null;
  }

  const ts =
    Number.isFinite(timestampSeconds) && timestampSeconds > 0
      ? timestampSeconds
      : Math.floor(Date.now() / 1000);
  const eventMs = ts * 1000;

  let match = null;
  for (const iv of intervals) {
    const fromMs = iv.validFrom ? Date.parse(iv.validFrom) : Number.NEGATIVE_INFINITY;
    const untilMs = iv.validUntil ? Date.parse(iv.validUntil) : Number.POSITIVE_INFINITY;
    if (eventMs >= fromMs && eventMs < untilMs) {
      match = iv;
      break;
    }
  }

  // 1-second boundary tolerance across adjacent intervals (e.g. 23:59:59Z -> 00:00:00Z).
  if (!match) {
    for (const iv of intervals) {
      if (iv.validUntil) {
        const untilMs = Date.parse(iv.validUntil);
        const fromMs = iv.validFrom ? Date.parse(iv.validFrom) : Number.NEGATIVE_INFINITY;
        if (eventMs >= fromMs && eventMs >= untilMs && eventMs <= untilMs + 1000) {
          match = iv;
          break;
        }
      }
    }
  }

  // Fallback to the latest interval if timestamp falls outside all windows.
  return match || intervals[intervals.length - 1];
}

function resolveContextTierPricing(pricing, promptTokens) {
  if (
    !pricing ||
    !Array.isArray(pricing.contextTiers) ||
    pricing.contextTiers.length === 0 ||
    !Number.isFinite(promptTokens) ||
    promptTokens < 0
  ) {
    return pricing;
  }
  let matched = null;
  for (const tier of pricing.contextTiers) {
    const hit = tier.inclusive
      ? promptTokens >= tier.thresholdTokens
      : promptTokens > tier.thresholdTokens;
    if (hit && (!matched || tier.thresholdTokens >= matched.thresholdTokens)) {
      matched = tier;
    }
  }
  if (!matched) {
    return pricing;
  }
  return {
    ...pricing,
    input: matched.input,
    output: matched.output,
    cached: matched.cached,
    ...(matched.cacheWrite !== undefined ? { cacheWrite: matched.cacheWrite } : {}),
  };
}

function calculateEstimatedUsd(
  { input = 0, output = 0, cached = 0, cacheWrite = 0, model = "", modelEnum = null, tsSeconds = 0 },
  feed = null
) {
  const table = feed || loadPricingFeed();
  const key = matchPricingKey(model, table, modelEnum);
  if (!key || !table.prices[key]) {
    return null;
  }

  const resolved = resolvePricingForTimestamp(table.prices[key], tsSeconds);
  if (!resolved) {
    return null;
  }

  const inTok = Math.max(0, Number(input) || 0);
  const outTok = Math.max(0, Number(output) || 0);
  const cachedTok = Math.max(0, Number(cached) || 0);
  const writeTok = Math.max(0, Number(cacheWrite) || 0);

  const effective = resolveContextTierPricing(resolved, inTok + cachedTok + writeTok);
  const inputRate = Number(effective.input);
  const outputRate = Number(effective.output);
  const cachedRate = Number(effective.cached);
  const cacheWriteRate = Number(effective.cacheWrite ?? 0);

  if (
    !Number.isFinite(inputRate) ||
    !Number.isFinite(outputRate) ||
    !Number.isFinite(cachedRate) ||
    !Number.isFinite(cacheWriteRate)
  ) {
    return null;
  }

  return (
    (inTok * inputRate +
      outTok * outputRate +
      cachedTok * cachedRate +
      writeTok * cacheWriteRate) /
    1_000_000
  );
}

module.exports = {
  PRICING_CACHE_NAME,
  DEFAULT_PRICING_FEED_URLS,
  normalizeModelId,
  loadPricingFeed,
  clearPricingCache,
  matchPricingKey,
  resolvePricingForTimestamp,
  resolveContextTierPricing,
  calculateEstimatedUsd,
};
