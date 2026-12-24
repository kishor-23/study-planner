---
title: Architecture and sync
---

StudyPilot is an offline-first progressive web app. The browser handles the study interface, local queries, resource bookmarks, and review scheduling. The Worker serves the compiled app and handles internet-dependent account and sync requests. The docs are built as a separate static site.

```mermaid
flowchart LR
    Learner[Learner] --> PWA[React PWA]
    PWA <--> Local[(IndexedDB via Dexie)]
    SW[Workbox service worker] --> PWA
    PWA <-->|HTTPS account and sync| Worker[Cloudflare Worker / Hono]
    Worker -->|Static asset binding| Assets[Compiled React app]
    Worker <-->|OAuth through Better Auth| Google[Google]
    Worker <--> D1[(Cloudflare D1)]
    PWA -->|Play on request| Video[YouTube]
    PWA -->|Preview on request| Drive[Google Drive]
    Repo[GitHub repository] -->|App build| Worker
    Repo -->|Docs build| Pages[Cloudflare Pages / Docusaurus]
```

## Architecture and deployment slides

The deck explains the frontend, offline storage, Cloudflare services, and how StudyPilot is deployed.

<iframe
  src="https://docs.google.com/presentation/d/e/2PACX-1vTwfcz1IVH7JdcTb5-rth4tDeWjnH4iO3J8TjjScwbDDnODfy37E25uVtPXO8QjVgZSrPUW6Ort_dGq/pubembed?start=false&loop=false&delayms=3000"
  title="StudyPilot architecture and deployment presentation"
  loading="lazy"
  width="1280"
  height="749"
  style={{width: '100%', height: 'auto', aspectRatio: '1280 / 749', border: 0}}
  allowFullScreen
/>

[Open the presentation in Google Slides](https://docs.google.com/presentation/d/e/2PACX-1vTwfcz1IVH7JdcTb5-rth4tDeWjnH4iO3J8TjjScwbDDnODfy37E25uVtPXO8QjVgZSrPUW6Ort_dGq/pub)

## Offline edits and sync

The browser uses separate databases for guest and signed-in workspaces. A signed-in local edit writes the record and queues a pending mutation in the same IndexedDB transaction. The authenticated API scopes every sync request to the account behind the session. D1 retains the latest revision for each synced record.

```mermaid
sequenceDiagram
    actor Learner
    participant App as Browser app
    participant DB as IndexedDB
    participant API as Worker sync API
    participant Cloud as D1

    Learner->>App: Edit a study record
    App->>DB: Save record and queue mutation
    DB-->>App: Show saved local state
    Note over App,Cloud: Account session and connectivity are required for sync
    opt Initialize account storage
        App->>API: Pull initial records
        API->>Cloud: Read account records
        Cloud-->>API: Page of records
        API-->>App: Records and cursor
        App->>DB: Apply initial records
    end
    App->>API: Push pending mutations with base revisions
    API->>Cloud: Validate and apply changes
    alt Accepted or already applied
        API-->>App: Acknowledgement with saved revision
        App->>DB: Update revision and settle pending change
    else Conflict
        API-->>App: Current cloud record
        App->>DB: Keep conflict for user review
    end
    App->>API: Pull changes since the last cursor
    API->>Cloud: Read newer account records
    Cloud-->>API: Page of changes
    API-->>App: Changes and updated cursor
    App->>DB: Apply changes or record conflicts
```

- **Ordering.** The server assigns a sequence to accepted changes. A client cursor marks how far that device has pulled.
- **Retries.** Mutation IDs are stable for a retry. The server stores receipts to avoid applying a mutation twice.
- **Conflicts.** The server compares the mutation's base revision with the current cloud revision. The client exposes unresolved versions in the Account panel.
- **Deletion.** A deleted record is represented by a null-value record so that other devices can see the deletion.
- **Ownership.** The Worker checks the signed-in account for every sync request and validates referenced records in that owner's namespace. File blobs and the user's theme preference are device-local.

See the [database ER diagrams](database.mdx) and [sync API](api.md).
