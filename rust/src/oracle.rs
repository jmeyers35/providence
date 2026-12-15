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

fn worship(w: &mut World) {
    let mut counts = vec![0.0; w.gods.len()];
    for t in &w.towns {
        for (name, share) in t.records.fields["beliefs"].as_object().unwrap() {
            let id = &w.extra["faiths"][name]["patron"];
            if !id.is_null() {
                counts[id.i()] += share.n() * t.pop;
            }
        }
    }
    for g in &mut w.gods {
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

pub fn init_oracle(w: &mut World) {
    let interval = match w.rules["interval"].i() {
        0 => 6,
        n => n,
    };
    let year = w.year;
    w.extra["oracle"] = json!({"since":year, "next":year + interval - year % interval + 1,
        "departed":[], "births":0, "last": (year / interval + 2) % 3});
    for g in &mut w.gods {
        let id = g["id"].i();
        define(g, id, TEMPERS[id], 0, "founder");
    }
    worship(w);
}

pub fn next_god(w: &World) -> Option<usize> {
    let gods = w.gods.as_slice();
    (1..=gods.len())
        .map(|i| (w.extra["oracle"]["last"].i() + i) % gods.len())
        .find(|&i| !gods[i]["died"].yes())
}

pub fn recovery(w: &World, g: usize) -> f64 {
    let total: f64 = w.towns.iter().map(|t| t.pop).sum();
    let share = w.gods[g]["followers"].n() / total;
    if share < 0.008 {
        2.0
    } else if share < 0.08 {
        3.0
    } else {
        4.0
    }
}

pub fn consult(w: &World) -> V {
    let gods = w.gods.as_slice();
    let towns = w.towns.as_slice();
    let departed = w.extra["oracle"]["departed"].arr();
    let living: Vec<_> = gods.iter().filter(|g| !g["died"].yes()).collect();
    let options = |mut values: Vec<&'static str>, channel| {
        let offset =
            (roll(w, w.extra["oracle"]["births"].i(), channel) * values.len() as f64) as usize;
        values.rotate_left(offset);
        values
    };
    let mut names: Vec<_> = options(STARTS.to_vec(), 4490)
        .iter()
        .filter_map(|a| {
            let id = STARTS.iter().position(|x| x == a).unwrap();
            let b = ENDINGS[(roll(w, id, 4491) * ENDINGS.len() as f64) as usize];
            let name = format!("{a}{b}");
            let taken = w.extra["faiths"].get(&name).is_some()
                || gods.iter().chain(departed).any(|x| x["name"] == name)
                || towns.iter().any(|t| t.name == name);
            (!taken).then_some(name)
        })
        .take(9)
        .collect();
    if succession::enabled(w) && names.is_empty() {
        let mut ordinal = w.extra["oracle"]["births"].i() + 1;
        while w.extra["faiths"].get(format!("Aster{ordinal}")).is_some() {
            ordinal += 1;
        }
        names.push(format!("Aster{ordinal}"));
    }
    let mut ranks: Vec<_> = towns
        .iter()
        .map(|t| {
            let need = roll(w, t.id, 4520)
                + f64::from(t.shortage.yes())
                + f64::from(t.plague != 0)
                + f64::from(t.records.fields["temple"]["prayer"].yes())
                + f64::from(t.market().debt != 0.);
            (t, need)
        })
        .collect();
    ranks.sort_by(|a, b| b.1.total_cmp(&a.1));
    let vacant = DOMAINS
        .iter()
        .map(|d| d.0)
        .filter(|&d| !living.iter().any(|g| g["domain"] == d))
        .collect();
    let mut domains = options(vacant, 4494);
    let pressures = w.extra["pantheon"].is_number().then(|| {
        if succession::enabled(w) {
            succession::rank(w, &mut domains)
        } else {
            "No historical ranking.".to_owned()
        }
    });
    let spec = json!({"name":names, "temper":options(TEMPERS.to_vec(), 4493),
        "domain":domains, "drive":options(DRIVES.to_vec(), 4495)});
    let actions: Vec<_> = ranks.iter().take(4).map(|(t, _)| {
        let need = t.records.fields["temple"]["prayer"]["text"].as_str().unwrap_or_else(|| {
            if t.plague != 0 { "ill" } else if t.shortage.yes() { "hungry" } else { "seeking a patron" }
        });
        json!({"kind":"birth", "target":t.id, "effect":format!("{} worships {}, {need}", t.name.as_str(), t.faith.s())})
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
    let context = if let Some(pressures) = pressures {
        format!("Historical pressures: {pressures}")
    } else {
        let events = w.events.as_slice();
        let recent = events[events.len().saturating_sub(4)..]
            .iter()
            .filter(|e| !w.extra["diplomacy"].is_number() || !e["private"].yes())
            .map(|e| e["title"].s())
            .collect::<Vec<_>>()
            .join(". ");
        format!("Recent events: {recent}")
    };
    let prompt = format!(
        "Year {}. Living gods: {found}. Last death: {last}. {context}",
        w.year + 1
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

fn retire_id(w: &mut World, id: usize) {
    let name = w.gods[id]["name"].clone();
    for faith in w.extra["faiths"].as_object_mut().unwrap().values_mut() {
        if faith["patron"].as_f64() == Some(id as f64) {
            faith["patron"] = V::Null;
            faith["lostPatron"] = name.clone();
        }
    }
    for t in &mut w.towns {
        if t.records.fields["claim"]["god"].as_f64() == Some(id as f64) {
            t.records.fields["claim"]["godName"] = name.clone();
            t.records.fields["claim"]["god"] = V::Null;
        }
        if t.omen["god"].as_f64() == Some(id as f64) {
            t.omen = V::Null;
        }
        if t.records.fields["standard"]["god"].as_f64() == Some(id as f64) {
            t.records.fields["standard"] = V::Null;
        }
    }
}

pub fn birth(w: &mut World, c: &V, d: &V) -> usize {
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
    let gods = w.gods.as_slice();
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
    for other in &mut w.gods {
        let relations = other["relations"].list();
        if id == relations.len() {
            relations.push(json!(0));
        } else {
            relations[id] = json!(0);
        }
    }
    let year = w.year;
    let mut g = json!({"id":id, "name":name, "domain":domain, "intent":format!("{drive}."), "power":5,
        "favorite":w.towns[t].realm, "memory":[], "relations":vec![0; count.max(id+1)],
        "vows":[], "attitudes":{}, "nextOffer":year});
    let births = w.extra["oracle"]["births"].i() + 1;
    w.extra["oracle"]["births"] = json!(births);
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
        w.gods.push(g);
    } else {
        w.gods[id] = g;
    }
    let town = &w.towns[t];
    let title = format!("{name} awakens in {}", town.name.as_str());
    let mut cause = first(&[
        &town.shortage,
        &town.records.fields["infection"],
        &town.disaster,
    ]);
    let mut extra = json!({"god":id, "uid":births+2, "source":source,"faith":name});
    if succession::enabled(w) {
        succession::inherit(w, id, &mut text, &mut extra, &mut cause);
    }
    let disputed = extra["claimant"].yes();
    let predecessor = extra["predecessor"].clone();
    let reference = record(w, t, "birth", title, text, cause, extra);
    w.gods[id]["origin"] = reference.clone();
    if let Some(key) = predecessor.as_str() {
        w.extra["faiths"][key]["relic"]["birth"] = reference.clone();
    }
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
    w.extra["faiths"][name] = faith;
    religion::blend(
        w,
        t,
        &json!({(name):1}),
        if disputed { 0.09 } else { 0.18 },
        "The first witnesses spread the new name.",
        &reference,
    );
    w.gods[id]["plan"] = strategy::plan(w, id);
    w.extra["oracle"]["next"] = json!(year + 72);
    id
}

pub fn signature_bid(w: &World, g: usize, bids: &mut Vec<V>) {
    let god = &w.gods[g];
    if god["power"].n() < 4.0 {
        return;
    }
    let effect = format!("{}. {}", god["signature"].s(), god["gift"].s());
    for t in &w.towns {
        let court = &w.realms[t.realm];
        let shortage = f64::from(t.shortage.yes());
        let need = match god["domain"].s() {
            "Harvest" => (t.stress as f64) + shortage + 1.0 - t.soil,
            "Dominion" => 1.0 - court["legitimacy"].n() / 100.0 + f64::from(t.origin != t.realm),
            "Wisdom" if t.tech < 5 => 1.0,
            "Tides" => f64::from(t.food < t.pop * 0.1) + shortage,
            "Hearth" => 2.0 * f64::from(t.plague != 0) + shortage,
            "Night" => {
                let need = f64::from(t.scar != 0) + t.records.fields["identity"].n() / 100.0;
                if need < 0.1 {
                    continue;
                }
                need
            }
            _ => continue,
        };
        let score = roll(w, t.id, 4500) * 2.5
            + need * 2.0
            + f64::from(t.id == god["plan"]["site"].i())
            + if god["favorite"].i() == t.realm {
                0.7
            } else {
                0.0
            };
        bids.push(json!({"target":t.id,"kind":"gift","cost":4,"effect":effect,"score":score}));
    }
}

fn feed(t: &mut Town, amount: f64) {
    t.food += (t.pop * amount).round();
}

pub fn gift(w: &mut World, g: usize, t: usize, _action: &V, speech: &str, source: &str) -> V {
    let god = &w.gods[g];
    let town = &w.towns[t];
    let realm = town.realm;
    let cause = first(&[
        &town.shortage,
        &town.disaster,
        &town.records.fields["infection"],
        &town.occupation,
    ]);
    let title = format!(
        "{} bestows {} on {}",
        god["name"].s(),
        god["signature"].s(),
        town.name.as_str()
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
    match w.gods[g]["domain"].s() {
        "Harvest" => {
            let town = &mut w.towns[t];
            town.soil = (town.soil + 0.18).min(1.0);
            feed(town, 0.25);
        }
        "Hearth" => {
            let town = &mut w.towns[t];
            town.plague = 0;
            town.records.fields["infection"] = V::Null;
            feed(town, 0.36);
        }
        "Dominion" => {
            let town = &mut w.towns[t];
            town.records.fields["identity"] =
                json!((town.records.fields["identity"].n() - 20.0).max(0.0));
            town.might = town.might.max(4);
            town.records.fields["standard"] = reference.clone();
            town.records.fields["standard"]["god"] = json!(g);
            let court = &mut w.realms[realm];
            court["legitimacy"] = json!((court["legitimacy"].n() + 9.0).min(100.0));
        }
        "Tides" => {
            feed(&mut w.towns[t], 0.16);
            for i in 0..w.towns[t].near.len().min(2) {
                let id = w.towns[t].near[i];
                feed(&mut w.towns[id], 0.16);
            }
        }
        "Wisdom" => {
            let neighbor = w.towns[t]
                .near
                .iter()
                .copied()
                .min_by_key(|&i| w.towns[i].tech);
            for i in std::iter::once(t).chain(neighbor) {
                let site = &mut w.towns[i];
                if site.tech < 5 {
                    site.study = 1;
                    site.omen = omen.clone();
                }
            }
        }
        "Night" => {
            let town = &mut w.towns[t];
            town.scar = 0;
            town.records.fields["identity"] =
                json!((town.records.fields["identity"].n() - 48.0).max(0.0));
            let origin = town.origin;
            if origin != realm {
                let ties = (w.realms[realm]["ties"][origin].n() + 3.0).min(8.0);
                w.realms[origin]["ties"][realm] = json!(ties);
                w.realms[realm]["ties"][origin] = json!(ties);
            }
        }
        _ => unreachable!(),
    }
    w.towns[t].omen = omen;
    religion::interpret(w, t, g, &reference);
    reference
}

fn die(w: &mut World, g: usize, t: usize) {
    let year = w.year;
    w.gods[g]["died"] = json!(year);
    w.gods[g]["power"] = json!(0);
    let mut pact_end = String::new();
    if let Some(i) = w.extra["pacts"]
        .arr()
        .iter()
        .position(|p| p["from"].i() == g || p["to"].i() == g)
    {
        let pact = w.extra["pacts"].list().remove(i);
        let town = &mut w.towns[pact["site"].i()];
        if pact["grain"].yes() {
            town.food += pact["grain"].n();
        }
        pact_end = format!(
            " The granary oath ended and any stores passed to {}.",
            town.name.as_str()
        );
    }
    let god = &w.gods[g];
    let name = god["name"].s();
    let mut extra = json!({"god":g,"uid":god["uid"],"faith":name});
    if succession::enabled(w) {
        extra["relic"] = god["signature"].clone();
        pact_end.push_str(&format!(
            " The relic of {} remains at {}. The power of {} lies dormant.",
            god["signature"].s(),
            w.towns[t].name,
            god["domain"].s()
        ));
    }
    let mut departed = event!(w,t,"death",format!("The last breath of {name}"),
        format!("After {} years, {name} fell silent. {} worshippers remained across the faiths. Their rites endure.{pact_end}",year-god["born"].i(),god["followers"].n()),
        if god["warning"].is_null() {god["origin"].clone()} else {god["warning"].clone()},extra);
    if succession::enabled(w) {
        succession::vacate(w, g, t, &departed);
    }
    let god = &w.gods[g];
    for k in ["name", "domain", "born", "died", "followers"] {
        departed[k] = god[k].clone();
    }
    let dead = w.extra["oracle"]["departed"].list();
    dead.push(departed);
    if dead.len() > 12 {
        dead.remove(0);
    }
    if w.gods.iter().all(|g| g["died"].yes()) {
        w.extra["oracle"]["next"] = json!(year + if succession::enabled(w) { 6 } else { 1 });
    }
}

pub fn divine_year(w: &mut World) {
    worship(w);
    if succession::enabled(w) {
        succession::observe(w);
    }
    let total: f64 = w.towns.iter().map(|t| t.pop).sum();
    let year = w.year as f64;
    for g in 0..w.gods.len() {
        let god = &w.gods[g];
        let years = year - god["born"].n().max(w.extra["oracle"]["since"].n());
        if god["died"].yes() || years <= 36.0 || w.rules["immortal"].yes() {
            continue;
        }
        let support = god["followers"].n() / total;
        let age = (years - 165.0).max(0.0) / 400.0;
        let risk = w.rules["fading"].as_f64().unwrap_or(1.0) * (0.68 + age);
        let renewal = (support * 34.0).sqrt().min(1.7);
        let vitality =
            ((god["vitality"].n() - risk + renewal).clamp(0.0, 100.0) * 100.0).round() / 100.0;
        let t = god["plan"]["site"].i();
        w.gods[g]["vitality"] = json!(vitality);
        let god = &w.gods[g];
        if vitality <= 25.0 && !god["warning"].yes() {
            w.gods[g]["warning"] = event!(w,t,"fading",format!("{} grows faint",god["name"].s()),
                format!("Only {} people sustain {} after {years} years. More worship could slow the decline.",god["followers"].n(),god["name"].s()),
                god["origin"].clone(),json!({"god":g}));
        }
        if vitality == 0.0 {
            die(w, g, t);
        }
    }
    if year >= w.extra["oracle"]["next"].n()
        && w.gods.iter().filter(|g| !g["died"].yes()).count() >= 6
    {
        w.extra["oracle"]["next"] = json!(year + 12.0);
    }
}
