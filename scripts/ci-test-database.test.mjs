// Tests for scripts/ci-test-database.mjs, the CI guard around the real-database integration tests (#2, #1).
// No database is contacted: the guard only parses connection strings and reads a Vitest JSON report.
// Run with: npm run test:scripts
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { checkTestDatabaseUrl, summarizeVitestReport } from "./lib/ci-test-database.mjs";

const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), "ci-test-database.mjs");

// The values ci.yml uses. Throwaway credentials for a service container that exists only for one job.
const CI_TEST_URL = "postgresql://ci_test:ci_test@localhost:5432/buddyup_test";
const CI_DUMMY_DATABASE_URL = "postgresql://ci:ci@localhost:5432/buddyup_ci";

function check(testUrl, databaseUrl = CI_DUMMY_DATABASE_URL) {
  return checkTestDatabaseUrl({ TEST_DATABASE_URL: testUrl, DATABASE_URL: databaseUrl });
}

function assertRefused(result, pattern) {
  assert.equal(result.ok, false, `expected a refusal, got ${JSON.stringify(result)}`);
  assert.match(result.reason, pattern);
}

function runCli(args, env) {
  return spawnSync(process.execPath, [SCRIPT, ...args], {
    encoding: "utf8",
    // Only what the guard reads, so a developer's real DATABASE_URL never reaches these tests.
    env: { PATH: process.env.PATH, ...env },
  });
}

// --- connection string guard -------------------------------------------------------------

test("accepts the disposable CI database on localhost", () => {
  assert.deepEqual(check(CI_TEST_URL), { ok: true, host: "localhost", database: "buddyup_test" });
});

test("accepts 127.0.0.1 and the postgres: scheme", () => {
  assert.equal(check("postgres://ci_test:ci_test@127.0.0.1:5432/buddyup_test").ok, true);
});

test("accepts a test database when DATABASE_URL is unset", () => {
  assert.equal(check(CI_TEST_URL, undefined).ok, true);
});

test("refuses an unset or empty TEST_DATABASE_URL", () => {
  assertRefused(check(undefined), /not set/);
  assertRefused(check(""), /not set/);
  assertRefused(check("   "), /not set/);
});

test("refuses TEST_DATABASE_URL equal to DATABASE_URL (the guard asked for in the #36 review)", () => {
  assertRefused(check(CI_TEST_URL, CI_TEST_URL), /same database as DATABASE_URL/);
});

test("refuses the same host, port and database as DATABASE_URL even with other credentials", () => {
  assertRefused(
    check(CI_TEST_URL, "postgresql://someone:else@LOCALHOST:5432/buddyup_test"),
    /same database as DATABASE_URL/,
  );
  // Default port spelled out on one side only.
  assertRefused(check("postgresql://a:b@localhost/buddyup_test", CI_TEST_URL), /same database as DATABASE_URL/);
});

test("refuses a Neon host, whatever the database is called", () => {
  assertRefused(check("postgresql://u:p@ep-cool-name-123456.us-east-2.aws.neon.tech/buddyup_test"), /Neon/);
  assertRefused(check("postgresql://u:p@ep-x-pooler.us-east-2.aws.neon.tech:5432/test"), /Neon/);
});

test("refuses any host other than the local service container", () => {
  assertRefused(check("postgresql://u:p@db.example.com:5432/buddyup_test"), /localhost/);
  assertRefused(check("postgresql://u:p@10.0.0.5:5432/buddyup_test"), /localhost/);
  assertRefused(check("postgresql://u:p@localhost.example.com/buddyup_test"), /localhost/);
});

test("refuses a database whose name does not mark it as a test database", () => {
  assertRefused(check("postgresql://ci:ci@localhost:5432/buddyup_ci"), /test/);
  assertRefused(check("postgresql://ci:ci@localhost:5432/buddyup"), /test/);
  assertRefused(check("postgresql://ci:ci@localhost:5432/"), /database name/);
  assertRefused(check("postgresql://ci:ci@localhost:5432"), /database name/);
});

