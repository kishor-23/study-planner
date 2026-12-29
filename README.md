# StudyPilot

StudyPilot is an offline study planner with a task dashboard, progress charts, and month, week, and agenda calendar views.

**Live app** · [Open StudyPilot](https://study-pilot.itskishor.workers.dev/)

## 🎬 App Intro Video

<a href="https://youtu.be/d8ncuK2xUYA">
  <img src="https://i.ytimg.com/vi/d8ncuK2xUYA/maxresdefault.jpg" alt="Watch the StudyPilot app intro on YouTube" width="100%">
</a>

> 📺 **Watch on YouTube**  
> [https://youtu.be/d8ncuK2xUYA](https://youtu.be/d8ncuK2xUYA)

## Documentation

The [StudyPilot guides](apps/docs/docs/index.mdx) cover the app, architecture, database ER diagrams, API, and deployment. Run the Docusaurus site locally with `cd apps/docs`, `npm ci`, and `npm start`. See the [deployment guide](apps/docs/docs/engineering/deployment.md) for Cloudflare Pages settings.

## Run locally

Use Node.js 22.12 or newer.

```sh
cd apps/web
npm ci
npm run dev
```

For offline testing, run `npm run build` and `npm run preview`. Load the app once online and allow the service worker to activate before going offline.

## Accounts and offline storage

Guests can continue using the app in IndexedDB. A signed-in account has its own browser database and syncs study records to Cloudflare D1. Guests and signed-in users can use **Account → Backup local** to download selected workspaces and **Import / restore data** to restore selected workspaces from a JSON backup. Original files remain available through Study Materials on the device where they were added.

## Run the Worker locally

From `apps/web`, build the app and create the local database.

```sh
npm run build
npx wrangler d1 migrations apply DB --local --config wrangler.accounts.jsonc
npm run dev:worker
```

Guest mode is available at `http://localhost:8787` without credentials. To test real Google OAuth locally, use a Google OAuth web client authorized for `http://localhost:8787/api/auth/callback/google`. Add `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and a strong `BETTER_AUTH_SECRET` to your ignored `.dev.vars` file.

## Enable accounts on Cloudflare

1. In `apps/web/wrangler.accounts.jsonc`, set the name of your Worker, set `APP_ORIGIN` to your deployment origin without a trailing slash, and configure the `DB` binding with the name and ID of your D1 database. Use a database in the same Cloudflare account as your Worker.
2. Create a Google OAuth **Web application** client. Set the OAuth audience to Testing and add the initial test users. Register the following callback using your own Worker name and Cloudflare subdomain:

   ```text
   https://YOUR-WORKER.YOUR-SUBDOMAIN.workers.dev/api/auth/callback/google
   ```

3. Add `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and `BETTER_AUTH_SECRET` to your Worker. Keep the Better Auth secret stable so existing sessions can be verified. If all three entries are supplied through Workers Builds, the deploy command uploads them as encrypted runtime bindings. Rotate the values in the same place you configured them.
4. From `apps/web`, run `npm run check:worker` and apply the migration once with `npx wrangler d1 migrations apply DB --remote --config wrangler.accounts.jsonc`.
5. In Workers Builds, keep the root at `apps/web`, set the build command to `npm run check:worker && npm run build`, and set the deployment command to `npm run deploy:accounts`. This uses the single Worker for both assets and `/api/*`. The older static-assets deployment command should be replaced when the D1 binding is ready.
6. Test first-time sign-in and restore on a second device with Google test users. Check Worker CPU and D1 rows read and written during a representative sync before moving the OAuth audience to production.

D1 keeps synced records across devices. An export gives you a copy independent of the account or Cloudflare deployment. Open the Account panel for pending changes and conflicts. Guest mode works with account credentials absent.

## Support StudyPilot

If StudyPilot helps you stay on track and you’d like to support its development, you can [buy me a coffee](https://www.buymeacoffee.com/kishor_23). For UPI, you can [buy me a chai](https://www.buymeachai.in/kishorL). Bug reports and feedback are welcome too.
