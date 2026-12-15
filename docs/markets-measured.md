# What did credit change?

Grain loans kept towns fed during individual crises. Over five centuries the worlds with credit recorded exactly as many new famines as the worlds where merchants demanded cash. **Keep the loans for the stories they create. Keep shrine alms because they helped borrowers repay.**

## Two winters, two outcomes

In seed 2, drought struck Voss in year 249. Ilia sent 1,592 rations and accepted a promise for 1,220 silver. Voss paid the last 38 silver in year 255. When we replayed that winter without fresh credit, Voss fell 34% short of a full ration. 168 people fled to Ilia. The world ended the year with 340 fewer residents.

In seed 7, Solun sent 1,414 rations to Mirea in year 239. Mirea paid 529 silver and borrowed 1,366. The town ended the year with 4,321 residents. Without that loan, famine struck and 3,954 remained. In year 245 Mirea defaulted. Solun wrote off 882 silver. Tari lost six points of legitimacy, and merchants demanded cash until year 254.

These examples come from [the simulated histories and their alternative winters](market-trials.json). For each seed we selected the single-loan winter with the largest immediate population gain among winters where credit prevented a famine. They illustrate unusually large effects.

## What happened across the worlds?

Each row covers the same 16 seeds, 500 years per seed. Trade counts each shipment once at its full sale value, including unpaid balances. A town has an empty purse if it ends the year with zero silver.

| Rules | Mean population | New famines | Drought recovery | Mean annual trade in silver | Empty purses | Defaults on resolved loans |
|---|---:|---:|---:|---:|---:|---:|
| Original free grain relief | 108,518 | 1,424 | 49.2% | — | — | — |
| Markets with cash payments only | 108,369 | 1,536 | 45.6% | 2,933 | 1.36% | — |
| Credit without alms | 108,453 | 1,535 | 43.4% | 2,073 | 12.92% | 76.55% |
| Credit without alms, 12 years to repay | 108,479 | 1,578 | 42.3% | 2,071 | 13.93% | 50.94% |
| Credit and alms, 6 years to repay | 108,248 | 1,536 | 47.6% | 2,935 | 1.96% | 16.68% |

**Relief remained more effective against famine.** The full economy recorded more famine starts than the original rules in 15 of 16 pairs. It changed production and trading together. This comparison cannot isolate which change drove the gap. Each full world retained at least five active realms.

**Alms mattered more than a longer repayment period.** Without alms, 1,704 of 2,226 resolved loans ended in default. With alms, 338 of 2,026 did. Another 17 remained open. Shrines moved existing silver between communities linked by faith. Trade increased and fewer purses emptied in every paired world. Even with alms, one town held 45.5% of its world's silver at an annual check.

**Prices varied locally.** Across 192,000 town observations in the full economy, the 10th, 50th and 90th percentiles of local grain quotes were 0.88, 1.30 and 1.69 silver per ration. A merchant's final price also reflects the other town's quote. Town balances per resident at those percentiles were 0.085, 0.412 and 1.055 silver. The simulation pools town cash and cannot measure inequality between households.

## Why did the two credit comparisons differ?

We replayed each of the 1,815 years in which suppliers extended credit. Each replay began from the same saved state, kept outstanding debts and blocked new loans for that year alone. The replays produced **189 additional famine starts** in total, ranging from 6 to 17 per seed.

With cash required for all 500 years, the histories diverged. Town populations, inventories, alliances and divine choices changed. Credit produced fewer famine starts in seven seeds, more in eight and the same number in one. A short-term benefit did not reliably predict long-term outcomes.

## Reproduction

Run `node market-trials.js 16 500 docs/market-trials.json` from the project directory. [The harness](../market-trials.js) uses seeds 1 through 16. It enables courts and religious minorities at year 128. Each ruleset receives a copy of the same year 148 world and advances through year 648. Choices use the built-in policy. The experiment makes no model calls and reads no live archives.

Each famine count records the onset of a shortage over 29%. Drought recovery means reaching 95% of the previous year's population ten years after a drought began. Only droughts with ten years of follow-up qualify. The full economy met that threshold in 777 of 1,633 cases. Migration, later shocks and other events can affect that result.

Annual checks cover fixed silver supply, balanced transfers, shipment values, grain volumes, positive prices, nonnegative inventories and living towns. At the end, issued loans must equal repayments, defaults and outstanding debts combined. Each seed's first financed year must reproduce exactly from its saved state. A second run reproduced the full results file byte for byte. The scenarios describe these worlds under these rules. They cannot establish that viewers find a world more interesting.
