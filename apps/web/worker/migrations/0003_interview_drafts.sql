CREATE TABLE interview_drafts (
  id TEXT PRIMARY KEY,
  owner TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  grant_id TEXT NOT NULL,
  workspace_id TEXT,
  payload TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'claimed', 'applied')),
  device TEXT,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX interview_drafts_owner_created ON interview_drafts(owner, created_at);
CREATE INDEX interview_drafts_expiry ON interview_drafts(expires_at);
CREATE TABLE mcp_grants (
  id TEXT PRIMARY KEY,
  owner TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  workspace_id TEXT,
  client_name TEXT NOT NULL DEFAULT 'Assistant',
  created_at INTEGER NOT NULL,
  revoked_at INTEGER
);
CREATE INDEX mcp_grants_owner ON mcp_grants(owner, created_at);
