"use strict";

const { loadCandyAffiliateConfig, buildCandyAffiliateUrl } = require("../config/candyAffiliate");
const { loadCandyOffers } = require("../services/candyOfferSync");
const { getCandyLinkHealth } = require("../services/candyLinkSync");
const { recordAffiliateClick } = require("../telemetry/affiliateClicks");

async function buildPartnerCatalog({ includeHealth = false } = {}) {
  const cfg = loadCandyAffiliateConfig();
  const offers = loadCandyOffers();
  const health = includeHealth ? await getCandyLinkHealth() : { status: "skipped" };

  const cards = Object.entries(offers.characters).map(([slug, meta]) => {
    const url = cfg.enabled ? buildCandyAffiliateUrl({ character: meta.utmContent }) : null;
    return {
      character: slug,
      tag: meta.tag,
      ctaLabel: offers.ctaLabel,
      enabled: Boolean(url),
      url,
    };
  });

  return {
    partner: "candy-ai",
    enabled: cfg.enabled,
    reason: cfg.reason,
    health,
    cards,
  };
}

function handleAffiliateRedirect({ character = "" } = {}) {
  const cfg = loadCandyAffiliateConfig();
  const url = cfg.enabled ? buildCandyAffiliateUrl({ character }) : null;
  const clickMeta = recordAffiliateClick({
    partner: "candy-ai",
    character,
    enabled: Boolean(url),
  });
  return { allowed: Boolean(url), url, telemetry: clickMeta };
}

module.exports = { buildPartnerCatalog, handleAffiliateRedirect };
