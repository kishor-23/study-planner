ALTER TABLE mcp_grants ADD COLUMN all_workspaces INTEGER NOT NULL DEFAULT 0
  CHECK (all_workspaces IN (0, 1) AND (all_workspaces = 0 OR workspace_id IS NULL));
