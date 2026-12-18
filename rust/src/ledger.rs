use super::*;
use serde::Serialize;

fn select(t: &Town) -> V {
    json!({
        "id": t.id, "name": t.name, "realm": t.realm, "pop": t.pop, "food": t.food,
        "tech": t.tech, "capital": t.capital
    })
}

fn events(w: &World) -> V {
    V::Array(
        w.events
            .iter()
            .filter(|e| e["year"] == w.year)
            .cloned()
            .collect(),
    )
}

#[derive(Serialize)]
struct Observation<'a> {
    year: usize,
    all: Summary,
    towns: Vec<TownRow<'a>>,
    realms: Vec<RealmRow<'a>>,
    gifts: &'a [V],
    shipments: &'a [V],
    events: Vec<&'a V>,
}

#[derive(Serialize)]
struct RealmRow<'a> {
    id: &'a V,
    name: &'a V,
    color: &'a V,
}

#[derive(Serialize)]
struct TownRow<'a> {
    id: usize,
    name: &'a str,
    realm: usize,
    pop: f64,
    food: f64,
    reserve: f64,
    #[serde(skip_serializing_if = "Option::is_none")]
    temple: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    households: Option<Households>,
    #[serde(flatten)]
    market: Option<Market<'a>>,
    #[serde(flatten)]
    trade: Option<Trade>,
}

#[derive(Serialize)]
struct Households {
    groups: Vec<(f64, f64)>,
    workers: f64,
    earnings: f64,
    unrest: f64,
}

#[derive(Serialize)]
struct Market<'a> {
    cash: f64,
    debt: f64,
    timber: f64,
    tools: f64,
    creditor: Option<usize>,
    due: Option<f64>,
    specialty: &'a str,
    #[serde(skip_serializing_if = "Option::is_none")]
    forge: Option<&'a model::Forge>,
    #[serde(skip_serializing_if = "Option::is_none")]
    bank: Option<&'a model::Bank>,
    #[serde(skip_serializing_if = "Option::is_none")]
    funding: Option<&'a [model::Share]>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct Trade {
    price: f64,
    wood_price: f64,
    tool_price: f64,
    harvest: f64,
    exports: f64,
    imports: f64,
    trade: f64,
    logged: f64,
    forged: f64,
    alms: f64,
}

#[derive(Serialize)]
struct Summary {
    id: i32,
    name: &'static str,
    pop: f64,
    food: f64,
    reserve: f64,
    #[serde(flatten)]
    balances: Option<Balances>,
    #[serde(flatten)]
    totals: Option<Totals>,
}

#[derive(Serialize, Default)]
struct Balances {
    cash: f64,
    debt: f64,
    timber: f64,
    tools: f64,
}

#[derive(Serialize, Default)]
#[serde(rename_all = "camelCase")]
struct Totals {
    harvest: f64,
    exports: f64,
    imports: f64,
    logged: f64,
    forged: f64,
    trade: f64,
    alms: f64,
    price: f64,
    wood_price: f64,
    tool_price: f64,
}

