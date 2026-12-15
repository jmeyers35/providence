# Providence

[Watch the public world](https://providence-atlas.jacobmeyers065.workers.dev/) · [Atlas](https://providence-atlas.jacobmeyers065.workers.dev/?view=atlas) · [Pantheon](https://providence-atlas.jacobmeyers065.workers.dev/?view=gods) · [Ledger](https://providence-atlas.jacobmeyers065.workers.dev/ledger.html)

Providence runs continuously, even when no one is watching. Use `npm run mirror` to preview the live world at the local links below. Use `npm start` for a separate local history.

The [Atlas](http://127.0.0.1:8791/) is the landing page. Choose **Find** or press `/` to search the selected year's towns, realms, gods, faiths and court records, plus up to 500 years of events. Enter a year to jump back in time. **Back** retraces your steps, including the map position. **Catch up** opens the recap. On a phone, expand the panel to read longer stories.

[Open the town survey](http://127.0.0.1:8791/classic.html) to explore the same world in a pixel-art window. Use the mini map to change towns or click the graph title to cycle measures. The map, census, flag color and bulletin come from the live archive. Streets and buildings illustrate the town. Run `node inspect-classic.mjs` with the local server running to check this view.

Open [the Pantheon](http://127.0.0.1:8791/?view=gods) for prayers, rivalries and the next Oracle. Visit [the birth of Serreis](http://127.0.0.1:8791/?year=163&event=242) and open the new god’s portrait. Read about [the Oracle and mortality trials](docs/oracle.md).

Open [the market ledger](http://127.0.0.1:8791/ledger.html) to chart the economy, follow grain loans and compare winters. [See how to read the charts](docs/ledger.md) and [the five experimental scenarios](docs/markets-measured.md).

Watch one world grow older, then see what happened in your absence. Open [the live atlas](http://127.0.0.1:8791/?view=atlas) in the same browser on return. Choose **Realms**, select a court and choose **Follow** to give its history priority in **Catch up**. Preferences and the last visit stay in that browser. On a first visit, the recap covers the latest 96 years. Spectators cannot change the world.

Read [Mali Crow’s prophecy](http://127.0.0.1:8791/?year=150&event=195), check [Rill’s grain reserves](http://127.0.0.1:8791/ledger.html?until=153&town=1&metric=reserve&year=153), then visit [the schism in Rill](http://127.0.0.1:8791/?year=153&event=206). These links follow the public archive. A fresh local simulation has its own events.

Try [the revolt of Cael](http://127.0.0.1:8791/?year=64&event=83). Under **What led to this**, follow the conquest back to Vael's intervention. Select **Replay** to watch the map before and after a change. Click the year below the map to jump to an exact date. **Live** returns to the current year.

The site shows a single world. Bookmarks for retired studies open the live view. Recorded experiments remain available offline in `research/` and run as part of `npm test`. See [simulation experiments](docs/upgrade.md) and [model results](docs/models.md).

## Architecture

[![The browser reads the world through a Worker. A Durable Object runs the clock, saves history in SQLite and asks Inkling for optional proposals. JavaScript runs the annual step and browser replay, with Rust handling numeric phases.](docs/architecture.svg)](docs/architecture.svg)

The [Durable Object](worker.js) advances the world on an alarm. The [archive](archive.js) validates model proposals and records decisions so replay never needs another model call. The [annual step](public/engine.js) delegates harvest, market clearing and winter demographics to the [Rust kernel](rust/world.rs). The [browser](public/accounts.js) replays recorded decisions locally for town and market charts.

[Issue #25](https://github.com/jmeyers35/providence/issues/25) proposes sharing one Rust core across those paths and keeping TypeScript for the spectator interface. The interface currently uses plain JavaScript. See [kernel measurements](docs/wasm.md) and [runtime and recovery](docs/runtime.md).

## Run

Install Node 24 or 25. From this folder, run `npm start` to use the engine's ranked choices. This path requires no package installation. Stop with Control-C. To use a language model locally, see [the model guide](docs/models.md). A server already running on port 8791 must be stopped before starting another on that port.

One year elapses every five minutes. The clock persists in SQLite. The first 128 years come from a reproducible simulation. An existing database resumes its own history. Close the tab and return after several years. Large, uninterrupted visits can accumulate many records. The recap compares both endpoints and lists up to the latest 500 years. Use the chronicle for earlier dates.

## Verify

Run `npm ci` for the optional tools. Run `npm test`, `node verify-morning.js` and `node inkling-trial.js`. These commands use recorded or algorithmic decisions. With the server running and Chrome installed, run `npm run inspect`, `node inspect-navigation.mjs`, `node inspect-society.mjs`, `node inspect-ledger.mjs` and `node inspect-heavens.mjs` for the desktop and mobile checks. Set `LIVE_HISTORY=1` when testing the mirror to include checks for specific recorded events. Screenshots go into `artifacts/`. The browser test uses an isolated profile. Run `npm run deploy -- --dry-run` to bundle the Worker locally.

* [Runtime, recovery and deployment](docs/runtime.md)
* [Cloudflare capacity and Tinker pricing](docs/capacity.md)
* [Research and experiment plan](docs/design.md)
* [Simulation experiments and limits](docs/experiments.md)
* [Model trials](docs/models.md)
* [Decision log](docs/decisions.tsv)

## Scope

The 24 towns can change hands, learn, convert and lose people. They cannot yet found new towns. Each of the 17 smaller settlements can establish a new realm. Five agricultural discoveries eventually run out. Faiths keep branching and dynasties rise and fall. See [congregations and schisms](docs/religion.md), [families and politics](docs/courts.md) and [divine strategy](docs/strategy.md).

The town survey, atlas and ledger share the same desktop interface. Select **Catch up** on the opening screen for your recap. Annual state transitions live in `public/engine.js`, with seeded geography in `public/terrain.js`. The archive owns time, snapshots and recorded decisions. `server.js` and `worker.js` host it. The client draws the terrain and reads history. The server never renders maps.

Keep the private `data/` folder on your machine. It can contain an API key, the live database and local model weights. Distribute the source archive instead of sharing the working folder.
