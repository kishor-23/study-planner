# StudyPilot

StudyPilot is an offline study planner with a task dashboard, progress charts, and month, week, and agenda calendar views.

## Run locally

Use Node.js 22.12 or newer.

```sh
cd apps/web
npm ci
npm run dev
```

For offline testing, run `npm run build` and `npm run preview`. Load the app once online and allow the service worker to activate before going offline.

Tasks, subjects, and events are saved in the browser's IndexedDB. Dashboard sample data is available from **Load sample data** on an empty dashboard.

## Cloudflare Pages

Connect the GitHub repository in Cloudflare Pages and configure:

| Setting | Value |
| --- | --- |
| Production branch | `main` |
| Root directory | `apps/web` |
| Build command | `npm run build` |
| Build output directory | `dist` |

The app uses hash navigation, so each view can be bookmarked without configuring server-side routes.
