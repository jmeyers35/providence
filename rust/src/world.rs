use super::*;
pub const COUNTRIES: [&str; 7] = [
    "Avelon", "Veyra", "Kelmar", "Thalos", "Orinth", "Selka", "Doran",
];
pub const COLORS: [&str; 7] = [
    "#a44937", "#45715a", "#426196", "#af702a", "#715189", "#258186", "#9a4266",
];
pub const PLACES: [&str; 24] = [
    "Arden", "Nera", "Voss", "Ilia", "Durn", "Belis", "Mirea", "Fen", "Aras", "Solun", "Rill",
    "Aster", "Orva", "Kyra", "Dorin", "Tern", "Yorren", "Esra", "Vale", "Edra", "Cael", "Mares",
    "Lorn", "Mero",
];
pub const FAITHS: [&str; 7] = [
    "The Pale Stag",
    "Mother of Wells",
    "The Salt Choir",
    "The Ember Sun",
    "The Seven Lamps",
    "The Willow Veil",
    "The Copper Moon",
];
pub const NAMES: [&str; 25] = [
    "Ara", "Beren", "Cassia", "Della", "Eren", "Fenn", "Garo", "Hale", "Ira", "Joen", "Keth",
    "Lina", "Mara", "Naren", "Orsa", "Pere", "Quinn", "Roen", "Sela", "Tari", "Ulan", "Vala",
    "Wyn", "Yara", "Zale",
];
pub const HOUSES: [&str; 16] = [
    "Mist", "Thorn", "Bell", "Oak", "Reed", "Linden", "Heron", "Grey", "Moss", "Amber", "Stone",
    "Rook", "Vale", "Hart", "Lark", "Crane",
];
pub const CRAFTS: [&str; 5] = [
    "raised granaries",
    "crop rotation",
    "stone sluices",
    "seed libraries",
    "terrace farms",
];
pub const PANTHEON: [[&str; 3]; 3] = [
    [
        "Eira",
        "Harvest",
        "Feed those who would be forgotten. End hunger before the next winter.",
    ],
    [
        "Vael",
        "Dominion",
        "Help a favored house rule its neighbors. Answer humiliation with conquest.",
    ],
    [
        "Ione",
        "Wisdom",
        "Keep fragile knowledge alive. Teach the towns that other gods neglect.",
    ],
];
fn crown(w: &World, id: usize) -> V {
    let pick = |pool: &[&str], k| json!(pool[(roll(w, id, k) * pool.len() as f64) as usize]);
    json!({"ruler":pick(&NAMES,31),"dynasty":pick(&HOUSES,32),"accession":w.year,"trait":pick(&["Scholar","Merchant","Conqueror","Steward"],33)})
}

pub fn create(seed: i64, options: V) -> World {
    let mut rules = json!({"count":24,"trade":true,"interval":6,"resistance":0.45});
    merge(&mut rules, options);
    let mut w = World {
        seed,
        year: 0,
        serial: 0,
        events: vec![],
        routes: vec![],
        rules,
        realms: vec![],
        towns: vec![],
        gods: vec![],
        extra: json!({}),
    };
    let mut sites = terrain::sites(seed as u32);
    sites.truncate(w.rules["count"].i());
    let realms: Vec<_> = COUNTRIES
        .iter()
        .enumerate()
        .map(|(id, name)| {
            let mut realm = json!({"id":id,"name":name,"color":COLORS[id],"capital":id});
            merge(&mut realm, crown(&w, id));
            let mut ties = [0; 7];
            ties[id] = 1;
            merge(&mut realm, json!({"lineage":[],"ties":ties}));
            realm
        })
        .collect();
    w.realms = realms;
    let offset = (roll(&w, 0, 8) * 24.) as usize;
    let mut towns = Vec::with_capacity(sites.len());
    for (id, site) in sites.iter().enumerate() {
        let mut by_distance: Vec<_> = (0..sites.len()).collect();
        by_distance.sort_by(|&i, &j| sites[i].distance(site).total_cmp(&sites[j].distance(site)));
        let realm = *by_distance.iter().find(|&&i| i < 7).unwrap();
        let near: Vec<_> = by_distance.iter().skip(1).take(4).copied().collect();
        let base = (site.quality * 4200. * 24. / sites.len() as f64).round();
        let pop = (base * (0.35 + 0.48 * roll(&w, id, 1))).round();
        towns.push(Town {
            id,
            name: PLACES[(id + offset) % 24].to_owned(),
            realm,
            origin: realm,
            capital: id == realm,
            quality: site.quality,
            base,
            near,
            pop,
            food: (pop * 0.26).round(),
            soil: 1.,
            tech: 0,
            faith: json!(FAITHS[realm]),
            shrine: json!(""),
            plague: 0,
            stress: 0,
            ward: 0,
            might: 0,
            study: 0,
            conquered: 0,
            scar: 0,
            shortage: V::Null,
            occupation: V::Null,
            omen: V::Null,
            disaster: V::Null,
            culture: None,
            records: Default::default(),
        });
    }
    w.towns = towns;
    let gods = PANTHEON
        .iter()
        .enumerate()
        .map(|(id, [name, domain, intent])| {
            json!({
                "id": id, "name": name, "domain": domain, "intent": intent, "power": 5,
                "favorite": (roll(&w, id, 9) * 7.) as usize, "memory": [], "relations": [0, 0, 0]
            })
        })
        .collect();
    w.gods = gods;
    w
}

