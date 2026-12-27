CREATE TABLE IF NOT EXISTS items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL COLLATE NOCASE UNIQUE,
  rare INTEGER NOT NULL DEFAULT 0,    -- 1: bought now and then (no effect on the order)
  usual INTEGER NOT NULL DEFAULT 1,   -- quantity it enters the list with
  qty INTEGER NOT NULL DEFAULT 0,     -- 0: not on the list
  taken INTEGER NOT NULL DEFAULT 0    -- 1: already in the trolley
);

-- One text for the whole list, so at most one row.
CREATE TABLE IF NOT EXISTS notes (id INTEGER PRIMARY KEY CHECK (id = 1), text TEXT NOT NULL);
