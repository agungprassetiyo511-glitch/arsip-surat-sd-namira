/**
 * server.js — Server Lokal / LAN Sekolah (Zero Dependencies — Node.js bawaan)
 * Jalankan dengan: node server.js
 * - Menyajikan Website & PWA di http://localhost:3000 (dan IP LAN Wi-Fi sekolah)
 * - Menyediakan API Sinkronisasi di POST /api/sync agar Website & Android sinkron otomatis
 */
const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 3000;
const API_TOKEN = process.env.API_TOKEN || ''; // Opsional: set token keamanan
const WEB_DIR = path.resolve(__dirname, '../web');
const DATA_FILE = path.resolve(__dirname, 'data-arsip.json');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.pdf': 'application/pdf'
};

function readStore() {
  try {
    if (fs.existsSync(DATA_FILE)) {
      return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
    }
  } catch (err) {
    console.error('Gagal membaca data-arsip.json:', err.message);
  }
  return { letters: [], settings: null };
}

function writeStore(data) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2), 'utf8');
}

function sendJSON(res, status, obj) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization'
  });
  res.end(JSON.stringify(obj));
}

const server = http.createServer((req, res) => {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization'
    });
    return res.end();
  }

  const reqUrl = new URL(req.url, `http://${req.headers.host}`);

  if (reqUrl.pathname === '/api/health') {
    return sendJSON(res, 200, { ok: true, app: 'Arsip Surat SD Namira Kraksaan LAN Server' });
  }

  if (reqUrl.pathname === '/api/sync' && req.method === 'POST') {
    if (API_TOKEN && req.headers.authorization !== `Bearer ${API_TOKEN}`) {
      return sendJSON(res, 401, { ok: false, error: 'Token keamanan tidak valid.' });
    }

    let rawBody = '';
    req.on('data', (chunk) => {
      rawBody += chunk;
      if (rawBody.length > 25 * 1024 * 1024) {
        req.destroy();
      }
    });

    req.on('end', () => {
      try {
        const body = JSON.parse(rawBody || '{}');
        const store = readStore();
        const map = new Map((store.letters || []).map((l) => [l.id, l]));

        for (const item of body.letters || []) {
          if (!item || !item.id) continue;
          const existing = map.get(item.id);
          if (!existing || (item.updatedAt || '') > (existing.updatedAt || '')) {
            map.set(item.id, item);
          }
        }

        store.letters = Array.from(map.values());
        if (body.settings && typeof body.settings === 'object') {
          store.settings = body.settings;
        }
        writeStore(store);

        return sendJSON(res, 200, {
          ok: true,
          syncedAt: new Date().toISOString(),
          letters: store.letters
        });
      } catch (err) {
        return sendJSON(res, 400, { ok: false, error: err.message });
      }
    });
    return;
  }

  // Serve static web app files
  let relPath = reqUrl.pathname === '/' ? '/index.html' : decodeURIComponent(reqUrl.pathname);
  const fullPath = path.normalize(path.join(WEB_DIR, relPath));
  if (!fullPath.startsWith(WEB_DIR)) {
    res.writeHead(403);
    return res.end('Forbidden');
  }

  fs.readFile(fullPath, (err, content) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('404 Not Found');
    }
    const ext = path.extname(fullPath).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
    res.end(content);
  });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log('==============================================================');
  console.log('  Arsip Surat SD Namira Kraksaan — Server Web & Sync Aktif!');
  console.log(`  Buka di Browser : http://localhost:${PORT}`);
  console.log(`  URL Sync Android: http://<IP-KOMPUTER-INI>:${PORT}`);
  console.log('==============================================================');
});
