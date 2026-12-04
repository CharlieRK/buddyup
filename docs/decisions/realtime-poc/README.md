# Real-time proof of concept (#12)

Pushes one `spots-changed` event from Node to a browser through Pusher Channels. It uses no npm
packages: `pusher-sign.mjs` signs requests with `node:crypto`, `publish.mjs` calls the REST API
with `fetch`, and `receive.html` speaks Pusher's WebSocket protocol directly. It lives under
`docs/` so it is never part of the Next.js build.

**Status: NOT run end-to-end yet.** We have no Pusher account. The signing code is tested against
Pusher's documented examples (`node --test docs/decisions/realtime-poc/pusher-sign.test.mjs`).
The publish script and the page have only been written, not run against Pusher.

## Run it

1. Create a free Pusher account and a **Channels** app (Sandbox plan). From **App Keys**, note
   `app_id`, `key`, `secret` and `cluster`.
2. Open `receive.html` in a browser, as a local file, with the public key and cluster:
   `receive.html?key=<key>&cluster=<cluster>`. Wait for "Subscribed to poc-activity".
3. In a terminal at the repo root:
   ```bash
   PUSHER_APP_ID=<app_id> PUSHER_KEY=<key> PUSHER_SECRET=<secret> PUSHER_CLUSTER=<cluster> node docs/decisions/realtime-poc/publish.mjs
   ```
   It should print `Pusher answered 200 {}`, and the page should list the event.

Keep `PUSHER_SECRET` out of git, chat and screenshots. The key and cluster are public, but the
secret is not.
