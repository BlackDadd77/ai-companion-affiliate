"use strict";

const { loadCandyAffiliateConfig } = require("../config/candyAffiliate");

const DEFAULT_TTL_MS = 6 * 60 * 60 * 1000; // 6 jam
let cachedState = { checkedAt: 0, status: "unknown", httpCode: 0 };

async function checkCandyEndpoint(timeoutMs = 6000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch("https://candy.ai/", {
      method: "HEAD",
      redirect: "follow",
      signal: controller.signal,
    });
    return { status: res.ok ? "reachable" : "degraded", httpCode: res.status };
  } catch {
    return { status: "unreachable", httpCode: 0 };
  } finally {
    clearTimeout(timer);
  }
}

async function getCandyLinkHealth({ force = false, ttlMs = DEFAULT_TTL_MS } = {}) {
  const cfg = loadCandyAffiliateConfig();
  if (!cfg.enabled) {
    return { enabled: false, status: "disabled", reason: cfg.reason, httpCode: 0 };
  }
  const now = Date.now();
  if (!force && cachedState.checkedAt && now - cachedState.checkedAt < ttlMs) {
    return { enabled: true, cached: true, ...cachedState };
  }
  const probe = await checkCandyEndpoint();
  cachedState = { checkedAt: now, ...probe };
  return { enabled: true, cached: false, ...cachedState };
}

module.exports = { getCandyLinkHealth };
