# Who inherits a domain?

When a god dies, the gift falls dormant. The old faith keeps a relic at the place of death. Its record includes the god’s permanent identity and a link to the death. The church and its branches can keep followers through a vacancy, even after the god leaves the roster. On upgrade, the engine restores an existing vacancy when it can match a death notice to a former god and church. It leaves earlier events intact.

The next reading must wait at least six years after a death. A later scheduled reading still stands unless the last god dies, in which case the Oracle returns in six years. The new god can take another domain, leaving the relic unclaimed.

## What influences the Oracle?

Starting at the Pantheon upgrade, the world counts how many of the last 24 years showed each sign. A year contributes at most one point to each domain.

| Domain | Sign |
| --- | --- |
| Harvest | Hunger or drought in any town |
| Dominion | A fortified town |
| Wisdom | A town with discoveries left to make |
| Tides | At least one shipment per two towns across the world |
| Hearth | Fever in any town |
| Night | A town still recovering from conquest |

A vacant domain with surviving believers gets eight extra points. A vacant domain whose last congregation has vanished gets three. The Oracle can choose among the three highest ranked open domains, with seeded tie breaks. A crisis can change the ranking without triggering a birth.

The [Oracle](oracle.md) sees the counts and remaining believers in place of recent headlines. The engine checks the birthplace, name, domain, temperament and motive against its menu. A missing or invalid proposal uses the first option in each list. The birth records the source, the sign and its count. The domain determines the gift. Each newborn starts with five power and can hold up to seven.

## Who disputes a claim?

The living rival with the strongest following in the relic’s town challenges the newborn if at least 5% of the town worships that rival. A disputed birth starts both gods at −2 trust and brings 9% of the birth town into the new faith. An unopposed birth draws 18%. The old congregation remains independent. The birth links to the death, and the relic records the successor, the birth and any challenger.

## Check the outcome

Run `node --test tests/succession.test.js` to replay a succession from before the death and from a save during the vacancy. The suite also checks an unopposed claim, an upgrade during a vacancy and the survival of relics after twelve more deaths.

Run `node research/succession.js 24 900` to compare the previous Oracle, the Pantheon rules without succession and the full Pantheon rules. For each seed from 1 to 24, all three runs start from the same year 128 save and use seeded choices throughout.

The trial counts a successor whenever a god takes a previously held domain, including in the older rules. Each such domain adds one vacant year for each year it stays open. A powerless year ends without a living god.

| Rules | Births | Deaths | Successors | Disputes | Vacant years | Powerless years |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Previous Oracle | 199 | 162 | 127 | 0 | 4,651 | 0 |
| Pantheon without succession | 192 | 161 | 120 | 0 | 4,976 | 0 |
| Full Pantheon | 192 | 163 | 120 | 83 | 5,457 | 0 |

With succession enabled, rivals disputed 83 of 120 claims, with one to five disputes per seed. The two Pantheon runs produced the same total births across 21,600 years each. Seven seeds gained one birth, seven lost one and ten stayed level. Wisdom rose from 12 births to 20 and Dominion fell from 18 to 4.
