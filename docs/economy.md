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

**Workshops and fields.** Two endowments generated from the seed and town identifier determine woodland productivity and craft skill. A town with productive groves specializes in timber. Skilled towns with less woodland specialize in tools. Others favor grain. A specialty describes an advantage. All towns can work in all three industries.

When timber grows dear relative to grain, more people cut wood. When tools command a premium over timber and grain, workshops take on extra hands. War damage and plague reduce output. Each tool bundle consumes two logs. Households burn wood, 16% of stored timber spoils each year and 24% of older tools wear out. Working in the woods and workshops takes people away from the fields. Tools improve harvests up to one bundle per ten residents. Imported inputs can affect the following harvest.

**Shrines.** A debt-free town can give 8% of coin above 0.38 silver per person. Hospitality raises that rate to 12%. The shrine seeks the greatest need among towns where somebody follows the donor town's majority faith. It weighs the shortfall in net cash by that congregation's share of the population. The shrine sends no more than the resulting amount rounded up. Gifts cross political borders. They move existing coin before debts come due.

**Bonds.** Each borrower pays up to a third of its purse each year, rounded up, then commits all available coin in the sixth year. Paying in full gives the governing court up to two points of legitimacy. Default costs up to six points depending on the unpaid balance per resident. Foreign courts lose two points of mutual trust. Merchants require cash for nine years after default. A town carries its debt through conquest, secession or succession.

**Prices and sales.** Local prices respond to stock per person, purchasing power after debt and the previous quote. Timber costs also affect tool prices. Grain clears first. The town with the lowest ratio of supply to need has first choice among four nearby markets. Rival courts bar ordinary trade. Sellers retain a local reserve. Merchants sell grain above 108% of their town's annual needs while other courts protect 116%.

A buyer seeks the cheapest eligible seller first. A grain shortage can force a purchase even above the buyer's local quote. An industrial buyer can wait and keeps a cash cushion. The invoice blends 65% of the seller's quote with 35% of the buyer's, then rounds the bill to whole silver. Grain caravans can also carry infection, religion and diplomacy.

**New credit.** A town below 88% of a full ration can seek a supplier's bond if it has no unpaid bond or embargo. A lender must hold over 0.2 silver per resident. Credit depends on the buyer's legitimacy and population, with a cap of 32% of the seller's cash per invoice. A bond must cover about 0.04 silver per borrower resident or more. Deferred payment creates a claim for the seller. No coin changes hands on the deferred part until the buyer pays.

## Limits and tests

These rules model a town as a pooled economy. They omit household inequality, wages, banks and separate public treasuries. Wood supply renews at a fixed productivity. Shrine gifts can cross rival territory without transport costs. Processing order can affect whom a town reaches first. The opening stocks, bargaining weights and deadlines are design choices.

Run `node --test tests/economy.test.js` for controlled shortages, succession of debt after conquest, cross-border alms, workshop inputs, account reconciliation and deterministic replay. See [the matched trials](market-trials.json) for the comparison across worlds.
