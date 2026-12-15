# The numeric engine

The Cloudflare Worker and the local Node server load [world.wasm](../public/world.wasm) built from [Rust](../rust/world.rs). Install the target with `rustup target add wasm32-unknown-unknown`. Run `npm run wasm` after editing Rust. No additional Rust dependencies are required. The checked-in binary was built with Rust 1.91.1. Wrangler [imports the compiled module](https://developers.cloudflare.com/workers/runtime-apis/webassembly/javascript/) at startup.

The Wasm module takes a contiguous row per settlement. The three phases handle harvest and soil, spot prices and credit matching, then hunger, mortality and births. JavaScript applies the shipments in order so a caravan can spread disease and cause a diplomatic event before winter. The same host implementation of exponentiation runs on both sides. Synchronous execution ends before any other request can reuse the scratch memory. No raw pointers enter a save. The buffers allow 512 towns and four roads per town. The wider marketplace test is synthetic. The live world's geography still has 24 towns.

The JavaScript engine controls the annual sequence, production of timber and tools, migration, politics, faith, divine actions, the archive and the clock. Browser replays use its reference implementation of the numeric phases. `npm test` runs the Wasm path and compares both engines at forty-year checkpoints in three histories. `node verify-hosted.js` checks recent hosted decisions, reconstructs them with each engine and compares both with the public state. None of these checks starts an inference request.

## What became faster?

Run `node measure-wasm.js docs/wasm.json`. The [measurements](wasm.json) use Node 25.6.1 on an Apple M3 with eight paired seeds after a warmup seed, alternating which implementation ran first. Each arm checks final state equality. Times are medians in microseconds. Speedups are medians of the paired ratios.

| Work | JS | Rust/Wasm | Speedup |
|---|---:|---:|---:|
| Full year in memory, 24 towns | 92.32 | 79.22 | 1.23× |
| Market only, 24 towns | 14.54 | 4.38 | 3.31× |
| Market only, 384 towns | 338.99 | 86.14 | 4.00× |

The 1,800-year test includes the social systems and excludes SQLite, serialization, requests and model latency. The market workload repeats the same road network in independent groups of 24, resets stocks and cash, disables alms and uses simple delivery. It measures the cost of clearing a fixed number of neighbors per town. Dense societies and large faith networks could scale differently. The result supports moving these phases to Rust. A larger spectator audience still depends on response size, cache behavior and Worker request quotas.

