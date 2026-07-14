-- D1 (SQLite at the edge)
CREATE TABLE IF NOT EXISTS links (
  slug       TEXT PRIMARY KEY,
  url        TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS clicks (
  id       INTEGER PRIMARY KEY AUTOINCREMENT,
  slug     TEXT NOT NULL,
  ts       INTEGER NOT NULL,
  country  TEXT,
  referer  TEXT,
  FOREIGN KEY (slug) REFERENCES links(slug) ON DELETE CASCADE
);

-- Analytics scan by link and by time, so index both.
CREATE INDEX IF NOT EXISTS clicks_slug_idx ON clicks(slug);
CREATE INDEX IF NOT EXISTS clicks_ts_idx   ON clicks(ts);
