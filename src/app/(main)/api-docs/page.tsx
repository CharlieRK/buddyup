import { ApiDocs } from "./ApiDocs";

// Static: the page reads no session or data. Signed-in only through the proxy (decided with
// Haoran in #18); the spec itself is public at /api/openapi.json.
export default function ApiDocsPage() {
  return (
    <main className="mx-auto w-full max-w-[1180px] px-4 py-8 sm:px-6 lg:py-12">
      <h1 className="text-4xl font-extrabold text-ink sm:text-5xl">API documentation</h1>
      <p className="mt-3 max-w-2xl text-muted">
        The REST API behind BuddyUp, also used by the mobile app. Every endpoint lists who can call
        it, what to send and what it answers. The OpenAPI 3.1 document is{" "}
        <a
          href="/api/openapi.json"
          className="rounded-sm font-bold text-primary underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          openapi.json
        </a>
        .
      </p>
      <ApiDocs />
    </main>
  );
}
