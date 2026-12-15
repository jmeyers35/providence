# How a ruler's losses outlive a reign

A court that loses land records the loss in the ruler's memory. The ruler's reputation falls, the court loses legitimacy, and the ruler favors a campaign against the rival realm. If a child succeeds within 32 years of that loss, the child inherits the grievance. Taking a town back from that rival settles it. You can trace the vow to the loss through the chronicle.

## Who inherits?

* **Monarchy.** The reigning house nominates a child. A child under 16 cannot inherit. If legitimacy falls below 32, a ruler who made succession their life's ambition can still keep the throne in the family.
* **Assembly.** Delegates vote every twelve years. They are more likely to retain a leader with a good reputation and public support. A crisis can end hereditary rule. Assemblies also relieve some separatist pressure in occupied towns.
* **Theocracy.** A powerful priesthood can claim authority over succession when a devout ruler or weakened court yields to it. Priests ratify new leaders from outside the reigning house. Religious divisions hurt a theocracy more than other governments.

An influential ruler can persuade delegates or priests to restore hereditary succession. Mortality rises with age and during a plague in the capital. Office passes to a replacement when the nominee is too young or over 65.

## How a court acquires friends and enemies

A substantial grain delivery between friendly courts can establish mutual defense. Merchants and rulers who seek allies need less evidence of prior trade. Leaders remember these friendships, and each realm can maintain two defense pacts. Allied courts do not attack each other. An incoming ruler reviews the treaties when taking office. A fallen realm releases its allies.

A ruler's public standing pulls legitimacy up or down. Famine, foreign occupation and religious division all put pressure on the court. Losing trust can lead to reform. At a frontier, disputed loyalties can lead to either a revolt in favor of the old homeland or the foundation of a new realm.

## Scope and persistence

The upgrade keeps existing rulers, houses, borders and accession years. The older archive has no personal ages or children. The engine infers ages and creates a first set of nominees at the transition. Their ages do not establish facts about earlier years.

The simulation tracks one line of descent per ruling family, its candidate for office and recent officeholders. It does not simulate every relative or marriage. A friend's or rival's identity is personal. A grievance attaches to a rival realm and can survive the death of its ruler. Current leaders and nominees retain up to three generations of direct ancestors. Other personal records leave the active roster 24 years after death. Historical snapshots keep the people who lived in each period.

Each of the seven original seats anchors its founding identity. Each other settlement can found one new political identity of its own. That limits this geography to 24 identities, including realms in exile. The founding town can restore that realm after conquest. A new court assumes power on restoration. A dormant state's old officeholders do not automatically reclaim the throne.

Run `node --test tests/courts.test.js` for inheritance, relief pacts, elections, secession and an extended check of the links between courts, people and towns.
