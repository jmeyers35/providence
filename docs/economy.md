# How a failed harvest becomes a political crisis

When a town runs out of silver and grain, a neighboring merchant can supply food on credit. Six years later a different ruler might inherit the consequences. The creditor can lose the unpaid balance. The debtor can lose legitimacy, trading partners and the ability to borrow again. A minority congregation might save the bond by receiving alms from a wealthy shrine abroad.

## Read the accounts

A town keeps stocks of grain, timber, tool bundles and silver. Each town starts with about 0.56 silver per resident, 8 tool bundles per 100 people and 9 logs per 100 people. New timelines put 18% of starting cash in the town bank. Its granary retains the food it already had. The opening year shows initial balances. Reference prices stay hidden until the first annual quotes. The first actual trades occur a year later. Earlier years have no market quotes.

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

**New credit.** A town below 88% of a full ration can seek a supplier's bond if it has no unpaid bond or embargo. A lender must hold over 0.2 silver per resident. Credit depends on the buyer's legitimacy and population, with a cap of 32% of the seller's cash per invoice. A bond must cover about 0.04 silver per borrower resident or more. Deferred payment creates a claim for the seller. In older worlds the seller waits for the buyer to pay. In new worlds [banks](banks.md) can advance silver against part of that claim. The supplier and banks share the risk of default. A supplier with an insolvent bank requires cash.

## Limits and tests

Markets pool town silver. Class accounts exclude bank claims and differences within a group. Courts draw on town purses. Wood supply renews at a fixed productivity. Shrine gifts can cross rival territory without transport costs. Processing order can affect whom a town reaches first. The opening stocks, bargaining weights and deadlines are design choices.

Run `node --test tests/economy.test.js` for controlled shortages, succession of debt after conquest, cross-border alms, workshop inputs, account reconciliation and deterministic replay. See [the matched trials](market-trials.json) for the comparison across worlds.

## Compare production chains

Run `node production-trials.js` with the checked-in Wasm. With town cultures active, the trial pairs the original recipe with the forge across six seeds for 40 years each. It checks each town's materials against recipes, wear, repairs and shipments. It also checks total silver and net ore exports from mining towns.

The drought sets three years of stress in every town at year 11. The closure suspends all market trade, including grain and shrine transfers, for years 11 through 15. Harvest totals cover those five years in all scenarios. Recovery counts towns at or above their year 10 population in year 25, out of 144. It includes towns that never declined.

| Scenario | Original harvest | Forge harvest | Original recovery | Forge recovery |
|---|---:|---:|---:|---:|
| No intervention | 3,012,020 | 2,969,148 | 133 | 129 |
| Drought | 2,114,771 | 2,079,896 | 117 | 114 |
| Trade closure | 3,006,848 | 2,968,156 | 129 | 127 |

Mining towns exported more ore than they imported in all 18 forge runs. Production can slow when storage fills. The closure affects the entire market, so the comparison cannot isolate the effect of blocking iron alone.

The script reports minimum, median and maximum milliseconds per annual engine tick across the six seeds. It includes state serialization and excludes database writes, model calls and the inventory audit. The local timings cannot establish hosted cost.

| Candidate | What changes for food security | Decision |
|---|---|---|
| Timber and ore to farm tools | Shortages affect the next harvest through the existing tool bonus. | Implement first. |
| Grain to flour to bread | Milling and baking could change the edible share of a harvest. | Defer until grain stocks distinguish seed from edible rations. Counting both grain and bread risks feeding people twice. |
| Wool to cloth to luxury goods | Exports could finance grain imports if wealthy households buy cloth. | Revisit with household demand and class income in #14. |

## Who benefits from trade?

New archives use `rules.classes = 1` and property voting. Existing saves keep their recorded rules. After the first year with temples, inspect `town.society.groups` in the world response. Each town keeps five accounts in this order: peasants, artisans, merchants, nobility and clergy.

The temple reserves part of town cash. The clergy's personal wealth excludes that reserve. Each year the groups divide the remaining cash in proportion to their previous wealth. This spreads net trade, debt payments, gifts and changes in the reserve across all owners. Each group spends a fifth of its opening balance, rounded to whole silver. Population, occupation, forging and trade determine how much of that spending each group earns.

For each group, closing wealth equals opening silver minus spending plus income minus taxes plus benefits. The town distributes all taxes in the same year. The sum of closing wealth and temple reserves equals town cash.

### How a coalition takes power

Towns choose a coalition in their first year and every fifth world year. Under property voting, wealth determines 90% of the base vote. Under popular voting, population determines 80%. Grievances mobilize extra votes. Foreign suppliers add up to 45 votes to local merchants according to invoice value and the sellers' previous merchant wealth per resident.

| Coalition | Members | Use of tax revenue |
|---|---|---|
| Commons | Peasants and artisans | Grain relief |
| Guilds | Artisans and merchants | Workshop contracts |
| Estates | Nobility and clergy | Court stipends |

The estates start with ten extra votes. Each coalition sets tax rates unless the trial fixes them. Its policy transfers silver between groups. It creates no grain or tools.

A change of coalition adds one point of court legitimacy. When population-weighted grievances reach 45 from below, a crisis costs two points instead. Follow `society.last` to the reform event for the previous coalition, votes, tax schedule, payments and legitimacy change. A shortage or the previous decision supplies the event's cause when available.

### Compare tax and voting rules

Run `node class-trials.js` against the tracked Wasm. Each row covers the same six seeds for 40 years, or 5,760 town-years. Flat taxes take 20% of income. The progressive schedule takes 5%, 15%, 25%, 40% and 20% in group order.

| Tax | Vote | Mean town wealth Gini | Moves per 1,000 resident-years | Coalition changes | Town-years in crisis |
|---|---|---:|---:|---:|---:|
| Flat | Popular | 0.2527 | 1.353 | 0 | 1 |
| Flat | Property | 0.2751 | 1.296 | 186 | 5 |
| Progressive | Popular | 0.2103 | 1.442 | 0 | 1 |
| Progressive | Property | 0.2300 | 1.392 | 194 | 4 |

The Gini assigns each resident their group's mean wealth and weights each town-year equally. A town without private silver scores zero. Moves count entry into crafts when peasants can afford apprenticeships and workshops have demand, plus returns to farming during shortages. Turnover counts changes of governing coalition. Crisis years count unrest at or above 45. Crises were rare in these runs, so a difference of one crisis year says little about long-term stability.

Run `node --test tests/classes.test.js` for the matched election in year five of seed 714. Giving the seller's combined noble and merchant fortune to merchants changes the buyer's policy from grain relief to workshop contracts. Both runs ship the same goods at the same prices.
