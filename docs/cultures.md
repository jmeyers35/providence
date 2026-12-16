# Peoples and cultures

Open a town in the Atlas. **Local custom** shows what residents do, what the rule changes, and where it came from. Select the dated link to read the original event. When a custom grew out of ordinary market activity, the link opens the town in that year. Check its imports and exports.

**View live town** opens the current survey. Look for the same emblem on the hall and in the census. **Find** accepts the town's original name and any local names it has used by the selected year. A name stays searchable after its custom fades.

## How a custom takes hold

Each town keeps up to six memories. A conquest adds a memory to the town. It preserves the memories residents already hold. The strongest custom affects the next year.

| Experience | Custom | Effect |
| --- | --- | --- |
| Famine | Winter Tithe | Sellers keep 15 months of grain before exporting. |
| Invasion | Night Watch | The town gains 15% defense. |
| Trade | Open Scales | Sellers can export grain above 104% of annual need. |
| Unanswered prayer or loss of a patron | Empty Shrine | A priest loses 10 authority in hardship instead of 7. |
| Revolt or founding a realm | Voice of the Square | In a capital, delegates can reject an heir below 48 legitimacy instead of 32. A ruler who seeks to secure succession keeps the exemption. |
| Years without trade | Guest Fire | Families seeking refuge count the town as 10% less crowded. |

A memory loses one point a year. Contact with traders costs isolation six points instead. A schism, public dispute or defied command halves support for the current custom. A challenger needs 20 points and a lead of 10. A custom lapses below six points unless another replaces it.

Migrants carry a share of their former town's memories. Each shipment also carries a smaller share in both directions. An imported memory stays weaker than its source, so towns cannot keep a single shock alive forever by passing it back and forth.

A second custom appears in greetings and on smaller houses when it has at least five points and a third of the leading custom's support. Timber towns use wooden frames. Towns with three farming discoveries add window trim. The survey illustrates these differences. It does not save individual buildings.

## What happened in Lorn

Run `node research/cultures.js` to compare nine pairs of histories. One pair starts with the [recorded opening](../research/historian.js) in year 167. The other eight use seeds 1 through 8 at year zero. Each pair runs 400 years with the same opening, once with Pantheon rules and once with cultures enabled. The engine uses local decisions after each opening.

Lorn remembered famine in record 262 and the founding of Lornen in record 264. In the experiment, Cael and Lorn both began with the Voice of the Square. By year 187, Cael shared Aster's Winter Tithe while Lorn still backed its delegates. Lorn had the Winter Tithe by year 227 and Open Scales by year 307. These later years belong to the experiment.

At 20-year intervals, 214 of 216 towns showed at least two different customs across the run. The other two may have changed between observations. The [focused tests](../tests/cultures.test.js) also check that a single revolt can lose its influence while its local name survives.

With the standalone server running, use `node inspect-cultures.mjs` to check the source links and compare unlabeled towns in `artifacts/custom-roofs.png`. Each row shows years 32, 160 and 320. Seeds 714 and 1 trade normally. Seed 42 has trade disabled to show the Guest Fire.
