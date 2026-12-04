#!/usr/bin/env node
// CI guard for the real-database integration tests (*.integration.test.ts, #1 / #2).
//
//   node scripts/ci-test-database.mjs check-url            exit 0 only if TEST_DATABASE_URL is the
//                                                           disposable local CI database
//   node scripts/ci-test-database.mjs check-report <file>   exit 0 only if the Vitest JSON report shows
//                                                           real-database tests that passed, none
//                                                           skipped or failed
//
// The integration tests run `prisma migrate deploy` and delete every row, so this is a second lock in
// front of the in-test guard requested in the #36 review (that guard stays required; this does not
// replace it). It never connects to a database and never prints the connection string.
import { readFileSync } from "node:fs";
import { checkTestDatabaseUrl, summarizeVitestReport } from "./lib/ci-test-database.mjs";

// No "is this the main module" guard: invoked any other way (a symlink, a wrapper), a guard could skip
// main and exit 0 without checking anything.
function main(argv) {
  const [command, file] = argv;
  if (command === "check-url") {
    const result = checkTestDatabaseUrl(process.env);
    if (!result.ok) {
      console.error(`Refusing to run the real-database tests: ${result.reason}`);
      return 1;
    }
    console.log(`TEST_DATABASE_URL is the disposable CI database (host ${result.host}, database ${result.database}).`);
    return 0;
  }
  if (command === "check-report" && file) {
    let report;
    try {
      report = JSON.parse(readFileSync(file, "utf8"));
    } catch {
      console.error("Could not read the Vitest JSON report. Treating the real-database run as failed.");
      return 1;
    }
    const result = summarizeVitestReport(report);
    (result.ok ? console.log : console.error)(result.message);
    return result.ok ? 0 : 1;
  }
  console.error("Usage: ci-test-database.mjs check-url | check-report <vitest-json-report>");
  return 2;
}

process.exitCode = main(process.argv.slice(2));
