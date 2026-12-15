use crate::*;

const DOMAINS: [(&str, &str, &str, &str); 6] = [
    (
        "Harvest",
        "First fruits",
        "Restore the fields and add a quarter of a year of grain.",
        "Hospitality",
    ),
    (
        "Dominion",
        "Oath of stone",
        "Bind the frontier to its ruler and fortify it for four years.",
        "Covenant",
    ),
    (
        "Wisdom",
        "The open school",
        "Send a farming discovery to this town and its least learned neighbor.",
        "Witness",
    ),
    (
        "Tides",
        "The silver shoal",
        "Feed the town and its two closest neighbors from a great shoal.",
        "Fallow",
    ),
    (
        "Hearth",
        "The unbroken flame",
        "End fever and provide food through a lean winter.",
        "Sanctuary",
    ),
    (
        "Night",
        "The long forgetting",
        "Lift occupation penalties and calm resistance to the court.",
        "Penance",
    ),
];
const TEMPERS: [&str; 6] = [
    "Merciful", "Proud", "Curious", "Patient", "Cunning", "Jealous",
];
const DRIVES: [&str; 6] = [
    "Answer the forgotten before the powerful",
    "Punish those who take credit for your signs",
    "Favor the smallest realm that keeps faith",
    "Gather worship through mercy",
    "Protect your chosen mortal above any throne",
    "Break promises when your favorite is threatened",
];
const STARTS: [&str; 28] = [
    "Vel", "Oth", "Aur", "Serr", "Nal", "Cer", "Mir", "Va", "Is", "Esh", "Dae", "Nor", "Oru",
    "Cas", "Aer", "Hal", "Aster", "Tal", "Rha", "Il", "An", "Lys", "Xel", "Nes", "Zur", "Mar",
    "Sai", "Ryn",
];
const ENDINGS: [&str; 26] = [
    "enne", "on", "ael", "iel", "ia", "ys", "es", "os", "ira", "eth", "ren", "ara", "in", "el",
    "is", "ith", "une", "ion", "an", "eis", "ora", "ava", "esh", "ias", "oen", "as",
];

fn worship(w: &mut V) {
    let mut counts = vec![0.0; w["gods"].arr().len()];
    for t in w["towns"].arr() {
        for (name, share) in t["beliefs"].as_object().unwrap() {
            let id = &w["faiths"][name]["patron"];
            if !id.is_null() {
                counts[id.i()] += share.n() * t["pop"].n();
            }
        }
    }
    for g in w["gods"].list() {
        if !g["died"].yes() {
            g["followers"] = json!(counts[g["id"].i()].round());
        }
    }
}

fn define(g: &mut V, uid: usize, temper: &str, born: usize, source: &str) -> &'static str {
    let (_, signature, gift, doctrine) = DOMAINS
        .iter()
        .copied()
        .find(|d| d.0 == g["domain"].s())
        .unwrap();
    merge(
        g,
        json!({"uid":uid, "temper":temper, "born":born, "source":source,
        "signature":signature, "gift":gift, "died":null, "vitality":100, "followers":0, "origin":null}),
    );
    doctrine
}

pub fn init_oracle(w: &mut V) {
    let interval = match w["rules"]["interval"].i() {
        0 => 6,
        n => n,
    };
    let year = w["year"].i();
    w["oracle"] = json!({"since":year, "next":year + interval - year % interval + 1,
        "departed":[], "births":0, "last": (year / interval + 2) % 3});
    for g in w["gods"].list() {
        let id = g["id"].i();
        define(g, id, TEMPERS[id], 0, "founder");
    }
    worship(w);
}

pub fn next_god(w: &V) -> Option<usize> {
    let gods = w["gods"].arr();
    (1..=gods.len())
        .map(|i| (w["oracle"]["last"].i() + i) % gods.len())
        .find(|&i| !gods[i]["died"].yes())
}

pub fn recovery(w: &V, g: usize) -> f64 {
    let total: f64 = w["towns"].arr().iter().map(|t| t["pop"].n()).sum();
    let share = w["gods"][g]["followers"].n() / total;
    if share < 0.008 {
        2.0
    } else if share < 0.08 {
        3.0
    } else {
        4.0
    }
}

