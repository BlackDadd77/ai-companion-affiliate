"use strict";

const fs = require("fs");
const path = require("path");

const OFFER_FILE = path.join(__dirname, "..", "data", "candy_offers.json");
const ALLOWED_CHARS = ["aira", "chloe", "elena", "maya", "zara"];

const DEFAULT_OFFERS = {
  version: 1,
  partner: "candy-ai",
  ctaLabel: "Buka Candy AI",
  characters: {
    aira: { tag: "Companion", utmContent: "aira" },
    chloe: { tag: "Creative", utmContent: "chloe" },
    elena: { tag: "Advisor", utmContent: "elena" },
    maya: { tag: "Story", utmContent: "maya" },
    zara: { tag: "Chat", utmContent: "zara" },
  },
};

function loadCandyOffers() {
  try {
    if (!fs.existsSync(OFFER_FILE)) return DEFAULT_OFFERS;
    const st = fs.lstatSync(OFFER_FILE);
    if (st.isSymbolicLink() || !st.isFile()) return DEFAULT_OFFERS;
    const raw = JSON.parse(fs.readFileSync(OFFER_FILE, "utf8"));
    if (!raw || typeof raw !== "object" || raw.partner !== "candy-ai") {
      return DEFAULT_OFFERS;
    }
    const chars = {};
    for (const slug of ALLOWED_CHARS) {
      const item = raw.characters && raw.characters[slug];
      chars[slug] = {
        tag: typeof item?.tag === "string" ? item.tag.slice(0, 24) : DEFAULT_OFFERS.characters[slug].tag,
        utmContent: slug,
      };
    }
    return {
      version: Number(raw.version) || 1,
      partner: "candy-ai",
      ctaLabel: typeof raw.ctaLabel === "string" ? raw.ctaLabel.slice(0, 40) : DEFAULT_OFFERS.ctaLabel,
      characters: chars,
    };
  } catch {
    return DEFAULT_OFFERS;
  }
}

module.exports = { loadCandyOffers, OFFER_FILE };
