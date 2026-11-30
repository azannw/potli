# hisaab-remind

Cloudflare Worker for Hisaab. When member A taps "Remind" on member B, the app calls
`POST /remind` and this Worker sends B's phone a push through FCM HTTP v1.

No runtime dependencies: WebCrypto and fetch only.

## Deploy

Run these in `worker/`.

1. In the Firebase console open **Project settings > Service accounts** and click
   **Generate new private key**. A JSON file downloads. Keep it private and out of git;
   delete it once the secrets below are set.
2. `npm install`
3. `npx wrangler login`
4. `npx wrangler deploy`
   It prints a URL like `https://hisaab-remind.<your-subdomain>.workers.dev`.
5. Set three secrets (each command asks for the value):
   - `npx wrangler secret put FIREBASE_PROJECT_ID`: your Firebase project id.
   - `npx wrangler secret put FIREBASE_CLIENT_EMAIL`: `client_email` from the JSON, no quotes.
   - `npx wrangler secret put FIREBASE_PRIVATE_KEY`: `private_key` from the JSON, the whole
     `-----BEGIN PRIVATE KEY-----...-----END PRIVATE KEY-----` value. Escaped `\n` are fine.
6. Put the URL in the app's `src/config.ts` as `REMIND_URL`. The app calls `<url>/remind`.

The app's [`firestore.rules`](../firestore.rules) already has the two rules this needs:
`devices/{uid}` is write-only for its owner, and `reminders/*` is closed to apps. The
Worker uses the service account, which is not bound by the rules, to read devices and
read and write reminders.

## API

`POST /remind`

Headers: `Authorization: Bearer <Firebase Auth ID token>`, `Content-Type: application/json`

Body: `{ "gid": "ABCDEFGH2", "to": "m2", "amount": 414125 }`

- `gid`: group doc id, 9 chars from `ABCDEFGHJKLMNPQRSTUVWXYZ23456789`
- `to`: member id in the group (letters, digits, `-`; max 40)
- `amount`: paisa, integer, `0 < amount < 10^11`

Push sent to `to`: title `You owe <sender name> Rs 4,141.25`, body `<group name>`,
data `{ gid, type: "remind" }`, Android channel `reminders`, tag `remind-<gid>`.

| Status | Body | When |
| --- | --- | --- |
| 200 | `{"ok":true}` | Sent |
| 400 | `{"error":"bad-request"}` | Body is not valid |
| 400 | `{"error":"no-target"}` | `to` is not a member, or is the caller |
| 401 | `{"error":"bad-token"}` | ID token missing or not valid |
| 403 | `{"error":"not-member"}` | Caller is not a joined member of the group |
| 404 | `{"error":"no-group"}` | Group does not exist |
| 404 | `{"error":"not-found"}` | Any route other than `POST /remind` |
| 409 | `{"error":"not-joined"}` | `to` has not joined (no uid) |
| 409 | `{"error":"no-device"}` | `to` has no FCM token saved |
| 410 | `{"error":"no-device"}` | FCM says the saved token is dead |
| 429 | `{"error":"too-soon"}` | Same sender reminded the same member in this group less than 12 h ago (`Retry-After` header in seconds) |
| 502 | `{"error":"upstream"}` | A Google API failed |
| 500 | `{"error":"internal"}` | Anything else, for example secrets not set |

## Checks

```
npm run typecheck   # tsc --noEmit
npm run check       # offline self-check, fake Google endpoints, local RSA keys (Node 22.18+)
```

Logs: `npx wrangler tail`. Tokens and keys are never logged.
