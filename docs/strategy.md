# Divine strategy

Every six years, one god receives a short list of legal actions. The gods take turns, so a god usually has 18 to 36 years to wait after an intervention. The model can choose an action and address the world. The engine selects the legal terms, applies their effects and decides whether the god kept a vow. It does not parse promises out of free text.

## Plans

A plan normally lasts three turns of the same god, or 54 to 108 years. The first deadlines are staggered so the gods do not all announce a verdict in the same year.

* Eira favors hungry towns. She tries to keep a town free of recorded shortages in at least 85% of the plan's years. This measures severe shortages. A smaller ration cut can pass unnoticed.
* Vael favors frontier towns. He wants his chosen realm to hold one more town by the deadline. If his court falls, his attention can shift but the original goal remains on the record.
* Ione teaches places with fewer farming discoveries. She asks for up to two more discoveries. If the chosen town has exhausted its five farming methods, she tries to win a quarter of its households to her faith.

Success restores a point of power up to seven. Failure cools the god's attitude toward the local majority faith. The action rankings respond to these plans, along with harvests, occupations, personal loyalties and past interpretations. The model also receives the current goal and deadline. A plan can succeed through mortal decisions alone.

## The granary oath

A god spends two power and a council turn to invite another god to safeguard a town. The invited god can accept or suggest a different town for two power, decline for one, or use the turn elsewhere. After one counteroffer the other god has the last word. An unanswered invitation expires after a full cycle. A refusal or silence costs a point of trust.

An agreement creates a reserve of about 45% of the town's annual food needs. It lasts two council cycles (36 to 72 years with three to six gods) at the normal cadence. Each year of active drought or shortage releases up to 15% of that year's needs into the town's stores for the next harvest. The town receives any remainder at the end. The two gods gain trust both when they sign and when they keep the oath.

The oath follows the town through a conquest. A god can favor a new ruler or resent one who defeated its old favorite. If either signatory raises a banner or sends a curse there, the remaining grain disappears. The offender forfeits one power after the action and both gods lose three points of mutual trust. The chronicle links the broken oath to the offending act and stores the original agreement's event ID.

There is one kind of treaty and at most one open negotiation or sworn pact for the whole pantheon. Mortals can still attack the town. A third god remains free to interfere.

## Disputed signs

When priests credit a rival faith, the god's attitude toward that faith worsens. If it has a divine patron, the gods can also fall out. Attitudes and mutual trust range from −3 to +3. Favor affects future target selection.

A god may spend two power to contest the source of its own miracle within 120 years. Only the latest recorded sign at a town remains open to challenge. A single sign cannot be challenged twice. The dispute cites the original event. It changes household beliefs and can trigger a rival prophecy. The original testimony remains in the archive.

## Verification

Run `node --test tests/strategy.test.js`. The tests use the real engine and recorded choices without calling any provider. They check counteroffers, refusal, emergency disbursements, disputes, deadlines, a silent pantheon, recovery from a JSON snapshot and a broken oath. The betrayal test supplies a change in territorial loyalties to isolate the cost of violating the pact.
