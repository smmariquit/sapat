-- There is no diagnosis column on purpose.
CREATE TABLE IF NOT EXISTS certs (
  code TEXT PRIMARY KEY,
  patient_hash TEXT NOT NULL UNIQUE,
  desk_hash TEXT NOT NULL,
  patient TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('rest', 'fit')),
  date_from TEXT NOT NULL,
  date_to TEXT NOT NULL,
  restrictions TEXT NOT NULL,
  issued_at TEXT NOT NULL,
  revoked_at TEXT
);
CREATE INDEX IF NOT EXISTS certs_desk ON certs (desk_hash);
CREATE TABLE IF NOT EXISTS checks (
  id INTEGER PRIMARY KEY,
  code TEXT NOT NULL REFERENCES certs (code),
  viewer_hash TEXT NOT NULL,
  org TEXT NOT NULL,
  result TEXT NOT NULL,
  checked_at TEXT NOT NULL,
  request TEXT CHECK (request IN ('pending', 'approved', 'denied')),
  UNIQUE (code, viewer_hash)
);
