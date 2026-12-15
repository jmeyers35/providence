# The Oracle and the death of a god

Open [the Pantheon](http://127.0.0.1:8791/?view=gods) for the next reading. The Oracle is a separate decision role on the configured model. The local build uses the same Qwen weights as the gods. A world without inference uses seeded choices. The archive records accepted decisions and replays them without calling a model.

The Oracle sees the surviving gods, the most recent death, four recent headlines and four candidate settlements. Hunger, disease, debt and unanswered prayers improve a town’s chances. The model chooses a generated name, vacant domain, temperament, motive and birthplace. It can add a sentence of characterization. The rules enforce the options. The Oracle cannot invent a power, kill an incumbent or rewrite a personality. [Grief and exposure](voices.md) can change a temperament.

The first reading follows the next six-year council by one year. After a birth the next reading is due in 72 years. When six gods are alive, the Oracle checks for a vacancy every 12 years. If all gods die, it returns the next year. A new faith takes 18% of its town's households. This is a substantial starting advantage. A successor in the same domain inherits neither the old god's church nor its promises.

## Worship buys time

Allied congregations count toward the patron’s share of the world population. A turn restores two power below 0.8%, three below 8%, and four above or at 8%, up to a balance of seven. A domain gift costs four. Harvest restores soil and grain. Dominion fortifies a frontier. Wisdom sends knowledge to two places. Tides feeds a town and its two nearest neighbors. Hearth ends fever and supplies food. Night eases resistance to foreign rule.

A god starts with 100 vitality. Founders start aging when the world adopts the rule. For the first 36 years vitality stays full. Then each year subtracts 0.68 plus 0.0025 for every year beyond age 165. Worship restores the square root of 34 times population share, capped at 1.7. A god can recover from early decline. Age eventually wins. A warning appears at 25. At zero, turns end and the town receives any reserved grain. The religion can keep its shrines, wealth and rites. The current roster keeps twelve recent death notices. Older events and prior states stay in the archive.

## A recorded life

Explore a [900-year alternate world](http://127.0.0.1:8791/?study=oracle). The local model made six accepted decisions in years 129–156, including the Oracle. The remaining years used the ranked policy. The first recorded speech makes an implausible promise. In later runs the local adapter filters some such phrases. Statements can still contradict actions. Only the validated action affects reality.

* In [133](http://127.0.0.1:8791/?study=oracle&year=133&god=3) Lysava awakened in Mirea. The Oracle paired jealousy with a duty to answer the forgotten.
* In [156](http://127.0.0.1:8791/?study=oracle&year=156&event=223) Mares obeyed the command to share temple silver and sent 204 to Mero.
* In [178](http://127.0.0.1:8791/?study=oracle&year=178&event=290) Leto Birch exposed the theft of Vael's miracle.
* In [206](http://127.0.0.1:8791/?study=oracle&year=206&event=362) the death of Orsa of House Bell made Lysava merciful.
* In [523](http://127.0.0.1:8791/?study=oracle&year=523&event=1137) Lysava died with 3,574 worshippers. Six years later the Oracle called another Hearth god from Mirea.

## Choosing a rate of decline

Run `node divine-trials.js 12 1200 docs/divine-trials.json`. Each seed forks at year 158 into four histories with the same opening state. They use the ranked policy throughout. Each run checks the number of living gods, power, vitality, patron identities, silver conservation and event ordering. The [results](divine-trials.json) cover 57,600 simulated years. Median duration includes only observed deaths and counts from birth or adoption of the rule, whichever came later. Survivors would raise some lifetimes. These numbers measure turnover, not whether an audience cares about a character.

| Annual loss multiplier | Mean living | Births | Deaths | Median duration in years | Years below three gods |
|---|---:|---:|---:|---:|---:|
| 0 | 5.81 | 36 | 0 | — | 0 |
| 0.8 | 5.58 | 105 | 84 | 906 | 14 |
| 1 | 5.43 | 127 | 93 | 667 | 0 |
| 1.2 | 5.34 | 151 | 120 | 453 | 0 |

With immortality every pantheon filled and the Oracle stopped creating. The default multiplier of one gives several overnight visits to follow a god at five minutes per year. In this arm, 552 prayers received an answer out of 1,200 petitions. There were 344 episodes of grief and 179 impersonations. The fastest setting shortened observed lives by roughly a third.

See [temples](temples.md), [correspondence](voices.md), [the spectator guide](heavens.md) and [operating costs](capacity.md). Run `PROV_LOCAL_MODEL=data/qwen.gguf node verify-oracle.js` for a separate local inference trial. Supply a new output path if you want to save its decisions.
