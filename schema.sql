-- There is no diagnosis column on purpose.
CREATE TABLE IF NOT EXISTS certs (
  code TEXT PRIMARY KEY,
  patient_hash TEXT NOT NULL UNIQUE,
  desk TEXT NOT NULL,
  patient TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('rest', 'fit')),
  date_from TEXT NOT NULL,
  date_to TEXT NOT NULL,
  restrictions TEXT NOT NULL,
  issued_at TEXT NOT NULL,
  cancelled_at TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS certs_desk ON certs (desk, issued_at);
CREATE TABLE IF NOT EXISTS viewers (
  id INTEGER PRIMARY KEY,
  code TEXT NOT NULL REFERENCES certs (code) ON DELETE CASCADE,
  viewer_hash TEXT NOT NULL,
  org TEXT NOT NULL,
  request TEXT CHECK (request IN ('pending', 'approved', 'denied')),
  name_ok INTEGER,
  name_tries INTEGER NOT NULL DEFAULT 0,
  UNIQUE (code, viewer_hash)
);
CREATE TABLE IF NOT EXISTS looks (
  id INTEGER PRIMARY KEY,
  viewer_id INTEGER NOT NULL REFERENCES viewers (id) ON DELETE CASCADE,
  result TEXT NOT NULL,
  looked_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS looks_viewer ON looks (viewer_id, looked_at);
