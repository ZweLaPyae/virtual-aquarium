-- What broke and when. It never holds who was using the site.
CREATE TABLE errors (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at INTEGER NOT NULL,
  source TEXT NOT NULL,
  message TEXT NOT NULL
);

-- The last weather reading, so most visits need no call to the weather service.
CREATE TABLE weather (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  sky TEXT,
  fetched_at INTEGER,
  tried_at INTEGER NOT NULL
);
