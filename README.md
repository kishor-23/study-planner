# StudyPilot — Offline Study Planner

StudyPilot brings your tasks, calendar, and progress into one place. Start as a guest and study offline, or sign in to sync study records across devices.

<p align="center">
  <img src="https://study-pilot-landing.itskishor.workers.dev/brand-mark.svg" alt="StudyPilot logo" width="72">
</p>

## 🔗 Quick Links

- 🌐 **Live App** · [Open StudyPilot](https://study-pilot.itskishor.workers.dev/)
- 📚 **Documentation** · [Read the StudyPilot guides](https://study-pilot-docs.itskishor.workers.dev/)
- 🎬 **Video Tour** · [Watch on YouTube](https://youtu.be/d8ncuK2xUYA)
- 📊 **Project Presentation** · [View the StudyPilot slides](https://docs.google.com/presentation/d/1fqFAp7R65s_LRHFmcOtZQM1OZOTSe6Hf4xIa0st19u0/edit?usp=sharing)

---

## 🎬 App Intro Video

[![StudyPilot app walkthrough](https://i.ytimg.com/vi/d8ncuK2xUYA/maxresdefault.jpg)](https://youtu.be/d8ncuK2xUYA)

---

## ✨ Key Features

- **Study calendar** · See what’s coming up in month, week, or agenda view.
- **Task dashboard** · Manage tasks and track your progress over time.
- **Offline study** · Keep working after the app has loaded online and finished setting up.
- **Sync and backups** · Sync study records with an account or export workspaces to JSON.

---

## 🛠️ Tech Stack

- **Web app** · React, TypeScript, and Vite
- **Offline storage** · IndexedDB with Dexie
- **Backend and account sync** · Hono, Cloudflare Workers, and D1
- **Documentation** · Docusaurus

---

## 💻 Run Locally

Requires **Node.js 22.12 or newer**.

```sh
cd apps/web
npm ci
npm run dev
```

For offline testing, run `npm run build` and `npm run preview`. Load the app online once and let the service worker activate before going offline.

## Accounts and backups

Guest work stays in IndexedDB. A signed-in account has a separate browser database and syncs study records to Cloudflare D1. Under **Account**, use **Backup local** and **Import / restore data** to back up or restore selected workspaces. Files in Study Materials stay on the device where you added them.

## 📖 Developer Documentation

The [StudyPilot docs](https://study-pilot-docs.itskishor.workers.dev/) cover architecture, database diagrams, the API, and deployment. To run the docs locally, go to `apps/docs`, run `npm ci`, then `npm start`. See the [deployment guide](apps/docs/docs/engineering/deployment.md) for Cloudflare Pages settings.

### Run the Worker locally

From `apps/web`, build the app and create the local database.

```sh
npm run build
npx wrangler d1 migrations apply DB --local --config wrangler.accounts.jsonc
npm run dev:worker
```

Guest mode is available at `http://localhost:8787` without credentials. To test real Google OAuth locally, use a Google OAuth web client authorized for `http://localhost:8787/api/auth/callback/google`. Add `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and a strong `BETTER_AUTH_SECRET` to your ignored `.dev.vars` file.

### Enable accounts on Cloudflare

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

## ☕ Support StudyPilot

If StudyPilot helps you stay on track and you’d like to support its development, you can [buy me a coffee](https://www.buymeacoffee.com/kishor_23). For UPI, you can [buy me a chai](https://www.buymeachai.in/kishorL). Bug reports and feedback are welcome too.

## 📄 License

[GNU Affero General Public License v3.0](LICENSE)