pub fn consult(w: &V) -> V {
    let gods = w["gods"].arr();
    let towns = w["towns"].arr();
    let departed = w["oracle"]["departed"].arr();
    let living: Vec<_> = gods.iter().filter(|g| !g["died"].yes()).collect();
    let options = |mut values: Vec<&'static str>, channel| {
        let offset = (roll(w, w["oracle"]["births"].i(), channel) * values.len() as f64) as usize;
        values.rotate_left(offset);
        values
    };
    let names: Vec<_> = options(STARTS.to_vec(), 4490)
        .iter()
        .filter_map(|a| {
            let id = STARTS.iter().position(|x| x == a).unwrap();
            let b = ENDINGS[(roll(w, id, 4491) * ENDINGS.len() as f64) as usize];
            let name = format!("{a}{b}");
            let taken = w["faiths"].get(&name).is_some()
                || gods
                    .iter()
                    .chain(departed)
                    .chain(towns)
                    .any(|x| x["name"] == name);
            (!taken).then_some(name)
        })
        .take(9)
        .collect();
    let mut ranks: Vec<_> = towns
        .iter()
        .map(|t| {
            let need = roll(w, t["id"].i(), 4520)
                + f64::from(t["shortage"].yes())
                + f64::from(t["plague"].yes())
                + f64::from(t["temple"]["prayer"].yes())
                + f64::from(t["market"]["debt"].yes());
            (t, need)
        })
        .collect();
    ranks.sort_by(|a, b| b.1.total_cmp(&a.1));
    let vacant = DOMAINS
        .iter()
        .map(|d| d.0)
        .filter(|&d| !living.iter().any(|g| g["domain"] == d))
        .collect();
    let spec = json!({"name":names, "temper":options(TEMPERS.to_vec(), 4493),
        "domain":options(vacant, 4494), "drive":options(DRIVES.to_vec(), 4495)});
    let actions: Vec<_> = ranks.iter().take(4).map(|(t, _)| {
        let need = t["temple"]["prayer"]["text"].as_str().unwrap_or_else(|| {
            if t["plague"].yes() { "ill" } else if t["shortage"].yes() { "hungry" } else { "seeking a patron" }
        });
        json!({"kind":"birth", "target":t["id"], "effect":format!("{} worships {}, {need}", t["name"].s(), t["faith"].s())})
    }).collect();
    let found = living
        .iter()
        .map(|g| {
            format!(
                "{} of {}, {}",
                g["name"].s(),
                g["domain"].s(),
                g["temper"].s()
            )
        })
        .collect::<Vec<_>>()
        .join(", ");
    let last = departed.last().map_or("none", |g| g["name"].s());
    let events = w["events"].arr();
    let recent = events[events.len().saturating_sub(4)..]
        .iter()
        .map(|e| e["title"].s())
        .collect::<Vec<_>>()
        .join(". ");
    let prompt = format!(
        "Year {}. Living gods: {found}. Last death: {last}. Recent events: {recent}",
        w["year"].i() + 1
    );
    json!({"god":-1, "oracle":spec, "prompt":prompt, "actions":actions})
}

pub fn validate_birth(c: &V, d: &V) -> bool {
    d["god"].as_f64() == Some(-1.0)
        && d["kind"] == "birth"
        && d["target"].is_number()
        && c["actions"]
            .arr()
            .iter()
            .any(|a| a["target"].n() == d["target"].n())
        && c["oracle"].as_object().is_some_and(|options| {
            options
                .iter()
                .all(|(k, values)| values.arr().contains(&d[k]))
        })
}

pub fn clean_birth(d: &V) -> V {
    let portrait = d["portrait"].s();
    let valid = (11..=140).contains(&portrait.chars().count())
        && portrait.starts_with(|c: char| c.is_ascii_alphabetic())
        && portrait
            .chars()
            .all(|c| c.is_ascii_alphabetic() || " ,.'’!?-".contains(c));
    json!({"god":-1, "kind":"birth","name":d["name"],"temper":d["temper"],"drive":d["drive"],
        "domain":d["domain"],"target":d["target"],"portrait":if valid { portrait } else { "" }})
}

