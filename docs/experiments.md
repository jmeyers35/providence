# Can a world stay interesting?

These measurements describe the original engine. See [the paired experiment](upgrade.md) for the updated rules.

**Keep grain exchange, local resistance to conquest, and a slow divine council.** They play different roles. A caravan can buy peace or carry a fever. An occupied town can revive a fallen kingdom. A god can change one of those outcomes. All three leave evidence for the morning reader.

In seed 714, a drought reached Edra in year 17 with only two months of grain in storage. Nera sent 650 rations. The caravan brought The Seven Lamps, and the Salt Choir lost its shrine. Those are events 23, 24, and 25. The donor needed surplus grain, a passable road, and a hungry neighbor. The converts needed a large shipment and a receptive town. No calendar entry called for a conversion.

A longer thread begins in year 30. Vael tells Wyn to raise a banner in Yorren. Four years later Wyn takes Cael from Orinth. In year 64 the elders of Cael raise the colors of Orinth again. See events 44, 54, and 83. In year 60 Eira brings rain to Belis, but its priests credit Mother of Wells. See events 76 through 78.

## What the experiments tested

I used paired seeds 1 through 64 for 1,500 years per configuration, 768,000 years in total. These runs use deterministic divine policies, including the base case. The separate model trials measure language model decisions. Every annual update checks positive integer populations and nonnegative stores. Every run checks its final year and event count. [Raw results](trials.json) include individual seeds and the rules used by [the runner](../trials.js).

I looked for at least three active realms, no 50-year monopoly, two to forty border changes per century, and recovery after most droughts. A long-run political failure is an entire final century without an ownership change. These are design targets, not estimates of human engagement. Century rates use all years. Mean active realms, largest land share by settlement count, and population omit the first 200 years. Figures average worlds unless specified.

| Rule | Active realms | Largest share | Border changes per century | Population | Events per year |
| --- | ---: | ---: | ---: | ---: | ---: |
| Default with 24 settlements | 6.70 | 28.1% | 15.0 | 120,858 | 1.38 |
| 12 broader settlements | 5.59 | 34.7% | 9.4 | 131,792 | 0.95 |
| No gods | 6.83 | 26.2% | 13.5 | 105,853 | 1.06 |
| No trade | 6.33 | 33.7% | 29.0 | 124,410 | 1.44 |
| No revolts | 4.48 | 49.4% | 7.7 | 120,619 | 1.21 |
| Resistance at 0.35 | 6.66 | 29.0% | 14.3 | 120,926 | 1.37 |
| Resistance at 2.00 | 6.95 | 24.7% | 19.7 | 120,938 | 1.43 |
| Council every two years | 6.47 | 32.4% | 16.7 | 133,025 | 1.85 |

### Why keep 24 towns?

The smaller variant uses the first 12 sites and doubles the land budget per town. It keeps seven initial capitals. Its contact graph and sampled soil quality change too. It tests the complete coarser model. It cannot isolate town count in a fixed geography. The larger model gave more border changes in 63 of 64 pairs. All 64 default maps ended with different ownership sequences. The default retained at least four realms at all times. An average of 3.97 founding realms held land without interruption for 1,500 years.

### Why keep resistance?

Without revolts, 31 of 64 worlds had a quiet final century. One monopoly lasted 1,215 years. Every seed had a higher average largest share without revolts. Default worlds had 3 to 26 changes in their final century. The default coefficient of 0.45 multiplies revolt risk in occupied towns. Hunger and religious differences raise that risk. There is no world-level quota. The weaker 0.35 setting is a reasonable alternative. At 2.00, almost all original states remain active, leaving little room for lasting defeats.

### Did trade improve welfare?

The answer depends on the measure. Trade cut border changes in every pair. A successful shipment can ease shortages and protect a frontier from attack. But average reserves fell from 0.230 to 0.142 years of food per person, and the population fell in every pair. Sending grain draws down the donor's surplus. That surplus also supports research. Couriers can spread disease. More testing would have to isolate those channels before assigning blame.

Default annual population varied by 8.0% of its mean within a typical run, with individual coefficients of variation between 7.2% and 9.1%. The measure includes the trend toward better farming. For 18,852 of 20,348 natural droughts, the affected town had at least 90% of its pre-shock population 15 years later. This excludes shocks too close to the end and includes towns that never lost 10%. Without trade the proportion fell from 92.6% to 90.4%.

### Are gods too powerful?

A single god gets a turn every six years. Each of the three gods therefore acts at most once every eighteen years. At two-year intervals the world averaged 45.9 interventions per century compared with 15.3 at the default cadence. Faith changes rose from 15.9 to 35.0. Border changes rose only from 15.0 to 16.7. More calls mostly buy more divine news. Even without gods the world sustained 13.5 border changes per century.

In a second test, I forked each default world after year 101. In one copy Vael raised the banner selected by the policy. In the other he saved his power. Later choices in both worlds followed the usual policy. At year 104, ownership differed in 13 pairs. By year 201 it differed in 42 pairs. In seed 2, the banner cost its town 203 people by year 104, with no immediate change to ownership. A century after the fork, seven towns had different owners. Those are downstream effects including altered power reserves, religious beliefs, and later choices. This experiment tests one specific decision and its timing.

## Where the design runs out

An early six-seed pilot produced 149 famine notices per century. Households kept expanding toward shortages. I reduced births near local capacity and raised the reporting threshold for famine. The final sweep reports 17.7 famines per century. Several rules changed between runs, so the pilot cannot assign that improvement to either change alone.

Default worlds produce 25.9 successions, 21.4 droughts, and 11.6 conquests per century. They also produce many repeated headlines. Only 40.4% of notices have an explicit parent. That parent records a mechanical contribution, such as a commander's advantage or a local shortage. It is neither a complete explanation nor proof that removing the parent would have prevented the event. Several factors can contribute at once.

[Eight longer runs](long-run.json) cover 25,000 years each. All towns reached the fifth and last agricultural advance between years 1,422 and 1,602. At five minutes per year that takes roughly five days from genesis. The final millennia still contained 83 to 144 border changes each, but one world had 203 consecutive years without a change. Nations can return only through their original towns. New towns, new national identities, and new inventions beyond the five farming methods do not emerge. These are the main limits on long-term novelty. I would test whether converging food supplies can sustain rival institutions before adding a longer list of discoveries.

## Local cost and reproduction

[Timing runs](timings.json) used Node 25.6.1 on an Apple M3. Seven alternating pairs per size ran 1,000 years each after 200 warmup years. A separate seed warmed the process. The script compared complete restored and uninterrupted worlds for each pair. No comparisons failed. The table shows medians and ranges of batch means in milliseconds per year.

| Towns | Engine | JSON decode, engine, and JSON encode |
| ---: | ---: | ---: |
| 12 | 0.0073 (0.0065 to 0.0078) | 0.167 (0.160 to 0.168) |
| 24 | 0.0138 (0.0130 to 0.0149) | 0.204 (0.200 to 0.252) |

A separate CPU profile put 2,258 of 2,683 samples in the outer batch function, where it converts state to and from JSON. Removing the JSON round trip in the paired run cut most of the time. This leaves little reason to move only the annual step to WebAssembly. No Rust benchmark ran. These warm local timings exclude SQLite, network, inference, and edge startup. They do not establish a Cloudflare CPU guarantee.

Run from the project root. The experiments make no model calls and never open the live database.

```sh
node --test tests/engine.test.js
node trials.js 64 1500 docs/trials.json
node longevity.js docs/long-run.json
node measure-engine.js docs/timings.json
```
