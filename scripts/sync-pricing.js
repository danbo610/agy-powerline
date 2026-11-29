#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 agy-powerline contributors
// Syncs the latest pricing-feed.json from Enzoo404/gravitybox (3 fallback URLs)
// into ~/.agy-powerline/.pricing-feed.json for offline runtime cost estimation.

"use strict";

const path = require("path");
const { DEFAULT_PRICING_FEED_URLS, PRICING_CACHE_NAME } = require("../src/lib/pricing");
const { resolveInstallDir, writeFileAtomic, PRIVATE_FILE_MODE } = require("../src/lib/paths");

async function fetchJson(url) {
  const res = await fetch(url, {
    headers: { "User-Agent": "agy-powerline-pricing-sync", Accept: "application/json" },
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  const data = await res.json();
  // GitHub Contents API wraps the file in base64 `content`.
  if (data && typeof data.content === "string" && data.encoding === "base64") {
    return JSON.parse(Buffer.from(data.content, "base64").toString("utf8"));
  }
  return data;
}

async function main() {
  for (const url of DEFAULT_PRICING_FEED_URLS) {
    try {
      const feed = await fetchJson(url);
      if (!feed || typeof feed !== "object" || !feed.prices) {
        throw new Error("missing prices object");
      }
      const dest = path.join(resolveInstallDir(), PRICING_CACHE_NAME);
      writeFileAtomic(dest, JSON.stringify(feed, null, 2) + "\n", { mode: PRIVATE_FILE_MODE });
      console.log(`Synced pricing feed ${feed.version} (${feed.updatedAt || "unknown"}) from ${url} -> ${dest}`);
      return;
    } catch (err) {
      console.error(`Failed ${url}: ${err.message}`);
    }
  }
  process.exitCode = 1;
}

main();
