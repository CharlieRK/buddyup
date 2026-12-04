import type { MyProfile } from "@/lib/services/users";

export type ProfileFormInput = {
  name: string;
  major: string | null;
  gradYear: number | null;
  interests: string[];
};

// What PATCH /api/v1/users/me takes: only the fields that changed.
export type ProfileUpdate = Partial<ProfileFormInput>;

export type SaveProfileResult =
  | { ok: true; profile: MyProfile }
  | { ok: false; status: number; code: string; fields?: Record<string, string[]> };

function readError(payload: unknown): { code: string; fields?: Record<string, string[]> } {
  if (typeof payload !== "object" || payload === null || !("error" in payload)) return { code: "UNKNOWN" };
  const error = payload.error;
  if (typeof error !== "object" || error === null) return { code: "UNKNOWN" };
  const code = "code" in error && typeof error.code === "string" ? error.code : "UNKNOWN";
  const fields = "fields" in error && isFieldErrors(error.fields) ? error.fields : undefined;
  return fields ? { code, fields } : { code };
}

function isFieldErrors(value: unknown): value is Record<string, string[]> {
  return (
    typeof value === "object" &&
    value !== null &&
    Object.values(value).every((messages) => Array.isArray(messages) && messages.every((m) => typeof m === "string"))
  );
}

// Browser helper for PATCH /api/v1/users/me. It never throws: failures come back as { ok: false }.
export async function saveProfile(input: ProfileUpdate): Promise<SaveProfileResult> {
  try {
    const response = await fetch("/api/v1/users/me", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(input),
    });
    const payload: unknown = await response.json().catch(() => null);
    if (response.ok && typeof payload === "object" && payload !== null && "data" in payload) {
      return { ok: true, profile: payload.data as MyProfile };
    }
    return { ok: false, status: response.status, ...readError(payload) };
  } catch {
    return { ok: false, status: 0, code: "NETWORK_ERROR" };
  }
}
