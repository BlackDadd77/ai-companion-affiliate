"use strict";

const crypto = require("crypto");

function createSimpleRateLimit({ windowMs = 60_000, maxRequests = 30, prefix = "partner" } = {}) {
  const buckets = new Map();

  function clientBucketKey(req) {
    // Elak simpan IP mentah; hash ringkas jika ada x-forwarded-for atau remoteAddress
    const rawSource =
      String(req.headers?.["x-forwarded-for"] || "").split(",")[0].trim() ||
      String(req.socket?.remoteAddress || "local");
    const digest = crypto.createHash("sha256").update(`${prefix}:${rawSource}`).digest("hex").slice(0, 16);
    return `${prefix}:${digest}`;
  }

  return function rateLimitMiddleware(req, res, next) {
    const now = Date.now();
    const key = clientBucketKey(req);
    const entry = buckets.get(key);

    if (!entry || now >= entry.resetAt) {
      buckets.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }

    if (entry.count >= maxRequests) {
      const retryAfterSec = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
      res.setHeader("Retry-After", String(retryAfterSec));
      return res.status(429).json({
        ok: false,
        error: "rate_limited",
        retryAfterSec,
      });
    }

    entry.count += 1;
    return next();
  };
}

module.exports = { createSimpleRateLimit };
