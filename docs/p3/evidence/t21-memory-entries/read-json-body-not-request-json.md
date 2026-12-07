---
name: read-json-body-not-request-json
description: "Route handlers read JSON bodies only through readJsonBody() with a byte cap, never request.json() (#63)"
metadata:
  node_type: memory
  type: feedback
  originSessionId: 863a7532-b013-4574-b28f-84d096b0fdbd
  modified: 2026-12-06T01:33:41.316Z
---

Read every JSON request body with `readJsonBody()` from `@/lib/api/read-json`, passing the route's byte cap. Never call `request.json()` in a route handler.

**Why:** The create activity route (#7) shipped with `request.json()`, so it had no size cap and accepted any Content-Type; #63 had to fix it. `docs/architecture.md` §2.2 lists `readJsonBody()` in the handler order, but that was not enough to stop a new route from skipping it.

**How to apply:** In any new or changed `/api/v1` route, after auth and rate limit, call `readJsonBody()` with a cap (existing caps: signup, join request and report 4 KB, status update 256 B, admin 1 KB). An oversize body is a 400 `VALIDATION_ERROR`, never 413. Add a `*.hardening-body.test.ts` case for the cap and the Content-Type check. Auth.js `/api/auth/*` is the only exception.
