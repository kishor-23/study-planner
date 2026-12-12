---
title: Account and sync API
---

The React app calls the Worker on the same origin. Use the signed-in user's session cookie for authenticated routes. The account header on sync requests must match the session's user ID. POST sync also checks the request origin against `APP_ORIGIN`.

| Method and route | Behavior |
|---|---|
| GET `/api/account` | Returns `enabled` and `account`. A signed-in account includes ID, name, and expiry. Missing runtime bindings can appear by name. |
| GET or POST `/api/auth/*` | Better Auth routes, including Google sign-in, callback, and session handling. |
| GET `/api/sync?cursor=0` | Pulls study-record changes. The result has `records`, `cursor`, and `hasMore`. Pull again with the returned cursor until caught up. |
| POST `/api/sync` | Submits mutations and returns a result per mutation with status `saved`, `conflict`, or `dependency`. A dependency result can occur when a related record is missing or a relationship change is blocked. |

An unauthenticated or mismatched sync request receives HTTP 401. Malformed cursors or invalid mutation batches receive HTTP 400. A POST with the wrong origin receives HTTP 403. Auth and sync return HTTP 503 if the required runtime bindings are unavailable.

## Example account check

```bash
curl 'http://localhost:8787/api/account'
```

## Example sync pull

Use this structure from a signed-in session. Substitute the current account ID and a legitimate test session cookie.

```bash
curl 'http://localhost:8787/api/sync?cursor=0' \
  -H 'X-StudyPilot-Account: USER_ID' \
  -H 'Cookie: SESSION_COOKIE_NAME=SESSION_COOKIE_VALUE'
```

## Example sync mutation body

Send the JSON below to `POST /api/sync` with the account header, the session cookie, the matching `Origin`, and `Content-Type: application/json`. Use a new mutation ID for a new change and keep it stable when retrying.

```json
{
  "mutations": [
    {
      "mutationId": "5db9b4c7-a2c3-4fd5-a721-4e7f202d61d5",
      "kind": "workspaces",
      "id": "example-workspace",
      "base": 0,
      "value": {
        "id": "example-workspace",
        "name": "Exam preparation",
        "category": "Certification"
      }
    }
  ]
}
```

Use `base: 0` for a new record. Updates and deletions use the known current revision as their base. Set `value: null` to request deletion. The API accepts up to 20 mutations per batch and applies payload size checks. See [record kinds and relationships](database.mdx) for the supported model.
