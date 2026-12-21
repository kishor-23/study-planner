---
title: Deployment and operations
---

StudyPilot uses two production Workers, the public app and its MCP authorization service. **Workers Builds** publishes Worker deployments. **Cloudflare Pages** builds the static documentation separately.

## StudyPilot app

### Configure D1 and Google OAuth

1. Create a D1 database in the same Cloudflare account as your Worker. Set `DB`, the database ID, and your app origin in `apps/web/wrangler.accounts.jsonc`. Match the Worker name to the Cloudflare project.
2. In Google Cloud, create a **Web application** OAuth client. While the consent screen is in Testing, add the people who should be able to sign in as test users. Register the exact callback for your Worker. For example:
   ```text
   https://YOUR-WORKER.YOUR-SUBDOMAIN.workers.dev/api/auth/callback/google
   ```
3. Configure `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and `BETTER_AUTH_SECRET` for the Worker. Keep the secret values out of source control. The deployment helper can upload all three as encrypted bindings if supplied by Workers Builds. Keep the Better Auth secret stable across routine deployments.
4. Review pending migrations and apply them to the intended database before deploying an app version that requires them. From `apps/web`, with Wrangler authenticated:
   ```bash
   npx wrangler d1 migrations apply studypilot --remote --config wrangler.accounts.jsonc
   ```

### Configure Workers Builds

| Setting | Value |
|---|---|
| Repository and branch | StudyPilot repository, `main` |
| Root directory | `apps/web` |
| Build command | `npm run check:worker && npm run build` |
| Deploy command | `npm run deploy:accounts` |

Wrangler publishes the Worker and compiled assets together. The Worker handles `/api/*` and serves the app's static assets using the asset binding.

### Verify and troubleshoot

- **After deployment:** open the app, check guest mode, and request `/api/account`. Test Google sign-in and verify one newly edited study record appears on another browser signed in to the same account.
- **Google sign-in is unavailable:** check `/api/account` for missing binding names. Confirm the values are configured on the deployed Worker and the redirect URI matches the live hostname exactly.
- **An older UI still appears:** check the deployed version in Cloudflare, open the app online, and choose **Reload app** if an update is offered. Export local data and download original files before troubleshooting by clearing browser storage.
- **Sync is delayed:** check that the account is signed in and connected, then inspect pending changes and conflicts in the account panel. Review Worker logs and D1 usage for API errors or limits.
- **Rollback:** select a known-good version in Workers & Pages and roll back the deployment after checking schema compatibility. Worker versions and D1 migrations are separate. Review the database recovery options before any data rollback. [Workers rollbacks](https://developers.cloudflare.com/workers/configuration/versions-and-deployments/rollbacks/) · [D1 Time Travel](https://developers.cloudflare.com/d1/reference/time-travel/)

## Documentation site

Create a separate **Pages** project using Git integration. Connect the same GitHub repository and use these settings:

| Setting | Value |
|---|---|
| Production branch | `main` |
| Root directory | `apps/docs` |
| Build command | `npm run build` |
| Build output directory | `build` |
| Node version | 24 via `.node-version` |
| Preview deployments | Enable for non-production branches |

Use the project's assigned `pages.dev` URL. The Docusaurus default assumes the project is called `studypilot-docs`. Set the public build variable `DOCS_SITE_URL` if Cloudflare assigns a different URL or when moving to a custom domain. Pages requires no app OAuth secrets or D1 binding. GitHub Actions checks docs builds, and Pages publishes them independently.

Check a branch preview, then open the public homepage and a direct nested route such as `/engineering/database`. Confirm both Mermaid ER diagrams render, theme switching works, and **Open StudyPilot** leads to the app. The Pages dashboard can roll back the docs deployment separately. [Cloudflare Pages Git integration](https://developers.cloudflare.com/pages/configuration/git-integration/) · [Build settings](https://developers.cloudflare.com/pages/configuration/build-configuration/)
