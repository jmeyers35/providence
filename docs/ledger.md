# The Market Ledger

[Read the live accounts](http://127.0.0.1:8791/ledger.html) or open **Economy** in the atlas. Choose a town and a measure, then point at a year or use the arrow keys. Click or tap to pin a year. **Latest year** releases the pin. The smaller charts switch measures. The trade register lists invoices, deferred payments, shrine gifts and the towns involved. Choose either trading partner to see its accounts. The winter chart below compares the grain left in all 24 towns.

Open [the grain loan to Mero](http://127.0.0.1:8791/?year=164&event=247) and follow the cause back to the drought. Open the town’s ledger from the historical view. **Go live** returns to the latest accounts. See [market experiments](markets-measured.md) for comparisons with other simulations.

## Reading the figures

The green line follows your selection. A dashed gold line compares a town with the world for prices and reserves. Each point represents one year. A local price is the quote before purchases, while a sale uses the quotes at both ends of the route. World prices are unweighted town means. Food reserves use total grain divided by total population. Annual world trade counts each shipment once. A town's trade includes imports and exports. Town alms count silver received less silver sent. World alms count the full value of gifts. Cash includes merchants and households.

The charts have four windows up to 160 years long. The actual time span depends on available observations. Prices and shipments begin after the first market harvest. A dash means no record. Use the atlas timeline to reach an older year, then open the ledger for that period. The live ledger refreshes every five minutes while visible. To get fresh data immediately, reload it. [How production, credit and religion interact](economy.md)

## The first entries in the running world

The archive added courts in year 135 and markets at the end of year 149. The upgrade kept all 193 events, recorded decisions, existing fields and earlier snapshots. The Node server resumed the same clock with the local Qwen model. Opening cash totaled 57,369 silver. In year 150, 15 shipments changed hands for 3,640 silver.

* [Ilia's register](http://127.0.0.1:8791/ledger.html?until=150&town=18&metric=reserve&year=150) shows 753 rations from Esra for 1,001 silver. The trade prompted [a mutual defense agreement](http://127.0.0.1:8791/?year=150&event=196).
* [Rill's register](http://127.0.0.1:8791/ledger.html?until=150&town=1&metric=reserve&year=150) shows about 3.75 months of food. [Mali Crow's prophecy](http://127.0.0.1:8791/?year=150&event=195) predicts at least two months in year 153. The model chose to dispute a sign. Its public speech also mentioned a granary, but no such agreement was signed. The adapter now catches that copied menu phrase in future responses. Earlier statements remain intact.

A fresh installation starts both expansions at year 128. It will have its own history. The source archive omits private data, model weights and keys. [Runtime and recovery](runtime.md) · [Revised capacity estimate](capacity.md)

## Verification

Run `npm test` and `node verify-morning.js`. With the local server running and Chrome installed, run `node inspect-ledger.mjs` for desktop and phone checks. Use `LIVE_HISTORY=1` with the mirror to verify the two year 150 links. These checks never send inference requests.
