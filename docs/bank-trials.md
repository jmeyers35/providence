# Who bears a grain default?

In year 47, Yorren failed to pay Cael for grain. Cael's bank lost 170 silver. Nera's bank lost 116 on the same shipment. In these six worlds, more than half of defaults under common silver reached a bank outside the supplier's town.

Run `node bank-trials.js` with the tracked Wasm. The JSON includes each seed, totals for each set of rules and event IDs for two replayed defaults. The trial uses no model calls or live saves.

## Results

| Rules | Defaults | Spread | Failures | Deposit loss in silver | Borrowers recovered | Banks recapitalized |
|---|---:|---:|---:|---:|---:|---:|
| Merchants only | 121 | n/a | n/a | n/a | 102 of 115 | n/a |
| Common silver | 190 | 111 | 116 | 7,328 | 157 of 184 | 58 of 113 |
| Local notes | 185 | 103 | 99 | 5,665 | 150 of 174 | 46 of 90 |

| Rules | Grain price movement in silver | Movement in local currency | Peak notes per silver | Export concentration |
|---|---:|---:|---:|---:|
| Merchants only | 10.46% | 10.46% | n/a | 1,635 |
| Common silver | 10.44% | 10.44% | n/a | 1,764 |
| Local notes | 10.44% | 10.79% | 7.15 | 1,784 |

Adding banks raised export concentration in all six seeds and increased defaults in five. Moving from silver to notes reduced bank failures in four seeds but raised them in two. Grain prices in local currency moved more in every seed, by 0.16 to 0.82 percentage points. Keep local issuance experimental. The lower total failure count hides the reversal in seeds 714 and 43.

## Two defaults in seed 714

Both examples use common silver. The trial replays the whole world from year zero through each default and compares the resulting state with the annual run.

| Borrower | Original bond | Default | Supplier loss in silver | Bank losses in silver and event IDs |
|---|---|---|---|---|
| Orva | Year 34, #153 | Year 40, #178 | Mirea lost 243. | Mirea's bank lost 46 in #177. No other bank took a loss. |
| Yorren | Year 41, #183 | Year 47, #203 | Cael lost 117. | Cael's bank lost 170 in #201 and Nera's lost 116 in #202. |

These cases have different borrowers and balances. To isolate the effect of a trading partner, run `node --test tests/banks.test.js`. The controlled pair changes the supplier's access to the second bank.

## Matched worlds

Each set of rules runs for 300 years on seeds 714, 43, 99, 1234, 7128 and 9123. All 18 worlds start in year zero with 24 towns, forges, town cultures, social classes and property voting. Each year uses an empty decision list. The same seeds start with the same geography and people. Later wars, trade and debt can diverge.

The merchant baseline leaves the whole grain bill with the supplier. The silver run adds [banks](banks.md). The local run also lets realms issue notes and charge for exchange. That pair tests the combined effect of issuing notes and repricing imports. It cannot separate those effects.

The trial checks every year's silver against the opening stock. It matches each bank's loans to the shares that borrowers owe and compares reserves plus loans with deposits plus equity. Owners and depositors must account for every bank loss. Each loss must cite the same loan as the borrower's default.

## How to read the results

- **Spread** counts defaults that cause a loss at a bank outside the supplier's town. A default can reach several banks and still count once.
- **Failure** counts each time a bank loses its last equity. A bank can regain capital and fail again. **Deposit loss** adds the silver depositors lose after owners exhaust their equity.
- **Recovery** checks the position ten years after each event through year 290. A borrower needs at least 95% of its population in the year before default. A failed bank needs positive equity. A town that never shrank can pass. Each rule can change which towns default.
- **Price movement** averages the absolute percentage change in the grain quote over 299 annual intervals for each town. The local quote multiplies the silver price by notes per silver. This measures instability in both directions.
- **Export concentration** sums squared town shares of annual export invoices, including credit, then multiplies by 10,000. A single seller scores 10,000. The trial averages this index over years with trade in each seed, then weights the six seeds equally.
