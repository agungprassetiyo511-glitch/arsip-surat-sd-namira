-- Skema Database Cloudflare D1 (SQLite) untuk Arsip Surat SD Namira Kraksaan
CREATE TABLE IF NOT EXISTS letters (
  id TEXT PRIMARY KEY,
  kategori TEXT NOT NULL,
  nomor TEXT NOT NULL,
  tanggal TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted INTEGER NOT NULL DEFAULT 0,
  payload TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_letters_kategori ON letters(kategori);
CREATE INDEX IF NOT EXISTS idx_letters_tanggal ON letters(tanggal);
CREATE INDEX IF NOT EXISTS idx_letters_updated ON letters(updated_at);

CREATE TABLE IF NOT EXISTS school_settings (
  key TEXT PRIMARY KEY,
  payload TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
