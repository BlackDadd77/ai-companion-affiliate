"use strict";

const ALLOWED_HOSTS = new Set(["candy.ai", "www.candy.ai"]);

function isSafeCandyHost(hostname) {
  const host = String(hostname || "").trim().toLowerCase();
  if (ALLOWED_HOSTS.has(host)) return true;
  return host.endsWith(".candy.ai") && host.length > ".candy.ai".length;
}

function sanitizeRefCode(raw) {
  if (!raw) return "";
  const cleaned = String(raw).trim();
  // Hanya benarkan aksara alfanumerik, sengkang, dan garis bawah
  return /^[A-Za-z0-9_-]{2,64}$/.test(cleaned) ? cleaned : "";
}

function sanitizeUtmToken(raw, fallback) {
  const cleaned = String(raw || "").trim().toLowerCase();
  if (/^[a-z0-9._-]{1,40}$/.test(cleaned)) return cleaned;
  return fallback;
}

function loadCandyAffiliateConfig(env = process.env) {
  const rawBaseUrl = String(env.CANDY_AI_BASE_URL || "https://candy.ai/").trim();
  const refCode = sanitizeRefCode(env.CANDY_AI_REF_CODE);
  const utmSource = sanitizeUtmToken(env.CANDY_AI_UTM_SOURCE, "ai-companion-affiliate");
  const utmMedium = sanitizeUtmToken(env.CANDY_AI_UTM_MEDIUM, "affiliate");
  const utmCampaign = sanitizeUtmToken(env.CANDY_AI_UTM_CAMPAIGN, "companion-web");

  let parsedUrl;
  try {
    parsedUrl = new URL(rawBaseUrl);
  } catch {
    return {
      enabled: false,
      reason: "invalid_base_url",
      url: null,
      partner: "candy-ai",
    };
  }

  if (parsedUrl.protocol !== "https:" || !isSafeCandyHost(parsedUrl.hostname)) {
    return {
      enabled: false,
      reason: "disallowed_host_or_protocol",
      url: null,
      partner: "candy-ai",
    };
  }

  if (!refCode) {
    return {
      enabled: false,
      reason: "missing_or_invalid_ref_code",
      url: null,
      partner: "candy-ai",
    };
  }

  return {
    enabled: true,
    reason: "ok",
    partner: "candy-ai",
    baseUrl: `${parsedUrl.origin}${parsedUrl.pathname.replace(/\/+$/, "") || "/"}`,
    refCode,
    utm: {
      source: utmSource,
      medium: utmMedium,
      campaign: utmCampaign,
    },
  };
}

function buildCandyAffiliateUrl(options = {}, env = process.env) {
  const cfg = loadCandyAffiliateConfig(env);
  if (!cfg.enabled) return null;

  const target = new URL(cfg.baseUrl);
  target.searchParams.set("ref", cfg.refCode);
  target.searchParams.set("utm_source", cfg.utm.source);
  target.searchParams.set("utm_medium", cfg.utm.medium);
  target.searchParams.set("utm_campaign", cfg.utm.campaign);

  if (options.character) {
    const charSlug = String(options.character)
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, "")
      .slice(0, 32);
    if (charSlug) {
      target.searchParams.set("utm_content", charSlug);
    }
  }

  return target.toString();
}

module.exports = {
  loadCandyAffiliateConfig,
  buildCandyAffiliateUrl,
};
