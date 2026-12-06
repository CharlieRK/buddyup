"use client";

import dynamic from "next/dynamic";
import "swagger-ui-react/swagger-ui.css";

// Swagger UI touches `window`, so it loads in the browser only, in its own chunk: no other page
// pays for its size.
const SwaggerUI = dynamic(() => import("swagger-ui-react"), {
  ssr: false,
  loading: () => (
    <p role="status" className="p-4 text-muted">
      Loading the API reference…
    </p>
  ),
});

// Swagger UI renders the spec's title as its own h1 (a page has one) and repeats the intro the
// page already shows, so its info block is left out. Module level: a new object every render
// would rebuild the whole UI.
const PLUGINS = [{ wrapComponents: { info: () => () => null } }];

// Swagger UI has no dark theme and colors its own text dark, so the panel stays light in dark
// mode (`ink` is the near-white text color there).
export function ApiDocs() {
  return (
    <section
      aria-label="API reference"
      className="mt-8 min-w-0 overflow-x-auto rounded-[20px] border-[1.5px] border-line bg-surface p-2 text-ink sm:p-4 dark:bg-ink dark:text-bg"
    >
      <SwaggerUI
        url="/api/openapi.json"
        docExpansion="list"
        defaultModelsExpandDepth={0}
        tryItOutEnabled={false}
        plugins={PLUGINS}
      />
    </section>
  );
}
