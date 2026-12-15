# StudyPilot MCP connector

The connector lets Claude or an eligible ChatGPT workspace propose an interview plan through remote MCP. The assistant does the generation, and StudyPilot validates and applies the plan after review. No model API key is required by StudyPilot.

## What the first milestone covers

- A new or authorized existing workspace can receive topics, local Markdown notes, links, study tasks, calendar events, to-do cards, quizzes, and flashcard decks in one draft. StudyPilot shows the destination before applying the draft.
- The assistant sends a review link. In StudyPilot, open each section to see the proposed content, remove a section or edit the structured draft, then select **Apply study plan**. The app saves the records in one local transaction and syncs supported records through its existing account sync. Note bodies stay on the device after import.
- Drafts expire after 24 hours and are bound to the signed-in StudyPilot account. The review payload is removed on successful application, and expired rows are removed by scheduled cleanup. If the browser loses its connection after saving locally, retry from the same device. The draft receipt avoids a second import.
- **All workspaces** is an explicit choice on the connection approval screen. It lets the assistant list current and future synced workspaces, look up study summaries by workspace, and propose drafts for existing or new workspaces. Existing connections keep their original access. To switch an existing connection to All workspaces, disconnect it in **AI connector → Connections** and reconnect.
- The connector can check its own draft status. Device-only notes and quiz answers stay private. Individual update, completion, and deletion proposals are a follow-up milestone.

## Run locally

From `apps/web`, install dependencies with `npm ci`, then run `npm run test:connector`, `npm run check:worker`, and `npm run build`. Use `npm run test:connector:worker` to smoke-test both bundled Workers with local OAuth callback fixtures. Tests cover draft validation, the MCP tool contract, OAuth discovery and revocation at the resource boundary, D1 owner isolation, and idempotent draft handling. Real Google authorization and assistant connections are covered by the staging checklist below.

## Stage both Workers

1. Create a staging D1 database and an OAuth KV namespace. Keep the staging deployment independent from live study data. Copy `wrangler.mcp-app.example.jsonc` and `wrangler.mcp-auth.example.jsonc` to staging configs, replace the placeholder IDs, and use the same staging D1 binding and canonical app origin in both configs.
2. Register the staging app's Google OAuth callback at `https://<staging-app>/api/auth/callback/google`. Configure `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and the same staging `BETTER_AUTH_SECRET` as Worker secrets on both services. The consent Worker checks the StudyPilot session through the shared origin and is reachable through the app's service binding.
3. Apply D1 migrations to the staging database, including `0004_all_workspace_grants.sql` for All workspaces access. Build the web assets. Deploy the auth Worker first, then the app Worker. Enable `MCP_ENABLED` on both staging services. Keep production disabled until release checks pass.
4. Connect Claude and ChatGPT to `https://<staging-app>/api/mcp`. ChatGPT needs a workspace with custom MCP write access. Sign in to StudyPilot and select **All workspaces**, a specific workspace, or **New workspace drafts only** when prompted. Registering and refreshing a connector uses Cloudflare KV quota. Proposal and review calls use Workers and D1 quotas.

Use `/.well-known/oauth-authorization-server` and `/.well-known/oauth-protected-resource/api/mcp` on the staging app origin to inspect metadata. An unauthenticated request to `/api/mcp` should return an OAuth challenge. An authorized request should expose the proposal and read tools.

## Release checks

On each assistant, grant **All workspaces** and request a Full Stack Java interview plan from a redacted job description. Apply the plan and wait for workspace sync. Ask the assistant to add a quiz to that workspace by name using the same connection. Verify the draft destination and test revocation from **AI connector → Connections**. Confirm that other accounts' workspaces cannot be targeted, the draft link is private to the intended account, imported notes remain available offline, and a retry creates no duplicate records. Then measure the initial OAuth setup and a representative draft against the Workers, D1, and KV Free limits.

Use a staging account with no personal study data. Keep the production connector switched off until both clients can complete the actual write flow.
