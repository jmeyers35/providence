# What a god remembers

A god can spend a turn speaking to another god, choosing a mortal or stealing credit for a sign. Each choice competes with direct intervention. These actions appear in the Pantheon and chronicle.

## Letters between gods

A letter costs one power. A god can appeal for help at a town it cares about, or warn another god away from it. Jealous gods and rivals issue threats. A warning lowers trust immediately. Only the correspondents keep the letter. Spectators can read it, and the titles of recent events can reveal that a conversation occurred. Mortals cannot read the correspondence.

At its next council, the recipient receives a quotation from the oldest pending letter. It may reply, intervene or spend its turn elsewhere. A reply links back to the original letter. An unanswered request loses its influence once the recipient acts or 60 years pass. A dead sender cannot demand a response from a successor.

A request raises the appeal of helping the town. Proud and jealous gods can react to a threat by favoring a curse or banner there. Help builds trust. A hostile intervention costs two points of trust and can stay in the sender's memory for centuries. The simulation reads the chosen action and target to decide what happened. The model can use a letter's wording, but a promise written in a letter has no binding force. Only a formal [granary oath](strategy.md) creates a reserve.

## The chosen mortal

Anointing costs two power. A ruler gains up to eight points of personal reputation and the court gains up to four points of legitimacy. The patron favors the ruler's realm while they govern. If another god curses those people, the patron becomes jealous and remembers the injury. A retired ruler keeps the personal bond until death.

When the ruler dies, the patron looks at who holds the throne. A child in power wins three points of legitimacy and makes the god merciful. Otherwise the court loses up to three points. The god becomes jealous, or cunning if the deceased had a poor reputation. For up to 72 years, mercy favors help at the original seat and jealousy favors a curse. Choosing a new mortal ends this period of grief.

A god may instead choose a prophet or a priest at a shrine with a petition for knowledge. The religious tie or petition must connect the shrine to that god. The officeholder gains up to 15 points of authority. The patron remembers the departure when a new priest takes office. A successor does not inherit the seal.

## False attribution

A god can spend two power to steal credit for another living god's sign from the past 96 years. The priests must still credit the true author. The false account converts a share of households and costs two points of trust. The actual author remembers the theft and can challenge it. The original event remains in the archive.

Four years later, if the sign remains current and uncontested, the shrine checks the testimony. Strong priests and the Witness doctrine improve the chance of discovery. Exposure restores credit to the true patron, changes some households' beliefs and costs the deceiver up to two power. The experience can make the deceiver cunning.

A god can also impersonate a rival during a natural drought. The public confession turns households against the supposed culprit and damages the relationship between the gods. The original weather record stays intact. Four years later the priest can unmask the deceiver. The Witness doctrine adds 25 percentage points to the chance of discovery.

## Memory and replay

Each god keeps six letters and eight personal memories. New memories can displace older ones. Betrayals outrank ordinary requests, so a single injury can remain salient across many generations. One salient memory and a short quotation can enter the next decision. The model receives up to 96 characters of the letter. The full text stays in the archive.

Run `node --test tests/voices.test.js` to check replies across council turns, threats, anointment, grief, fraud, retired patrons and a 600-year replay through serialized snapshots.
