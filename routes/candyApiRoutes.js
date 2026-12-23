"use strict";

const express = require("express");
const { buildPartnerCatalog, handleAffiliateRedirect } = require("./candyPartner");
const { createSimpleRateLimit } = require("../middleware/simpleRateLimit");

const ALLOWED_CHARACTERS = new Set(["aira", "chloe", "elena", "maya", "zara"]);

function normalizeAndValidateCharacter(raw) {
  if (raw === undefined || raw === null || raw === "") {
    return { valid: true, value: "" };
  }
  const slug = String(raw).trim().toLowerCase();
  if (!/^[a-z0-9_-]{1,24}$/.test(slug) || !ALLOWED_CHARACTERS.has(slug)) {
    return { valid: false, value: "" };
  }
  return { valid: true, value: slug };
}

function createCandyApiRouter() {
  const router = express.Router();

  const catalogLimiter = createSimpleRateLimit({
    windowMs: 60_000,
    maxRequests: 60,
    prefix: "candy_catalog",
  });

  const clickLimiter = createSimpleRateLimit({
    windowMs: 60_000,
    maxRequests: 20,
    prefix: "candy_click",
  });

  // GET /api/partners/candy
  router.get("/api/partners/candy", catalogLimiter, async (req, res) => {
    const check = normalizeAndValidateCharacter(req.query?.character);
    if (!check.valid) {
      return res.status(400).json({
        ok: false,
        error: "invalid_character",
        allowed: Array.from(ALLOWED_CHARACTERS),
      });
    }

    const includeHealth = String(req.query?.health || "") === "1";
    const catalog = await buildPartnerCatalog({ includeHealth });

    if (check.value) {
      const card = catalog.cards.find((c) => c.character === check.value) || null;
      return res.json({
        ok: true,
        partner: catalog.partner,
        enabled: catalog.enabled,
        reason: catalog.reason,
        health: catalog.health,
        card,
      });
    }

    return res.json({ ok: true, ...catalog });
  });

  // POST /api/partners/candy/click
  router.post("/api/partners/candy/click", clickLimiter, (req, res) => {
    const body = req.body && typeof req.body === "object" ? req.body : {};
    const check = normalizeAndValidateCharacter(body.character ?? req.query?.character);
    if (!check.valid) {
      return res.status(400).json({
        ok: false,
        error: "invalid_character",
        allowed: Array.from(ALLOWED_CHARACTERS),
      });
    }

    const result = handleAffiliateRedirect({ character: check.value || "aira" });
    return res.status(result.allowed ? 200 : 202).json({
      ok: true,
      partner: "candy-ai",
      character: check.value || "aira",
      allowed: result.allowed,
      url: result.url,
      telemetry: result.telemetry,
    });
  });

  return router;
}

module.exports = { createCandyApiRouter, ALLOWED_CHARACTERS };
