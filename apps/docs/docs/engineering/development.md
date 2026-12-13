---
title: Local development
---

Use Node.js 24 and npm for the app and the documentation site. The app can also run on Node.js 22.12 and newer.

| Path | Responsibility |
|---|---|
| `apps/web/src` | React UI, local data, resource bookmarks, and sync client |
| `apps/web/shared` | Shared record validation and sync types |
| `apps/web/worker` | Hono API, authentication, D1 queries, and SQL migrations |
| `apps/docs` | Docusaurus site, guides, and Mermaid diagrams |

## Run the app

From the repository root:

```bash
cd apps/web
npm ci
npm run dev
```

Vite provides guest-mode development. To verify PWA behavior, build and preview the production bundle, load it once online, and wait for its service worker to activate before simulating offline mode.

## Run the Worker and local database

From `apps/web`:

```bash
npm run check:worker
npm run build
npx wrangler d1 migrations apply studypilot --local --config wrangler.accounts.jsonc
npm run dev:worker
```

Open `http://localhost:8787`. Guest mode works without OAuth credentials. To test Google sign-in, create a Google web OAuth client authorized for `http://localhost:8787/api/auth/callback/google`. Keep `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and `BETTER_AUTH_SECRET` in your ignored `.dev.vars` file. Use your own test account.

## Edit the documentation

From the repository root:

```bash
cd apps/docs
npm ci
npm start
```

Run `npm run build` before opening a pull request. Docusaurus checks internal links during the build. Review changed diagrams and navigation at phone and desktop widths.
