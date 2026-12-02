# Playwright MCP setup

The [Playwright MCP server](https://github.com/microsoft/playwright-mcp) gives Claude Code a real
browser: it can open BuddyUp, resize it to a desktop or phone viewport, read the page, click and
type, run JavaScript in the page, read the console, and save screenshots. We use it to check the
PC-web and mobile-web surfaces the way a user sees them. Demo: [`logs/mcp-demo.md`](logs/mcp-demo.md).

## Configuration

Two equivalent ways. Both pin the same version (AGENTS.md: no `@latest`).

**1. Project config, committed (`.mcp.json`, added by #24).** Anyone who opens Claude Code in the repo
gets it after approving the project servers once:

```json
{
  "mcpServers": {
    "playwright": {
      "command": "npx",
      "args": ["-y", "@playwright/mcp@0.0.86", "--isolated"]
    }
  }
}
```

The same file also defines a `github` server, which needs a `GITHUB_PAT` environment variable. Without
it, `/mcp` shows it as failed. That's expected, and Playwright doesn't depend on it.

**2. Per user, with `claude mcp add`** (what HW5 asks for; `screenshots/13-mcp-add.png`):

```bash
claude mcp add --scope user playwright -- npx -y @playwright/mcp@0.0.86 --isolated
```

```bash
claude mcp list
```

`claude mcp list` should show `playwright: npx -y @playwright/mcp@0.0.86 --isolated - ✔ Connected`.
Inside Claude Code, `/mcp` lists it with its 25 tools (`screenshots/14-mcp-connected.png`). When the
project and user configs both define `playwright`, Claude Code uses the project one; they are
identical here.

`--isolated` starts every session with a fresh browser profile, so no cookies or logins leak between
runs (and you sign in again each time).

## Run the demo yourself

Prerequisites: Node 24, `npm install`, Playwright browsers (`npx playwright install`), and a database.

1. **Branch with the #7 UI, auth and database:** `git checkout chore/1-db-integration`, then
   `npm install` and `npx prisma generate`.
2. **`.env`** (never commit it, never paste it into Claude):
   - `DATABASE_URL`: the Neon `dev` branch, **direct** connection (Connect → turn off Connection
     pooling; the host must not contain `-pooler`), or any local Postgres.
   - `AUTH_SECRET`: generate one and append it on its own line, so it doesn't land on the previous
     line:

     ```bash
     printf '\nAUTH_SECRET="%s"\n' "$(openssl rand -base64 32)" >> .env
     ```

3. `npx prisma migrate deploy`, then `npm run dev`.
4. In Claude Code, ask for the check in plain words, for example:

   > Use the Playwright MCP server, not a test file. At 1280x800 sign up at /signup with a test
   > @northeastern.edu account, open /activities/new and screenshot it. Resize to 390x844 and check
   > for horizontal overflow, touch targets under 44x44 px, and whether errors sit under their field
   > when you submit the empty form. List the problems before fixing anything.

## What it can do (tools used in the demo)

| Tool | Used for |
|---|---|
| `browser_navigate`, `browser_resize` | Open a page at 1280×800 and 390×844 |
| `browser_snapshot` | Read the accessibility tree: inputs by label, buttons by name |
| `browser_fill_form`, `browser_click` | Sign up, submit the empty form, post a real activity |
| `browser_evaluate` | Measure in the live page: `scrollWidth`, `getBoundingClientRect`, `aria-invalid`, `aria-describedby` |
| `browser_take_screenshot` | Evidence screenshots (saved under the repo, e.g. `.playwright-mcp/`) |
| console log (written by the server) | Found a Next.js Cache Components error no test reports |

## Gotchas we hit

- **`P1001: Can't reach database server`.** Either `DATABASE_URL` still holds the example value
  (`localhost:5432`), or the network blocks port 5432. Test the port with
  `nc -vz <host> 5432`; on a blocking network, use a phone hotspot.
- **`next dev` exits on its first start** after printing an "upgrade Next.js" notice. Run it again.
  Don't run the suggested upgrade: AGENTS.md pins Next.js.
- **Running every gated E2E spec at once** (`E2E_DATABASE=1 npm run test:e2e`) trips the sign-up
  rate limit, because each spec signs up a new user from the same IP. Run one spec at a time, or
  restart the dev server between runs.
- **Screenshots** can only be saved inside the repo (the server's allowed roots). `.playwright-mcp/`
  holds its snapshots, console logs and screenshots; don't commit it.
