// Run with: node --test docs/decisions/realtime-poc/pusher-sign.test.mjs   (no dependencies)
// Expected values are the worked examples in Pusher's docs:
// - https://pusher.com/docs/channels/library_auth_reference/auth-signatures/ (private channel)
// - https://pusher.com/docs/channels/server_api/http-api/ (REST request signing)
import { test } from "node:test";
import assert from "node:assert/strict";
import { signChannelAuth, signRestRequest } from "./pusher-sign.mjs";

const KEY = "278d425bdf160c739803";
const SECRET = "7ad3773142a6692b25b8";

test("signs a private channel subscription as key:signature (Pusher docs example)", () => {
  assert.equal(
    signChannelAuth({ socketId: "1234.1234", channel: "private-foobar", key: KEY, secret: SECRET }),
    "278d425bdf160c739803:58df8b0c36d6982b82c3ecf6b4662e34fe8c25bba48f5369f135bf843651c3a4",
  );
});

test("refuses a malformed socket id instead of signing it", () => {
  assert.throws(
    () => signChannelAuth({ socketId: "1234.1234:private-other", channel: "private-foobar", key: KEY, secret: SECRET }),
    /socket id/i,
  );
});

test("signs a REST publish with body_md5 and auth_signature (Pusher docs example)", () => {
  const body = '{"name":"foo","channels":["project-3"],"data":"{\\"some\\":\\"data\\"}"}';
  const query = signRestRequest({ method: "POST", path: "/apps/3/events", body, key: KEY, secret: SECRET, timestamp: 1353088179 });
  assert.equal(query.get("body_md5"), "ec365a775a4cd0599faeb73354201b6f");
  assert.equal(query.get("auth_signature"), "da454824c97ba181a32ccc17a72625ba02771f50b50e1e7430e47a1f3f457e6c");
  assert.equal(query.get("auth_version"), "1.0");
});
