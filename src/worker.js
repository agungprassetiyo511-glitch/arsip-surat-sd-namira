/**
 * Cloudflare Worker Terpadu — Arsip Surat SD Namira Kraksaan
 * Menyajikan Website & PWA (env.ASSETS) + REST API Sinkronisasi D1 (env.DB)
 */

async function verifyBearerToken(authHeader, expectedToken) {
  if (!expectedToken) return true;
  const provided = (authHeader || '').startsWith('Bearer ')
    ? authHeader.slice(7).trim()
    : '';
  const encoder = new TextEncoder();
  const [providedHash, expectedHash] = await Promise.all([
    crypto.subtle.digest('SHA-256', encoder.encode(provided)),
    crypto.subtle.digest('SHA-256', encoder.encode(expectedToken))
  ]);
  return crypto.subtle.timingSafeEqual(providedHash, expectedHash);
}

function getCorsHeaders(env) {
  return {
    'Access-Control-Allow-Origin': env.ALLOWED_ORIGIN || '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization'
  };
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const corsHeaders = getCorsHeaders(env);

    // Non-API routes are served from Workers Static Assets (./web)
    if (!url.pathname.startsWith('/api/')) {
      if (env.ASSETS) {
        return env.ASSETS.fetch(request);
      }
      return Response.json(
        { ok: true, app: 'Arsip Surat SD Namira Kraksaan API' },
        { headers: corsHeaders }
      );
    }

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders });
    }

    if (url.pathname === '/api/health' && request.method === 'GET') {
      return Response.json(
        {
          ok: true,
          app: 'Arsip Surat SD Namira Kraksaan',
          storage: 'Cloudflare D1'
        },
        { headers: corsHeaders }
      );
    }

    if (url.pathname === '/api/sync' && request.method === 'POST') {
      try {
        if (env.API_TOKEN) {
          const valid = await verifyBearerToken(
            request.headers.get('Authorization'),
            env.API_TOKEN
          );
          if (!valid) {
            return Response.json(
              { ok: false, error: 'Token keamanan tidak valid.' },
              { status: 401, headers: corsHeaders }
            );
          }
        }

        const body = await request.json();
        const incoming = Array.isArray(body.letters) ? body.letters : [];
        let upsertedCount = 0;

        for (const item of incoming) {
          if (!item || typeof item.id !== 'string' || !item.id) continue;
          const updatedAt = item.updatedAt || new Date().toISOString();
          const existing = await env.DB.prepare(
            'SELECT updated_at FROM letters WHERE id = ?'
          )
            .bind(item.id)
            .first();

          if (!existing || updatedAt > existing.updated_at) {
            await env.DB.prepare(
              `INSERT INTO letters (id, kategori, nomor, tanggal, updated_at, deleted, payload)
               VALUES (?, ?, ?, ?, ?, ?, ?)
               ON CONFLICT(id) DO UPDATE SET
                 kategori = excluded.kategori,
                 nomor = excluded.nomor,
                 tanggal = excluded.tanggal,
                 updated_at = excluded.updated_at,
                 deleted = excluded.deleted,
                 payload = excluded.payload`
            )
              .bind(
                item.id,
                item.kategori || 'surat_masuk',
                item.nomor || '-',
                item.tanggal || '',
                updatedAt,
                item.deleted ? 1 : 0,
                JSON.stringify(item)
              )
              .run();
            upsertedCount++;
          }
        }

        if (body.settings && typeof body.settings === 'object') {
          const settingsUpdatedAt = body.settings.updatedAt || new Date().toISOString();
          const existingSettings = await env.DB.prepare(
            "SELECT updated_at FROM school_settings WHERE key = 'school_profile'"
          ).first();
          if (!existingSettings || settingsUpdatedAt >= existingSettings.updated_at) {
            await env.DB.prepare(
              `INSERT INTO school_settings (key, payload, updated_at)
               VALUES ('school_profile', ?, ?)
               ON CONFLICT(key) DO UPDATE SET
                 payload = excluded.payload,
                 updated_at = excluded.updated_at`
            )
              .bind(JSON.stringify(body.settings), settingsUpdatedAt)
              .run();
          }
        }

        const [{ results: letterRows }, settingsRow] = await Promise.all([
          env.DB.prepare('SELECT payload FROM letters').all(),
          env.DB.prepare(
            "SELECT payload FROM school_settings WHERE key = 'school_profile'"
          ).first()
        ]);

        const allLetters = (letterRows || []).map((r) => JSON.parse(r.payload));
        const remoteSettings = settingsRow ? JSON.parse(settingsRow.payload) : null;

        console.log(
          JSON.stringify({
            message: 'sync completed',
            incomingCount: incoming.length,
            upsertedCount,
            totalLetters: allLetters.length
          })
        );

        return Response.json(
          {
            ok: true,
            syncedAt: new Date().toISOString(),
            letters: allLetters,
            settings: remoteSettings
          },
          { headers: corsHeaders }
        );
      } catch (err) {
        console.error(
          JSON.stringify({
            message: 'sync failed',
            error: err instanceof Error ? err.message : String(err)
          })
        );
        return Response.json(
          { ok: false, error: 'Gagal memproses sinkronisasi database.' },
          { status: 500, headers: corsHeaders }
        );
      }
    }

    return Response.json(
      { ok: false, error: 'Endpoint API tidak ditemukan.' },
      { status: 404, headers: corsHeaders }
    );
  }
};
