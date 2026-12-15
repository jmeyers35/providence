# Sanctuary vows

Open a god in the Pantheon to see where it hopes to raise a sanctuary. The god starts with the town of its current [vow](strategy.md). That site stays the same as new vows take the god elsewhere.

Each kept vow earns one step toward the sanctuary. A failed vow costs one step. Progress stays between zero and two. If families petition the god for rain, answering with rain or a matching gift spends one available step. The god can still help when it has no progress to lose.

With two steps, the god can spend seven power on a miracle. If it needs more power, it can wait for the usual recovery instead of intervening. The miracle ends the drought and grants 24 harvests of rain, counting the first harvest that year. The miracle also answers a matching plea for rain at the sanctuary. A later curse can still dry the wells.

After 72 years, a god can spend one power to abandon its plan. It loses all progress. The local policy favors moving on after 144 years with no progress. After completion or abandonment, the god chooses the other town with the least grain per person.

The portrait keeps six recent milestones. Each links to an archived record. Vow verdicts and sacrifices link back to the event that changed the god's plans.

## Seeded comparison

Run `node research/ambitions.js 12 600` for seeds 1 through 12. An optional third argument writes the summary and individual runs to a JSON file. Each run uses the ranked local choices for 600 years starting with year 132.

The first arm keeps the original vows. The second adds sanctuaries and leaves waiting at its ordinary priority. The third lets a god deliberately save for a sanctuary. All three use identical opening histories and the same rules for divine knowledge and succession.

- The completion count covers sanctuaries raised. Resolved ambitions include completions, abandonments, and unfinished plans at death. Plans still open at the end do not enter the denominator.
- Power concentration is the mean share held by the strongest living god just before each scheduled council. Samples with no stored power are excluded.
- Interventions count public deeds with speech per century. Private letters, waiting, and abandoning a plan do not count.
- For each rain petition addressed to the acting god, a second ranking removes that petition alone. The comparison counts changes to the chosen action or town and to the vow cost separately. It measures the immediate decision. Later years still follow the original choice.

Across 7,200 years per arm, the ranked policy chose to wait for a sanctuary six times. The runs with saving finished two fewer sanctuaries than those with ordinary waiting. This sample gives little evidence that saving improves completion.

| Rules | Vows kept | Sanctuaries raised / resolved | Largest power share | Interventions per century | Pleas changing a deed or town | Vows spent on rain |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Vows alone | 216/371 | — | 22.3% | 12.61 | 127/360 | — |
| Sanctuaries | 210/373 | 34/156 | 23.0% | 11.92 | 162/353 | 91 |
| Sanctuaries with saving | 204/368 | 32/163 | 23.1% | 11.86 | 163/359 | 90 |
