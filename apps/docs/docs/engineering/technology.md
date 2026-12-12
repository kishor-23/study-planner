---
title: Technology and design decisions
---

## Stack

| Technology | Role and why it fits |
|---|---|
| React and TypeScript | Compose the same interface for phones and desktops. TypeScript shares record definitions across the browser and Worker and catches type errors at build time. |
| Vite, Vite PWA, and Workbox | Build static assets and generate a service worker. A cached app shell makes repeat visits usable offline after an initial online load. |
| Dexie and IndexedDB | Keep structured study records and file blobs in the browser. Dexie provides transactions, indexes, migrations, and live React queries. |
| FullCalendar and Lucide | Provide desktop calendar views and consistent icons. Mobile uses a compact month and agenda suited to touch. |
| Hono and Cloudflare Workers | Serve static app assets and lightweight account and sync APIs from one origin. Hono supplies routing and middleware. Wrangler runs the Worker locally and publishes it. |
| Cloudflare D1 and SQLite | Managed relational storage without a separate database host, connection pool, or server to patch. D1 binds directly to the Worker. |
| Drizzle and Better Auth | Drizzle supplies the relational auth schema and database adapter. Better Auth handles sessions and Google OAuth. Sync queries use D1's prepared statements. |
| Zod | Validates sync envelopes and record shapes at the API boundary, including object size and acceptable material URL protocols. |
| PDF.js and Mammoth | Extract document text in the browser and avoid uploading originals for server-side conversion. |
| ts-fsrs | Updates a card's review schedule from recall ratings using the FSRS algorithm. |
| Docusaurus and Mermaid | Build these static guides from Markdown and MDX. Diagrams are versioned text that contributors can update in the same repository. |

## Architecture decisions

**Write to the browser first.** Planning and reviewing remain available offline, and guest mode works without accounts. The trade-off is that browser storage is device-specific and can be cleared. Signed-in sync and JSON export give users recovery options.

**Use one Worker and one application origin.** The browser loads assets and calls the API at the same origin. This simplifies cookies, Google OAuth callback configuration, and deployment. Asset builds and API changes currently share the Worker release.

**Store study data in a versioned record table.** A common envelope lets the same push/pull protocol handle nine study record types, including deletes and retries. The Worker checks domain references in JSON, so domain reports and integrity checks require more application logic than a fully normalized set of SQL tables. See [database design](database.mdx) for both ER diagrams.

**Keep original files local.** Browser extraction avoids file-hosting and server parsing costs. A second device can sync the extracted text and metadata, while the original file remains on the source device.

**Keep the operating target at ₹0 within free-tier allowances.** Workers, D1, and static Pages hosting fit the target for a small deployment. Quotas still apply and can change. Use the official limits when planning capacity. [Workers limits](https://developers.cloudflare.com/workers/platform/limits/) · [D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/) · [Pages limits](https://developers.cloudflare.com/pages/platform/limits/)
