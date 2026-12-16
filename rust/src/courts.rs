use crate::*;
use std::collections::HashSet;

const NAMES: &str = "Ara Beren Cassia Della Eren Fenn Garo Hale Ira Joen Keth Lina Mara Naren Orsa Pere Quinn Roen Sela Tari Ulan Vala Wyn Yara Zale Elian Senna Serin Olan Raia Jori Thyra";
const HOUSES: &str = "Mist Thorn Bell Oak Reed Linden Heron Grey Moss Amber Stone Rook Vale Hart Lark Crane Flint Salt Fern White Aspen";
const TRAITS: &[&str] = &["Steward", "Merchant", "Scholar", "Conqueror"];
const AMBITIONS: &[&str] = &[
    "Unite the marches",
    "Secure the succession",
    "Bind rival courts",
    "Defend the old rites",
];

fn pick(w: &World, id: usize, key: usize, items: &[&'static str]) -> &'static str {
    items[(roll(w, id, key) * items.len() as f64) as usize]
}

fn person(w: &mut World, realm: usize, age: f64, parent: Option<usize>) -> usize {
    let id = w.extra["lastPerson"].i() + 1;
    w.extra["lastPerson"] = json!(id);
    let r = &w.realms[realm];
    let names: Vec<_> = NAMES.split(' ').filter(|n| *n != r["ruler"].s()).collect();
    let house = if let Some(p) = parent {
        w.extra["people"][p.to_string()]["house"].s()
    } else {
        let houses: Vec<_> = HOUSES
            .split(' ')
            .filter(|n| *n != r["dynasty"].s())
            .collect();
        pick(w, id, 112, &houses)
    };
    w.extra["people"][id.to_string()] = json!({
        "id":id,"realm":realm,"name":pick(w,id,111,&names),"house":house,
        "born":(w.year as f64)-age,"died":null,"parent":parent,
        "trait":pick(w,id,113,TRAITS),"ambition":pick(w,id,114,AMBITIONS),
        "reputation":0,"friend":null,"rival":null,"grudge":null,"memory":[]
    });
    id
}

fn remember(p: &mut V, reference: &V, text: impl AsRef<str>, change: f64) {
    p["reputation"] = json!((p["reputation"].n() + change).clamp(-100., 100.));
    let memory = p["memory"].list();
    memory.push(json!({"year":reference["year"],"id":reference["id"],"text":text.as_ref()}));
    if memory.len() > 4 {
        memory.remove(0);
    }
}

fn nominate(w: &mut World, realm: usize) {
    let r = &w.realms[realm];
    let id = r["leader"].i();
    let hereditary = r["government"] == "Monarchy";
    let age = if hereditary {
        ((w.year as f64)
            - w.extra["people"][id.to_string()]["born"].n()
            - 20.
            - (roll(w, id, 118) * 5.).floor())
        .max(0.)
    } else {
        24. + (roll(w, id, 119) * 9.).floor()
    };
    w.realms[realm]["heir"] = json!(person(w, realm, age, hereditary.then_some(id)));
}

fn take_office(w: &mut World, realm: usize, id: usize) {
    let p = &w.extra["people"][id.to_string()];
    let appointment = json!({"leader":id,"ruler":p["name"],"dynasty":p["house"],"trait":p["trait"],"accession":w.year});
    merge(&mut w.realms[realm], appointment);
    nominate(w, realm);
}

pub fn init_courts(w: &mut World) {
    w.extra["people"] = json!({});
    w.extra["lastPerson"] = json!(0);
    let year = w.year as f64;
    for id in 0..w.realms.len() {
        let r = &mut w.realms[id];
        merge(
            r,
            json!({"leader":null,"heir":null,"government":"Monarchy","allies":[],"founded":0,"parent":null,"legitimacy":60,"reformed":year}),
        );
        if r["capital"].is_null() {
            continue;
        }
        let traits = json!({"name":r["ruler"],"house":r["dynasty"],"trait":r["trait"]});
        let age = year - r["accession"].n() + 23. + (roll(w, id, 120) * 15.).floor();
        let leader = person(w, id, age, None);
        merge(&mut w.extra["people"][leader.to_string()], traits);
        w.realms[id]["leader"] = json!(leader);
        nominate(w, id);
    }
    for t in &mut w.towns {
        t.records.fields["identity"] = json!(if t.realm == t.origin {
            0.
        } else {
            (year - (t.conquered as f64)).min(55.)
        });
    }
}

fn end_alliance(w: &mut World, a: usize, b: usize) {
    w.realms[a]["allies"].list().retain(|v| v.i() != b);
    w.realms[b]["allies"].list().retain(|v| v.i() != a);
}

fn resents(p: &V, id: usize) -> bool {
    p["grudge"]["realm"].as_f64() == Some(id as f64)
}

pub fn court_trade(w: &mut World, donor: usize, site: usize, sent: f64) {
    let t = &w.towns[site];
    let a = w.towns[donor].realm;
    let b = t.realm;
    if a == b || sent < t.pop * 0.05 {
        return;
    }
    let p = w.realms[a]["leader"].i();
    let q = w.realms[b]["leader"].i();
    let pk = p.to_string();
    let qk = q.to_string();
    if t.records.fields["relief"].yes() {
        let relief = t.records.fields["relief"].clone();
        let text = format!("Fed the families of {}", t.name.as_str());
        remember(&mut w.extra["people"][&pk], &relief, text, 5.);
        let text = format!("Received grain from {}", w.extra["people"][&pk]["name"].s());
        remember(&mut w.extra["people"][&qk], &relief, text, 1.);
    }
    let first = &w.realms[a];
    let second = &w.realms[b];
    if first["allies"].arr().iter().any(|v| v.i() == b)
        || first["allies"].arr().len() >= 2
        || second["allies"].arr().len() >= 2
    {
        return;
    }
    let left = &w.extra["people"][&pk];
    let right = &w.extra["people"][&qk];
    let eager = [left, right]
        .iter()
        .any(|x| x["ambition"] == "Bind rival courts" || x["trait"] == "Merchant");
    if first["ties"][b].n() < (if eager { 1. } else { 2. }) || resents(left, b) || resents(right, a)
    {
        return;
    }
    let title = format!(
        "{} and {} swear an oath",
        first["name"].s(),
        second["name"].s()
    );
    let pn = left["name"].s().to_owned();
    let qn = right["name"].s().to_owned();
    let t = &w.towns[site];
    let text = format!(
        "{pn} sent {sent} rations to {}. {qn} promised mutual defense in return.",
        t.name.as_str()
    );
    let cause = if t.records.fields["relief"].yes() {
        &t.records.fields["relief"]
    } else if t.shortage.yes() {
        &t.shortage
    } else {
        &t.disaster
    }
    .clone();
    w.realms[a]["allies"].list().push(json!(b));
    w.realms[b]["allies"].list().push(json!(a));
    w.extra["people"][&pk]["friend"] = json!(q);
    w.extra["people"][&qk]["friend"] = json!(p);
    let pact = record(
        w,
        site,
        "alliance",
        title,
        text,
        cause,
        json!({"partner":a,"person":q,"other":donor}),
    );
    remember(
        &mut w.extra["people"][&pk],
        &pact,
        format!("Swore friendship with {qn}"),
        7.,
    );
    remember(
        &mut w.extra["people"][&qk],
        &pact,
        format!("Swore friendship with {pn}"),
        7.,
    );
}

fn leave_office(w: &mut World, realm: usize, death: bool) {
    let key = w.realms[realm]["leader"].i().to_string();
    if death {
        w.extra["people"][&key]["died"] = json!(w.year);
    }
    let p = &w.extra["people"][&key];
    let row = json!({"ruler":p["name"],"dynasty":p["house"],"trait":p["trait"],"accession":w.realms[realm]["accession"],"person":p["id"]});
    let r = &mut w.realms[realm];
    let lineage = r["lineage"].list();
    lineage.push(row);
    if lineage.len() > 5 {
        lineage.remove(0);
    }
    r["leader"] = V::Null;
}

fn succeed(w: &mut World, realm: usize, death: bool) {
    let r = &w.realms[realm];
    let seat = r["capital"].i();
    let prior = r["leader"].i();
    let key = prior.to_string();
    let old = &w.extra["people"][&key];
    let heir = r["heir"].i();
    let candidate = &w.extra["people"][heir.to_string()];
    let age = (w.year as f64) - candidate["born"].n();
    let young = age < 16.;
    let threshold = if w.towns[seat].custom() == Some(Custom::Revolt) {
        48.
    } else {
        32.
    };
    let weak = r["legitimacy"].n() < threshold && old["ambition"] != "Secure the succession";
    let contested = weak && !young && age <= 65. && r["legitimacy"].n() >= 32.;
    let displaced = young || weak || age > 65.;
    let next = if displaced {
        person(w, realm, 32., None)
    } else {
        heir
    };
    let new_key = next.to_string();
    let candidate = &w.extra["people"][heir.to_string()];
    let old = &w.extra["people"][&key];
    if displaced && w.extra["people"][&new_key]["name"] == candidate["name"] {
        let names: Vec<_> = NAMES
            .split(' ')
            .filter(|n| *n != candidate["name"].s() && *n != old["name"].s())
            .collect();
        w.extra["people"][&new_key]["name"] = json!(pick(w, next, 143, &names));
    }
    let r = &w.realms[realm];
    let old = &w.extra["people"][&key];
    let leader = &w.extra["people"][&new_key];
    let seat_town = &w.towns[seat];
    let hereditary = leader["parent"].i() == prior && r["government"] == "Monarchy";
    let old_name = old["name"].s().to_owned();
    let next_name = leader["name"].s().to_owned();
    let realm_name = r["name"].s().to_owned();
    let candidate_name = w.extra["people"][heir.to_string()]["name"].s();
    let preface = if death {
        format!("{old_name} died at {}. ", (w.year as f64) - old["born"].n())
    } else {
        format!("{old_name} completed a term in office. ")
    };
    let manner = if young {
        format!("The heir {candidate_name} was only {age}. ")
    } else if contested {
        format!("The Voice of the Square required 48 legitimacy. The delegates rejected {candidate_name}. ")
    } else if weak {
        format!("The court rejected {candidate_name} after a loss of public trust. ")
    } else {
        String::new()
    };
    let appointment = match r["government"].s() {
        _ if hereditary => "The family kept the throne. ".to_owned(),
        "Theocracy" => format!(
            "{} gave the blessing of {}. ",
            seat_town.records.fields["priest"]["name"].s(),
            seat_town.records.fields["priest"]["faith"].s()
        ),
        "Assembly" => "The delegates voted for a new house. ".to_owned(),
        _ => "The nobles chose a new house. ".to_owned(),
    };
    let title = if hereditary {
        format!("{next_name} inherits {realm_name}")
    } else {
        format!("House {} leads {realm_name}", leader["house"].s())
    };
    let grudge = &old["grudge"];
    let inherited = hereditary && grudge.yes() && (w.year as f64) - grudge["year"].n() <= 32.;
    let cause = if inherited || (weak && grudge.yes()) {
        grudge.clone()
    } else if weak {
        seat_town.shortage.clone()
    } else {
        V::Null
    };
    let reputation = if hereditary {
        js_round(old["reputation"].n() / 4.)
    } else {
        0.
    };
    let debt = if inherited {
        let rival = &w.realms[grudge["realm"].i()];
        let text = format!(
            "{next_name} vowed to settle the family debt with {}.",
            rival["name"].s()
        );
        let leader = rival["leader"].clone();
        w.extra["people"][&new_key]["grudge"] = cause.clone();
        w.extra["people"][&new_key]["rival"] = leader;
        text
    } else {
        String::new()
    };
    let reference = record(
        w,
        seat,
        if hereditary { "crown" } else { "dynasty" },
        title,
        format!("{preface}{manner}{appointment}{debt}").trim(),
        cause,
        json!({"person":next}),
    );
    remember(
        &mut w.extra["people"][&key],
        &reference,
        if death {
            "Died in office"
        } else {
            "Retired from office"
        },
        0.,
    );
    let text = if hereditary {
        format!("Succeeded {old_name}")
    } else {
        format!("Chosen to lead {realm_name}")
    };
    remember(
        &mut w.extra["people"][&new_key],
        &reference,
        text,
        reputation,
    );
    leave_office(w, realm, death);
    let r = &mut w.realms[realm];
    r["legitimacy"] = json!(
        (0.6 * r["legitimacy"].n() + 20. + if hereditary { 5. } else { 0. })
            .round()
            .clamp(0., 100.)
    );
    r["decree"] = reference.clone();
    take_office(w, realm, next);
    for ally in w.realms[realm]["allies"].clone().arr() {
        let i = ally.i();
        if w.realms[realm]["ties"][i].n() > 0. && !resents(&w.extra["people"][&new_key], i) {
            continue;
        }
        end_alliance(w, realm, i);
        let name = w.realms[i]["name"].s().to_owned();
        let lapse = record(
            w,
            seat,
            "alliance",
            format!("{realm_name} releases {name} from its oath"),
            format!("{next_name} declined to renew the defense pact of {old_name}."),
            reference.clone(),
            json!({"person":next,"partner":i}),
        );
        remember(
            &mut w.extra["people"][&new_key],
            &lapse,
            format!("Ended the pact with {name}"),
            -2.,
        );
    }
}
fn amend(w: &mut World, realm: usize, scarcity: Option<usize>) {
    let r = &w.realms[realm];
    if (w.year as f64) - r["reformed"].n() < 16. {
        return;
    }
    let site = r["capital"].i();
    let seat = &w.towns[site];
    let key = r["leader"].i().to_string();
    let p = &w.extra["people"][&key];
    let devout = seat.records.fields["priest"]["authority"].n() >= 70.
        && seat.records.fields["priest"]["faith"] == seat.faith;
    let legitimacy = r["legitimacy"].n();
    let sacral = devout && (p["ambition"] == "Defend the old rites" || legitimacy < 44.);
    let unsteady = legitimacy < 43. || (scarcity.is_some() && p["reputation"].n() < 0.);
    let royal =
        p["ambition"] == "Secure the succession" && p["reputation"].n() >= 10. && legitimacy > 61.;
    let (to, heading, reason) = if sacral {
        (
            "Theocracy",
            "entrusts succession to its priests",
            format!(
                "{} won the right to ratify successors in the name of {}.",
                seat.records.fields["priest"]["name"].s(),
                seat.faith.s()
            ),
        )
    } else if unsteady {
        ("Assembly","seats a council of delegates",format!("As trust in {} waned, town delegates claimed the right to elect a leader every twelve years.",p["name"].s()))
    } else if royal {
        ("Monarchy","restores the crown",format!("{} persuaded the court to make the office hereditary. House {} will nominate the next ruler.",p["name"].s(),p["house"].s()))
    } else {
        return;
    };
    if r["government"] == to {
        return;
    }
    let cause = if sacral {
        seat.records.fields["claim"].clone()
    } else if let Some(i) = scarcity {
        w.towns[i].shortage.clone()
    } else if p["grudge"].yes() {
        p["grudge"].clone()
    } else {
        p["memory"].arr().last().cloned().unwrap_or_default()
    };
    let title = format!("{} {heading}", r["name"].s());
    let extra = json!({"person":p["id"]});
    let reference = record(w, site, "reform", title, reason, cause, extra);
    remember(
        &mut w.extra["people"][&key],
        &reference,
        "Established a new form of government",
        if to == "Assembly" { -4. } else { 4. },
    );
    w.realms[realm]["government"] = json!(to);
    w.realms[realm]["legitimacy"] = json!((legitimacy + 8.).clamp(0., 100.));
    w.realms[realm]["reformed"] = json!(w.year);
    nominate(w, realm);
}

fn govern(w: &mut World, realm: usize) {
    let r = &w.realms[realm];
    let seat = r["capital"].i();
    let key = r["leader"].i().to_string();
    let mut scarcity = None;
    let mut occupied = 0.;
    let mut division = 0.;
    for t in &w.towns {
        if t.realm != realm {
            continue;
        }
        if scarcity.is_none() && t.shortage.yes() {
            scarcity = Some(t.id);
        }
        if t.origin != realm {
            occupied += 1.;
        }
        if t.faith != w.towns[seat].faith {
            division += 1.;
        }
    }
    let penalty = if r["government"] == "Theocracy" {
        8.
    } else {
        3.
    };
    let target = js_round(
        73. - occupied * 4. - division * penalty + w.extra["people"][&key]["reputation"].n() / 3.,
    );
    let legitimacy = r["legitimacy"].n();
    let change = if target == legitimacy {
        0.
    } else {
        (target - legitimacy).signum()
    };
    w.realms[realm]["legitimacy"] = json!(js_round(
        legitimacy + change - if scarcity.is_some() { 6. } else { 0. }
    )
    .clamp(0., 100.));
    if let Some(i) = scarcity {
        let town = &w.towns[i];
        if town.shortage["year"].n() == (w.year as f64) {
            let shortage = town.shortage.clone();
            let text = format!("Could not feed {}", town.name.as_str());
            remember(&mut w.extra["people"][&key], &shortage, text, -8.);
        }
    }
    amend(w, realm, scarcity);
    let r = &w.realms[realm];
    let p = &w.extra["people"][&key];
    let age = (w.year as f64) - p["born"].n();
    let plague = if w.towns[seat].plague != 0 { 0.12 } else { 0. };
    let death = age >= 84. || roll(w, realm, 35) < ((age - 44.) * 0.005).max(0.) + plague;
    let tenure = (w.year as f64) - r["accession"].n().max(r["reformed"].n());
    let election = r["government"] == "Assembly" && tenure > 0. && tenure % 12. == 0.;
    let support = r["legitimacy"].n() + p["reputation"].n() / 3.;
    if death || (election && support < 38. + roll(w, realm, 145) * 40.) {
        succeed(w, realm, death);
    }
}

fn lose(w: &mut World, site: usize, old: usize, next: usize, reference: &V) {
    let key = w.realms[old]["leader"].i().to_string();
    let text = format!(
        "Lost {} to {}",
        w.towns[site].name.as_str(),
        w.realms[next]["name"].s()
    );
    let rival = w.realms[next]["leader"].clone();
    let p = &mut w.extra["people"][&key];
    remember(p, reference, text, -13.);
    p["grudge"] = json!({"id":reference["id"],"year":reference["year"],"realm":next});
    p["rival"] = rival;
    w.realms[old]["legitimacy"] = json!((w.realms[old]["legitimacy"].n() - 11.).clamp(0., 100.));
    if !w.towns[site].capital {
        return;
    }
    w.towns[site].capital = false;
    let seat = w
        .towns
        .iter()
        .filter(|t| t.realm == old)
        .min_by_key(|t| std::cmp::Reverse(t.pop as usize))
        .map(|t| t.id);
    w.realms[old]["capital"] = json!(seat);
    if let Some(id) = seat {
        w.towns[id].capital = true;
        return;
    }
    for id in w.realms[old]["allies"].clone().arr() {
        end_alliance(w, old, id.i());
    }
    leave_office(w, old, false);
    w.realms[old]["heir"] = V::Null;
}

fn transfer(w: &mut World, site: usize, next: usize, reference: V) {
    let year = w.year;
    let t = &mut w.towns[site];
    let old = t.realm;
    t.realm = next;
    t.conquered = year;
    t.occupation = reference.clone();
    t.scar = 8;
    t.food = (t.food * 0.35).round();
    t.records.fields["identity"] = json!(0);
    if w.realms[next]["capital"].is_null() {
        w.realms[next]["capital"] = json!(site);
        w.realms[next]["legitimacy"] = json!(58);
        let ruler = person(w, next, 29., None);
        take_office(w, next, ruler);
        w.realms[next]["decree"] = reference.clone();
    }
    lose(w, site, old, next, &reference);
    if w.realms[next]["capital"].i() == site {
        w.towns[site].capital = true;
    }
    let leader = w.realms[next]["leader"].i().to_string();
    let text = format!("Gained {}", w.towns[site].name.as_str());
    let victor = &mut w.extra["people"][&leader];
    remember(victor, &reference, text, 9.);
    if resents(victor, old) {
        victor["grudge"] = V::Null;
        victor["rival"] = V::Null;
    }
    w.realms[next]["legitimacy"] = json!((w.realms[next]["legitimacy"].n() + 5.).clamp(0., 100.));
}

fn establish(w: &mut World, site: usize, realm: usize) -> usize {
    let id = w.realms.len();
    let suffix = pick(w, id, 128, &["eth", "on", "ar", "en", "is", "ia"]);
    let name = format!("{}{suffix}", w.towns[site].name.as_str());
    let rgb = |channel| (54. + roll(w, id, channel) * 118.) as u8;
    let color = format!("#{:x}{:x}{:x}", rgb(131), rgb(132), rgb(133));
    for r in &mut w.realms {
        r["ties"].list().push(json!(0));
    }
    let mut ties = vec![0; id];
    ties.push(1);
    let government = if w.towns[site].records.fields["priest"]["authority"].n() > 75. {
        "Theocracy"
    } else {
        "Assembly"
    };
    let next = json!({"id":id,"name":name,"color":color,"ties":ties,"parent":realm,"founded":w.year,"government":government,"legitimacy":58,"lineage":[],"reformed":w.year,"allies":[],"capital":null});
    w.realms.push(next);
    w.towns[site].origin = id;
    w.towns[site].records.fields["founding"] = json!(id);
    id
}

fn resist(w: &mut World, site: usize, realm: usize) -> bool {
    let r = &w.realms[realm];
    let seat = r["capital"].i();
    let t = &w.towns[site];
    let origin = t.origin;
    let foreign = realm != origin;
    let mismatch = t.faith != w.towns[seat].faith;
    let discontent = (if foreign { 0.7 } else { 0. })
        + (if mismatch { 0.9 } else { 0. })
        + (if r["legitimacy"].n() < 45. { 1. } else { 0. })
        + (if t.shortage.yes() { 6. } else { 0. });
    let autonomy = if r["government"] == "Assembly" {
        0.45
    } else {
        0.
    };
    let identity =
        (js_round((t.records.fields["identity"].n() + discontent - autonomy - 0.55) * 10.) / 10.)
            .clamp(0., 100.);
    w.towns[site].records.fields["identity"] = json!(identity);
    let t = &w.towns[site];
    if t.scar != 0 {
        return false;
    }
    let separatist = site >= 7
        && !t.capital
        && t.records.fields["founding"].is_null()
        && identity >= 58.
        && mismatch;
    if !foreign && !separatist {
        return false;
    }
    let threat = if t.shortage.yes() {
        0.11
    } else if mismatch {
        0.016
    } else {
        0.008
    };
    if roll(w, site, 22) >= threat * (1. + identity / 125.) * w.rules["resistance"].n() {
        return false;
    }
    let capital = &w.realms[origin]["capital"];
    let founding = separatist
        && (!foreign
            || w.realms[realm]["legitimacy"].n() < 50.
            || capital.is_null()
            || w.towns[capital.i()].faith != t.faith
            || roll(w, site, 129) < 0.45);
    let next = if founding {
        establish(w, site, realm)
    } else {
        origin
    };
    let r = &w.realms[realm];
    let new = &w.realms[next];
    let t = &w.towns[site];
    let title = if founding {
        format!("{} founds {}", t.name.as_str(), new["name"].s())
    } else if new["capital"].is_null() {
        format!("The return of {}", new["name"].s())
    } else {
        format!("{} breaks with {}", t.name.as_str(), r["name"].s())
    };
    let lead = if t.shortage.yes() {
        "The granaries failed. ".to_owned()
    } else if mismatch {
        format!(
            "The people followed {}, while the court favored {}. ",
            t.faith.s(),
            w.towns[seat].faith.s()
        )
    } else {
        String::new()
    };
    let ending = if !founding {
        format!(
            "After {} years of foreign rule, the elders raised the colors of {}.",
            (w.year as f64) - (t.conquered as f64),
            new["name"].s()
        )
    } else if new["government"] == "Theocracy" {
        format!(
            "{} placed the new state under the care of its priests.",
            t.records.fields["priest"]["name"].s()
        )
    } else {
        "The town elected delegates to govern its own affairs.".to_owned()
    };
    let cause = if t.shortage.yes() {
        &t.shortage
    } else if mismatch && t.records.fields["claim"].yes() {
        &t.records.fields["claim"]
    } else {
        &t.occupation
    }
    .clone();
    let extra = json!({"to":next,"person":r["leader"]});
    let reference = record(
        w,
        site,
        if founding { "founding" } else { "revolt" },
        title,
        lead + &ending,
        cause,
        extra,
    );
    transfer(w, site, next, reference);
    true
}

fn campaign(w: &mut World, site: usize, realm: usize) {
    let t = &w.towns[site];
    let r = &w.realms[realm];
    let key = r["leader"].i().to_string();
    let p = &w.extra["people"][&key];
    let chance = (if r["trait"] == "Conqueror" {
        0.035
    } else {
        0.011
    }) + (if t.might != 0 { 0.145 } else { 0. })
        + (if t.shortage.yes() { 0.04 } else { 0. })
        + (if p["ambition"] == "Unite the marches" {
            0.013
        } else {
            0.
        })
        + (if p["grudge"]["realm"].is_null() {
            0.
        } else {
            0.012
        });
    if roll(w, site, 23) >= chance {
        return;
    }
    let mut target = None;
    let mut rank = 0.;
    for neighbor in t.near.as_slice() {
        let i = *neighbor;
        let n = &w.towns[i];
        let rival = n.realm;
        let enemy = &w.realms[rival];
        if rival == realm
            || n.scar != 0
            || r["allies"].arr().iter().any(|id| id.i() == rival)
            || r["ties"][rival].n() > 0.
            || p["friend"].i() == enemy["leader"].i()
        {
            continue;
        }
        let defense = n.pop
            * (if n.capital { 1.35 } else { 1. })
            * (if n.might != 0 { 1.6 } else { 1. })
            * (1. + enemy["allies"].arr().len() as f64 * 0.15)
            * (if n.custom() == Some(Custom::Invasion) {
                1.15
            } else {
                1.
            });
        let odds = t.pop * (if t.might != 0 { 1.8 } else { 1. }) * (0.55 + roll(w, site, 60 + i))
            / defense;
        let priority = odds * if resents(p, rival) { 1.5 } else { 1. };
        if priority > rank {
            target = Some((i, rival, odds));
            rank = priority;
        }
    }
    let Some((i, rival, strength)) = target else {
        return;
    };
    let tie = json!((r["ties"][rival].n() - 4.).max(-8.));
    w.realms[realm]["ties"][rival] = tie.clone();
    w.realms[rival]["ties"][realm] = tie;
    let t = &mut w.towns[site];
    t.food = (t.food * 0.65).floor();
    t.pop = (t.pop * if strength > 1. { 0.98 } else { 0.95 })
        .round()
        .max(1.);
    if strength <= 1. {
        let p = &mut w.extra["people"][&key];
        p["reputation"] = json!((p["reputation"].n() - 2.).max(-100.));
        return;
    }
    if t.might != 0 && t.records.fields["standard"].yes() {
        let patron = t.records.fields["standard"]["god"].i();
        world::oppose_patron(&mut w.gods, patron, rival);
    }
    let t = &w.towns[site];
    let n = &w.towns[i];
    let r = &w.realms[realm];
    let p = &w.extra["people"][&key];
    let score = resents(p, rival);
    let motive = if t.might != 0 {
        t.records.fields["standard"].clone()
    } else if score {
        p["grudge"].clone()
    } else {
        [
            &n.shortage,
            &t.shortage,
            &n.records.fields["infection"],
            &n.disaster,
            if r["trait"] == "Conqueror" {
                &r["decree"]
            } else {
                &V::Null
            },
        ]
        .into_iter()
        .find(|v| !v.is_null())
        .cloned()
        .unwrap_or_default()
    };
    let title = format!("{} falls to {}", n.name.as_str(), r["name"].s());
    let ending = if score {
        format!(
            "The house had kept the loss of year {} in memory.",
            p["grudge"]["year"].n()
        )
    } else {
        format!("The campaign began in {}.", t.name.as_str())
    };
    let text = format!(
        "{} of House {} took {} from {}. {ending}",
        p["name"].s(),
        p["house"].s(),
        n.name.as_str(),
        w.realms[rival]["name"].s()
    );
    let extra = json!({"other":site,"to":realm,"person":p["id"]});
    let reference = record(w, i, "war", title, text, motive, extra);
    transfer(w, i, realm, reference);
}

fn age_people(w: &mut World) {
    let serving: HashSet<_> = w
        .realms
        .iter()
        .flat_map(|r| [r["leader"].i(), r["heir"].i()])
        .filter(|id| *id != 0)
        .collect();
    let mut kin = HashSet::new();
    for &id in &serving {
        let mut parent = w.extra["people"][id.to_string()]["parent"].i();
        for _ in 0..3 {
            if parent == 0 {
                break;
            }
            kin.insert(parent);
            parent = w.extra["people"][parent.to_string()]["parent"].i();
        }
    }
    let year = w.year as f64;
    let mut people = w.extra["people"].take();
    people.as_object_mut().unwrap().retain(|_, p| {
        let id = p["id"].i();
        if serving.contains(&id) {
            return true;
        }
        if p["died"].is_null() && year - p["born"].n() >= 68. + (roll(w, id, 150) * 14.).floor() {
            p["died"] = json!(w.year);
        }
        p["died"].is_null() || year - p["died"].n() <= 24. || kin.contains(&id)
    });
    w.extra["people"] = people;
}

pub fn politics(w: &mut World) {
    for r in 0..w.realms.len() {
        for i in 0..r {
            let relation = w.realms[r]["ties"][i].n();
            if relation != 0. && roll(w, r, 51 + i) < 0.11 {
                let tie = json!(relation - relation.signum());
                w.realms[r]["ties"][i] = tie.clone();
                w.realms[i]["ties"][r] = tie;
            }
        }
        if !w.realms[r]["capital"].is_null() {
            govern(w, r);
        }
    }
    for site in 0..w.towns.len() {
        let realm = w.towns[site].realm;
        if !resist(w, site, realm) && w.towns[site].scar == 0 {
            campaign(w, site, realm);
        }
    }
    for t in &mut w.towns {
        if t.might != 0 {
            t.might -= 1;
        }
    }
    age_people(w);
}
