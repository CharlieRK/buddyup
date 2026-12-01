// Browser helpers for the join and withdraw endpoints. They never throw: every failure comes back
// as { ok: false } so the buttons can show a message.
export type RequestResult =
  | { ok: true; request: { id: string; status: string } }
  | { ok: false; status: number; code: string };

async function send(url: string, method: "POST" | "PATCH", body: unknown): Promise<RequestResult> {
  try {
    const response = await fetch(url, {
      method,
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    const payload: unknown = await response.json().catch(() => null);

    if (!response.ok) {
      const code =
        typeof payload === "object" &&
        payload !== null &&
        "error" in payload &&
        typeof payload.error === "object" &&
        payload.error !== null &&
        "code" in payload.error &&
        typeof payload.error.code === "string"
          ? payload.error.code
          : "UNKNOWN";
      return { ok: false, status: response.status, code };
    }

    const data =
      typeof payload === "object" && payload !== null && "data" in payload ? payload.data : null;
    if (
      typeof data === "object" &&
      data !== null &&
      "id" in data &&
      typeof data.id === "string" &&
      "status" in data &&
      typeof data.status === "string"
    ) {
      return { ok: true, request: { id: data.id, status: data.status } };
    }
    return { ok: false, status: response.status, code: "UNKNOWN" };
  } catch {
    return { ok: false, status: 0, code: "NETWORK_ERROR" };
  }
}

export function sendJoinRequest(activityId: string, message?: string): Promise<RequestResult> {
  const trimmed = message?.trim() ?? "";
  return send(
    `/api/v1/activities/${encodeURIComponent(activityId)}/requests`,
    "POST",
    trimmed === "" ? {} : { message: trimmed },
  );
}

export function withdrawJoinRequest(requestId: string): Promise<RequestResult> {
  return send(`/api/v1/requests/${encodeURIComponent(requestId)}`, "PATCH", { status: "WITHDRAWN" });
}
