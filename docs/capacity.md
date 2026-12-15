# What fits on the free plan?

One unattended world with a small audience fits on paper. The limiting resource for spectators is the dynamic request count. The limiting resource over years is archive storage. The estimates use local storage and timing tests. The hosted Worker uses Tinker Serving. The first launch carried the public record through year 162. Prices and limits below reflect official pages checked on December 14, 2026.

## One world at five minutes per year

| Resource | Published free allowance | Load estimate |
|---|---|---|
| [Static Assets](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/) | Unlimited direct asset requests | HTML, fonts, scripts, and artwork bypass Worker code. |
| [Workers](https://developers.cloudflare.com/workers/platform/pricing/) | 100,000 dynamic requests per day | 50 equivalent full-day viewers polling once per minute use 72,000 requests. Another 10,000 historical reads bring the total to 82,000. |
| [Worker limits](https://developers.cloudflare.com/workers/platform/limits/) | 10 ms CPU per invocation, 128 MB memory | The Worker only routes API requests. No simulation runs in the router. |
| [Durable Objects](https://developers.cloudflare.com/durable-objects/platform/pricing/) | 100,000 requests and 13,000 GB-s per day | About 82,288 requests including 288 alarms. Even continuous residence of one object at 0.128 GB for 86,400 seconds costs 11,059 GB-s. |
| SQLite reads | 5 million rows per day | At 4 rows per poll and 100 per historical request, about 1.29 million rows plus clock and initialization reads. |
| SQLite writes | 100,000 rows per day | 288 history rows, 288 head updates, 9 snapshots, and 576 alarm writes per day, plus decision claims and token accounting for model responses. |
| SQLite storage | 5 GB per account | Plan around 0.68 GB per real year per world. Review growth quarterly. |

The Gazette adds 288 progress updates, 28 or 29 editions and one chapter row plus two index entries per event each day. The initial migration indexes all prior history once. At three events per year, steady-state indexing adds about 2,900 writes per day. Each issue reads its publication interval, a thread of up to 80 events and a handful of dated states. Story pages also read up to 96 years of related records. The browser does not poll for editions. At five minutes per year, the optional editor has up to 29 publication dates per day, including years that overlap the council. Each issue can add two calls, even on a council date. Digest editions require no inference.

The ledger refreshes every five minutes. It requests at most 160 rows of decisions, a head row, one snapshot and up to 31 more years of decisions to reach the opening date. If all 50 viewers watched only the ledger, 14,400 requests at 193 rows each would read about 2.78 million rows daily. Allow another million for 10,000 history reads averaging 100 rows. Charts use the existing archive and add no writes.

These are planning assumptions. Other Workers, crawlers, page loads, history scrubbing, and polling from hidden tabs can exhaust the account quota. Ten thousand maximum-size 500-year archive requests alone read five million history rows. Conditional polling saves bandwidth but each 304 still invokes the Worker. At 50 continuously connected viewers and 160 KB per changed state every five minutes, state updates transfer about 2.3 GB per day before compression. A larger audience warrants [hibernating WebSockets](https://developers.cloudflare.com/durable-objects/best-practices/websockets/). They avoid charging for idle connections and outbound messages. Polling keeps reconnects and historical reads on one protocol for now.

The [Durable Objects limits](https://developers.cloudflare.com/durable-objects/platform/limits/) table gives a default CPU budget of 30 seconds per object invocation. The same page mentions Worker limits. The implementation leaves the router far below the stricter target by design and moves 128 years of initial simulation into the build. Production CPU remains unverified. For storage, the table lists 10 GB per object while the page's full-storage FAQ says 1 GB on Free. Plan for **1 GB**. Start archival work well before 750 MB, roughly 13 months at the measured rate. A full object rejects writes. The app never deletes old years automatically.

The [Rust migration benchmark](wasm.md#local-cpu-and-capacity) measures local router, object, SQLite and browser costs separately. Its historical requests select a single year, so the table above allows for more expensive history queries.

## Storage measurement

Run `node measure-storage.js`. With seed 714 and algorithmic decisions, 10,369 stored years through year 10,368 used 67,362,816 SQLite page bytes including the Gazette index and editions in memory. The final state occupied 162,055 bytes. All 325 snapshots averaged 157,722 bytes each. Yearly event arrays averaged 889 bytes. This deterministic sample includes page slack and excludes the temporary write journal. At 105,120 years per real year the projection is 683 MB, compared with 639 MB before the Gazette. Different worlds, generated speech, and provider accounting can change it.

Before the upgrade, local verification covered an actual Node server process restart and a rejected retry during model inference. Local Wrangler initialized year 128 with the same state as Node, served an identical replay of year 115, and reached 131 after 3.4 seconds without clients at one second per year. This verifies elapsed-time behavior in the emulator. It does not measure edge CPU time.

## What a century costs

The live Worker uses [OpenRouter](openrouter.md#century-chapters-and-reviewer-checks). At five minutes per year the world spans 86.4 centuries per 30 days. At measured usage a Neon chapter and Haiku review cost about $0.07 for one attempt. Rejections can trigger a new attempt every six years. There is no daily inference cap.

### Earlier Tinker configuration

[Tinker pricing](https://thinkingmachines.ai/tinker/pricing/) distinguishes free training and sampling from production Serving. Free sampling uses `thinkingmachines/Inkling-2-Mini:peft:65536:free`, a 64K context and rate limits. Prepaid accounts need a positive balance. This app does not use the training API.

Councils, births and the Gazette use the [Inkling 2 Mini Serving ID](https://tinker-docs.thinkingmachines.ai/tinker/models/models_and_pricing/) `thinkingmachines/Inkling-2-Mini:peft:262144:serving` at $0.15 per million uncached input tokens and $0.50 per million output tokens. At 1,000 input and 1,536 output tokens, each request costs $0.000918. A century spans 16 or 17 council decisions, about **$0.0153** on average. Births can add up to two extra requests in a typical century. At five minutes per year, expect 48 regular council decisions per day. These examples ignore cache discounts and assume fixed input size. They are estimates, not a billing cap.

**There is no daily request cap.** The clock can make a council or birth request and both Gazette calls in one year. It claims the decision year before inference to prevent duplicates after a crash. For these requests the adapter rejects serialized messages above 4,096 UTF-8 bytes, requests at most 1,536 completion tokens per council or 3,072 per Gazette request, times out after 25 seconds, and never retries. Actual billed input includes provider formatting. Set provider-side spending controls separately.

[Serving features](https://tinker-docs.thinkingmachines.ai/tinker/serving/features/) allow the lowest reasoning effort but provide no structured output guarantee. The [Chat Completions adapter](https://tinker-docs.thinkingmachines.ai/tinker/reference/openai/chat-completions/) reads completed public content only. The engine accepts a legal target, power, and short speech for the current god. Invalid output falls back to ranked actions. Public speech is model-generated text. Review moderation needs before publishing. Tests use a mock transport. No paid call is necessary to run them.

At five minutes per year, the clock completes an average of 86.4 new 100-year chapters per 30 days of history, down from 135 at 64 years. With Tinker, each chapter uses [Inkling 2 Small](https://tinker-docs.thinkingmachines.ai/tinker/models/models_and_pricing/) for a draft and a separate review. Its Serving ID is `thinkingmachines/Inkling-2-Small:peft:262144:serving`. Uncached input costs $0.30 per million tokens and output costs $1.00 per million. If the chapter fails, the next eligible turn can try again. At five minutes per year there are 48 eligible turns per day, so a persistent failure or backlog can add up to 96 requests per day. Each request allows 32,768 UTF-8 bytes of messages, 16,384 completion tokens and 120 seconds. Published chapters cost no further inference.
