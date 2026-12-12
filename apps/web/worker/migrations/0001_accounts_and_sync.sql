CREATE TABLE "user" (
  id TEXT PRIMARY KEY NOT NULL, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE,
  email_verified INTEGER NOT NULL, image TEXT, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
);
CREATE TABLE "session" (
  id TEXT PRIMARY KEY NOT NULL, expires_at INTEGER NOT NULL, token TEXT NOT NULL UNIQUE,
  created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, ip_address TEXT, user_agent TEXT,
  user_id TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE
);
CREATE INDEX session_user ON "session"(user_id);
CREATE TABLE account (
  id TEXT PRIMARY KEY NOT NULL, account_id TEXT NOT NULL, provider_id TEXT NOT NULL,
  user_id TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  access_token TEXT, refresh_token TEXT, id_token TEXT, access_token_expires_at INTEGER,
  refresh_token_expires_at INTEGER, scope TEXT, password TEXT, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
);
CREATE UNIQUE INDEX google_account ON account(provider_id, account_id);
CREATE INDEX account_user ON account(user_id);
CREATE TABLE verification (
  id TEXT PRIMARY KEY NOT NULL, identifier TEXT NOT NULL, value TEXT NOT NULL,
  expires_at INTEGER NOT NULL, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
);
CREATE INDEX verification_identifier ON verification(identifier);

CREATE TABLE sync_receipts (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  owner TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  mutation_id TEXT NOT NULL,
  revision INTEGER NOT NULL,
  UNIQUE(owner, mutation_id)
);
CREATE TABLE sync_records (
  owner TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  id TEXT NOT NULL,
  revision INTEGER NOT NULL,
  mutation_id TEXT NOT NULL,
  seq INTEGER NOT NULL DEFAULT 0,
  value TEXT,
  PRIMARY KEY(owner, kind, id)
);
CREATE INDEX owner_changes ON sync_records(owner, seq);
CREATE INDEX record_links ON sync_records(owner, kind, json_extract(value, '$.deckId'), json_extract(value, '$.quizId')) WHERE value IS NOT NULL;
CREATE INDEX quiz_material ON sync_records(owner, json_extract(value, '$.materialId')) WHERE value IS NOT NULL AND kind = 'quizzes';

CREATE TRIGGER sync_insert AFTER INSERT ON sync_records BEGIN
  INSERT INTO sync_receipts (owner, mutation_id, revision) VALUES (NEW.owner, NEW.mutation_id, NEW.revision);
  UPDATE sync_records SET seq = last_insert_rowid() WHERE owner = NEW.owner AND kind = NEW.kind AND id = NEW.id;
END;
CREATE TRIGGER sync_update AFTER UPDATE OF mutation_id ON sync_records BEGIN
  INSERT INTO sync_receipts (owner, mutation_id, revision) VALUES (NEW.owner, NEW.mutation_id, NEW.revision);
  UPDATE sync_records SET seq = last_insert_rowid() WHERE owner = NEW.owner AND kind = NEW.kind AND id = NEW.id;
END;
