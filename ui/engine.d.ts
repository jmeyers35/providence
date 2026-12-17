export type Terrain = { seed: number; sites: { x: number; y: number; quality: number }[] }
export type Reference = { id: number; year: number }
type Memory = Reference & { text: string }
export type Correspondence = {
  pact?: 'proposed' | 'promised' | 'refused' | 'kept' | 'broken'
  rival?: string
  actionId?: number
}
export interface ChronicleEvent extends Memory, Correspondence {
  title: string
  site: number
  type: string
  realm: number
  cause: number | null
  causeYear: number | null
  other?: number
  god?: number
  kind?: string
  to?: number
  credit?: string
  faith?: string
  person?: number
  partner?: number
  peer?: number
  predecessor?: string
  previous?: string
  source?: string
}

export interface Person {
  id: number
  realm: number
  name: string
  house: string
  born: number
  died: number | null
  parent: number | null
  trait: string
  ambition: string
  reputation: number
  friend: number | null
  rival: number | null
  grudge: (Reference & { realm: number }) | null
  memory: Memory[]
}

type Reign = { ruler: string; dynasty: string; trait: string; accession: number }
export interface Realm extends Reign {
  id: number
  color: string
  name: string
  capital: number | null
  leader?: number | null
  heir?: number | null
  parent?: number | null
  founded?: number
  allies?: number[]
  government?: string
  legitimacy?: number
  ties: number[]
  lineage: (Reign & { person?: number })[]
}

type Appeal = Memory & { uid: number; until: number; speaker?: string; name: string }
export type Custom = 'scarcity' | 'invasion' | 'trade' | 'abandonment' | 'revolt' | 'isolation'
type Tradition = { strength: number; site: number; year: number; id?: number | null }
export interface Town {
  culture?: {
    custom: Custom | null
    since: number
    past: Custom[]
    memories: Partial<Record<Custom, Tradition>>
  }
  id: number
  name: string
  realm: number
  capital: boolean
  origin: number
  pop: number
  food: number
  soil: number
  tech: number
  faith: string
  plague: number
  stress: number
  ward: number
  might: number
  identity?: number
  beliefs?: Record<string, number>
  market?: {
    forge?: {
      ore: number
      charcoal: number
      iron: number
      orePrice: number
      charcoalPrice: number
      ironPrice: number
      mined: number
      burned: number
      smelted: number
      limit: string
      repaired: number
    }
    price: number
    cash: number
    debt: number
    specialty: string
    exports: number
    imports: number
    timber: number
    tools: number
    harvest: number
    creditor: number | null
    due: number | null
  }
  priest?: { name: string; office: string; faith: string; since: number; authority: number }
  prophecy?: Reference & { name: string; prediction: string }
  claim?: Reference & {
    god: number | null
    godName?: string
    disputed: boolean
    forgery?: Reference
    original?: string
    rival?: string
    priest: string
    credit: string
  }
  evidence?: Memory & { title: string; status: 'contested' | 'accepted' | 'suppressed' }
  temple?: {
    faith: string
    treasury: number
    influence: number
    agenda: string
    prayer: Appeal | null
    law: Appeal | null
    last: Memory | null
  }
}

export type Bond = Reference & { person: number; name: string; office?: string; site: number }
export interface God {
  id: number
  name: string
  domain: string
  intent: string
  power: number
  favorite: number
  relations: number[]
  memory: { year: number; site: number; speech: string; kind: string; source: string }[]
  plan?: {
    since: number
    until: number
    aim: string
    progress: number
    target: number
    unit: string
    site: number
  }
  ambition?: { since: number; site: number; aim: string; progress: number; target: number }
  milestones?: (Memory & { kind: string })[]
  vows?: Memory[]
  attitudes?: Record<string, number>
  uid?: number
  portrait?: string
  source?: string
  born?: number
  died?: number | null
  vitality?: number
  followers?: number
  temper?: string
  gift?: string
  signature?: string
  origin?: Reference | null
  warning?: Reference
  chosen?: Bond | null
  grief?: Bond | null
  letters?: (Memory & Correspondence & { from: string; to: string; site: number })[]
  recollections?: Memory[]
}

type Faith = {
  name: string
  founder: string | null
  doctrine: string
  book: string
  verse: string
  tenet: string
  effect: string
  origin: Reference | null
  parent: string | null
  patron: number | null
  relic?: Reference & {
    domain: string
    name: string
    site: number
    claimant?: string
    successor?: string
    birth?: Reference
  }
  lostPatron?: string
  seat: number | null
}

export interface World {
  seed: number
  year: number
  serial: number
  version?: number
  diplomacy?: number
  pantheon?: number
  cultures?: number
  events: ChronicleEvent[]
  realms: Realm[]
  towns: Town[]
  gods: God[]
  routes: [number, number][]
  people?: Record<number, Person>
  faiths?: Record<string, Faith>
  economy?: { since: number }
  pacts?: (Reference & {
    from: number
    to: number
    site: number
    status: string
    until: number
    terms: string
    grain?: number
  })[]
  oracle?: {
    next: number
    since: number
    pressure?: Record<string, number>
    vacancies?: Record<string, string>
    departed: (Reference & Pick<God, 'name' | 'domain' | 'born' | 'died'>)[]
  }
}

export function generate(seed: number): Terrain
export function recovery(world: World, god: God): number
