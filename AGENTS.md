# Providence

Help spectators answer “What happened while I was asleep?” Keep the world autonomous and the UI read-only.

- Preserve the running world and its history. Version rule changes so old snapshots and recorded decisions still replay deterministically. Use a separate database for experiments.
- Models propose actions. The engine validates them and determines consequences. Replay must never call a model.
- Keep secrets and saves out of Git and `public/`. Deploy or run paid inference only when authorized.

## Pick the relevant path

- **UI** — `npm run mirror` serves local assets against the read-only public API. `npm start` advances a local save. Keep the pixel-art desktop style and inspect affected views on desktop and phone using the [browser checks](README.md#verify).
- **Simulation** — See the [architecture](README.md#architecture). Run `npm test` and `node verify-morning.js`. Compare [seeded runs](docs/experiments.md) for changes to world behavior.
- **Rust** — Rebuild the tracked `public/world.wasm` with `npm run wasm` before testing. Check [engine parity and benchmarks](docs/wasm.md).
- **Hosting or inference** — Consult [recovery and deployment](docs/runtime.md) and [resource budgets](docs/capacity.md).