test("refuses extra path segments in the database name", () => {
  assertRefused(check("postgresql://ci:ci@localhost:5432/buddyup_test/other"), /database name/);
});

test("refuses query parameters, which pg can use to override the host", () => {
  assertRefused(check(`${CI_TEST_URL}?host=ep-x.us-east-2.aws.neon.tech`), /query parameters/);
  assertRefused(check(`${CI_TEST_URL}?sslmode=require`), /query parameters/);
  assertRefused(check("postgresql:///buddyup_test?host=/var/run/postgresql"), /query parameters|localhost/);
});

test("refuses other schemes and unparsable values", () => {
  assertRefused(check("mysql://u:p@localhost:3306/buddyup_test"), /postgresql/);
  assertRefused(check("not a url"), /not a valid/);
});

// The Prisma CLI prefers DIRECT_DATABASE_URL for migrations (#3), so in the test job it must be empty or
// the test database itself; otherwise `migrate deploy` would go to that other database (#44 review E1).
function checkWithDirect(directUrl) {
  return checkTestDatabaseUrl({
    TEST_DATABASE_URL: CI_TEST_URL,
    DATABASE_URL: CI_DUMMY_DATABASE_URL,
    DIRECT_DATABASE_URL: directUrl,
  });
}

test("accepts an unset or empty DIRECT_DATABASE_URL", () => {
  assert.equal(checkWithDirect(undefined).ok, true);
  assert.equal(checkWithDirect("").ok, true);
  assert.equal(checkWithDirect("   ").ok, true);
});

test("accepts DIRECT_DATABASE_URL pointing at the test database, whatever the credentials", () => {
  assert.equal(checkWithDirect(CI_TEST_URL).ok, true);
  assert.equal(checkWithDirect("postgresql://other:creds@LOCALHOST/buddyup_test").ok, true);
});

test("refuses a DIRECT_DATABASE_URL that points at any other database", () => {
  assertRefused(checkWithDirect("postgresql://u:p@ep-x.us-east-2.aws.neon.tech/neondb"), /DIRECT_DATABASE_URL/);
  assertRefused(checkWithDirect("postgresql://ci_test:ci_test@localhost:5432/buddyup_dev"), /DIRECT_DATABASE_URL/);
  assertRefused(checkWithDirect("postgresql://ci_test:ci_test@localhost:5433/buddyup_test"), /DIRECT_DATABASE_URL/);
  assertRefused(checkWithDirect("not a url"), /DIRECT_DATABASE_URL/);
});

test("the DIRECT_DATABASE_URL refusal doesn't print that URL", () => {
  const result = checkWithDirect("postgresql://prod_user:hunter2-secret@ep-prod-db.us-east-2.aws.neon.tech/neondb");
  assert.equal(result.ok, false);
  for (const leaked of ["hunter2-secret", "prod_user", "ep-prod-db", "postgresql://"]) {
    assert.ok(!result.reason.includes(leaked), `reason leaks ${leaked}: ${result.reason}`);
  }
});

test("no refusal reason contains the URL, the password or the host", () => {
  const secretish = "postgresql://prod_user:hunter2-secret@ep-prod-db.us-east-2.aws.neon.tech/neondb?sslmode=require";
  const cases = [
    check(secretish),
    check(secretish, secretish),
    check("postgresql://prod_user:hunter2-secret@db.internal.example/buddyup_test"),
    check("postgresql://prod_user:hunter2-secret@localhost/prod"),
  ];
  for (const result of cases) {
    assert.equal(result.ok, false);
    for (const leaked of ["hunter2-secret", "prod_user", "ep-prod-db", "db.internal.example", "postgresql://"]) {
      assert.ok(!result.reason.includes(leaked), `reason leaks ${leaked}: ${result.reason}`);
    }
  }
});

// --- Vitest report check -----------------------------------------------------------------

const report = (fields) => ({
  numTotalTests: 0,
  numPassedTests: 0,
  numFailedTests: 0,
  numPendingTests: 0,
  numTodoTests: 0,
  ...fields,
});

