# One Rust simulation

The [annual loop](../rust/src/annual.rs) runs in [world.wasm](../public/world.wasm) for the Durable Object, local server, browser and experiments. The JavaScript simulation has been removed. This implements [#25](https://github.com/jmeyers35/providence/issues/25) with the revised requirement to use Rust even when it costs more CPU. The measured regression is largest in browser replay.

## Build and interface

Run `npm ci` with Node 24 or 25. It compiles [the spectator UI](../ui) with TypeScript 5.9.3. The Wasm module is checked in. To rebuild it with Rust 1.91.1, run `rustup target add wasm32-unknown-unknown`, then `npm run wasm`. Commit the binary alongside changes to [the crate](../rust).

[ABI 2](../rust/src/bridge.rs) is independent of save versions. [The loader](../public/kernel.js) checks it at installation. Bump both ends when changing the wire format or exported signatures. Each synchronous request transfers ownership of one UTF-8 JSON buffer to Rust. Rust returns an owned buffer with the length in the upper 32 bits and the address in the lower 32 bits. Zero indicates invalid input. JavaScript releases the output in a finally block. Terrain heights use a separate packed array of doubles.

| Request | Result |
|---|---|
| `generate`, `create` | Seeded sites or a complete initial world |
| `upgrade`, `industrialize`, `awaken` | A world with the specified rules enabled |
| `choice`, `valid`, `cleanDecision` | A legal menu, validation result or normalized proposal |
| `step`, `advance` | State after one year with proposals or a run of autonomous years |
| `batch` | Final state, ordered annual events and snapshots at the requested spacing |
| `replay` | Final state from a snapshot and ordered decisions |
| `ledger`, `survey` | Browser observations across upgrades or trial observations |

A batch owns its world for the entire loop. No other call can reuse it. Ordered JSON maps and round-trip float parsing preserve old save fields and number semantics. Rust validates proposals, chooses the fallback, applies shipments in order and assigns event IDs and causes. The archive saves snapshots every 32 years and at upgrades. Replay starts from the closest preceding snapshot. Ledger replay can cross upgrade dates in one call.

The [Worker](../worker.js) owns alarms, the named object and storage bindings. [Archive](../archive.js) owns SQLite transactions, deadlines and reservations. Only a single due year can request inference. The host releases the choice buffer before awaiting a reply and checks the head again inside the commit transaction. Replay never consults a model.

Rust bindings for Cloudflare would still need separate Node and browser adapters. Keeping these operations in JavaScript lets every host load the same binary. [Node](../load-kernel.js) reads a file, [the browser](../public/browser.js) fetches the asset and Wrangler imports a compiled module. The only Wasm imports are the host's sine, cosine and power functions for numeric parity. JavaScript also handles model transport, local processes, experiment setup, reports and verification. [Rule probes](../research/rules.js) call Rust directly for focused tests.

## Reproduce the checks

Run `npm test` and `node verify-morning.js`. The [pinned traces](../tests/wasm.test.js) cover creation and every year through 640. Each annual hash includes proposals, channel 2 weather draws and the entire serialized world, including event order, IDs and causes. Seed 714 uses recorded decisions after year 128. Seeds 1 and 42 upgrade in stages. The hashes came from [the original engine](https://github.com/jmeyers35/providence/tree/eafdd7360f9bca3018c50ddb259bf3c834382abe).

For a direct comparison, export the [last hybrid revision](https://github.com/jmeyers35/providence/tree/0def22221341b14d6fbb464e1a2369786602d305) outside the application. The benchmark requires Chrome.

```sh
previous=$(mktemp -d)
git archive 0def22221341b14d6fbb464e1a2369786602d305 | tar -x -C "$previous"
node verify-migration.js "$previous"
node verify-migration.js "$previous" https://providence-atlas.jacobmeyers065.workers.dev
node measure-wasm.js "$previous" artifacts/paired.json
npm run deploy -- --dry-run
```

[The rehearsal](../verify-migration.js) uses an in-memory database. Without a URL it uses the recorded tape. With a URL it reconstructs history from read-only public responses and checks the head and events. Private production deadlines and budget counters are unavailable, so the test supplies known values. At year 268, all 521 events and 22 recorded decisions matched. An interruption before committing year 270 consumed exactly one mock reservation. Restart and rollback to the previous code agreed through year 278. The object name, schema and migration tags are unchanged. This exercise never writes to the hosted world.

## Local CPU and capacity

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

Batching eight years costs much less than eight separate ticks. Ordered map access is still expensive inside Rust. In a separate Node CPU profile of 5,000 autonomous years after awakening seed 714 at year 128, 368 of 1,265 samples landed in IndexMap key lookup. This points to typed records for frequently accessed fields as a candidate for further measurement.

Wrangler dry runs went from 94.17 to 371.70 KiB compressed. The separate browser asset grew from 60,785 to 1,200,235 bytes (342,618 bytes gzipped). Final Wasm memory grew from 1.44 to 7.50 MiB on the server and from zero to 18.56 MiB in Chrome. Median sampled Chrome JS heap fell from 31.86 to 18.41 MiB. These are separate allocations, not peak process sizes. SQLite occupied 2,592,768 bytes in both runs.

With 50 viewers polling every minute, 10,000 historical reads and 288 alarms per day, the benchmark projects 82,000 dynamic requests and 82,288 object calls. Local object CPU rises from 51.64 to 94.42 seconds per day. Both runs project 401,576 rows returned and 585 changed. These counters exclude billing adjustments, retries, alarm writes and model reservations.

[Workers Free](https://developers.cloudflare.com/workers/platform/limits/) allows 100,000 requests daily, 10 ms CPU per invocation and 128 MB per isolate. [Durable Objects](https://developers.cloudflare.com/durable-objects/platform/limits/) have a separate default CPU limit of 30 seconds. [Free object allowances](https://developers.cloudflare.com/durable-objects/platform/pricing/) include 100,000 requests, 13,000 GB-s, five million row reads and 100,000 writes per day, with 5 GB of account storage. One continuously resident object at 0.128 GB would use 11,059 GB-s per day. See [capacity planning](capacity.md) for heavier archive queries and storage growth.
