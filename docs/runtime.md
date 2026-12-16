# Run one world

Run `npm ci` before the first start. It compiles the TypeScript in `ui/` into ignored JavaScript assets in `public/`. After editing Rust, [rebuild and check the Wasm module](wasm.md). A browser only reads the current year and the archive. The server runs the clock.

## Public world

The [public world](https://providence-atlas.jacobmeyers065.workers.dev/) runs on a SQLite Durable Object. The active timeline `providence-v2` starts at year 0 with seed 714. Courts, markets, faiths and the Oracle are active from the beginning. The original `providence` database retains the earlier timeline. Run `npm run mirror` to serve local assets against the read-only hosted API on port 8791. This leaves the local save untouched. Run `node verify-hosted.js` for a live parity check. The response header `X-Providence-Tokens` on `/api/world` totals hosted responses with usage metadata, including truncated ones. Responses missing usage and discounts can change the actual invoice.

### Check the clock and the writers

Open [the live status report](https://providence-atlas.jacobmeyers065.workers.dev/api/status) or request `GET /api/status` locally. Reading it never calls a model. The archive starts collecting metrics on upgrade. It cannot recover earlier failures.

1. Compare `clock.year` with `gazette.through`, the last year indexed. Check `clock.lagMs` against `intervalMs` if the year stops advancing. The deadline `due` and event time `at` use Unix milliseconds.
2. Check `oracle` and `historian` for enabled jobs. Look at `lorebook.pending` for the missing years and last failure. A council or catch-up batch can skip `nextEligible`.
3. Find that year in `recent`. The archive keeps the latest 64 events, newest first. A Lorebook draft or review starts with `started`. A missing result can indicate an interrupted run. A model can return a draft that fails local checks. Look for the final `lore` outcome, such as `coverage`, `rejected`, or `published`. A `catchup` entry marks the last skipped slot in a batch.
4. Check `totals` by job and outcome. Compare `decision` fallbacks with accepted proposals and `gazette` digests with writer editions on live turns. Each row sums elapsed milliseconds and reported input and output tokens. Only `reported` responses supplied token counts. These counters measure separate stages. Adding all rows double counts work.

In Cloudflare Workers Logs, filter `Providence` by job and year. The Worker logs the same operational events and clock failures. Per-request logging is disabled. The report excludes prompts, drafts, reviewer comments, credentials, and provider error text.

## Local

Use Node 25 or a recent Node 24 with the built-in SQLite module. Run these commands in the project directory.

```sh
npm ci
npm test
npm start
```

Open [the atlas](http://127.0.0.1:8791). The first start generates seed 714 through year 128. Each five minutes adds one year. Eight hours advance 96 years and allow 16 council decisions plus occasional Oracle decisions. Local inference requires separate setup. Without a model the gods use their own ranked actions.

The server binds only to loopback. It stores the database in `data/providence.sqlite`. Keep the process alive to run inference while nobody watches. Sleep or a stopped process suspends computation. On wake or restart the clock catches up using local rules for missed batches. To copy a local world, stop the server and copy the database with any matching `-wal` and `-shm` files together. Keep a backup before changing the engine.

For accelerated testing, start a separate database. The persisted deadline belongs to that database. Changing the interval cannot move an existing deadline.

```sh
PORT=8792 PROVIDENCE_DB=data/trial.sqlite YEAR_MS=1000 node server.js
```

## Cloudflare

### Continuous deployment

[GitHub Actions](https://github.com/jmeyers35/providence/actions/workflows/deploy.yml) checks pull requests to `main` and deploys pushes to `main`. The [workflow](../.github/workflows/deploy.yml) uses Node 24 and the committed `public/world.wasm`. Rebuild and commit it with any Rust changes. Installation skips dependency scripts. The test and deploy scripts each compile the UI.

Tests, the morning simulation, recorded Inkling decisions and a Wrangler dry run must all pass. Production runs serialize and check the current tip of `main` before publishing. To retry, choose **Run workflow** on `main`. After publication, `node verify-hosted.js` checks the public archive against local replay. If that check fails, the release may already be live. Inspect the run and the [recovery notes](#recovery) before shipping a fix. There is no automated rollback.

For setup or rotation, restrict the GitHub `production` environment to the `main` branch and set these environment secrets:

- `CLOUDFLARE_ACCOUNT_ID` holds the account ID for the public Worker.
- `CLOUDFLARE_API_TOKEN` holds a dedicated [account token](https://developers.cloudflare.com/fundamentals/api/get-started/account-owned-tokens/) with [Workers Editor](https://developers.cloudflare.com/workers/authorization/workers/) scoped to the existing `providence-atlas` Worker.

Only the publish step receives these credentials. Keep `OPENROUTER_API_KEY` on the Worker as a secret. Leave `PROV_OPENING` and `YEAR_MS` unset for continuous deployment.

### Local preview and manual deployment

Use a clean checkout and the Workers Free plan. The Worker serves files in `public/` directly. The API paths address the SQLite Durable Object selected by `PROV_WORLD`.

1. Run `npm ci`.
2. Run `npm run preview -- --local --var YEAR_MS:1000`. Open the local URL Wrangler prints.
3. Request `/api/world` once. Close the browser, wait a few seconds, and request the same URL again. Check that the year advanced. Stop preview with Control-C.
4. Run `npm run deploy -- --dry-run`. Check for a `WORLD` binding and the `World` class.
5. Only after you authorize publication, sign in with `npx wrangler login` and run `npm run deploy`. Open the resulting site once to arm its clock. The one-second preview override stays local.

The [custom build](https://developers.cloudflare.com/workers/wrangler/custom-builds/) generates the year-zero snapshot in memory and writes `artifacts/genesis.json`. A new object imports those years in one transaction. By default the build uses seed 714. To continue a world on a new object, point `PROV_OPENING` at an offline SQLite backup during the first deployment. Only public history, recorded decisions, snapshots and a copy of the current state enter the bundle. The build checks each year's events against replay. Existing objects always keep their own database. The standalone local server has a separate clock. Keep the same binding, class, and object name across releases.

## Inference settings

Standalone local inference is off by default. With `PROV_LOCAL_MODEL` set to a compatible GGUF path and the local model dependency installed, Node calls the local oracle. Workers cannot use this path.

The Worker uses **paid** [OpenRouter inference](openrouter.md). Set the Worker secret with `npx wrangler secret put OPENROUTER_API_KEY` over protected stdin. With `PROV_LLM=openrouter` and `PROV_LORE_MODEL=neon`, GLM 5.3 Flash handles councils, births and Gazette leads. Gemini 4 Neon drafts chapters with low reasoning effort. Claude Haiku 5.5 reviews leads and chapters. Without the secret the engine uses ranked choices and digest editions. **Providence has no daily inference limit.** Set spending controls with the provider. Accelerating the clock increases paid requests.

For the earlier [Tinker Serving](https://tinker-docs.thinkingmachines.ai/tinker/serving/quickstart/) configuration, select `PROV_LLM=inkling` with the `PROV_TINKER_KEY` secret. Only enable it with approved billing.

The first cloud birth in year 163 used instinct. The launch Worker rejected the original redirect mode before sending the request. With [manual redirect handling](https://developers.cloudflare.com/workers/configuration/compatibility-flags/#support-redirect-error), the adapter rejects a redirect without forwarding credentials. A one-time hosted verification against the year 162 state accepted an Inkling proposal and recorded 484 input and 1,194 output tokens in the usage total. The check used one reservation and left the historical birth unchanged. Remove the flag and redeploy to stop future calls. Keep keys out of `public/`, the configuration, and shell command arguments.

On Node, `PROV_LLM=inkling` and `PROV_TINKER_KEY` enable Serving if no local model is configured. With `PROV_WATCH_TINKER=1`, a nonempty `data/tinker.key` takes priority over both settings. An absent file restores the previous policy. A failed request falls back to the engine for that year.

## Morning Chronicle

The archive indexes events as the clock advances. Opening an older save builds the missing index from history and snapshots in 32-year blocks, without rewriting either. Back up the database first. The `chapters`, `press` and `editions` tables store event pointers and dated subject identities, progress, ordered headline IDs and any approved copy. A story inherits its recorded cause's root. An explicit prayer answer joins the petition and the recorded act. Shared subjects supply related reading only. Gods use permanent IDs, new faiths use founding events, and houses are scoped to a realm.

The clock publishes up to four stories at every multiple of ten years. The Worker configuration sets `PROV_HISTORIAN=1` alongside `PROV_LLM=openrouter`. The engine checks the draft before requesting a separate review. Set `PROV_HISTORIAN` to `"0"` and redeploy to disable Gazette and Lorebook inference while keeping the Oracle active. The standalone Node server defaults to archive digests.

The writer receives dated source events and up to two direct consequences of the lead. Each sentence cites one event. The reader shows quotations and attributions from the archive. The [local trial](gazette.md) works without a running world.

On years with both a council and a Gazette issue, the clock records the council outcome before the editor starts. The original `budget` row tracks which year claimed a decision, so a retry after a crash skips that call. Its daily count no longer gates inference. A rejected article falls back to its source. Unavailable inference, backlog and interrupted work use the digest. Reading and replay never call the model.

Before the new endpoint is deployed, `npm run mirror` builds a temporary in-memory index on a Gazette or Lorebook 404 using the public event log and one historical state per 32 years. The first preview may take a few seconds. The local mirror has no clock or editor.

## Lorebook

The archive stores each finished chapter once in the `lore` table under its final year. Inkling wrote the [opening chapters](../opening-lore.js) from the public record. An editor selected and edited passages from multiple drafts and attached the citations. Inkling reviewed each assembled chapter against those events. On startup the archive checks the chapters in order. Each checksum covers the cited event IDs, years, titles and text. A missing or changed source stops the import. The upgrade replaces earlier Codex chapters only where the sources match. The reader preserves published chapters and their bylines, including chapters from [local OpenRouter trials](openrouter.md). A new local world shares years 1 through 128 with the public history and can take its own course after that.

New chapters cover 100 years from the end of the last published chapter. A book ending in year 256 continues with years 257–356. Older 64-year chapters keep their links and citations. The writer fills gaps in order, shortening the assignment if a later published chapter would overlap it. One year after each six-year council date, the clock checks for a complete assignment on a single live tick. Catch-up batches, reads and replay never call the writer. The Worker includes these requests in its token totals.

The Historian selects up to nine events about government, conflict, faith and daily life from each quarter of the chapter (25 years for a century). The writer receives those events and the previous chapter’s ending. It aims for 500 to 750 words. A draft needs at least 400 words in 8 to 14 paragraphs. The citations must include two events per interval when available and reach the first and last eight years when there are events to cite. Each paragraph must cite records from the assignment. The program checks length, citations, numerals and coverage. A separate reviewer sees the title and each paragraph alongside only its cited records. It checks claims such as who acted, who received credit and whether a stated cause has evidence. Review can miss factual errors. Follow a footnote to check the original event.

When a chapter fails, `lore_attempt` records the year and reason. If the reviewer identifies an unsupported claim, the archive keeps one private draft with that objection for the next scheduled attempt on the same years. The writer gets this feedback when it fits within the existing input limit. This can increase input tokens per retry. The revised chapter goes through all checks again. Publication clears the working copy.

## Read the archive

- `GET /api/lorebook` returns the contents, first chapter and cited sources. Use `?chapter=128` for the chapter ending in year 128. A missing chapter returns 404. A book awaiting its first chapter returns empty contents and a null chapter. When the writer is enabled and a complete span awaits publication, `pending` gives its years and, if recorded, the last attempt’s year and reason. Drafts and reviewer comments stay private.
- `GET /api/world` reads the latest state, including up to 120 recent events. Its ETag identifies the seed, year and rule version. Conditional requests can return 304.
- `GET /api/world?year=115` replays the recorded decisions after the nearest snapshot. It makes zero inference calls.
- `GET /api/events?since=80&until=120` returns events in years 81 through 120 in order. Use `since=-1` to include genesis. Page through at most 500 years per request. Missing bounds default to the latest year and up to 500 years before the end.
- `GET /api/ledger?start=50&until=150` returns the opening world and the public decisions for each subsequent year. The maximum span is 160 simulated years. The browser replays the years locally, applying the court and market changes at the two recorded dates. Older charts can still display population and reserves.
- `GET /api/gazette?edition=latest` returns the most recent issue, its dated source records and up to 24 issue dates. Use `edition=210` for the last issue published by year 210. The next available year is included when browsing older issues.
- `GET /api/gazette?since=192&until=224` returns dated chapters and published selections for years 193–224. At most 500 years per request. `GET /api/gazette?event=357&until=228` returns up to 80 chapters in order. Use `before` with the earliest returned event ID for older coverage. The requested event must exist by the cutoff.
- A hypothetical comparison reads the ledger, events and final world. The browser checks the complete event sequence and endpoint, then replays the original choice using ranked policy and legal abstention through at most four further years. Later recorded decisions stand if the same actor can still take them. Otherwise the engine chooses locally and the comparison lists those years. Only 16 summaries are kept in memory. Alternate frames never enter the atlas or database.
- Invalid years and oversized ranges return 400. The API rejects writes with 405.

## Recovery

Keep the `WORLD` namespace, class and `PROV_WORLD=providence-v2` stable for normal releases. A different object name selects a separate database. The router never accepts an object name from a spectator. Old alarms check the object ID before opening SQLite and return without advancing time or scheduling another alarm. The first request to the active world starts its clock.

The original object is named `providence`. Switching back to that object or deploying code from before the switch would resume its stored deadline and catch up missed time. For a read-only inspection use a saved copy of the public record instead. Keep the active object name and alarm guard in any rollback.

Each batch commits its decisions, events, snapshots, head, and next absolute deadline together. Repeated callbacks compare the committed year before writing. A cold start catches up at most 128 years per pass locally or eight on Cloudflare. Each [alarm](https://developers.cloudflare.com/durable-objects/api/alarms/) installs a recovery alarm before it attempts inference, then schedules the next deadline. The first API request also restores a missing alarm.

The archive snapshots every 32 years. Replays require the **same engine rules** that produced the stored actions. Preserve the corresponding code with backups. Before deploying changed rules, add a versioned replay path for old years or migrate the archive offline. This release can upgrade the original or court-era databases. It preserves each separate transition year for households and for markets. The first open adds the new fields and a snapshot at the last saved year, preserving the old decisions, call counters and next tick in a single transaction. Fresh standalone Node databases switch at year 128. The new public timeline starts with current rules at year 0. Replays before the transition use the original rules. The upgrade has no automatic downgrade or production backup export. See [the court transition](upgrade.md) and [the market transition](ledger.md).

See [costs and capacity](capacity.md) for limits and measurements.
