# Decision: real-time provider for live updates (#12)

- **Status:** proposed (spike). The proof of concept has **not** been run end-to-end yet.
- **Date:** 2026-12-04
- **Decision:** use **Pusher Channels**, on the free Sandbox plan, for US-09 live spots and request status and for US-10 group chat.

## Why we need a provider

The app runs on Vercel serverless functions. A function handles one request and ends, so it can't
keep a WebSocket open to the browser. A hosted provider keeps the sockets. Our route handlers then
publish to the provider with one HTTP request after a change commits, for example "request
approved, the activity is now FULL".

## Options compared

Free-tier figures come from web searches limited to each provider's own site, on 2026-12-04. I
could not open the pages directly from this environment, so I am citing the URLs the search
returned. Where those pages disagree, the table says so. **Check the live pricing pages before
relying on a number.**

| | Pusher Channels | Ably | Supabase Realtime |
|---|---|---|---|
| **Free tier** | Sandbox: **100 concurrent connections, 200k messages/day**. One publish to 50 subscribers counts as 51 messages. | **6M messages/month**. Concurrent connections: **500** in the limits docs, **200** on the pricing pages, so unclear. Over the limit, messages are throttled to 1,600/hour. | **200 concurrent connections, 2M messages/month**. On the Free plan, going over gives a grace period, not a bill. |
| **Private channels** | `private-` channels. The browser asks our server for a signature, an HMAC-SHA256 of `socket_id:channel` made with the app secret. We sign only after our own membership check. | Token auth: our server issues a short-lived token or JWT whose capabilities list the allowed channels. API keys are for trusted servers only. | Channel access is authorized through Postgres row-level security on Supabase's own database, with Supabase Auth or a custom JWT. |
| **Fit with our stack** | One small auth route plus a REST publish, signed with `node:crypto`. Fits Auth.js and the Neon setup as is. | Fits too, but tokens with capabilities take more code than one HMAC. | Needs a Supabase project next to Neon, plus RLS policies or JWTs that mirror Auth.js. That is a second database platform for one feature. |
| **Setup effort** | Low: one app, 4 values (`app_id`, `key`, `secret`, `cluster`) | Low to medium | Medium to high for us |

Sources, read 2026-12-04 through search:
- **Pusher:**
  - pricing: https://pusher.com/channels/pricing/
  - private-channel auth: https://pusher.com/docs/channels/library_auth_reference/auth-signatures/
  - HTTP API: https://pusher.com/docs/channels/server_api/http-api/
  - WebSocket protocol: https://pusher.com/docs/channels/library_auth_reference/pusher-websockets-protocol/
  - socket id security note: https://pusher.com/blog/update-on-security/
- **Ably:**
  - limits: https://ably.com/docs/general/limits
  - free package: https://ably.com/docs/platform/pricing/free
  - auth: https://ably.com/docs/auth
  - capabilities: https://ably.com/docs/auth/capabilities
- **Supabase:**
  - limits: https://supabase.com/docs/guides/realtime/limits
  - pricing: https://supabase.com/docs/guides/realtime/pricing
  - usage: https://supabase.com/docs/guides/platform/manage-your-usage/realtime-messages

## Why Pusher

1. **Private-channel auth is one HMAC.** We can check ownership in our own service ("is this user
   the host or an approved member of activity X?") and only then sign. That matches the security
   rules in AGENTS.md §7.
2. **No SDK is needed to prove it works.** The proof of concept signs and publishes with
   `node:crypto` and `fetch`. The signing code reproduces Pusher's two documented examples exactly
   (`pusher-sign.test.mjs`).
3. **The free tier fits a class demo.** 100 concurrent connections and 200k messages a day are far
   more than a demo with a few dozen students needs.
4. **Supabase would add a second platform**, with RLS rules that copy our Auth.js roles. Ably is a
   close second: more generous limits, but more auth code.

**Risks.**
- Sandbox caps connections at 100. If the app outgrew it, the Startup plan costs $49/month
  according to the search result above.
- Pusher's own client library (`pusher-js`) would be a new dependency. We would ask before adding
  it. The raw protocol in `receive.html` shows we could also go without it.

## How the app would use it (when US-09/US-10 are picked up)

- **Channels:** `private-activity-<id>` for live spots and the host's request list,
  `private-user-<id>` for "your request was approved".
- **Auth route:** `POST /api/v1/realtime/auth`. Check auth first, then Zod (`socket_id`,
  `channel_name`). Then a service check that the user may read that channel, and only then
  `signChannelAuth`. Unknown or forbidden channels get a 403.
- **Publishing:** in the services, **after** the transaction commits, never inside it, so a rolled-back
  approval never announces anything. If publishing fails, log it and carry on; clients refetch on
  reconnect.
- **Environment variables:** `PUSHER_APP_ID`, `PUSHER_KEY`, `PUSHER_SECRET` and `PUSHER_CLUSTER` on the
  server, plus `NEXT_PUBLIC_PUSHER_KEY` and `NEXT_PUBLIC_PUSHER_CLUSTER` for the browser. Document
  them in `.env.example` when this is built.

## Proof of concept

`docs/decisions/realtime-poc/` (see its README) pushes one `spots-changed` event from Node to a
browser page.

| Part | Status |
|---|---|
| Signing: REST `auth_signature` and `body_md5`, private-channel auth | **Tested.** `node --test docs/decisions/realtime-poc/pusher-sign.test.mjs` gives 3/3, matching Pusher's documented examples. |
| `publish.mjs` refuses to run without the 4 variables | Checked. |
| `receive.html` loads with no script errors and shows instructions without a key | Checked in headless Chromium. |
| An event published from Node shows up in the browser | **Not run.** Needs a free Pusher Sandbox app; see the PoC README. |

## Still to do

- Haoran: create a free Pusher Channels app, run the PoC once, and record the result here.
- Then change the status to "accepted", or revisit the choice if the run fails.
