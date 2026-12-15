# The Providence Gazette

Open **Gazette** beside Atlas to read the latest issue. The clock publishes on years 10, 20, 30 and so on. Each issue covers the ten years ending on its publication date. Use the year picker to open older issues. Links to the people, places and stories you follow appear below the articles.

## Preview the paper locally

Run `npm start -- --gazette-trial` and open [year 150](http://127.0.0.1:8791/?edition=150). This starts a frozen, in-memory copy of the public record through year 228. It uses the [saved Inkling replies](../research/gazette-150.json) and any newer trial results in `artifacts/`. It requires no key, makes no model calls and leaves the local world alone.

Ilia ran short of grain in year 148. Click #189 for the size of the shortfall, #190 for the change in ruler and #196 for the later shipment. Use Back after each visit. The Gazette prints approved Inkling articles under the pen name **Sable Rook**. Run `LIVE_HISTORY=1 AI_ISSUE=150 node inspect-gazette.mjs` against the preview to check these views in Chrome.

## Tune Inkling

Edit the writer and reviewer prompts in [newsroom.js](../newsroom.js). Inspect the actual writer input with `node research/gazette-trial.js 150 210`. Add `--full` to include up to three briefs. The clock normally assigns only the lead to Inkling and prints the remaining stories from the archive.

With billing approval, run `node research/gazette-trial.js --paid 150 210`. The command reads `PROV_TINKER_KEY` or the key file at `PROV_TINKER_FILE` (default `data/tinker.key`). It uses Inkling 2 Mini Serving for up to two requests per issue, outside the running world's quota. Each run accepts one to six issue dates. The latest trial for each year replaces its local JSON file in `artifacts/`. Restart the preview after a trial. It checks that the recorded sources and review inputs match before showing the result.

The writer sees event IDs, dates, headlines and recorded outcomes. The program checks citations, names, numbers and language. A fresh Inkling request checks the surviving articles against the cited events. This can miss factual errors. Open the numbered links to check the original records. The paper always takes direct quotations from history.

In 12 local requests, Inkling used 6,470 input and 20,662 output tokens. The first two four-story drafts hit the 1,536-token limit. With 3,072 available, a year-150 draft and review produced two approved articles out of four. The year-210 request still hit the limit. Sending only its lead and two consequences produced a complete draft in 1,232 output tokens. That draft had no remaining review call and stayed unpublished. These are individual prompt trials, too few to estimate an acceptance rate.

## Why ten years

Run `node research/gazette-intervals.js` to compare every interval from 10 through 20 years and a 32-year baseline. The experiment partitions years 129 through 992 into complete calendar issues for seeds 714, 1, 42, 57 and 926. These runs use the engine's ranked choices. A separate replay uses recorded decisions for years 129 through 228.

The rule was to choose the shortest interval with three distinct stories on at least 90% of front pages and a recorded consequence for the lead on at least 70%. Differences under five percentage points count as ties. These measures estimate how much material the paper has. They do not measure reader preference.

| Years | Issues per seed | Leads with a consequence, median (range) | Mean wait to print | Recorded leads with a consequence |
| ---: | ---: | ---: | ---: | ---: |
| 10 | 86 | 93.0% (88.4–95.3%) | 22.1 min | 8/9 |
| 12 | 71 | 95.8% (91.5–97.2%) | 25.8 min | 8/8 |
| 15 | 57 | 96.5% (94.7–100%) | 35.3 min | 6/6 |
| 20 | 42 | 97.6% (95.2–100%) | 49.6 min | 4/4 |
| 32 | 27 | 100% (96.3–100%) | 85.2 min | 3/3 |

All 430 simulated ten-year issues had at least three stories, as did all nine recorded issues. Wait is the time from each selected headline event to publication at five minutes per year. A consequence must explicitly cite the lead as its cause within that issue.

[Year 210](http://127.0.0.1:8791/?edition=210) connects Vael's banner at Rill in year 204 to the losses of Yorren and Cael by year 208. A twelve-year cycle put Cael in the following issue. A twenty-year cycle kept the campaign together but held it until year 220.
