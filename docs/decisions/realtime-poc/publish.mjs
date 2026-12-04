// Publishes one event to a public Pusher channel through the REST API (#12 spike).
// Usage (Node 24, no install):
//   PUSHER_APP_ID=... PUSHER_KEY=... PUSHER_SECRET=... PUSHER_CLUSTER=us2 \
//     node docs/decisions/realtime-poc/publish.mjs
// Open receive.html first (see README.md) so there is a subscriber.
import { signRestRequest } from "./pusher-sign.mjs";

const { PUSHER_APP_ID, PUSHER_KEY, PUSHER_SECRET, PUSHER_CLUSTER } = process.env;
if (!PUSHER_APP_ID || !PUSHER_KEY || !PUSHER_SECRET || !PUSHER_CLUSTER) {
  console.error("Set PUSHER_APP_ID, PUSHER_KEY, PUSHER_SECRET and PUSHER_CLUSTER.");
  process.exit(1);
}

const path = `/apps/${PUSHER_APP_ID}/events`;
const body = JSON.stringify({
  name: "spots-changed",
  channels: ["poc-activity"],
  data: JSON.stringify({ activityId: "demo", spotsTaken: 3, capacity: 6, sentAt: new Date().toISOString() }),
});
const query = signRestRequest({ method: "POST", path, body, key: PUSHER_KEY, secret: PUSHER_SECRET });

const response = await fetch(`https://api-${PUSHER_CLUSTER}.pusher.com${path}?${query}`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body,
});
// Status only: never print the URL, which carries the signature and key.
console.log(`Pusher answered ${response.status} ${await response.text()}`);
process.exit(response.ok ? 0 : 1);
