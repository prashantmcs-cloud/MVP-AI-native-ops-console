# Deployment Intelligence — AI-Native Synthetic Testing Platform

MVP that turns every push to `master` into an autonomous QA cycle:

```
GitHub push (master)
   │
   ▼
1. Webhook receiver               →  verifies signature, pulls the two commits
2. Deployment Intelligence Agent  →  diffs latest vs previous build, scores risk
3. Test Generator Agent           →  writes new Playwright specs for what changed
4. Playwright Execution Engine    →  runs every spec, records video + screenshots
5. Root Cause Agent               →  reads failures + artifacts, explains "why"
6. Dashboard                      →  live ops view of all of the above
```

This folder contains a real, runnable Node backend for steps 1–5, and a
self-contained dashboard (`dashboard.html`) for step 6. The dashboard also
ships with a **Simulate Run** mode so you can demo the full flow instantly,
without wiring up a real GitHub repo or API key.

## Quick demo (no setup)

Just open `dashboard.html` in a browser and click **Simulate deployment**.
It plays a real push → diff → AI risk analysis → test generation → execution →
root cause pipeline end-to-end with realistic mock data, at demo speed.

## Running it for real

### 1. Install

```bash
npm install
npx playwright install --with-deps chromium
cp .env.example .env   # fill in the values below
```

`.env`:
```
ANTHROPIC_API_KEY=sk-ant-...
GITHUB_TOKEN=ghp_...              # repo:read, to fetch commit diffs
GITHUB_WEBHOOK_SECRET=whatever    # must match the secret set on the GitHub webhook
BASE_URL=https://your-tunnel-or-host
TARGET_APP_URL=https://staging.your-app.com   # the app Playwright tests against
PORT=8787
```

### 2. Register the webhook

In the target repo → Settings → Webhooks → Add webhook:
- Payload URL: `https://your-host/webhooks/github`
- Content type: `application/json`
- Secret: same as `GITHUB_WEBHOOK_SECRET`
- Events: **just the push event**

### 3. Start it

```bash
node server.js
```

Push to `master`. Watch `/mnt/... ` — sorry, watch the dashboard: the backend
emits every stage over a WebSocket (`/ws`) and the same events are what
`dashboard.html` renders when you point it at a live server instead of
simulate mode (flip `LIVE_MODE = true` at the top of the `<script>` block and
set `API_BASE`).

## How each stage works

**Webhook receiver** (`src/webhook/githubWebhook.js`)
Verifies the `X-Hub-Signature-256` HMAC, ignores anything that isn't a push
to `refs/heads/master`, and kicks off the pipeline with `{ before, after,
repo }` — the two commit SHAs GitHub gives you on every push.

**Diff service** (`src/services/gitDiffService.js`)
Calls the GitHub Compare API (`/compare/{before}...{after}`) to get the real
file-level diff, changed files, and stats between the previous and latest
build — no local git clone required.

**Deployment Intelligence Agent** (`src/agents/deploymentIntelligenceAgent.js`)
Sends the diff to Claude with a structured prompt asking for: a risk score,
which areas of the app are affected (auth, checkout, API, UI, etc.), and a
list of user-facing scenarios that should be re-verified. Returns strict JSON.

**Test Generator Agent** (`src/agents/testGeneratorAgent.js`)
Takes those scenarios and asks Claude to emit runnable Playwright test files
(`test('...', async ({ page }) => {...})`), one per scenario, written against
`TARGET_APP_URL`. Files are written to `generated-tests/<runId>/`.

**Playwright Execution Engine** (`src/services/playwrightRunner.js`)
Runs `npx playwright test` against the generated spec folder with
`video: 'on'`, `screenshot: 'on'`, and `trace: 'on'` (see `playwright.config.js`),
then parses the JSON reporter output into per-test pass/fail + artifact paths.

**Root Cause Agent** (`src/agents/rootCauseAgent.js`)
For every failed test, sends Claude the error message, stack trace, and a
description of the final screenshot, and asks for: probable root cause,
whether it looks like a real regression vs a flaky/environment issue, and a
suggested fix. Returns strict JSON, stored alongside the test result.

**Store** (`src/store/db.js`)
Flat JSON-file store (`data/runs.json`) so the MVP has zero external DB
dependency. Swap for Postgres/SQLite later without touching the API shape.

**API + WebSocket** (`src/routes/api.js`, `src/ws.js`)
`GET /api/runs`, `GET /api/runs/:id`, `GET /api/runs/:id/tests/:testId` serve
the dashboard. The WebSocket broadcasts a `stage` event every time the
pipeline advances, so the UI updates live instead of polling.

## What's mocked vs real in this MVP

| Piece | Status |
|---|---|
| Webhook signature verification | Real |
| GitHub commit diffing | Real (GitHub Compare API) |
| Deployment Intelligence Agent | Real Claude call, strict JSON contract |
| Test Generator Agent | Real Claude call, writes real `.spec.ts` files |
| Playwright execution | Real, runs actual generated specs |
| Screenshot/video capture | Real, native Playwright artifacts |
| Root Cause Agent | Real Claude call over actual failure data |
| Dashboard "Simulate" mode | Mocked, for zero-setup demos |
| Dashboard "Live" mode | Real, reads from the API/WebSocket above |

## Next steps beyond the MVP
- Swap JSON file store for Postgres, add per-repo auth
- Slack/Teams notification on high-risk deploys or new failures
- Historical trend view (flakiness over time, risk score over time)
- Auto-quarantine flaky tests instead of re-generating them every run
