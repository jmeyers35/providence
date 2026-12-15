# What a god remembers

A god can spend a turn speaking to another god, choosing a mortal or stealing credit for a sign. Each choice competes with direct intervention. These actions appear in the Pantheon and chronicle.

## Letters between gods

A god can spend one power and one council turn to request rain or warn a rival away from a town. Only the two gods receive the letter. Other gods and the Oracle see no private titles or quotes. Spectators can read both sides in **Pantheon → Private letters**.

The recipient sees its oldest unanswered letter. It can reply, intervene, or ignore the request. An appeal expires after the recipient acts or 60 years pass. Jealous gods and rivals send threats. A threat costs one point of trust and can provoke a curse or banner.

## Promises of rain

Two gods can challenge a third with more worshippers than either of them. The sender asks for rain in the town where the rival has the largest share of believers. Trust and a shared rival make acceptance more likely. The intervention competes for worshippers through the usual rules for [religion](religion.md). The town can credit another god.

A god can decline for one power or promise rain for four. One pays for the letter and three pay for the rain in advance. Only the engine's `promise` action binds the god. A reply can sound convincing without committing the sender. [Granary oaths](strategy.md) remain separate.

At the god's next council, rain at the agreed town costs no further power. Keeping the promise adds two points of trust. Any other decision, including silence, breaks the promise and costs three points. Trust stays between −3 and 3. Each god can owe one promise. Neither side can pass it to a successor.

Open **Promise kept** or **Promise broken** to see the change in trust. **What led to this** links to the agreement and the request. **See the decision** opens the public act when there was one. A silent god leaves no public act.

## The chosen mortal

Anointing costs two power. A ruler gains up to eight points of personal reputation and the court gains up to four points of legitimacy. The patron favors the ruler's realm while they govern. If another god curses those people, the patron becomes jealous and remembers the injury. A retired ruler keeps the personal bond until death.

When the ruler dies, the patron looks at who holds the throne. A child in power wins three points of legitimacy and makes the god merciful. Otherwise the court loses up to three points. The god becomes jealous, or cunning if the deceased had a poor reputation. For up to 72 years, mercy favors help at the original seat and jealousy favors a curse. Choosing a new mortal ends this period of grief.

A god may instead choose a prophet or a priest at a shrine with a petition for knowledge. The religious tie or petition must connect the shrine to that god. The officeholder gains up to 15 points of authority. The patron remembers the departure when a new priest takes office. A successor does not inherit the seal.

## False attribution

The rules below describe the earlier worlds. Under the Living Pantheon rules, [witnesses open an inquiry](knowledge.md) and courts can suppress the evidence. Existing investigations finish under their original rules.

A god can spend two power to steal credit for another living god's sign from the past 96 years. The priests must still credit the true author. The false account converts a share of households and costs two points of trust. The actual author remembers the theft and can challenge it. The original event remains in the archive.

Four years later, if the sign remains current and uncontested, the shrine checks the testimony. Strong priests and the Witness doctrine improve the chance of discovery. Exposure restores credit to the true patron, changes some households' beliefs and costs the deceiver up to two power. The experience can make the deceiver cunning.

A god can also impersonate a rival during a natural drought. The public confession turns households against the supposed culprit and damages the relationship between the gods. The original weather record stays intact. Four years later the priest can unmask the deceiver. The Witness doctrine adds 25 percentage points to the chance of discovery.

## Memory and replay

Each god keeps six letters and eight personal memories. New memories can displace older ones. Betrayals outrank ordinary requests, so a single injury can remain salient across many generations. One salient memory and a short quotation can enter the next decision. The model receives up to 96 characters of the letter. The full text stays in the archive.

Run `node --test tests/voices.test.js` to check replies across council turns, threats, anointment, grief, fraud, retired patrons and a 600-year replay through serialized snapshots.

Run `node --test tests/diplomacy.test.js` to replay both outcomes of a bargain at Rill and compare autonomous councils with the earlier rules.
