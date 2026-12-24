CREATE TABLE users (
  id TEXT PRIMARY KEY,
  provider TEXT NOT NULL,
  provider_id TEXT NOT NULL,
  name TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  UNIQUE (provider, provider_id)
);

CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);

-- One aquarium per user, so its fish are keyed by the owner.
CREATE TABLE fish (
  user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  id INTEGER NOT NULL,
  name TEXT NOT NULL,
  species TEXT NOT NULL,
  born_at INTEGER NOT NULL,
  last_fed_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, id)
);
