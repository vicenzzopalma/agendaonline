-- Agenda pessoal: compromissos visíveis somente para o dono, separados da agenda compartilhada.
CREATE TABLE personal_events (
  id TEXT PRIMARY KEY NOT NULL,
  owner_id TEXT NOT NULL REFERENCES users(id),
  title TEXT NOT NULL,
  date TEXT NOT NULL,
  start TEXT NOT NULL,
  `end` TEXT NOT NULL,
  notes TEXT NOT NULL DEFAULT '',
  color TEXT NOT NULL DEFAULT 'gold',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX personal_events_owner_date ON personal_events(owner_id, date);
