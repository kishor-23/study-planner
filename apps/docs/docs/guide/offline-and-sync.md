---
title: Accounts, offline use, and sync
---

## Guest and signed-in data

Guest data lives in IndexedDB in your current browser. Once the app has loaded online and the service worker is active, cached screens and local study records remain usable offline. Google sign-in, cloud sync, and online sources require a connection.

Signing in with Google opens a separate browser database for your account. To copy study data from guest mode, open **Account → Import from this device**, select the workspaces, and choose **Import selected**. Imported records sync when online. Open the same account on another device to retrieve the cloud copy.

## Sync status and conflicts

The account panel reports pending edits, authentication errors, and conflicts. A queued change stays local until it can be sent. If another device has changed the same record, review the versions and choose which to keep. Reconnect or sign in again if the account panel asks for it.

## Export and file storage

Use **Account → Export study data** to download a JSON copy. The export includes study records and extracted text. Original file blobs stay in the browser where they were imported. Download originals separately before clearing site data or moving devices. YouTube videos and web pages stay with their providers. StudyPilot saves their URLs.

See [architecture](../engineering/architecture.md) for the technical sync flow.
