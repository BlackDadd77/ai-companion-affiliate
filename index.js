require('dotenv').config();
const { createCandyApiRouter } = require("./routes/candyApiRoutes");
const express = require('express');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '127.0.0.1';

const AFFILIATE_URL = (process.env.CANDY_AI_AFFILIATE_URL || '').trim();
const GA_MEASUREMENT_ID = (process.env.GA_MEASUREMENT_ID || '').trim();
const GA_API_SECRET = (process.env.GA_API_SECRET || '').trim();

const CHAR_PATH = path.join(__dirname, 'characters.json');
const HTML_PATH = path.join(__dirname, 'public', 'index.html');
const CLICKS_LOG_PATH = path.join(__dirname, 'clicks.log');

if (!AFFILIATE_URL) {
  console.error('RALAT: CANDY_AI_AFFILIATE_URL belum ditetapkan dalam .env');
  process.exit(1);
}

try {
  // Sahkan format URL afiliasi awal
  new URL(AFFILIATE_URL);
} catch (err) {
  console.error('RALAT: CANDY_AI_AFFILIATE_URL bukan URL yang sah:', err.message);
  process.exit(1);
}

function loadCharacters() {
  try {
    const raw = fs.readFileSync(CHAR_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    console.error('Gagal membaca characters.json:', err.message);
    return [];
  }
}

function findCharacterBySub(subId) {
  const chars = loadCharacters();
  return chars.find((c) => c && c.sub_id === subId) || null;
}

async function sendGa4Event(clientId, eventName, params = {}) {
  if (!GA_MEASUREMENT_ID || !GA_API_SECRET) return;

  const endpoint = `https://www.google-analytics.com/mp/collect?measurement_id=${encodeURIComponent(
    GA_MEASUREMENT_ID
  )}&api_secret=${encodeURIComponent(GA_API_SECRET)}`;

  const payload = {
    client_id: clientId || `${Date.now()}.${Math.floor(Math.random() * 1e9)}`,
    events: [
      {
        name: eventName,
        params: {
          engagement_time_msec: 100,
          ...params,
        },
      },
    ],
  };

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    clearTimeout(timer);
  } catch (err) {
    console.error('Gagal hantar acara ke GA4:', err.message);
  }
}

function logClick(meta) {
  const safeUa = String(meta.userAgent || 'unknown').replace(/[\r\n"]+/g, ' ').trim();
  const safeSub = String(meta.subId || 'adm_default').replace(/[\r\n|]+/g, '_');
  const safeChar = String(meta.character || 'general').replace(/[\r\n|]+/g, '_');
  const safeWf = String(meta.workflow || 'standard_redirect').replace(/[\r\n|]+/g, '_');
  const safeIp = String(meta.ip || 'unknown').replace(/[\r\n|]+/g, '');

  const line = `${new Date().toISOString()} | sub_id=${safeSub} | char=${safeChar} | workflow=${safeWf} | ip=${safeIp} | ua="${safeUa}"\n`;
  fs.appendFile(CLICKS_LOG_PATH, line, (err) => {
    if (err) console.error('Gagal tulis clicks.log:', err.message);
  });
}

function buildTargetUrl(subId) {
  const url = new URL(AFFILIATE_URL);
  if (subId) {
    url.searchParams.set('sub_id', subId);
  }
  return url.toString();
}

app.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    service: 'ai-companion-affiliate',
    port: PORT,
    characters_count: loadCharacters().length,
    ga4_enabled: Boolean(GA_MEASUREMENT_ID && GA_API_SECRET),
    timestamp: new Date().toISOString(),
  });
});

app.get('/api/characters', (req, res) => {
  res.json(loadCharacters());
});

app.get('/', (req, res) => {
  const characters = loadCharacters();

  fs.readFile(HTML_PATH, 'utf8', (err, html) => {
    if (err) {
      console.error('Gagal membaca public/index.html:', err.message);
      return res.status(500).send('Ralat memuatkan halaman.');
    }

    const safeJson = JSON.stringify(characters).replace(/</g, '\\u003c');
    const safeGaId = GA_MEASUREMENT_ID.replace(/["'<>]/g, '');

    const injected = html
      .replace(/__GA_MEASUREMENT_ID__/g, safeGaId)
      .replace(/__CHARACTERS_JSON__/g, safeJson);

    return res.type('html').send(injected);
  });
});

app.get('/go', async (req, res) => {
  const rawSub = req.query.sub ? String(req.query.sub) : 'adm_default';
  const subId = rawSub.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64) || 'adm_default';
  const clientId = (req.query.cid || `${Date.now()}.${Math.floor(Math.random() * 1e9)}`)
    .toString()
    .slice(0, 64);

  const forwarded = req.headers['x-forwarded-for'];
  const ip =
    (typeof forwarded === 'string' && forwarded.split(',')[0].trim()) ||
    req.socket?.remoteAddress ||
    'unknown';
  const userAgent = req.headers['user-agent'] || 'unknown';

  const matched = findCharacterBySub(subId);
  const characterName = matched ? matched.name : 'general';
  const workflowName = matched ? matched.workflow : 'standard_redirect';

  logClick({
    subId,
    character: characterName,
    workflow: workflowName,
    ip,
    userAgent,
  });

  await sendGa4Event(clientId, 'affiliate_click', {
    sub_id: subId,
    character_name: characterName,
    workflow: workflowName,
    destination: 'candy_ai',
  });

  const targetUrl = buildTargetUrl(subId);
  return res.redirect(302, targetUrl);
});

app.use(express.static(path.join(__dirname, 'public')));


app.use(express.json({ limit: "16kb" }));
app.use(createCandyApiRouter());

app.listen(PORT, HOST, () => {
  console.log(`Server Admin Master Studio aktif di http://${HOST}:${PORT}`);
});