test("a report is a real run only when tests passed and none failed or were skipped", () => {
  const result = summarizeVitestReport(report({ numTotalTests: 5, numPassedTests: 5 }));
  assert.equal(result.ok, true);
  assert.match(result.message, /5 real-database tests passed/);
});

test("zero tests is not a passing real-database run", () => {
  const result = summarizeVitestReport(report({}));
  assert.equal(result.ok, false);
  assert.match(result.message, /no real-database tests ran/i);
});

test("skipped tests are not a passing real-database run", () => {
  assert.equal(summarizeVitestReport(report({ numTotalTests: 5, numPendingTests: 5 })).ok, false);
  const partly = summarizeVitestReport(report({ numTotalTests: 5, numPassedTests: 4, numPendingTests: 1 }));
  assert.equal(partly.ok, false);
  assert.match(partly.message, /1 skipped/);
  assert.equal(summarizeVitestReport(report({ numTotalTests: 2, numPassedTests: 1, numTodoTests: 1 })).ok, false);
});

test("failed tests fail the check", () => {
  const result = summarizeVitestReport(report({ numTotalTests: 3, numPassedTests: 2, numFailedTests: 1 }));
  assert.equal(result.ok, false);
  assert.match(result.message, /1 failed/);
});

test("a malformed report fails the check", () => {
  for (const bad of [null, "text", 42, {}, { numPassedTests: "5" }]) {
    assert.equal(summarizeVitestReport(bad).ok, false, `accepted ${JSON.stringify(bad)}`);
  }
});

// --- command line, as ci.yml calls it ----------------------------------------------------

test("check-url exits 0 for the CI database and names only host and database", () => {
  const r = runCli(["check-url"], { TEST_DATABASE_URL: CI_TEST_URL, DATABASE_URL: CI_DUMMY_DATABASE_URL });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /localhost/);
  assert.match(r.stdout, /buddyup_test/);
  assert.ok(!r.stdout.includes("ci_test:ci_test"));
});

test("check-url exits 1 without printing the refused URL", () => {
  const url = "postgresql://prod_user:hunter2-secret@ep-prod-db.us-east-2.aws.neon.tech/buddyup_test";
  const r = runCli(["check-url"], { TEST_DATABASE_URL: url });
  assert.equal(r.status, 1);
  const out = r.stdout + r.stderr;
  assert.match(out, /Neon/);
  for (const leaked of ["hunter2-secret", "prod_user", "ep-prod-db"]) assert.ok(!out.includes(leaked), out);
});

test("check-url exits 1 when DIRECT_DATABASE_URL is another database, without printing it", () => {
  const direct = "postgresql://prod_user:hunter2-secret@ep-prod-db.us-east-2.aws.neon.tech/neondb";
  const r = runCli(["check-url"], { TEST_DATABASE_URL: CI_TEST_URL, DIRECT_DATABASE_URL: direct });
  assert.equal(r.status, 1);
  const out = r.stdout + r.stderr;
  assert.match(out, /DIRECT_DATABASE_URL/);
  for (const leaked of ["hunter2-secret", "prod_user", "ep-prod-db"]) assert.ok(!out.includes(leaked), out);
});

test("check-report exits 0 for a passing report and 1 for an empty or missing one", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "ci-db-report-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const good = join(dir, "good.json");
  const empty = join(dir, "empty.json");
  writeFileSync(good, JSON.stringify(report({ numTotalTests: 2, numPassedTests: 2 })));
  writeFileSync(empty, JSON.stringify(report({})));

  assert.equal(runCli(["check-report", good], {}).status, 0);
  assert.equal(runCli(["check-report", empty], {}).status, 1);
  assert.equal(runCli(["check-report", join(dir, "missing.json")], {}).status, 1);
  writeFileSync(join(dir, "broken.json"), "{");
  assert.equal(runCli(["check-report", join(dir, "broken.json")], {}).status, 1);
});

test("an unknown command exits 2", () => {
  assert.equal(runCli(["drop-database"], {}).status, 2);
  assert.equal(runCli([], {}).status, 2);
});
