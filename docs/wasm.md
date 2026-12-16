# One Rust simulation

The [annual loop](../rust/src/annual.rs) runs in [world.wasm](../public/world.wasm) for the Durable Object, local server, browser and experiments. The JavaScript simulation has been removed. This implements [#25](https://github.com/jmeyers35/providence/issues/25) with the revised requirement to use Rust even when it costs more CPU. The [resident world](#local-cpu-and-capacity) reduces the cost of live ticks and replay.

## Build and interface

Run `npm ci` with Node 24 or 25. It compiles [the spectator UI](../ui) with TypeScript 5.9.3. The Wasm module is checked in. To rebuild it with Rust 1.91.1, run `rustup target add wasm32-unknown-unknown`, then `npm run wasm`. Commit the binary alongside changes to [the crate](../rust).

[ABI 3](../rust/src/bridge.rs) is independent of save versions. [The loader](../public/kernel.js) checks it at installation. Bump both ends when changing the wire format or exported signatures. When a call takes input, JavaScript transfers ownership of its UTF-8 JSON buffer to Rust. Rust returns an owned buffer with the length in the upper 32 bits and the address in the lower 32 bits. Zero indicates invalid input. JavaScript releases the output in a finally block. Terrain heights use a separate packed array of doubles.

| Request | Result |
|---|---|
| `generate`, `create` | Seeded sites or a complete initial world |
| `upgrade`, `industrialize`, `awaken`, `diplomacy`, `pantheon`, `cultures` | A world with the specified rules enabled |
| `choice`, `valid`, `cleanDecision` | A legal menu, validation result or normalized proposal |
| `step`, `advance` | State after one year with proposals or a run of autonomous years |
| `batch` | Final state, ordered annual events and snapshots at the requested spacing |
| `replay` | Final state from a snapshot and ordered decisions |
| `ledger`, `survey` | Browser observations across upgrades or trial observations |

[World, Town and Accounts](../rust/src/model.rs) keep frequently accessed fields in native Rust structs. Fields added in different versions of the simulation retain their positions in ordered records. An empty market slot marks where to serialize the typed accounts. The ledger borrows each year's fields and emits the observations before the next year mutates the world.

One Wasm instance holds at most one live world. The JavaScript adapter remembers the exact state string it represents. A different SQLite head, a different archive with different state or a fresh Wasm instance triggers a restore. Each tick invalidates the previous match before mutating the world. The archive saves the returned state string directly. If a transaction fails, the next tick sees the old SQLite state and reloads it. A proposal request releases the Wasm borrow before awaiting inference. After a reply the archive compares the state, year and deadline again inside the transaction. [Regression tests](../tests/resident.test.js) cover these paths.

Historical reads and experiments have their own temporary worlds. They never replace the live world. Ordered JSON maps and round-trip float parsing preserve old save fields and number semantics.

Rust validates proposals, chooses the fallback, applies shipments in order and assigns event IDs and causes. The archive saves snapshots every 32 years and at upgrades. Replay starts from the closest preceding snapshot. Ledger replay can cross upgrade dates in one call.

The [Worker](../worker.js) owns alarms, the named object and storage bindings. [Archive](../archive.js) owns SQLite transactions, deadlines and reservations. Only a single due year can request inference. Replay never consults a model.

Rust bindings for Cloudflare would still need separate Node and browser adapters. Keeping these operations in JavaScript lets every host load the same binary. [Node](../load-kernel.js) reads a file, [the browser](../public/browser.js) fetches the asset and Wrangler imports a compiled module. The only Wasm imports are the host's sine, cosine and power functions for numeric parity. JavaScript also handles model transport, local processes, experiment setup, reports and verification. [Rule probes](../research/rules.js) call Rust directly for focused tests.

## Reproduce the checks

Run `npm test` and `node verify-morning.js`. The [pinned traces](../tests/wasm.test.js) cover creation and every year through 640. Each annual hash includes proposals, channel 2 weather draws and the entire serialized world, including event order, IDs and causes. Seed 714 uses recorded decisions after year 128. Seeds 1 and 42 upgrade in stages. The hashes came from [the original engine](https://github.com/jmeyers35/providence/tree/eafdd7360f9bca3018c50ddb259bf3c834382abe).

To rehearse the culture upgrade, export the last revision with the Pantheon rules into a temporary directory.

```sh
previous=$(mktemp -d)
git archive 14b9791 | tar -x -C "$previous"
node verify-migration.js "$previous"
node verify-migration.js "$previous" https://providence-atlas.jacobmeyers065.workers.dev
npm run deploy -- --dry-run
```

[The rehearsal](../verify-migration.js) uses an in-memory database. The first command tests recorded decisions. The URL variant uses read-only responses to reconstruct the public world before the culture upgrade. It supplies local deadlines and budget counters. Both checks compare historical years, interrupt a mock decision before commit, and verify recovery without a second request.

The archive records the last year under each ruleset in `world.diplomacy`, `world.pantheon` and `world.cultures`. These dates can coincide when a world skips a release. The archive initializes goals, vacant seats and town memories in the head and its snapshot. A town can recall events from the last 80 years that remain in the 120-event snapshot. Earlier snapshots and all recorded decisions stay unchanged. The next turn uses the new rules.

Ledger packets carry both dates. Rust applies the upgrades after the recorded turn in ledger views, browser replay and counterfactuals. To roll back, restore the pre-upgrade backup with its matching engine. Older engines cannot replay new interventions.

## Local CPU and capacity

The [resident-world measurements](wasm-resident.json) compare ABI 3 against [the first all-Rust implementation](https://github.com/jmeyers35/providence/tree/061fe444a9584795c55f51a58962004d731b25a1). The live tick used 76% less median CPU with the saved world in memory and 56% less when it had to reload. Browser replay used 49% less. The current-state poll was essentially unchanged.

| Work | Previous median / p95 (ms) | Current median / p95 (ms) | Median paired change (ms) |
|---|---:|---:|---:|
| Object alarm, one year | 3.71 / 4.45 | 0.91 / 1.20 | −2.80 |
| Object alarm, one year after reload | 3.82 / 4.52 | 1.67 / 2.13 | −2.16 |
| Object alarm, eight years | 5.62 / 7.56 | 2.02 / 4.11 | −3.53 |
| Object current state | 0.33 / 0.42 | 0.33 / 0.43 | +0.003 |
| Object state 31 years ago | 7.30 / 10.84 | 3.91 / 5.89 | −3.34 |
| Object ledger packet | 7.60 / 11.00 | 4.68 / 6.26 | −2.85 |
| Chrome replay, 160 years | 59.97 / 62.95 | 30.87 / 31.98 | −29.53 |

[The benchmark](../measure-wasm.js) uses Node 25.6.1 and Chrome 159 on an Apple M3. For each workload it alternates execution order for 32 pairs after four warmups. Both arms use seed 714 and must match on full states, annual records, API responses and ledger observations. All 32 pairs improved on each simulation workload. SQL execution is included and took a median 0.32 ms of the new live tick.

In the reload phase each arm installs a fresh Wasm instance before timing the alarm. The measurement includes loading the saved state. It excludes compilation, instance creation, Worker startup, network and model latency. Memory is sampled before this phase. These are local thread CPU estimates. A hosted alarm may find the object evicted between five-minute ticks.

The browser's linear memory fell from 18.56 to 7.13 MiB and server linear memory fell from 7.50 to 7.06 MiB. The compressed Wasm asset grew from 342,618 to 363,257 bytes. Wrangler reported 391.47 KiB compressed for the whole Worker in a dry run. SQLite grew by one 4 KiB page in this run. Rust can emit decimal suffixes on whole-valued floats. Comparisons check the decoded numbers and the annual JavaScript serialization hashes.

At 72,000 current polls, 10,000 historical reads and 288 alarms a day, projected local object CPU fell from 96.37 to 64.20 seconds with a warm instance. Reloading before every alarm gives 96.44 and 64.43 seconds. Both versions returned 401,576 SQL rows and changed 585 in the projection. [Capacity planning](capacity.md) includes other operational costs.

### Reproduce the performance comparison

Run these commands in revision `59845c8` to compare the same simulation rules on both sides. The benchmark requires Chrome.

```sh
baseline=$(mktemp -d)
git archive 061fe444a9584795c55f51a58962004d731b25a1 | tar -x -C "$baseline"
mkdir -p artifacts
node measure-wasm.js "$baseline" artifacts/paired.json
node verify-migration.js "$baseline"
```

### Earlier migration from the hybrid engine

The following results describe the original cutover in [PR #27](https://github.com/jmeyers35/providence/pull/27). The current browser replay still takes more CPU than the old hybrid implementation did on this workload.

[Raw samples](wasm-migration.json) came from [32 alternating pairs](../measure-wasm.js) after four warmup pairs on an Apple M3, Node 25.6.1 and Chrome 159. Both arms start from seed 714 and advance through the same history. Every pair checks the complete resulting states, annual records, API bodies and chart observations. Times below are microseconds of thread CPU. The middle columns give median / p95 for each runtime. The delta is the median of within-pair differences.

| Work | Hybrid | Rust/Wasm | Delta | Rust SQL median | Rows returned / changed |
|---|---:|---:|---:|---:|---:|
| Worker dispatch | 0.37 / 0.54 | 0.37 / 0.47 | 0.005 | | |
| Object alarm, one year | 1,461 / 1,847 | 3,625 / 4,795 | 2,175 | 312 | 2 / 2 |
| Object alarm, eight years | 2,370 / 3,215 | 5,690 / 7,489 | 3,284 | 317 | 2 / 9 |
| Object current state | 325 / 355 | 325 / 346 | 2 | 138 | 3 / 0 |
| Object state 31 years ago | 2,888 / 4,220 | 7,134 / 10,780 | 4,262 | 162 | 18.5 / 0 |
| Object ledger packet | 3,587 / 4,920 | 7,369 / 10,958 | 3,776 | 189 | 177.5 / 0 |
| Chrome replay, 160 years | 15,694 / 17,891 | 59,510 / 62,889 | 44,106 | | |

The router uses a local stub and averages 100 dispatches. The object uses its actual handlers with in-memory SQLite and a controlled alarm. SQL execution time is part of object CPU. Browser measurements use Chrome thread ticks after loading the packet and exclude drawing. Network, module startup, model calls, remote storage latency and scheduler writes are excluded. These results cannot establish edge CPU costs. The [older kernel measurements](wasm.json) covered different workloads.

The initial port spent substantial CPU time on ordered map access. In a separate Node CPU profile of 5,000 autonomous years after awakening seed 714 at year 128, 368 of 1,265 samples landed in IndexMap key lookup. That profile motivated the typed records above.

Wrangler dry runs went from 94.17 to 371.70 KiB compressed. The separate browser asset grew from 60,785 to 1,200,235 bytes (342,618 bytes gzipped). Final Wasm memory grew from 1.44 to 7.50 MiB on the server and from zero to 18.56 MiB in Chrome. Median sampled Chrome JS heap fell from 31.86 to 18.41 MiB. These are separate allocations, not peak process sizes. SQLite occupied 2,592,768 bytes in both runs.

With 50 viewers polling every minute, 10,000 historical reads and 288 alarms per day, the benchmark projects 82,000 dynamic requests and 82,288 object calls. Local object CPU rises from 51.64 to 94.42 seconds per day. Both runs project 401,576 rows returned and 585 changed. These counters exclude billing adjustments, retries, alarm writes and model reservations.

[Workers Free](https://developers.cloudflare.com/workers/platform/limits/) allows 100,000 requests daily, 10 ms CPU per invocation and 128 MB per isolate. [Durable Objects](https://developers.cloudflare.com/durable-objects/platform/limits/) have a separate default CPU limit of 30 seconds. [Free object allowances](https://developers.cloudflare.com/durable-objects/platform/pricing/) include 100,000 requests, 13,000 GB-s, five million row reads and 100,000 writes per day, with 5 GB of account storage. One continuously resident object at 0.128 GB would use 11,059 GB-s per day. See [capacity planning](capacity.md) for heavier archive queries and storage growth.
