# hisaab-remind

Cloudflare Worker that sends reminder notifications for Potli. The app calls `POST /remind`. The Worker sends a push to the person who owes money through Firebase Cloud Messaging.

## Deploy

Do these steps in `worker/`.

1. In the Firebase console, go to Project settings > Service accounts. Click "Generate new private key".
2. Run `npm install`.
3. Run `npx wrangler login`.
4. Run `npx wrangler deploy`. Keep the URL that it shows.
5. Set the secrets. Each command asks for the value.
   - `npx wrangler secret put FIREBASE_PROJECT_ID`: the Firebase project ID.
   - `npx wrangler secret put FIREBASE_CLIENT_EMAIL`: `client_email` from the key file.
   - `npx wrangler secret put FIREBASE_PRIVATE_KEY`: `private_key` from the key file.
6. Delete the key file.
7. Set the URL as `REMIND_URL` in the app's `src/config.ts`.

## API

`POST /remind`

Headers: `Authorization: Bearer <Firebase ID token>`, `Content-Type: application/json`

Body: `{ "gid": "ABCDEFGH2", "to": "m2", "amount": 414125 }`

- `gid`: group ID, 9 characters from `ABCDEFGHJKLMNPQRSTUVWXYZ23456789`.
- `to`: member ID in the group.
- `amount`: integer in paisa, more than 0 and less than 10^11.

The push has the title `You owe <sender> Rs <amount>` and the body `<group name>`. It uses the Android channel `reminders`.

| Status | Error | Cause |
| --- | --- | --- |
| 200 | | Sent |
| 400 | `bad-request` | The body is not valid |
| 400 | `no-target` | `to` is not a member, or is the caller |
| 401 | `bad-token` | The ID token is missing or not valid |
| 403 | `not-member` | The caller is not a member of the group |
| 404 | `no-group` | The group does not exist |
| 409 | `not-joined` | `to` has not joined the group |
| 409, 410 | `no-device` | `to` has no valid push token |
| 429 | `too-soon` | The same reminder was sent less than 12 hours ago |
| 502 | `upstream` | A Google API failed |
| 500 | `internal` | Other error, for example a missing secret |

## New versions

Every 2 minutes, and on `POST /release`, the Worker reads the latest release on GitHub. For a version it has not announced yet, it sends one data push to the `updates` topic. Each phone then shows "Potli X is out". The last announced version is in Firestore at `announces/latest`.

`POST /release` takes no body and answers `{"result": "sent" | "same" | "none"}`.

## Checks

```
npm run typecheck
npm run check
```

Logs: `npx wrangler tail`.