fn retire_id(w: &mut V, id: usize) {
    let name = w["gods"][id]["name"].clone();
    for faith in w["faiths"].as_object_mut().unwrap().values_mut() {
        if faith["patron"].as_f64() == Some(id as f64) {
            faith["patron"] = V::Null;
            faith["lostPatron"] = name.clone();
        }
    }
    for t in w["towns"].list() {
        if t["claim"]["god"].as_f64() == Some(id as f64) {
            t["claim"]["godName"] = name.clone();
            t["claim"]["god"] = V::Null;
        }
        for key in ["omen", "standard"] {
            if t[key]["god"].as_f64() == Some(id as f64) {
                t[key] = V::Null;
            }
        }
    }
}

pub fn birth(w: &mut V, c: &V, d: &V) -> usize {
    let external = validate_birth(c, d);
    let field = |key: &str| {
        if external {
            d[key].s()
        } else {
            c["oracle"][key][0].s()
        }
    };
    let (name, domain, temper, drive) = (
        field("name"),
        field("domain"),
        field("temper"),
        field("drive"),
    );
    let t = if external {
        d["target"].i()
    } else {
        c["actions"][0]["target"].i()
    };
    let gods = w["gods"].arr();
    let count = gods.len();
    let id = if count < 12 {
        count
    } else {
        gods.iter()
            .filter(|g| g["died"].yes())
            .min_by_key(|g| g["died"].i())
            .map_or(count, |g| g["id"].i())
    };
    if id < count {
        retire_id(w, id);
    }
    for other in w["gods"].list() {
        let relations = other["relations"].list();
        if id == relations.len() {
            relations.push(json!(0));
        } else {
            relations[id] = json!(0);
        }
    }
    let year = w["year"].i();
    let mut g = json!({"id":id, "name":name, "domain":domain, "intent":format!("{drive}."), "power":5,
        "favorite":w["towns"][t]["realm"], "memory":[], "relations":vec![0; count.max(id+1)],
        "vows":[], "attitudes":{}, "nextOffer":year});
    let births = w["oracle"]["births"].i() + 1;
    w["oracle"]["births"] = json!(births);
    let source = if external { "model" } else { "instinct" };
    let doctrine = define(&mut g, births + 2, temper, year, source);
    g["portrait"] = if external {
        clean_birth(d)["portrait"].take()
    } else {
        json!("")
    };
    let mut text = format!(
        "The Oracle named a {} god of {domain}. “{drive}.” {name} bears the gift of {}.",
        temper.to_ascii_lowercase(),
        g["signature"].s()
    );
    if g["portrait"].yes() {
        text.push(' ');
        text.push_str(g["portrait"].s());
    }
    if id == count {
        w["gods"].list().push(g);
    } else {
        w["gods"][id] = g;
    }
    let town = &w["towns"][t];
    let title = format!("{name} awakens in {}", town["name"].s());
    let cause = ["shortage", "infection", "disaster"]
        .iter()
        .find_map(|&k| (!town[k].is_null()).then(|| town[k].clone()))
        .unwrap_or_default();
    let reference = record(
        w,
        t,
        "birth",
        title,
        text,
        cause,
        json!({"god":id, "uid":births+2, "source":source,"faith":name}),
    );
    w["gods"][id]["origin"] = reference.clone();
    let mut faith = religion::tradition(
        name,
        doctrine,
        &format!("The First Song of {name}"),
        &format!("{drive}."),
        json!(id),
    );
    merge(
        &mut faith,
        json!({"founded":year, "seat":t,"origin":reference,"founder":"The Oracle"}),
    );
    w["faiths"][name] = faith;
    religion::blend(
        w,
        t,
        &json!({(name):1}),
        0.18,
        "The first witnesses spread the new name.",
        &reference,
    );
    w["gods"][id]["plan"] = strategy::plan(w, id);
    w["oracle"]["next"] = json!(year + 72);
    id
}

