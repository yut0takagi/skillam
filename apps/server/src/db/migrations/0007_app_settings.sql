-- Settings the user changes from the screen. One row per setting.
-- Today it holds only the folder the Skill catalog reads (key 'skillsRoot');
-- a key-value table keeps the next such setting from needing a migration.
CREATE TABLE app_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
