/**
 * Cloudflare Worker REST API untuk Sinkronisasi Arsip Surat SD Namira Kraksaan
 * Binding D1: env.DB
 * Secret opsional: env.API_TOKEN (set via `npx wrangler secret put API_TOKEN`)
 */
export default {
  async fetch(request, env) {
    const corsHeaders = {
      'Access-Control-Allow-Origin': env.ALLOWED_ORIGIN || '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization'
    };

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders });
    }

    const url = new URL(request.url);

    // Health check
    if (url.pathname === '/' || url.pathname === '/api/health') {
      return Response.json(
        { ok: true, app: 'Arsip Surat SD Namira Kraksaan Sync API' },
        { headers: corsHeaders }
      );
    }

    // Optional Bearer token authentication
    if (env.API_TOKEN) {
      const auth = request.headers.get('Authorization') || '';
      if (auth !== `Bearer ${env.API_TOKEN}`) {
        return Response.json(
          { ok: false, error: 'Token keamanan tidak valid.' },
          { status: 401, headers: corsHeaders }
        );
      }
    }

    if (url.pathname === '/api/sync' && request.method === 'POST') {
      try {
        const body = await request.json();
        const incoming = Array.isArray(body.letters) ? body.letters : [];

        // Upsert incoming letters if newer than stored updated_at
        for (const item of incoming) {
          if (!item || !item.id) continue;
          const updatedAt = item.updatedAt || new Date().toISOString();
          const existing = await env.DB.prepare('SELECT updated_at FROM letters WHERE id = ?')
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
          }
        }

        if (body.settings && typeof body.settings === 'object') {
          await env.DB.prepare(
            `INSERT INTO school_settings (key, payload, updated_at)
             VALUES ('school_profile', ?, ?)
             ON CONFLICT(key) DO UPDATE SET payload = excluded.payload, updated_at = excluded.updated_at`
          )
            .bind(JSON.stringify(body.settings), new Date().toISOString())
            .run();
        }

        const { results } = await env.DB.prepare('SELECT payload FROM letters').all();
        const allLetters = (results || []).map((r) => JSON.parse(r.payload));

        return Response.json(
          { ok: true, syncedAt: new Date().toISOString(), letters: allLetters },
          { headers: corsHeaders }
        );
      } catch (err) {
        return Response.json(
          { ok: false, error: err.message || 'Gagal memproses sinkronisasi.' },
          { status: 500, headers: corsHeaders }
        );
      }
    }

    return Response.json(
      { ok: false, error: 'Endpoint tidak ditemukan.' },
      { status: 404, headers: corsHeaders }
    );
  }
};
