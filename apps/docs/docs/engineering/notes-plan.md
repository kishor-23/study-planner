---
title: Notes design plan
---

## Learner experience

Add **Notes** under Knowledge and in the mobile More menu. Use the supplied pastel mockup as the visual reference. Desktop shows a searchable note list beside the editor and a collapsible outline panel. On mobile, the list opens a full-screen note editor with an outline and backlinks drawer. Use the existing Light, Dark, and accent tokens.

- **Capture.** New note opens an editable title and body immediately. Provide pinned notes, subject and tag filters, and local title and body search.
- **Organize.** Start with Markdown, a formatting toolbar, checklists, code blocks, and a heading outline. Add links to Study Materials, tasks, and other notes through a search picker. Expose local save status and Drive sync status independently.
- **Connect.** Add backlinks to each note, then a local graph of explicit note-to-note links. Start with the active note and its neighbors. Add workspace-wide filtering and an equivalent keyboard-accessible list.

## Data and storage

Store notes in a local IndexedDB store, scoped to the same guest or account as the active workspace. Each note has a stable ID, workspace ID, optional subject, title, Markdown body, tags, pinned state, timestamps, and stable IDs for internal links. Commit edits directly to IndexedDB as they are made, including before switching notes. Render Markdown without raw HTML and validate external links. Derive search, outlines, backlinks, and graph edges on-device. Include single-note Markdown export and a local notes backup.

Use a visible **StudyPilot Notes** folder in the learner's Google Drive for optional cloud storage. Save portable Markdown snapshots with versioned front matter. Workspace and note IDs in file metadata preserve lookup across renames. Keep an immutable snapshot per published version so parallel Drive writes can preserve both branches. Do not store note bodies in StudyPilot's D1 sync records. On workspace deletion, offer a notes export before removing local data and preserve the user's Drive files unless they separately confirm trashing them.

## Drive integration

1. Add **Connect Drive** as a separate consent flow using the Google Identity Services token model and [the Drive file scope](https://developers.google.com/workspace/drive/api/guides/api-specific-auth). Hold access tokens in memory. Identify the connected Drive account before reading or writing to it and keep its local sync queue separate from other Google accounts.
2. Set the public `VITE_GOOGLE_DRIVE_CLIENT_ID` build variable to a Google OAuth web client ID with the deployed app origin in **Authorized JavaScript origins**. Enable the Google Drive API in that Google Cloud project. The Notes toolbar shows **Connect Drive** only when the public client ID is configured. StudyPilot's existing sign-in setup stays separate.
3. Foreground sync compares the current local note to the Drive versions. Resolve linear remote edits into the local library and preserve concurrent versions as distinct Markdown files and local Drive copies. Prefer the current local draft when both devices edited it. Removing a local note preserves its Drive files. If the same content is already in Drive, reuse the existing snapshot.
4. Verify the connection and sync in two browsers using the same Drive account. Check expired access, reconnection, conflicts, and quota failures against real Google Drive before enabling this publicly. Local work stays available if sync fails. [Drive API usage limits](https://developers.google.com/workspace/drive/api/guides/limits)

## Delivery order

1. **Offline notes** with mobile and desktop UI, search, pins, subject filters, and Markdown export.
2. **Drive sync** verified across two browsers, with conflicts and quota failures that preserve edits.
3. **Note links and graph** with rename-safe links, backlinks, and a keyboard-accessible graph alternative.
4. **Optional summaries.** A learner starts a request from a bookmarked resource and approves the shared content. Start with an MCP client to avoid operator-paid model use. Preview and edit a draft before saving it as a note with the source link. If the assistant cannot access the source, ask the learner to provide an excerpt.

Notes and the graph should work without a model call. Drive storage uses the connected user's account and remains subject to Drive storage and API limits.
