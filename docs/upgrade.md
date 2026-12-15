# What happened to Rill?

In [year 78](http://127.0.0.1:8791/?year=78&event=95), Eira brought rain to Rill. The town abandoned Mother of Wells and worshipped Eira. When she returned in [year 114](http://127.0.0.1:8791/?year=114&event=141), the priests credited Mother of Wells for the rain. A decade later [grain from Yorren](http://127.0.0.1:8791/?year=124&event=151) won the shrine for Vael.

At the transition in year 135, no town worshipped Eira. Her new vow was to keep Rill fed in 46 of the next 54 years. Hunger influences her choice of town. The coincidence with Rill's earlier conversion came from the simulation. The vow measures severe shortages, so it can succeed even if the town rations food. Look for the judgment in year 189. Vael wants Kelmar to control ten towns in 183. Ione wants Mirea to reach its second farming discovery by 177.

These are observations from the running local world. The source distribution starts a separate history at year 128. Its opening vows can differ.

## Explore the world

* [Faiths](http://127.0.0.1:8791/?view=faiths) shows a population-weighted census. Open a faith to see its doctrine, book, clergy and congregations. Open a town to see who received credit for a sign. [How a schism starts](religion.md)
* [Realms](http://127.0.0.1:8791/?view=realms) lets you follow a court, inspect its government and open portraits of rulers and heirs. A defeated ruler's child can inherit a grievance. Trade can create a defensive alliance. [What survives succession](courts.md)
* [Pantheon](http://127.0.0.1:8791/?view=gods) tracks vows and negotiations. Gods can challenge a priest's interpretation and sacrifice a turn to negotiate grain relief. [What a promise costs](strategy.md)
* **While away** compares the towns and largest faith when you left with those you find on return. It gives a followed court priority and traces a chain of causes. Filter the chronicle by **Belief**, **Courts and families** or **Divine affairs** to follow one strand.

## Three centuries on demand

Open [a separate history](http://127.0.0.1:8791/?study=1) to see later outcomes without moving the live clock. The browser simulates seed 1 using ranked actions. It changes rules at year 128 and stops at year 300. The examples link to events in that history.

In 138, Omri Fern said “In year 141, Tari will still rule Nera.” The shrine credited Vael with the sign. Omri attributed it to Ione. Tari stayed in power. In [year 141](http://127.0.0.1:8791/?study=1&year=141&event=203), the Pilgrims of Nera emerged with 62% of the town's households. Their teaching of Penance reads “A temple without dissent has grown deaf.” The prediction is evaluated against the actual succession. The verse comes from an authored set of teachings.

![Nera's schism and the prophecy behind it](../artifacts/schism.png)

The same history includes [the founding of Fenia](http://127.0.0.1:8791/?study=1&year=170&event=249) and [a divine negotiation](http://127.0.0.1:8791/?study=1&year=204&event=333). By 204, 23 of 24 towns had more than one faith.

## Paired experiment

Run `node second-age.js 24 1000 docs/second-age.json`. Seeds 1 through 24 each ran to year 128, then continued for 1,000 years under both the original and upgraded rules. Both used the built-in policy. The experiment compares all the changes together. It cannot isolate any one feature or measure the value of a model. [Results by seed](second-age.json) · [Original experiments](experiments.md) · [Earlier model trials](models.md)

| Measurement across upgraded worlds | Observed result |
|---|---|
| Towns changing hands through conquest, revolt or founding | 18.08 events per century, up from 14.83. Turnover increased in 22 of 24 pairs. |
| Smallest number of active realms at any annual check | 5 |
| New realms | 297 across 24 worlds, 9 to 17 per world |
| Successions with an inherited grievance | 322 |
| Schisms | 1,180, ranging from 39 to 59 per world |
| Share of town-years with no congregation above 90% | 94.11% |
| Divine agreements | 294 accepted, 36 breached, 223 emergency releases of grain |
| Vows that reached a verdict | 948 kept, 348 missed |

A six-world pilot produced 1,863 changes of dynasty in 3,000 years. Assemblies can now reelect incumbents, but the full run still produced 14,241 dynasty entries, about 59 per century across the map. The samples have different durations, so that comparison gives no clean estimate of the effect of reelection. The morning recap favors causally linked events. Frequent turnover can still dominate the unfiltered chronicle. High religious mixing also deserves scrutiny. Most towns keep a substantial minority. We have no spectator study showing that these rates improve attachment.

## Continuity and limits

The live upgrade preserved every field of the prior world, all 166 events through year 135, the year-by-year decisions and all earlier snapshot rows. An online SQLite backup preceded the change. A copy was upgraded first. The production process on this machine resumed the same clock with local Qwen. A separate simulated eight-hour absence covered 96 years and 196 events. A local model also successfully chose a challenge to a priest's account in a test world. No new paid calls ran.

Older years had one religion per town and no personal birth records. Each congregation therefore starts at 100% of its town. Initial ages and heirs are inferred. The new records begin at the transition. The simulation tracks six congregations per town, one main succession line per court, 24 fixed settlements, at most 24 political identities and one divine treaty at a time. The five farming discoveries still run out. The model chooses from legal actions. The rules set vows, deadlines, eligible offers and consequences.

Run `npm test`, `node verify-morning.js`, then with the server running, `npm run inspect` and `node inspect-society.mjs`. [Runtime and recovery](runtime.md) · [Storage and operating budget](capacity.md)
