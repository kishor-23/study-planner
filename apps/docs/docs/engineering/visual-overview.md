---
title: StudyPilot at a glance
---

StudyPilot saves edits on your device first. When you're signed in and online, it syncs supported study records so they can appear on your other devices.

## Architecture

```mermaid
flowchart LR
  Learner --> Browser["React PWA · laptop or phone"]
  Browser <--> Local["IndexedDB · study data and pending edits"]
  Cache["Service worker · offline app files"] --> Browser
  Browser <-->|"Sign-in and sync"| App["Cloudflare app Worker · Hono"]
  App <-->|"Google sign-in"| Google
  App <--> D1[("D1 · accounts and synced data")]
  Chat["AI assistant"] -->|"MCP tools"| App
  App -->|"Service binding"| Auth["MCP authorization Worker"]
  Auth <--> KV[("Workers KV · OAuth state")]
  Auth --> D1
```

## Database schema

```mermaid
flowchart TB
  subgraph Cloud["Cloudflare D1"]
    User["user · StudyPilot identity"]
    User --> Sessions["session · active logins"]
    User --> Accounts["account · linked Google identity"]
    User --> Records["sync_records · owner + kind + ID<br/>JSON value, revision and sequence"]
    User --> Receipts["sync_receipts · accepted mutation IDs"]
    User --> MCP["mcp_grants and interview_drafts"]
    User --> Focus["focus_notifications"]
    Verify["verification · temporary auth data"]
  end
  subgraph Device["Browser IndexedDB"]
    Workspace["Workspace"]
    Workspace --> Topics["Topics, tasks, events and to-do cards"]
    Workspace --> Practice["Quiz and flashcard data"]
    Workspace --> Notes["Notes and original file blobs · device-local"]
    Workspace --> Queue["Pending changes awaiting sync"]
  end
  Queue -.->|"Supported records, via the Worker"| Records
```

Arrows show ownership or grouping. The [database reference](database.mdx) has the detailed relationships and keys. Tasks and other synced entities share the `sync_records` table, where `kind` identifies the entity type.

## Workflow from open to sync

```mermaid
flowchart TD
  Open["1 · Open StudyPilot"] --> Mode{"Guest or signed in?"}
  Mode -->|Guest| Edit["2 · Create or edit a study item"]
  Mode -->|Sign in| Login["Google returns to StudyPilot<br/>and StudyPilot establishes a session"]
  Login --> Edit
  Chat["Optional · Ask an AI assistant for a plan"] --> Draft["Review and apply the draft in StudyPilot"]
  Draft --> Save
  Edit --> Save["3 · Save to IndexedDB"]
  Save --> Online{"Signed in and online?"}
  Online -->|No| Offline["Keep working locally<br/>Signed-in edits wait in the sync queue"]
  Online -->|Yes| Push["4 · Send queued edits to the Worker"]
  Push --> Check{"Does the edit match the cloud revision?"}
  Check -->|Yes| Cloud["5 · Write the accepted record to D1"]
  Check -->|Conflict| Review["Review the versions in Account"]
  Cloud --> Pull["6 · Other signed-in devices pull changes"]
```

See the [developer walkthrough](walkthrough.md) for code examples and the [architecture guide](architecture.md) for sync retries and conflicts.