fn observe(w: &World) -> Observation<'_> {
    let economy = &w.extra["economy"];
    let gifts = economy["gifts"].arr();
    let open = economy.yes() && w.year as f64 > economy["since"].n();
    let mut balances = Balances::default();
    let mut totals = Totals::default();
    let mut pop = 0.;
    let mut food = 0.;
    let mut towns = Vec::with_capacity(w.towns.len());
    for t in &w.towns {
        pop += t.pop;
        food += t.food;
        let market = t.records.market.as_ref().map(|m| Market {
            cash: m.cash,
            debt: m.debt,
            timber: m.timber,
            tools: m.tools,
            creditor: m.creditor,
            due: m.due,
            specialty: &m.specialty,
            forge: m.forge.as_ref(),
            bank: m.bank.as_ref(),
            funding: (!m.funding.is_empty()).then_some(&m.funding),
        });
        if let Some(b) = &market {
            balances.cash += b.cash;
            balances.debt += b.debt;
            balances.timber += b.timber;
            balances.tools += b.tools;
        }
        let trade = open.then(|| {
            let m = t.market();
            let exports = m.exports;
            let imports = m.imports;
            Trade {
                price: m.price,
                wood_price: m.wood_price,
                tool_price: m.tool_price,
                harvest: m.harvest,
                exports,
                imports,
                trade: exports + imports,
                logged: m.logged,
                forged: m.forged,
                alms: m.alms,
            }
        });
        if let Some(d) = &trade {
            totals.harvest += d.harvest;
            totals.exports += d.exports;
            totals.imports += d.imports;
            totals.logged += d.logged;
            totals.forged += d.forged;
            totals.price += d.price;
            totals.wood_price += d.wood_price;
            totals.tool_price += d.tool_price;
        }
        let society = &t.records.fields["society"];
        let households = society["groups"].as_object().map(|groups| {
            let peasants = &groups["peasants"];
            let artisans = &groups["artisans"];
            Households {
                groups: groups
                    .values()
                    .map(|g| (g["pop"].n(), g["wealth"].n()))
                    .collect(),
                workers: peasants["pop"].n() + artisans["pop"].n(),
                earnings: peasants["income"].n() + artisans["income"].n(),
                unrest: society["unrest"].n(),
            }
        });
        towns.push(TownRow {
            id: t.id,
            name: &t.name,
            realm: t.realm,
            pop: t.pop,
            food: t.food,
            reserve: t.food * 12. / t.pop,
            temple: t.records.fields["temple"]["treasury"].as_f64(),
            households,
            market,
            trade,
        });
    }
    if open {
        totals.trade = totals.exports;
        totals.alms = gifts.iter().map(|gift| gift["value"].n()).sum();
        let count = towns.len() as f64;
        totals.price /= count;
        totals.wood_price /= count;
        totals.tool_price /= count;
    }
    let all = Summary {
        id: -1,
        name: "World",
        pop,
        food,
        reserve: 12. * food / pop,
        balances: economy.yes().then_some(balances),
        totals: open.then_some(totals),
    };
    let realms = w
        .realms
        .iter()
        .map(|r| RealmRow {
            id: &r["id"],
            name: &r["name"],
            color: &r["color"],
        })
        .collect();
    Observation {
        year: w.year,
        all,
        towns,
        realms,
        gifts,
        shipments: economy["shipments"].arr(),
        events: w.events.iter().filter(|e| e["year"] == w.year).collect(),
    }
}

fn recorded_year(w: &mut World, decisions: &V, q: &V) {
    annual::step(w, decisions);
    if q["cultures"] == w.year {
        annual::enable_cultures(w)
    } else if q["pantheon"] == w.year {
        annual::enable_pantheon(w)
    } else if q["diplomacy"] == w.year {
        annual::enable_diplomacy(w)
    } else if q["divine"] == w.year {
        annual::awaken(w)
    } else if q["markets"] == w.year {
        annual::industrialize(w)
    } else if q["epoch"] == w.year {
        annual::upgrade(w)
    }
}

pub fn ledger(mut w: World, q: &V) -> Vec<u8> {
    let mut rows = vec![b'['];
    rows.extend_from_slice(&serde_json::to_vec(&observe(&w)).unwrap());
    for decisions in q["tape"].arr() {
        if w.year + 1 == q["withoutCreditYear"].i() {
            w.rules["credit"] = json!(false)
        }
        recorded_year(&mut w, decisions, q);
        rows.push(b',');
        rows.extend_from_slice(&serde_json::to_vec(&observe(&w)).unwrap());
        if q["withoutCreditYear"] == w.year {
            break;
        }
    }
    rows.push(b']');
    rows
}

pub fn advance(w: &mut World, mode: &str, q: &V) -> Vec<V> {
    let tape = q["tape"].arr();

    let count = if mode == "replay" {
        tape.len()
    } else {
        q["count"].i()
    };
    let spacing = q["spacing"].i();
    let mut rows = Vec::new();
    for i in 0..count {
        if mode == "replay" {
            recorded_year(w, &tape[i], q);
        } else {
            annual::step(w, &q["decisions"]);
        }
        match mode {
            "batch" => {
                let mut row = json!({"year":w.year,"events":events(w)});
                if spacing > 0 && w.year.is_multiple_of(spacing) {
                    row["snapshot"] = json!(w)
                }
                rows.push(row);
            }
            "survey" => {
                let towns: Vec<_> = w.towns.iter().map(select).collect();
                rows.push(
                    json!({"year":w.year,"events":events(w),"towns":towns,"routes":w.routes.len()}),
                );
            }
            _ => {}
        }
    }
    rows
}