pub fn signature_bid(w: &V, g: usize, bids: &mut Vec<V>) {
    let god = &w["gods"][g];
    if god["power"].n() < 4.0 {
        return;
    }
    let effect = format!("{}. {}", god["signature"].s(), god["gift"].s());
    for t in w["towns"].arr() {
        let court = &w["realms"][t["realm"].i()];
        let shortage = f64::from(t["shortage"].yes());
        let need = match god["domain"].s() {
            "Harvest" => t["stress"].n() + shortage + 1.0 - t["soil"].n(),
            "Dominion" => {
                1.0 - court["legitimacy"].n() / 100.0 + f64::from(t["origin"].i() != t["realm"].i())
            }
            "Wisdom" if t["tech"].i() < 5 => 1.0,
            "Tides" => f64::from(t["food"].n() < t["pop"].n() * 0.1) + shortage,
            "Hearth" => 2.0 * f64::from(t["plague"].yes()) + shortage,
            "Night" => {
                let need = f64::from(t["scar"].n() > 0.0) + t["identity"].n() / 100.0;
                if need < 0.1 {
                    continue;
                }
                need
            }
            _ => continue,
        };
        let score = roll(w, t["id"].i(), 4500) * 2.5
            + need * 2.0
            + f64::from(t["id"].i() == god["plan"]["site"].i())
            + if god["favorite"].i() == t["realm"].i() {
                0.7
            } else {
                0.0
            };
        bids.push(json!({"target":t["id"],"kind":"gift","cost":4,"effect":effect,"score":score}));
    }
}

fn feed(t: &mut V, amount: f64) {
    t["food"] = json!(t["food"].n() + (t["pop"].n() * amount).round());
}

pub fn gift(w: &mut V, g: usize, t: usize, _action: &V, speech: &str, source: &str) -> V {
    let god = &w["gods"][g];
    let town = &w["towns"][t];
    let realm = town["realm"].i();
    let cause = ["shortage", "disaster", "infection", "occupation"]
        .iter()
        .find_map(|&k| (!town[k].is_null()).then(|| town[k].clone()))
        .unwrap_or_default();
    let title = format!(
        "{} bestows {} on {}",
        god["name"].s(),
        god["signature"].s(),
        town["name"].s()
    );
    let text = format!("“{speech}” {}", god["gift"].s());
    let reference = record(
        w,
        t,
        "miracle",
        title,
        text,
        cause,
        json!({"god":g,"kind":"gift","speech":speech,"source":source}),
    );
    let mut omen = reference.clone();
    merge(&mut omen, json!({"kind":"gift","god":g}));
    match w["gods"][g]["domain"].s() {
        "Harvest" => {
            let town = &mut w["towns"][t];
            town["soil"] = json!((town["soil"].n() + 0.18).min(1.0));
            feed(town, 0.25);
        }
        "Hearth" => {
            let town = &mut w["towns"][t];
            town["plague"] = json!(0);
            town["infection"] = V::Null;
            feed(town, 0.36);
        }
        "Dominion" => {
            let town = &mut w["towns"][t];
            town["identity"] = json!((town["identity"].n() - 20.0).max(0.0));
            town["might"] = json!(town["might"].n().max(4.0));
            town["standard"] = reference.clone();
            town["standard"]["god"] = json!(g);
            let court = &mut w["realms"][realm];
            court["legitimacy"] = json!((court["legitimacy"].n() + 9.0).min(100.0));
        }
        "Tides" => {
            feed(&mut w["towns"][t], 0.16);
            for i in 0..w["towns"][t]["near"].arr().len().min(2) {
                let id = w["towns"][t]["near"][i].i();
                feed(&mut w["towns"][id], 0.16);
            }
        }
        "Wisdom" => {
            let neighbor = w["towns"][t]["near"]
                .arr()
                .iter()
                .map(V::i)
                .min_by_key(|&i| w["towns"][i]["tech"].i());
            for i in std::iter::once(t).chain(neighbor) {
                let site = &mut w["towns"][i];
                if site["tech"].i() < 5 {
                    site["study"] = json!(1);
                    site["omen"] = omen.clone();
                }
            }
        }
        "Night" => {
            let town = &mut w["towns"][t];
            town["scar"] = json!(0);
            town["identity"] = json!((town["identity"].n() - 48.0).max(0.0));
            let origin = town["origin"].i();
            if origin != realm {
                let ties = (w["realms"][realm]["ties"][origin].n() + 3.0).min(8.0);
                w["realms"][origin]["ties"][realm] = json!(ties);
                w["realms"][realm]["ties"][origin] = json!(ties);
            }
        }
        _ => unreachable!(),
    }
    w["towns"][t]["omen"] = omen;
    religion::interpret(w, t, g, &reference);
    reference
}

