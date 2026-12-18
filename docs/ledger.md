# The Market Ledger

Open the [Market Ledger](http://127.0.0.1:8791/ledger.html) or choose **Economy** in the atlas. Use the market selector to choose a town, realm or the whole world. The green line shows that market. **Compare** adds a dashed gold line for a second market. Both use the same scale.

## Investigate a shock

1. Choose **Real GDP** to see changes in output at fixed prices. Compare **Nominal GDP** for output at local prices. Check **Real wage**, **Cash inequality** and **Grievances** to see how residents fared.
2. Click a year or press the left or right arrow key on the chart to pin it. Home and End select the first and last years. **Prev** and **Next** jump between diamonds marking shocks in the first market.
3. Choose **Register** to inspect the pinned year's invoices, deferred payments and shrine gifts. Expand **Bank accounts** for reserves, deposits, outstanding loans, equity and losses. Choose a trading partner to inspect its town.
4. Open a chronicle record in a separate tab. A bank loss links to the original grain bond. Return to the Ledger to continue the comparison. Copy the pinned address to save both markets, the measure and the time window.

**Latest year** releases a pin. A live Ledger checks for new years every five minutes while visible and unpinned. **Go live** leaves the historical view. Use the atlas timeline for periods outside the last 160 years.

See the [measure definitions and first available years](indicators.md). A gap or a dash means there is no record. A realm can lose its last town and later regain territory. Its chart uses each year's borders. Older worlds keep their recorded rules, so some measures never appear.

## Records from the original timeline

These examples refer to the retired timeline. The current world has its own event IDs.

The archive added courts in year 135 and markets at the end of year 149. The upgrade kept all 193 events, recorded decisions, existing fields and earlier snapshots. The Node server resumed the same clock with the local Qwen model. Opening cash totaled 57,369 silver. In year 150, 15 shipments changed hands for 3,640 silver.

* [Ilia's register](http://127.0.0.1:8791/ledger.html?until=150&town=18&metric=reserve&year=150) shows 753 rations from Esra for 1,001 silver. The trade prompted [a mutual defense agreement](http://127.0.0.1:8791/?year=150&event=196).
* [Rill's register](http://127.0.0.1:8791/ledger.html?until=150&town=1&metric=reserve&year=150) shows about 3.75 months of food. [Mali Crow's prophecy](http://127.0.0.1:8791/?year=150&event=195) predicts at least two months in year 153. The model chose to dispute a sign. Its public speech also mentioned a granary, but no such agreement was signed. The adapter now catches that copied menu phrase in future responses. Earlier statements remain intact.

A fresh installation starts both expansions at year 128. It will have its own history. The source archive omits private data, model weights and keys. [Runtime and recovery](runtime.md) · [Revised capacity estimate](capacity.md)

## Verification

Run `npm test` and `node verify-morning.js`. With the local server running and Chrome installed, run `node inspect-ledger.mjs` for desktop and phone checks. Use `LIVE_HISTORY=1` only with a copy of the original timeline. These checks never send inference requests.
