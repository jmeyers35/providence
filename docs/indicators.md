# Market Ledger measures

Each point describes one recorded year. The [Ledger](ledger.md) uses the towns that belonged to a realm at the end of that year. A conquest can raise its output without a change in any town's productivity. A realm with no towns has a gap. A zero is an observation.

## Which years have records?

| First available | Measures |
| --- | --- |
| First recorded year | Population and grain reserves in months, calculated as 12 times stored grain divided by residents |
| Market opening | Town cash, grain debt, timber and tools on hand |
| First market harvest | Prices, GDP, production, shipments, trade balance and alms |
| Temple opening | Temple wealth |
| First year with class accounts | Cash inequality, wages and grievances |
| Bank opening | Bank reserves, deposits, loans and losses |

The public year-zero timeline starts with opening balances in year 0 and annual production in year 1. A local archive initialized with 128 years of history opens markets in year 128. Class accounts start the year after temples open in worlds with class rules. Older archives keep their original rules. A series stays blank if that archive never recorded its inputs. The Ledger omits an aggregate when any member lacks the required accounts.

## Production and prices

**Nominal GDP** estimates the silver value of annual production. Each town values its output and the materials it consumed at its own quotes before trade. Realm and world totals add those town values. **Real GDP** uses the same quantities and fixed opening quotes. Compare the two to separate price changes from changes in output.

| Product | Opening silver per unit | Annual units counted |
| --- | ---: | --- |
| Grain | 1 | Rations harvested |
| Timber | 1.3 | Logs cut less two per charcoal unit and one per repair |
| Ore | 1 | Ore mined less ore smelted |
| Charcoal | 2.6 | Charcoal made less charcoal used in smelting |
| Iron | 3.6 | Iron smelted less iron used in new tools |
| Tools | 4 | Bundles made or restored |

In years before forges, each new tool bundle consumes two logs. There are no repairs or intermediate metals. A restored bundle counts at the price of a new one. Worn tools have no separate scrap quote. These estimates exclude services, transfers, capital wear and gains on existing stocks. The [production rules](economy.md) describe the inputs.

**Price** charts show silver per ration, log or tool bundle. Each town has equal weight in a realm or world average. A shipment can clear at a different price.

## Households and temples

- **Nominal wage** estimates annual earnings in silver per peasant or artisan. Divide the two groups' combined income before taxes by their combined population. The simulation records group income and population, so this estimate includes dependents.
- **Real wage** measures the grain those earnings could buy. Convert each town's earnings to rations at its own grain quote before dividing the total by the combined population.
- **Cash inequality** assigns each resident their local group's mean private cash. The Gini compares residents across all selected towns, including differences between towns. Zero means equal cash or no private cash. Values nearer one mean greater concentration. The measure excludes bank claims, temple funds and differences within a group.
- **Grievances** average the groups' scores on a scale of 0 to 100. Each resident carries equal weight.
- **Temple wealth** counts the silver temples reserve within town cash. Clergy also hold private cash in their own group accounts. Adding temple wealth to town cash would count the reserve twice.

## Trade and credit

**Trade value** counts each invoice touching the selected area once, including deferred payments. **Trade balance** subtracts imports from exports. Internal shipments cancel, so world trade balance is zero. Shrine alms show receipts less gifts sent, except the world line, which counts each gift once.

**Grain debt** follows borrowers. **Public loans** follow the banks that own shares of that debt. The two totals overlap. Bank reserves sit outside town cash. Deposits are claims on banks. Bank losses count principal written off during the year. All these figures use silver.

[Replay checks](../tests/indicators.test.js) compare the displayed measures with annual accounts, shipment invoices and the historical membership of each realm.