fn die(w: &mut V, g: usize, t: usize) {
    let year = w["year"].i();
    w["gods"][g]["died"] = json!(year);
    w["gods"][g]["power"] = json!(0);
    let mut pact_end = String::new();
    if let Some(i) = w["pacts"]
        .arr()
        .iter()
        .position(|p| p["from"].i() == g || p["to"].i() == g)
    {
        let pact = w["pacts"].list().remove(i);
        let town = &mut w["towns"][pact["site"].i()];
        if pact["grain"].yes() {
            town["food"] = json!(town["food"].n() + pact["grain"].n());
        }
        pact_end = format!(
            " The granary oath ended and any stores passed to {}.",
            town["name"].s()
        );
    }
    let god = &w["gods"][g];
    let name = god["name"].s();
    let mut departed = event!(w,t,"death",format!("The last breath of {name}"),
        format!("After {} years, {name} fell silent. {} worshippers remained across the faiths. Their rites endure.{pact_end}",year-god["born"].i(),god["followers"].n()),
        if god["warning"].is_null() {god["origin"].clone()} else {god["warning"].clone()},
        json!({"god":g,"uid":god["uid"],"faith":name}));
    let god = &w["gods"][g];
    for k in ["name", "domain", "born", "died", "followers"] {
        departed[k] = god[k].clone();
    }
    let dead = w["oracle"]["departed"].list();
    dead.push(departed);
    if dead.len() > 12 {
        dead.remove(0);
    }
    if w["gods"].arr().iter().all(|g| g["died"].yes()) {
        w["oracle"]["next"] = json!(year + 1);
    }
}

pub fn divine_year(w: &mut V) {
    worship(w);
    let total: f64 = w["towns"].arr().iter().map(|t| t["pop"].n()).sum();
    let year = w["year"].n();
    for g in 0..w["gods"].arr().len() {
        let god = &w["gods"][g];
        let years = year - god["born"].n().max(w["oracle"]["since"].n());
        if god["died"].yes() || years <= 36.0 || w["rules"]["immortal"].yes() {
            continue;
        }
        let support = god["followers"].n() / total;
        let age = (years - 165.0).max(0.0) / 400.0;
        let risk = w["rules"]["fading"].as_f64().unwrap_or(1.0) * (0.68 + age);
        let renewal = (support * 34.0).sqrt().min(1.7);
        let vitality =
            ((god["vitality"].n() - risk + renewal).clamp(0.0, 100.0) * 100.0).round() / 100.0;
        let t = god["plan"]["site"].i();
        w["gods"][g]["vitality"] = json!(vitality);
        let god = &w["gods"][g];
        if vitality <= 25.0 && !god["warning"].yes() {
            w["gods"][g]["warning"] = event!(w,t,"fading",format!("{} grows faint",god["name"].s()),
                format!("Only {} people sustain {} after {years} years. More worship could slow the decline.",god["followers"].n(),god["name"].s()),
                god["origin"].clone(),json!({"god":g}));
        }
        if vitality == 0.0 {
            die(w, g, t);
        }
    }
    if year >= w["oracle"]["next"].n()
        && w["gods"].arr().iter().filter(|g| !g["died"].yes()).count() >= 6
    {
        w["oracle"]["next"] = json!(year + 12.0);
    }
}
