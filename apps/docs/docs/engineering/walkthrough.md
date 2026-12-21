---
title: How StudyPilot works, from click to cloud
---

Imagine adding “Review Java collections” on your laptop, closing it, and opening the planner on your phone. Three programs participate. React draws the interface in each browser. A browser **service worker** can serve cached application files when the network is unavailable. A **Cloudflare Worker** runs server code when Cloudflare receives an API request. Installing the progressive web app (PWA) gives the browser app its own launcher. Installation is optional. [MDN introduction to PWAs](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/What_is_a_progressive_web_app)

## Where a value lives

| Store | Example | Lifetime and reach |
| --- | --- | --- |
| JavaScript memory | An open dialog or a variable inside a request handler | Temporary. A reload or the end of a Worker instance can discard it. |
| Browser localStorage | Seasonal appearance flag | Small string values keyed by name and site origin. Survives a reload on this browser. |
| Browser IndexedDB | Task, note body, pending edit | Structured local database accessed through Dexie. Guest and account data have separate databases. Clearing site data can erase them. |
| Browser cache | Compiled scripts and styles | Workbox prepares the offline app shell. An initial online load is necessary. |
| Cloudflare D1 | Account session and synced task record | Persistent SQL database on Cloudflare. Other devices reach it through the authenticated Worker. |
| Workers KV | MCP OAuth provider state | Key-value storage bound to the authorization Worker. Study records belong in D1. |

**SQLite** is a relational database engine. A program can open a temporary SQLite database using `:memory:`, which disappears when its connection closes. StudyPilot uses D1's persistent SQLite-based storage in production. Wrangler can simulate D1 locally for development. Local Wrangler data and the remote production database are separate. [SQLite in-memory databases](https://www.sqlite.org/inmemorydb.html) · [Cloudflare D1](https://developers.cloudflare.com/d1/) · [IndexedDB](https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API) · [localStorage](https://developer.mozilla.org/en-US/docs/Web/API/Window/localStorage)

For a harmless experiment, change **Show animated seasonal banners**, then inspect the site's Local Storage in browser developer tools. Look for `studypilot-seasonal-banners`. Now create a guest task and inspect IndexedDB instead. Reload offline after the service worker has installed. The saved task can appear even though the browser cannot contact D1.

## How a request runs

**Serverless** means Cloudflare operates the machines and schedules the code. Hono is the JavaScript router inside the Worker. It matches a method and path to a handler. A *binding* is an object Cloudflare supplies to that handler, such as `env.DB`. The browser receives an HTTP response and never gets that binding. Here is a standalone teaching example of the same interfaces used in `apps/web/worker/index.ts`:

```ts
import { Hono } from 'hono'

const app = new Hono<{ Bindings: { DB: D1Database } }>()
app.get('/example', async c => {
  const row = await c.env.DB.prepare('SELECT 1 AS ready').first()
  return c.json(row) // {"ready":1}
})
export default app
```

In the real app, follow `GET /api/account` in that file first. Then follow `GET /api/sync` into `worker/sync.ts`. The read has this shape (simplified):

```sql
SELECT kind, id, revision, value, seq
FROM sync_records
WHERE owner = ? AND seq > ?
ORDER BY seq LIMIT 21;
```

The handler supplies the signed-in user's ID and the last cursor as bound parameters. A task's fields are serialized in the value column. Revision tracks edits to one record. Sequence orders changes for the pull feed. A null value communicates a deletion. See the [database diagrams](database.mdx), [Hono introduction](https://hono.dev/docs/) and [Workers bindings guide](https://developers.cloudflare.com/workers/runtime-apis/bindings/).

## From Google sign-in to a second device

1. The browser starts Google sign-in through Better Auth. Google asks the learner to choose an account and returns an authorization code to the registered app origin at `/api/auth/callback/google`.
2. Better Auth checks the login state and exchanges the code using the configured Google client. Its Drizzle adapter stores identity and session records in D1. The browser receives a StudyPilot session cookie. The account creation hook clears Google's access, refresh and ID tokens before storing the account. Inspect `worker/account.ts` and `worker/auth-schema.ts`.
3. Add the task. The browser commits the task and pending mutation locally. When connected, `src/cloudSync.ts` sends it to `POST /api/sync`. The server derives ownership from the session, validates the revision and references, and records the accepted change. A receipt lets the client retry a lost response safely.
4. Sign into the same account on the phone. Its browser requests changes after its own cursor and applies each page locally. A competing edit can require conflict review. Guest tasks stay in the guest database. See [accounts and sync](../guide/offline-and-sync.md) and the [request sequence diagram](architecture.md).

[Google web-server OAuth flow](https://developers.google.com/identity/protocols/oauth2/web-server) · [Better Auth Google provider](https://www.better-auth.com/docs/authentication/google)

## How a chat becomes a plan

The chat client calls the public app's `/api/mcp` endpoint. MCP (Model Context Protocol) gives assistants a standard way to discover and call tools. Google sign-in identifies the learner. A separate connector authorization grants the client permission to propose plans for the selected workspace scope. The app reaches the authorization Worker over its `MCP_AUTH` service binding. The authorization deployment also has an OAuth rate limiter. Review both production Wrangler configs when changing origins or bindings.

The assistant creates the draft content. The learner follows a review link, checks the destination, and applies it in StudyPilot. Supported records then follow the normal sync path. Draft notes become local notes on the importing device. For grant choices, expiry, revocation and client testing, see the [connector guide](mcp-connector.md) and [MCP introduction](https://modelcontextprotocol.io/docs/getting-started/intro).

## From source to the live site

A push to the configured production branch triggers Workers Builds. In `apps/web`, TypeScript checks the Worker and browser code, then Vite produces the browser bundle in `dist`. The deploy script applies pending D1 migrations and uses Wrangler to publish the main Worker with static assets. The MCP authorization Worker has its own deployment. Cloudflare Pages builds the Docusaurus site separately. A successful docs build therefore proves nothing about the app deployment.

Start locally with the [development guide](development.md). For a release, match the commit in Cloudflare's production deployment, load the public app, and check the account and cross-device tests in the [deployment guide](deployment.md). [Workers Builds](https://developers.cloudflare.com/workers/ci-cd/builds/) · [Workers Static Assets](https://developers.cloudflare.com/workers/static-assets/)
