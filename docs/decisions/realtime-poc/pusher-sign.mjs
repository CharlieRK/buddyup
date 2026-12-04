// Pusher Channels request signing with node:crypto only (#12 spike, no dependencies).
// Specs: https://pusher.com/docs/channels/library_auth_reference/auth-signatures/
//        https://pusher.com/docs/channels/server_api/http-api/
import { createHash, createHmac } from "node:crypto";

// Pusher socket ids look like "123.456". Signing anything else lets a client smuggle a different
// channel into the signed string (https://pusher.com/blog/update-on-security/).
const SOCKET_ID = /^\d+\.\d+$/;

function hmacHex(secret, value) {
  return createHmac("sha256", secret).update(value).digest("hex");
}

// Value for the client's private-channel subscription: "<key>:<hex HMAC of socket_id:channel>".
// The app would only call this after checking that the signed-in user may read the channel.
export function signChannelAuth({ socketId, channel, key, secret }) {
  if (!SOCKET_ID.test(socketId)) throw new Error("Invalid socket id.");
  return `${key}:${hmacHex(secret, `${socketId}:${channel}`)}`;
}

// Query parameters for a signed REST request. The signature covers METHOD, path and the sorted
// query string (everything except auth_signature).
export function signRestRequest({ method, path, body = "", key, secret, timestamp = Math.floor(Date.now() / 1000) }) {
  const params = { auth_key: key, auth_timestamp: String(timestamp), auth_version: "1.0" };
  if (body) params.body_md5 = createHash("md5").update(body).digest("hex");
  const query = Object.keys(params)
    .sort()
    .map((name) => `${name}=${params[name]}`)
    .join("&");
  const signed = new URLSearchParams(params);
  signed.set("auth_signature", hmacHex(secret, `${method}\n${path}\n${query}`));
  return signed;
}