pub fn tie(w: &mut World, a: usize, b: usize, delta: f64) {
    if a != b {
        let n = (w.realms[a]["ties"][b].n() + delta).clamp(-8., 8.);
        w.realms[a]["ties"][b] = json!(n);
        w.realms[b]["ties"][a] = json!(n);
    }
}

fn succession(w: &mut World, id: usize, site: usize, cause: V) {
    let r = &w.realms[id];
    let ruler = r["ruler"].s();
    let dynasty = r["dynasty"].s();
    let name = r["name"].s();
    let past =
        json!({"ruler":ruler,"dynasty":dynasty,"accession":r["accession"],"trait":r["trait"]});
    let mut heir = crown(w, id);
    if heir["ruler"] == ruler {
        heir["ruler"] =
            json!(NAMES[(NAMES.iter().position(|&s| s == ruler).unwrap() + 1) % NAMES.len()]);
    }
    if !cause.yes() && roll(w, id, 34) < 0.75 {
        heir["dynasty"] = json!(dynasty)
    }
    let reign = w.year - r["accession"].i();
    let intro = if cause.yes() {
        "The old court fell. ".to_string()
    } else {
        format!("{ruler} died after {reign} years on the throne. ")
    };
    let (next, house) = (heir["ruler"].s(), heir["dynasty"].s());
    let title = if house != dynasty {
        format!("House {house} takes {name}")
    } else if reign > 30 {
        format!("The long reign of {ruler} ends")
    } else {
        format!("{next} inherits {name}")
    };
    let policy = match heir["trait"].s() {
        "Steward" => "store grain against lean years",
        "Conqueror" => "press claims on the frontier",
        "Merchant" => "send grain abroad",
        _ => "fund new farming methods",
    };
    let text = format!("{intro}{next} of House {house} pledges to {policy}.");
    let r = &mut w.realms[id];
    let line = r["lineage"].list();
    line.push(past);
    if line.len() > 5 {
        line.remove(0);
    }
    merge(r, heir);
    w.realms[id]["decree"] = record(w, site, "crown", title, text, cause, V::Null)
}
fn transfer(w: &mut World, t: usize, to: usize, reason: V) {
    let year = w.year;
    let town = &mut w.towns[t];
    let old = town.realm;
    town.realm = to;
    town.conquered = year;
    town.occupation = reason.clone();
    town.scar = 8;
    town.food = (town.food * 0.35).round();
    if town.capital {
        town.capital = false;
        let seat = w
            .towns
            .iter()
            .filter(|s| s.realm == old)
            .min_by_key(|s| std::cmp::Reverse(s.pop as usize))
            .map(|s| s.id);
        w.realms[old]["capital"] = json!(seat);
        if let Some(i) = seat {
            w.towns[i].capital = true;
            succession(w, old, i, reason.clone())
        }
    }
    if w.realms[to]["capital"].is_null() {
        w.realms[to]["capital"] = json!(t);
        w.towns[t].capital = true;
        succession(w, to, t, reason)
    }
}
pub fn politics(w: &mut World) {
    let year = w.year;
    for id in 0..w.realms.len() {
        for i in 0..id {
            let relation = w.realms[id]["ties"][i].n();
            if relation != 0. && roll(w, id, 51 + i) < 0.11 {
                tie(w, id, i, -relation.signum())
            }
        }
        let r = &w.realms[id];
        let age = year - r["accession"].i();
        if !r["capital"].is_null() && age >= 8 && roll(w, id, 35) < (age - 7) as f64 * 0.004 {
            let site = r["capital"].i();
            succession(w, id, site, V::Null)
        }
    }
    for i in 0..w.towns.len() {
        let t = &w.towns[i];
        if t.scar != 0 {
            continue;
        }
        let id = t.realm;
        let r = &w.realms[id];
        let origin = t.origin;
        if id != origin {
            let home = &w.realms[origin];
            let dissent = if t.shortage.yes() {
                0.11
            } else if t.faith != w.towns[r["capital"].i()].faith {
                0.016
            } else {
                0.008
            };
            if roll(w, i, 22) < dissent * w.rules["resistance"].n() {
                let title = if home["capital"].is_null() {
                    format!("The return of {}", home["name"].s())
                } else {
                    format!("{} breaks with {}", t.name.as_str(), r["name"].s())
                };
                let text = format!(
                    "{}After {} years of foreign rule, the elders raised the colors of {}.",
                    if t.shortage.yes() {
                        "Hunger broke the oath. "
                    } else {
                        ""
                    },
                    year - t.conquered,
                    home["name"].s()
                );
                let reason = event!(
                    w,
                    i,
                    "revolt",
                    title,
                    text,
                    first(&[&t.shortage, &t.occupation]),
                    json!({"to":origin})
                );
                transfer(w, i, origin, reason);
                continue;
            }
        }
        let might = t.might != 0;
        let chance = if r["trait"] == "Conqueror" {
            0.035
        } else {
            0.011
        } + if might { 0.145 } else { 0. }
            + if t.shortage.yes() { 0.04 } else { 0. };
        if roll(w, i, 23) >= chance {
            continue;
        }
        let mut strength = 0.;
        let mut target = None;
        for j in t.near.iter().copied() {
            let n = &w.towns[j];
            if n.realm == id || n.scar != 0 || r["ties"][n.realm].n() > 0. {
                continue;
            }
            let defense =
                n.pop * if n.capital { 1.35 } else { 1. } * if n.might != 0 { 1.6 } else { 1. };
            let odds = t.pop * if might { 1.8 } else { 1. } * (0.55 + roll(w, i, 60 + j)) / defense;
            if odds > strength {
                target = Some(j);
                strength = odds
            }
        }
        let Some(j) = target else { continue };
        let enemy = w.towns[j].realm;
        tie(w, id, enemy, -4.);
        let t = &mut w.towns[i];
        t.food = (t.food * 0.65).floor();
        t.pop = (t.pop * if strength > 1. { 0.98 } else { 0.95 }).round();
        if strength <= 1. {
            continue;
        }
        if might {
            let patron = t.records.fields["standard"]["god"].i();
            oppose_patron(&mut w.gods, patron, enemy);
        }
        let (t, n, r, rival) = (&w.towns[i], &w.towns[j], &w.realms[id], &w.realms[enemy]);
        let words = if rival["capital"] == j {
            "seat"
        } else {
            "town"
        };
        let cause = if might {
            t.records.fields["standard"].clone()
        } else {
            first(&[
                &n.shortage,
                &t.shortage,
                &n.records.fields["infection"],
                &n.disaster,
                if r["trait"] == "Conqueror" {
                    &r["decree"]
                } else {
                    &V::Null
                },
            ])
        };
        let reason = event!(
            w,
            j,
            "war",
            format!("{} falls to {}", n.name.as_str(), r["name"].s()),
            format!(
                "{} of House {} took the {words} of {} from {}. The campaign began in {}.",
                r["ruler"].s(),
                r["dynasty"].s(),
                n.name.as_str(),
                rival["name"].s(),
                t.name.as_str()
            ),
            cause,
            json!({"other":i,"to":id})
        );
        transfer(w, j, id, reason);
    }
    for t in &mut w.towns {
        if t.might != 0 {
            t.might -= 1
        }
    }
}

pub fn oppose_patron(gods: &mut [V], patron: usize, rival: usize) {
    if gods[patron]["died"].yes() {
        return;
    }
    for id in 0..gods.len() {
        if id == patron {
            continue;
        }
        let [other, patron_god] = gods.get_disjoint_mut([id, patron]).unwrap();
        if other["died"].yes() || other["favorite"].i() != rival {
            continue;
        }
        let relation = json!((other["relations"][patron].n() - 1.).max(-3.));
        other["relations"][patron] = relation.clone();
        patron_god["relations"][id] = relation;
    }
}
