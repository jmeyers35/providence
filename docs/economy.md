# How a failed harvest becomes a political crisis

When a town runs out of silver and grain, a neighboring merchant can supply food on credit. Six years later a different ruler might inherit the consequences. The creditor can lose the unpaid balance. The debtor can lose legitimacy, trading partners and the ability to borrow again. A minority congregation might save the bond by receiving alms from a wealthy shrine abroad.

## Read the accounts

A town keeps stocks of grain, timber, tool bundles and silver. Each town starts with about 0.56 silver per resident, 8 tool bundles per 100 people and 9 logs per 100 people. Its granary retains the food it already had. The opening year shows initial balances. Reference prices stay hidden until the first annual quotes. The first actual trades occur a year later. Earlier years have no market quotes.

| Measure | Meaning |
|---|---|
| Harvest | New grain produced this year, in annual rations for one person. |
| Grain reserve | Grain still on hand after winter consumption, losses, conflict and any late divine relief. |
| Price | Local quote in silver per unit before trade. A town posts a quote even when no goods change hands. |
| Import or export value | Gross invoices this year, including deferred payments. Counting both sides doubles world trade. |
| Cash | Coins held in town at year end. Alms, repayments and cash sales move silver between towns. |
| Debt | Unpaid face value of the town's outstanding purchase on credit. A merchant's claim carries no interest. |
| Alms | Silver received by congregations less silver sent to other towns this year. |

## The trading year

**Workshops and fields.** New archives start with `rules.production = 1`. Select a town in the Market Ledger to see its workshop. **Made** counts new output before local use. **Stock** shows what remains after trade. The bottleneck describes production before caravans arrive. A town can run out of ore in spring and finish the year with imported ore.

Two logs yield one unit of charcoal. A furnace uses one charcoal and one ore to make one iron. A smith turns one iron into one bundle of farm tools. If iron runs short, each spare log can repair one worn bundle, up to half the year's worn tools. The Ledger lists repairs separately. Older saves keep the original recipe of two logs per bundle.

Woodland productivity and craft skill come from the world seed. Sparse woodland favors mining. Dense woodland favors logging and charcoal. Skilled towns can smelt and forge more. Workshops respond to last year's prices and stop adding to an input stock once it reaches about 8.5 units per 100 residents. Ore, charcoal and iron can travel on the same routes as timber and tools. Rivals can block those imports.

War damage and plague reduce available labor. Households burn wood, 16% of stored timber spoils each year and 24% of older tools wear out. Work in mines, woods and workshops takes people away from the fields. Tools improve harvests up to one bundle per ten residents. Imports can affect the following harvest.

**Shrines.** A debt-free town can give 8% of coin above 0.38 silver per person. Hospitality raises that rate to 12%. The shrine seeks the greatest need among towns where somebody follows the donor town's majority faith. It weighs the shortfall in net cash by that congregation's share of the population. The shrine sends no more than the resulting amount rounded up. Gifts cross political borders. They move existing coin before debts come due.

**Bonds.** Each borrower pays up to a third of its purse each year, rounded up, then commits all available coin in the sixth year. Paying in full gives the governing court up to two points of legitimacy. Default costs up to six points depending on the unpaid balance per resident. Foreign courts lose two points of mutual trust. Merchants require cash for nine years after default. A town carries its debt through conquest, secession or succession.

**Prices and sales.** Local prices respond to stock per person, purchasing power after debt and the previous quote. Timber costs also affect tool prices. Grain clears first. The town with the lowest ratio of supply to need has first choice among four nearby markets. Rival courts bar ordinary trade. Sellers retain a local reserve. Merchants sell grain above 108% of their town's annual needs while other courts protect 116%.

A buyer seeks the cheapest eligible seller first. A grain shortage can force a purchase even above the buyer's local quote. An industrial buyer can wait and keeps a cash cushion. The invoice blends 65% of the seller's quote with 35% of the buyer's, then rounds the bill to whole silver. Grain caravans can also carry infection, religion and diplomacy.

**New credit.** A town below 88% of a full ration can seek a supplier's bond if it has no unpaid bond or embargo. A lender must hold over 0.2 silver per resident. Credit depends on the buyer's legitimacy and population, with a cap of 32% of the seller's cash per invoice. A bond must cover about 0.04 silver per borrower resident or more. Deferred payment creates a claim for the seller. No coin changes hands on the deferred part until the buyer pays.

## Limits and tests

These rules model a town as a pooled economy. They omit household inequality, wages, banks and separate public treasuries. Wood supply renews at a fixed productivity. Shrine gifts can cross rival territory without transport costs. Processing order can affect whom a town reaches first. The opening stocks, bargaining weights and deadlines are design choices.

Run `node --test tests/economy.test.js` for controlled shortages, succession of debt after conquest, cross-border alms, workshop inputs, account reconciliation and deterministic replay. See [the matched trials](market-trials.json) for the comparison across worlds.

## Compare production chains

Run `node production-trials.js` with the checked-in Wasm. The trial pairs the original recipe with the forge across six seeds for 40 years each. It checks each town's materials against recipes, wear, repairs and shipments. It also checks total silver and net ore exports from mining towns.

The drought sets three years of stress in every town at year 11. The closure suspends all market trade, including grain and shrine transfers, for years 11 through 15. Harvest totals cover those five years in all scenarios. Recovery counts towns at or above their year 10 population in year 25, out of 144. It includes towns that never declined.

| Scenario | Original harvest | Forge harvest | Original recovery | Forge recovery |
|---|---:|---:|---:|---:|
| No intervention | 3,012,031 | 2,969,143 | 133 | 130 |
| Drought | 2,118,818 | 2,082,923 | 115 | 117 |
| Trade closure | 3,006,850 | 2,968,164 | 130 | 128 |

Mining towns exported more ore than they imported in all 18 forge runs. In seed 102 during the closure trial, they mined slightly less per resident than other towns over the full run. Production can slow when storage fills. The closure affects the entire market, so the comparison cannot isolate the effect of blocking iron alone.

The script reports minimum, median and maximum milliseconds per annual engine tick across the six seeds. It includes state serialization and excludes database writes, model calls and the inventory audit. The local timings cannot establish hosted cost.

| Candidate | What changes for food security | Decision |
|---|---|---|
| Timber and ore to farm tools | Shortages affect the next harvest through the existing tool bonus. | Implement first. |
| Grain to flour to bread | Milling and baking could change the edible share of a harvest. | Defer until grain stocks distinguish seed from edible rations. Counting both grain and bread risks feeding people twice. |
| Wool to cloth to luxury goods | Exports could finance grain imports if wealthy households buy cloth. | Revisit with household demand and class income in #14. |
