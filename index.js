require('dotenv').config();
const express = require('express');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

const AFFILIATE_URL = process.env.CANDY_AI_AFFILIATE_URL;
const GA_MEASUREMENT_ID = process.env.GA_MEASUREMENT_ID;
const GA_API_SECRET = process.env.GA_API_SECRET;
const CHAR_PATH = path.join(__dirname, 'characters.json');

if (!AFFILIATE_URL) {
  console.error('RALAT: CANDY_AI_AFFILIATE_URL belum ditetapkan dalam .env');
  process.exit(1);
}

function loadCharacters() {
  try {
    const raw = fs.readFileSync(CHAR_PATH, 'utf8');
    return JSON.parse(raw);
  } catch (err) {
    console.error('Gagal membaca characters.json:', err.message);
    return [];
  }
}

function findCharacterBySub(subId) {
  const chars = loadCharacters();
  return chars.find((c) => c.sub_id === subId) || null;
}

async function sendGa4Event(clientId, eventName, params = {}) {
  if (!GA_MEASUREMENT_ID || !GA_API_SECRET) return;

  const endpoint = `https://www.google-analytics.com/mp/collect?measurement_id=${encodeURIComponent(
    GA_MEASUREMENT_ID
  )}&api_secret=${encodeURIComponent(GA_API_SECRET)}`;

  const payload = {
    client_id: clientId || '555.123456789',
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
    await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  } catch (err) {
    console.error('Gagal hantar acara ke GA4:', err.message);
  }
}

function logClick(meta) {
  const line = `${new Date().toISOString()} | sub_id=${meta.subId} | char=${meta.character} | workflow=${meta.workflow} | ip=${meta.ip} | ua="${meta.userAgent}"\n`;
  fs.appendFile(path.join(__dirname, 'clicks.log'), line, (err) => {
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

app.get('/api/characters', (req, res) => {
  res.json(loadCharacters());
});

app.get('/', (req, res) => {
  const htmlPath = path.join(__dirname, 'public', 'index.html');
  const characters = loadCharacters();

  fs.readFile(htmlPath, 'utf8', (err, html) => {
    if (err) {
      return res.status(500).send('Ralat memuatkan halaman.');
    }
    const safeJson = JSON.stringify(characters).replace(/</g, '\\u003c');
    const injected = html
      .replace(/__GA_MEASUREMENT_ID__/g, GA_MEASUREMENT_ID || '')
      .replace(/__CHARACTERS_JSON__/g, safeJson);

    res.type('html').send(injected);
  });
});

app.get('/go', async (req, res) => {
  const subId = (req.query.sub || 'adm_default').toString().slice(0, 64);
  const clientId = (req.query.cid || `${Date.now()}.${Math.floor(Math.random() * 1e9)}`).toString();
  const ip = req.headers['x-forwarded-for']?.split(',')[0]?.trim() || req.socket.remoteAddress || 'unknown';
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

app.listen(PORT, () => {
  console.log(`Server Admin Master Studio aktif di http://localhost:${PORT}`);
});
