# Providence

[Watch the public world](https://providence-atlas.jacobmeyers065.workers.dev/) · [Atlas](https://providence-atlas.jacobmeyers065.workers.dev/?view=atlas) · [Pantheon](https://providence-atlas.jacobmeyers065.workers.dev/?view=gods) · [Ledger](https://providence-atlas.jacobmeyers065.workers.dev/ledger.html)

Providence runs continuously, even when no one is watching. The current public world starts in year 0 with courts, markets, faiths and the Oracle already active. Use `npm run mirror` to preview the live world at the local links below. Use `npm start` for a separate local history.

The [Atlas](http://127.0.0.1:8791/) is the landing page. Choose **Find** or press `/` to search the selected year's towns, realms, gods, faiths and court records, plus up to 500 years of events. Enter a year to jump back in time. **Back** retraces your steps, including the map position. On a phone, expand the panel to read longer stories.

[Open the town survey](http://127.0.0.1:8791/classic.html) to explore the same world in a pixel-art window. Use the mini map to change towns or click the graph title to cycle measures. The map, census, flag color and bulletin come from the live archive. Streets and buildings illustrate the town. Run `node inspect-classic.mjs` with the local server running to check this view.

Select a town in the Atlas to see [how local customs change decisions](docs/cultures.md). Follow the dated source of a custom, then choose **View live town** to see its emblem and roofs. **Find** recognizes earlier local names.

Open [the Pantheon](http://127.0.0.1:8791/?view=gods) for prayers, rivalries and the next Oracle. Read about [the Oracle and mortality trials](docs/oracle.md).

A god’s portrait tracks [sanctuary vows](docs/ambitions.md) and what the god gave up to answer a prayer. Open **Temple inquiries** to see which [witnesses](docs/knowledge.md) the court believed. **What the Oracle sees** shows the last 24 years of need. Open **Relics** to trace [a vacant seat](docs/succession.md) from the death of one god to a rival’s challenge.

In the Pantheon, choose a god and open **Private letters**. A request for rain can bring two gods together against a stronger rival. Open a promise to trace [the bargain and its consequences](docs/voices.md#promises-of-rain).

Open the [Market Ledger](http://127.0.0.1:8791/ledger.html) to compare towns, realms and the world. Pin a year to trace a change in [output, wages or inequality](docs/indicators.md) to the [trade register and chronicle](docs/ledger.md). New worlds use [banks and public grain bonds](docs/banks.md). See the [currency trials](docs/bank-trials.md) and [five market experiments](docs/markets-measured.md).

## Lorebook

New to Providence? Open the [Lorebook](http://127.0.0.1:8791/lorebook.html) beside Gazette. On the standalone local server, start with **The Roads Between Towns**. Follow the people of Tern on three journeys to Mares, see how grain caravans brought new faiths to hungry towns, and find out which of Kelmar’s conquests outlasted its rulers.

The new public Lorebook begins empty. Its first chapter covers years 1–100 and appears after review. The original opening chapters covered 64 years each. Choose a chapter in **Contents** or read straight through with **Next chapter**. Select a footnote to open the records behind that paragraph, then choose a record to see the world that year.

Inkling wrote the four opening chapters through year 256 from the original public history. A fresh local world shares the first two. The [Historian](docs/runtime.md#lorebook) adds new chapters when a writer is enabled.

## Providence Gazette

Choose [**Gazette**](http://127.0.0.1:8791/?view=gazette) next to Atlas. An issue comes out every ten years, or 50 minutes at normal speed. Use the year picker to browse past issues.

**Read the story** traces the sources in order. **Back** restores your place. **Live atlas** returns to the present. [Preview an Inkling issue and compare publication intervals](docs/gazette.md).

For a divine intervention, choose **What if they abstained?** The browser verifies the recorded interval before trying two hypothetical alternatives. A fresh local history has its own events.

Follow a story, mortal, god, house, faith or realm from its record. Your follows stay in this browser. Near the bottom of each issue, select a follow to reopen a dated record or read a story through the present.

On a fresh standalone server, try [the revolt of Cael](http://127.0.0.1:8791/?year=64&event=83). Under **What led to this**, follow the conquest back to Vael's intervention. Select **Replay** to watch the map before and after a change. Click the year below the map to jump to an exact date. **Live** returns to the current year.

The site shows a single world. Bookmarks for retired studies open the live view. Recorded experiments remain available offline in `research/` and run as part of `npm test`. See [simulation experiments](docs/upgrade.md) and [model results](docs/models.md).

## Architecture

[![The Worker routes requests to a Durable Object. The object, browser and local experiments use the same Rust simulation.](docs/architecture.svg)](docs/architecture.svg)

The [Rust engine](rust/src/annual.rs) runs every year, checks proposed decisions and determines their consequences. The [Durable Object](worker.js) runs the clock. Its [archive](archive.js) stores snapshots, events and accepted decisions in SQLite. Replay uses those decisions without consulting a model.

The [TypeScript spectator interface](ui) loads the same [Wasm module](public/world.wasm) to draw terrain and reconstruct [ledger observations](rust/src/ledger.rs) from the archive. See [the interface, replay checks and CPU measurements](docs/wasm.md) and [runtime and recovery](docs/runtime.md).

## Run

Install Node 24 or 25. Run `npm ci` to install the tools and compile the interface, then `npm start` to use the engine's ranked choices. The repository includes the compiled Rust module. Stop with Control-C. To use a language model locally, see [the model guide](docs/models.md). A server already running on port 8791 must be stopped before starting another on that port.

One year elapses every five minutes. The clock persists in SQLite. The standalone server simulates the first 128 years on first launch. An existing database resumes its own history. Browse earlier issues of the Gazette or scroll back through the chronicle to see what happened.

## Verify

After editing Rust, run `npm run wasm` to rebuild the tracked module. Run `npm test`, `node verify-morning.js` and `node inkling-trial.js`. These commands use recorded or algorithmic decisions. With the server running and Chrome installed, run `npm run inspect`, `node inspect-navigation.mjs`, `node inspect-society.mjs`, `node inspect-cultures.mjs`, `node inspect-ledger.mjs`, `node inspect-heavens.mjs` and `node inspect-classic.mjs` for the desktop and mobile checks. The `LIVE_HISTORY=1` checks require the original timeline’s recorded events. Screenshots go into `artifacts/`. The browser test uses an isolated profile. Run `node inspect-lorebook.mjs` to check chapter navigation and source links. Run `node inspect-gazette.mjs` to check the paper, including the recorded story on the mirror with `LIVE_HISTORY=1`. Run `npm run deploy -- --dry-run` to bundle the Worker locally.

* [Runtime, recovery and deployment](docs/runtime.md)
* [Cloudflare capacity and Tinker pricing](docs/capacity.md)
* [Research and experiment plan](docs/design.md)
* [Simulation experiments and limits](docs/experiments.md)
* [Model trials](docs/models.md)
* [Decision log](docs/decisions.tsv)

## Scope

The 24 towns can change hands, learn, convert and lose people. They cannot yet found new towns. Each of the 17 smaller settlements can establish a new realm. Five agricultural discoveries eventually run out. Faiths keep branching and dynasties rise and fall. See [congregations and schisms](docs/religion.md), [families and politics](docs/courts.md) and [divine strategy](docs/strategy.md).

The town survey, atlas and ledger share the same desktop interface. Annual state transitions live in `rust/src/annual.rs`, with seeded geography in `rust/src/terrain.rs`. The archive owns time, snapshots and recorded decisions. `server.js` and `worker.js` host it. The client draws the terrain and reads history. The server never renders maps.

Keep the private `data/` folder on your machine. It can contain an API key, the live database and local model weights. Distribute the source archive instead of sharing the working folder.
