"use strict";

const fs = require("fs");
const path = require("path");

const ALLOWED_CHARS = new Set(["aira", "chloe", "elena", "maya", "zara", "default"]);
const BUFFER_FILE =
  process.env.AFFILIATE_CLICK_BUFFER ||
  path.join(process.env.HOME || "/tmp", ".pro_admin_data", "affiliate_clicks_buffer.json");

function normalizeCharacter(raw) {
  const slug = String(raw || "default").trim().toLowerCase().replace(/[^a-z0-9_-]/g, "");
  return ALLOWED_CHARS.has(slug) ? slug : "default";
}

function todayUtc() {
  return new Date().toISOString().slice(0, 10);
}

function readBuffer(filePath) {
  try {
    if (!fs.existsSync(filePath)) return { buckets: {} };
    const st = fs.lstatSync(filePath);
    if (st.isSymbolicLink() || !st.isFile()) return { buckets: {} };
    const parsed = JSON.parse(fs.readFileSync(filePath, "utf8"));
    return parsed && typeof parsed.buckets === "object" ? parsed : { buckets: {} };
  } catch {
    return { buckets: {} };
  }
}

function writeBufferAtomic(filePath, data) {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const tmp = `${filePath}.tmp.${process.pid}`;
  fs.writeFileSync(tmp, JSON.stringify(data), { mode: 0o600 });
  fs.renameSync(tmp, filePath);
  fs.chmodSync(filePath, 0o600);
}

function recordAffiliateClick({ partner = "candy-ai", character = "", enabled = false } = {}) {
  const safePartner = partner === "candy-ai" ? "candy-ai" : "other";
  const charSlug = normalizeCharacter(character);
  const day = todayUtc();
  const key = `${day}|${safePartner}|${charSlug}|${enabled ? 1 : 0}`;

  const state = readBuffer(BUFFER_FILE);
  state.buckets[key] = (Number(state.buckets[key]) || 0) + 1;
  writeBufferAtomic(BUFFER_FILE, state);

  return { ok: true, day, partner: safePartner, character: charSlug, enabled: Boolean(enabled) };
}

module.exports = { recordAffiliateClick, BUFFER_FILE };
