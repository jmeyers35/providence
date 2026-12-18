# Who loses silver when a court defaults?

New worlds with `rules.banks = 1` use a common silver currency. Existing saves retain their rules. The bank buys part of a public grain bond. A single failed harvest can therefore cost depositors in a town that never sent grain.

## Follow a bond

Start with a `bankLoss` event. Its `cause` and `causeYear` point to the original loan. The borrower's default points to the same event. The grain seller collects installments and forwards them to the banks.

1. A court guarantees its town's unpaid grain invoice. The town owes the whole face value. It keeps the obligation through conquest, and the current court risks its legitimacy at maturity.
2. The seller's bank can buy half the bond. The first solvent neighbor along an open trade route can buy another quarter. The borrower cannot buy its own bond. Each bank keeps at least a quarter of deposits in reserve. The seller receives the banks' silver immediately and retains the rest of the claim.
3. Installments repay the seller's bank first, the neighboring bank second and the seller last. At maturity each bank writes down its remaining share against owners' equity first and deposits second. The seller loses the unpaid balance of its own claim.
4. Once a bank loses all equity, its town requires cash on new sales. At the next market opening, owners can invest a tenth of town cash above the temple reserve and 0.35 silver per resident. Investment stops at 0.02 silver of equity per resident.

## Reconcile the accounts

At opening, the bank takes 18% of town cash. Owners supply a fifth of that silver and depositors supply the rest. The simulation rounds entries to whole silver. Deposits stay in the bank for the duration of the experiment. The class accounts track spendable cash and exclude bank claims.

| Account | Identity |
|---|---|
| Bank assets | Reserves plus loan principal equal deposits plus equity. |
| Town debt | The amounts in `market.funding` plus the supplier's claim equal `market.debt`. |
| Bank loans | Sum the outstanding shares on every borrower's books by bank town ID. |
| Silver | Sum town cash and bank reserves across the world. The result equals `economy.silver`. |
| Default | The supplier's loss plus all related bank losses equal unpaid principal. |

A public borrower draws on the town purse. There is no separate royal treasury, bond interest, or deposit insurance. Banks share exposure through the original bond. They do not lend to each other.

## Local currency experiment

Set `rules.currency` to `local` with banks enabled. Each bank issues one note per silver deposited. When a bank loses principal, it issues that many extra notes while its backing falls by the deposit loss. Each following year it retires a quarter of the excess, rounded up.

At market time, the realm pools notes and backing across its towns. Divide notes by deposits to get local notes per silver, with a floor of one silver on the denominator and a minimum rate of one. A local grain quote equals the silver quote times this rate. If the buyer's currency is weaker, the seller charges an exchange premium equal to the ratio of the two rates minus one, capped at 50%. The premium can reduce the amount a buyer can afford. The seller receives the whole invoice in silver.

These notes represent the existing deposit pool. Issuance dilutes the value of each note. It adds no silver. The default rules leave this experiment off.

See the [matched trials and replayed defaults](bank-trials.md) for the effects of changing these rules.
