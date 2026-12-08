CREATE TABLE IF NOT EXISTS caravans (
  id TEXT PRIMARY KEY,
  province TEXT NOT NULL,
  name TEXT NOT NULL,
  manager_name TEXT,
  manager_phone TEXT,
  hotel_makkah TEXT,
  hotel_madinah TEXT,
  created_at TEXT NOT NULL,
  UNIQUE (province, name)
);

CREATE TABLE IF NOT EXISTS invites (
  code TEXT PRIMARY KEY,
  caravan_id TEXT NOT NULL REFERENCES caravans(id),
  gender TEXT NOT NULL,
  name TEXT,
  phone TEXT,
  created_by TEXT,
  created_at TEXT NOT NULL,
  used_by TEXT REFERENCES users(id),
  used_at TEXT
);

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL UNIQUE COLLATE NOCASE,
  name TEXT NOT NULL,
  phone TEXT,
  email TEXT,
  role TEXT NOT NULL,
  pass_hash TEXT NOT NULL,
  salt TEXT NOT NULL,
  caravan_id TEXT REFERENCES caravans(id),
  gender TEXT,
  created_at TEXT NOT NULL,
  bale_chat_id TEXT,
  must_change INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  expires_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS reports (
  id TEXT PRIMARY KEY,
  province TEXT NOT NULL,
  caravan TEXT NOT NULL,
  region TEXT NOT NULL,
  type TEXT NOT NULL,
  category TEXT,
  stage TEXT,
  urgent INTEGER NOT NULL DEFAULT 0,
  hotel TEXT,
  description TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  assigned_to TEXT NOT NULL,
  created_by TEXT NOT NULL REFERENCES users(id),
  reply TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  report_id TEXT NOT NULL REFERENCES reports(id),
  at TEXT NOT NULL,
  by_name TEXT NOT NULL,
  role TEXT NOT NULL,
  action TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS regions (
  id TEXT PRIMARY KEY,
  city TEXT NOT NULL,
  name TEXT NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE (city, name)
);

CREATE TABLE IF NOT EXISTS bale_links (
  code TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  expires_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS password_resets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL REFERENCES users(id),
  pass_hash TEXT NOT NULL,
  salt TEXT NOT NULL,
  used INTEGER NOT NULL DEFAULT 0,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_resets_user ON password_resets(user_id);
CREATE INDEX IF NOT EXISTS idx_reports_assigned ON reports(assigned_to);
CREATE INDEX IF NOT EXISTS idx_reports_creator ON reports(created_by);
CREATE INDEX IF NOT EXISTS idx_history_report ON history(report_id);
CREATE INDEX IF NOT EXISTS idx_users_caravan ON users(caravan_id);
