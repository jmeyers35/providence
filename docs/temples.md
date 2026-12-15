# Petitioners and priests

Open **Pantheon** to see petitions, then select a town to see the temple's wealth, influence, current commandment and most recent decision. A single temple represents the organized clergy in each town. It can belong to a minority faith.

## How a prayer reaches a god

Every second divine council, at most one town sends a public delegation. Families facing a food shortage can ask for rain. A ruler in a threatened frontier capital can ask for a banner. An established priest can ask for instruction in farming. Urgency and a seeded draw decide which appeal reaches the gods. A town chooses a living god by local worship, the shrine's patron, the god's domain and a seeded draw.

The god sees the petition before deciding. A compatible action has greater priority, especially for a merciful god. It still costs a turn and power. The named deity must help the town directly. A harvest, tide or hearth miracle counts as food relief. Dominion can answer a request for a banner. Wisdom can answer a request for instruction. The answer strengthens the shrine and brings a share of households to the god's faith.

A delegation waits one turn for each living god at the time it leaves, plus one extra turn. If the god dies or the deadline passes in silence, the shrine loses influence. The Oracle's next creation cannot inherit a dead god's petitions. Silence can mean that a different crisis took priority.

## What happens to a commandment

For two power a god can set one of three duties, determined by domain. Harvest and Tides ask farmers to put aside seed for the soil. Wisdom and Hearth ask the temple to give a quarter of its silver to the poorest neighbor. Dominion and Night demand a political voice for the priesthood.

Six years later the current court decides. Even a new ruler can inherit a charge. Local worship of the god, temple influence and theocratic government all make obedience more likely.

* Obedience carries out the duty, improves court legitimacy and draws households toward the god.
* A priest can reinterpret the decree as a public vigil and gain influence. This also lets a town meet a demand it could not afford.
* Defiance weakens both court legitimacy and priestly authority.

A living god grows warmer toward an obedient shrine's faith and colder toward a defiant one. Decrees survive the issuing god. A dead god cannot react to a verdict.

## How churches exercise independent power

Shrine wealth is part of the town's existing silver. Each year the institution earmarks a portion of local cash according to its congregation's size. It can claim up to 35% of what remains after trade. An expensive winter can therefore deplete the treasury. A change of priestly faith halves the shrine's influence but leaves the local endowment intact.

Every ninth year a well-funded, influential temple can act without consulting a god. Hospitality and Sanctuary favor relief for poor neighbors. Covenant and capital temples generally intervene in politics. They pay scribes to endorse or condemn the ruler according to the capital's faith. Other temples hold local festivals to win converts. These actions consume influence. Paying local scribes or festival workers returns earmarked funds to general circulation. Foreign relief transfers silver between the two town accounts and appears under alms in the ledger.

The simulation models public delegations and shared town accounts. It does not track every private prayer or individual donation. Run `node --test tests/temples.test.js` to check petitions, death, independent relief, political choices and five centuries of account reconciliation.
