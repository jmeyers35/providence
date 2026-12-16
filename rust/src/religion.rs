use crate::*;
use std::collections::HashSet;

const CANON: &[(&str, &str, &str, &str)] = &[
    (
        "The Pale Stag",
        "Fallow",
        "The White Wood",
        "They saw antlers in the hedgerow where the plough had stopped.",
    ),
    (
        "Mother of Wells",
        "Hospitality",
        "Songs of the Deep Jar",
        "The first cup belongs to the traveler.",
    ),
    (
        "The Salt Choir",
        "Penance",
        "Hymns for Low Tide",
        "Each voice must answer another, as the tide answers the shore.",
    ),
    (
        "The Ember Sun",
        "Covenant",
        "The Oath of Dawn",
        "The ruler must kneel before the fire as the poorest do.",
    ),
    (
        "The Seven Lamps",
        "Witness",
        "The Seventh Wick",
        "Six saw the light. One went to find who lit it.",
    ),
    (
        "The Willow Veil",
        "Sanctuary",
        "The Book of Boughs",
        "A willow grows wherever its broken branch finds water.",
    ),
    (
        "The Copper Moon",
        "Covenant",
        "The Copper Tablets",
        "Let the moon see both hands when an oath is sworn.",
    ),
    (
        "Eira",
        "Hospitality",
        "The Sowing Prayer",
        "Leave a sheaf by the door in case a neighbor comes.",
    ),
    (
        "Vael",
        "Covenant",
        "Verses of the Standard",
        "No banner will outlive the promise beneath it.",
    ),
    (
        "Ione",
        "Witness",
        "The Primer of Stones",
        "Write what you saw before you ask what it meant.",
    ),
];
const CUSTOMS: &[(&str, &str, &str)] = &[
    (
        "Hospitality",
        "Break bread with strangers before you ask their names.",
        "Grain relief wins more converts.",
    ),
    (
        "Fallow",
        "Leave the last furrow for the sleeping earth.",
        "Farmers restore soil faster.",
    ),
    (
        "Witness",
        "Keep the oldest testimony and question the last.",
        "Priests more often recognize the god behind a sign.",
    ),
    (
        "Covenant",
        "Call no oath sacred until the court has heard it too.",
        "Shared worship at court lends the ruler legitimacy.",
    ),
    (
        "Sanctuary",
        "Hang a new bell for every household that has fled.",
        "Refugees find a more receptive audience for their faith.",
    ),
    (
        "Penance",
        "A temple without dissent has grown deaf.",
        "An unpopular keeper yields office sooner.",
    ),
];
const NAMES: &[&str] = &[
    "Hesa", "Idis", "Suri", "Agan", "Anet", "Tova", "Evin", "Timo", "Elin", "Ansel", "Tavi",
    "Omri", "Ilya", "Sion", "Abel", "Brin", "Mali", "Leto",
];
const SURNAMES: &[&str] = &[
    "Vine", "Fallow", "Cobb", "Salt", "Vale", "Sedge", "Harth", "Snow", "Crow", "Flint", "Bracken",
    "Fern", "Barley", "Marr", "Gorse", "Rush", "Birch", "Holt",
];
pub fn tradition(name: &str, doctrine: &str, book: &str, verse: &str, patron: V) -> V {
    let (_, tenet, effect) = CUSTOMS.iter().find(|(d, _, _)| *d == doctrine).unwrap();
    json!({"name":name,"doctrine":doctrine,"tenet":tenet,"effect":effect,"book":book,"verse":verse,"patron":patron,"parent":null,"founder":null,"founded":null,"seat":null,"origin":null})
}

fn cleric(w: &World, site: usize, channel: usize) -> String {
    let first = NAMES[(roll(w, site, channel) * NAMES.len() as f64) as usize];
    let last = SURNAMES[(roll(w, site, channel + 1) * SURNAMES.len() as f64) as usize];
    let t = &w.towns[site];
    let name = format!("{first} {last}");
    if t.records.fields["priest"]["name"] == name || t.records.fields["prophecy"]["name"] == name {
        format!("{name} of {}", t.name.as_str())
    } else {
        name
    }
}

fn appoint(w: &mut World, site: usize) {
    let name = cleric(w, site, 701);
    w.towns[site].records.fields["priest"] = json!({"name":name,"faith":w.towns[site].faith,"since":w.year,"authority":50,"office":"Keeper"});
}

pub fn init_faith(w: &mut World) {
    w.extra["faiths"] = json!({});
    for &(name, doctrine, book, verse) in CANON {
        let patron = w
            .gods
            .iter()
            .find(|g| g["name"] == name)
            .map(|g| g["id"].clone())
            .unwrap_or_default();
        w.extra["faiths"][name] = tradition(name, doctrine, book, verse, patron);
    }
    for site in 0..w.towns.len() {
        let t = &mut w.towns[site];
        t.records.fields["beliefs"] = json!({(t.faith.s()):1});
        appoint(w, site);
        let t = &mut w.towns[site];
        let omen = &t.omen;
        t.records.fields["claim"] = if omen.yes() && t.shrine.yes() {
            json!({"id":omen["id"],"year":omen["year"],"god":omen["god"],"credit":t.shrine,"rival":null,"priest":"Earlier keepers","challenger":null,"disputed":false})
        } else {
            V::Null
        };
        t.records.fields["prophecy"] = V::Null;
        t.records.fields["orders"] = json!({});
        t.records.fields["arrivals"] = json!([]);
    }
}

pub fn blend(w: &mut World, site: usize, mix: &V, share: f64, reason: &str, cause: &V) {
    if share <= 0. {
        return;
    }
    let t = &mut w.towns[site];
    let mut ranked: Vec<_> = t.records.fields["beliefs"]
        .as_object()
        .unwrap()
        .iter()
        .map(|(name, v)| (name, v.n() * (1. - share)))
        .collect();
    for (name, v) in mix.as_object().unwrap() {
        if let Some((_, weight)) = ranked.iter_mut().find(|(f, _)| *f == name) {
            *weight += v.n() * share;
        } else {
            ranked.push((name, v.n() * share));
        }
    }
    ranked.sort_by(|a, b| b.1.total_cmp(&a.1));
    let winner = ranked[0].0.clone();
    let mut left = 100000.;
    let mut beliefs = json!({(&winner):0});
    for (name, part) in ranked.into_iter().skip(1).take(5) {
        let count = (part * 100000.).floor();
        if count < 250. {
            break;
        }
        beliefs[name] = json!(count / 100000.);
        left -= count;
    }
    let plurality = left / 100000.;
    beliefs[&winner] = json!(plurality);
    t.records.fields["beliefs"] = beliefs;
    if t.faith == winner {
        return;
    }
    let old = t.faith.take();
    t.faith = json!(winner);
    t.records.fields["priest"]["authority"] =
        json!((t.records.fields["priest"]["authority"].n() - 12.).max(0.));
    let title = format!("{} turns to {winner}", t.name.as_str());
    let text = format!(
        "{reason} {winner} overtook {} with {}% of households.",
        old.s(),
        (plurality * 100.).round()
    );
    record(
        w,
        site,
        "faith",
        title,
        text,
        cause.clone(),
        json!({"faith":winner,"previous":old}),
    );
}

pub fn spread(w: &mut World, donor: usize, site: usize, sent: f64) {
    let t = &w.towns[site];
    if sent < 0.035 * t.pop {
        return;
    }
    let source = &w.towns[donor];
    let customary = w.extra["faiths"][source.faith.s()]["doctrine"] == "Hospitality";
    let influence = (sent / t.pop * if customary { 0.46 } else { 0.29 }).min(0.16);
    let reason = format!(
        "The grain bearers of {} shared their prayers with hungry families.",
        source.name.as_str()
    );
    let cause = if t.records.fields["relief"].yes() {
        &t.records.fields["relief"]
    } else if t.disaster.yes() {
        &t.disaster
    } else {
        &t.shortage
    }
    .clone();
    let mix = source.records.fields["beliefs"].clone();
    blend(w, site, &mix, influence, &reason, &cause);
}

pub fn migrate_faith(w: &mut World, site: usize, refuge: usize, leaving: f64) {
    let t = &w.towns[site];
    let cause = if t.shortage.yes() {
        &t.shortage
    } else if t.records.fields["infection"].yes() {
        &t.records.fields["infection"]
    } else {
        &t.disaster
    };
    let arrival =
        json!({"from":site,"mix":t.records.fields["beliefs"],"count":leaving,"cause":cause});
    w.towns[refuge].records.fields["arrivals"]
        .list()
        .push(arrival);
}

fn receive(w: &mut World, site: usize) {
    let t = &w.towns[site];
    let groups = t.records.fields["arrivals"].arr();
    if groups.is_empty() {
        return;
    }
    let mut largest = &groups[0];
    let mut mix = json!({});
    let mut total = 0.;
    for group in groups {
        let n = group["count"].n();
        if n >= largest["count"].n() {
            largest = group;
        }
        total += n;
        for (name, fraction) in group["mix"].as_object().unwrap() {
            mix[name] = json!(mix[name].n() + fraction.n() * n);
        }
    }
    for part in mix.as_object_mut().unwrap().values_mut() {
        *part = json!(part.n() / total);
    }
    let support = if w.extra["faiths"][t.faith.s()]["doctrine"] == "Sanctuary" {
        1.35
    } else {
        1.
    };
    let share = (total * support / t.pop).min(1.);
    let reason = format!(
        "Families fleeing {} brought their household rites.",
        w.towns[largest["from"].i()].name.as_str()
    );
    let cause = largest["cause"].clone();
    blend(w, site, &mix, share, &reason, &cause);
    w.towns[site].records.fields["arrivals"].list().clear();
}

fn predict(w: &mut World, site: usize, rival: &str, reference: &V) {
    let t = &w.towns[site];
    let claim = &t.records.fields["claim"];
    if t.records.fields["prophecy"].yes() || claim["credit"] == rival {
        return;
    }
    let name = cleric(w, site, 704);
    let due = w.year + 3;
    let full = t.food * 6. < t.pop;
    let court = &w.realms[t.realm];
    let watch = if t.omen["kind"] == "banner" {
        json!({"realm":t.realm,"leader":court["leader"]})
    } else {
        V::Null
    };
    let prediction = if watch.yes() {
        format!(
            "In year {due}, {} will still rule {}.",
            court["ruler"].s(),
            t.name.as_str()
        )
    } else {
        format!(
            "In year {due}, {} will have {} two months of grain.",
            t.name.as_str(),
            if full { "at least" } else { "less than" }
        )
    };
    let title = format!("{name} challenges the shrine of {}", t.name.as_str());
    let text = format!(
        "“{prediction}” {name} attributes the sign to {rival}. The shrine names {}.",
        claim["credit"].s()
    );
    let event = record(
        w,
        site,
        "prophecy",
        title,
        text,
        reference.clone(),
        json!({"faith":rival}),
    );
    let t = &mut w.towns[site];
    let mut prophecy = event.clone();
    merge(
        &mut prophecy,
        json!({"name":name,"due":due,"prediction":prediction,"faith":rival,"watch":watch,"full":full,"parent":t.records.fields["claim"]["credit"],"priest":t.records.fields["claim"]["priest"]}),
    );
    t.records.fields["prophecy"] = prophecy;
    t.records.fields["claim"]["rival"] = json!(rival);
    t.records.fields["claim"]["challenger"] = json!(name);
    blend(
        w,
        site,
        &json!({(rival):1}),
        0.15,
        &format!("{name} gathered dissenters at the granary."),
        &event,
    );
}

pub fn interpret(w: &mut World, site: usize, god: usize, omen: &V) {
    let t = &w.towns[site];
    let p = &t.records.fields["priest"];
    let temple = p["faith"].s();
    let court = &w.realms[t.realm];
    let official =
        court["government"] == "Theocracy" && w.towns[court["capital"].i()].faith == temple;
    let divine = w.gods[god]["name"].s();
    let witness = w.extra["faiths"][temple]["doctrine"] == "Witness";
    let recognition =
        0.53 + (if witness { 0.2 } else { 0. }) + t.records.fields["beliefs"][divine].n() * 0.28
            - p["authority"].n() / 400.
            - if official { 0.14 } else { 0. };
    let credit = if roll(w, site, 705) < recognition {
        divine
    } else {
        temple
    }
    .to_owned();
    let rival = if credit != divine {
        Some(divine.to_owned())
    } else if temple != credit {
        Some(temple.to_owned())
    } else {
        t.records.fields["beliefs"]
            .as_object()
            .unwrap()
            .keys()
            .find(|f| **f != credit)
            .cloned()
    };
    let priest = p["name"].s().to_owned();
    let discredited = credit != temple;
    let cursed = t.omen["kind"] == "curse";
    let t = &mut w.towns[site];
    t.shrine = json!(credit);
    t.records.fields["claim"] = omen.clone();
    merge(
        &mut t.records.fields["claim"],
        json!({"god":god,"credit":credit,"priest":priest,"rival":null,"challenger":null,"disputed":false}),
    );
    if discredited {
        t.records.fields["priest"]["authority"] =
            json!((t.records.fields["priest"]["authority"].n() - 15.).max(0.));
    }
    if let Some(act) = w
        .events
        .as_mut_slice()
        .last_mut()
        .filter(|a| a["id"].i() == omen["id"].i())
    {
        act["text"] = json!(format!("{} {priest} credits {credit}.", act["text"].s()));
        act["credit"] = json!(credit);
    }
    let faith = if cursed {
        rival.as_ref().unwrap_or(&credit)
    } else {
        &credit
    };
    let reason = if cursed {
        "The dry fields shook the confidence of the faithful.".to_owned()
    } else {
        format!("{priest} named the source of the sign.")
    };
    blend(
        w,
        site,
        &json!({(faith):1}),
        if cursed { 0.22 } else { 0.32 },
        &reason,
        omen,
    );
    if w.extra["pantheon"].is_number() && credit != w.gods[god]["name"].s() {
        knowledge::investigate(w, site, omen, "mistake", god, None);
    }
    if let Some(rival) = rival {
        if roll(w, site, 706) < 0.43 + w.towns[site].records.fields["beliefs"][&rival].n() * 0.5 {
            predict(w, site, &rival, omen);
        }
    }
}

pub fn claim_faith(w: &mut World, site: usize, god: usize, reference: &V) {
    let name = w.gods[god]["name"].s().to_owned();
    let t = &mut w.towns[site];
    let c = &mut t.records.fields["claim"];
    let prior = c["credit"].take();
    c["disputed"] = json!(true);
    c["original"] = prior.clone();
    c["credit"] = json!(name);
    c["rival"] = prior.clone();
    c["challenger"] = json!(name);
    t.shrine = json!(name);
    t.records.fields["priest"]["authority"] =
        json!((t.records.fields["priest"]["authority"].n() - 18.).max(0.));
    blend(
        w,
        site,
        &json!({(&name):1}),
        0.37,
        &format!("{name} contested the priests’ account."),
        reference,
    );
    predict(w, site, prior.s(), reference);
}

const STYLES: &[&str] = &[
    "Witnesses",
    "Sisters",
    "Bellkeepers",
    "Readers",
    "Pilgrims",
    "Scribes",
];

fn judge_prophecy(w: &mut World, site: usize) {
    let q = w.towns[site].records.fields["prophecy"].take();
    let t = &w.towns[site];
    let months = 12. * t.food / t.pop;
    let realm = t.realm;
    let court = &w.realms[realm];
    let watch = &q["watch"];
    let correct = if watch.yes() {
        watch["realm"].i() == realm && watch["leader"].i() == court["leader"].i()
    } else {
        (months >= 2.) == q["full"].yes()
    };
    let town = t.name.as_str();
    let verdict = if watch.yes() {
        format!("{} ruled {town}.", court["ruler"].s())
    } else if months < 0.1 {
        format!("{town} had no grain to spare.")
    } else {
        format!(
            "{town} had {} months of grain.",
            (months * 10.).floor() / 10.
        )
    };
    let parent = q["parent"].s();
    let faith = q["faith"].s();
    let prophet = q["name"].s();
    if !correct {
        let title = format!("{prophet} recants in {town}");
        let text = format!("{verdict} The failed prediction brought families back to {parent}.");
        w.towns[site].records.fields["priest"]["authority"] =
            json!((t.records.fields["priest"]["authority"].n() + 14.).min(100.));
        let reference = record(
            w,
            site,
            "prophecy",
            title,
            text,
            q.clone(),
            json!({"faith":parent}),
        );
        blend(
            w,
            site,
            &json!({(parent):1}),
            0.13,
            "The old priesthood regained its audience.",
            &reference,
        );
        return;
    }
    let split = t.records.fields["beliefs"][parent].n() >= 0.2
        && t.records.fields["beliefs"][faith].n() >= 0.11;
    if !split {
        let title = format!("{town} receives a prophet");
        let text = format!("{verdict} The people named {prophet} a prophet of {faith}.");
        let reference = record(
            w,
            site,
            "prophecy",
            title,
            text,
            q.clone(),
            json!({"faith":faith}),
        );
        blend(
            w,
            site,
            &json!({(faith):1}),
            0.34,
            "The prediction came true.",
            &reference,
        );
        w.towns[site].records.fields["priest"] =
            json!({"name":prophet,"faith":faith,"office":"Prophet","authority":72,"since":w.year});
        return;
    }
    let need = if watch.yes() {
        "Covenant"
    } else if t.shortage.yes() {
        "Hospitality"
    } else if t.soil < 0.9 {
        "Fallow"
    } else if t.records.fields["priest"]["authority"].n() < 40. {
        "Penance"
    } else if t.occupation.yes() {
        "Sanctuary"
    } else {
        "Witness"
    };
    let doctrine = if w.extra["faiths"][parent]["doctrine"] != need {
        need
    } else {
        let choices: Vec<_> = CUSTOMS.iter().map(|c| c.0).filter(|d| *d != need).collect();
        choices[(roll(w, site, 710) * choices.len() as f64) as usize]
    };
    let style = STYLES[(roll(w, site, 711) * STYLES.len() as f64) as usize];
    let title = format!("{style} of {town}");
    let serial = t.records.fields["orders"][&title].i() + 1;
    let name = if serial == 1 {
        title.clone()
    } else {
        format!("{title} ({})", w.year)
    };
    let book = format!("The Testimony of {prophet}");
    let clause = if watch.yes() {
        "When the banner held at"
    } else {
        "When the grain was weighed at"
    };
    let verse = format!("{clause} {town}, we knew the voice of {faith}.");
    let mut branch = tradition(
        &name,
        doctrine,
        &book,
        &verse,
        w.extra["faiths"][faith]["patron"].clone(),
    );
    let heading = format!("{town} divides over the sign");
    let text = format!("{verdict} {prophet} founded {name} after the priests of {parent} condemned the teaching as heresy. {}",branch["tenet"].s());
    let support = 0.31
        + 0.24 * t.records.fields["beliefs"][faith].n()
        + (100. - t.records.fields["priest"]["authority"].n()) / 500.;
    w.towns[site].records.fields["orders"][title] = json!(serial);
    let origin = record(
        w,
        site,
        "schism",
        heading,
        text,
        q.clone(),
        json!({"faith":name,"previous":parent}),
    );
    merge(
        &mut branch,
        json!({"parent":parent,"founder":prophet,"founded":w.year,"seat":site,"origin":origin}),
    );
    if w.extra["pantheon"].is_number() && w.extra["faiths"][faith]["lostPatron"].yes() {
        branch["lostPatron"] = w.extra["faiths"][faith]["lostPatron"].clone();
    }
    w.extra["faiths"][&name] = branch;
    blend(
        w,
        site,
        &json!({(&name):1}),
        support,
        "The new scripture won a hearing.",
        &origin,
    );
    w.towns[site].records.fields["priest"] =
        json!({"name":prophet,"faith":name,"office":"Prophet","authority":70,"since":w.year});
    let court = &mut w.realms[realm];
    let loss = if court["government"] == "Theocracy" {
        12.
    } else {
        5.
    };
    court["legitimacy"] = json!((court["legitimacy"].n() - loss).max(0.));
}

fn ministry(w: &mut World, site: usize) {
    let year = w.year as f64;
    if w.towns[site].records.fields["prophecy"]["due"].as_f64() == Some(year) {
        judge_prophecy(w, site);
    }
    let t = &w.towns[site];
    let p = &t.records.fields["priest"];
    let share = t.records.fields["beliefs"][p["faith"].s()].n();
    let difficulty = t.shortage.yes() || t.stress != 0 || t.plague != 0;
    let change = if difficulty && t.custom() == Some(Custom::Abandonment) {
        -10.
    } else if difficulty {
        -7.
    } else if share >= 0.45 {
        1.
    } else {
        -2.
    };
    let authority = (p["authority"].n() + change).clamp(0., 100.);
    let tenure = year - p["since"].n();
    let limit = if w.extra["faiths"][p["faith"].s()]["doctrine"] == "Penance" {
        36.
    } else {
        17.
    };
    w.towns[site].records.fields["priest"]["authority"] = json!(authority);
    if tenure > 40. || authority <= limit || (tenure >= 14. && roll(w, site, 712) < 0.065) {
        appoint(w, site);
    }
    let t = &w.towns[site];
    let realm = t.realm;
    let r = &w.realms[realm];
    let faith = t.faith.s();
    match w.extra["faiths"][faith]["doctrine"].s() {
        "Fallow" => {
            w.towns[site].soil = (t.soil + 0.004 * t.records.fields["beliefs"][faith].n()).min(1.)
        }
        "Covenant"
            if w.towns[r["capital"].i()].faith == faith
                && t.records.fields["priest"]["authority"].n() >= 60.
                && roll(w, site, 713) < 0.28 =>
        {
            w.realms[realm]["legitimacy"] = json!((r["legitimacy"].n() + 1.).min(100.));
        }
        _ => {}
    }
    let t = &w.towns[site];
    if t.records.fields["priest"]["authority"].n() >= 65.
        && t.records.fields["beliefs"].as_object().unwrap().len() > 1
        && roll(w, site, 714) < 0.2
    {
        let reason = format!(
            "The shrine of {} drew new worshippers.",
            t.records.fields["priest"]["name"].s()
        );
        let mix = json!({(t.records.fields["priest"]["faith"].s()):1});
        blend(w, site, &mix, 0.04, &reason, &V::Null);
    }
}

pub fn faith_year(w: &mut World) {
    for site in 0..w.towns.len() {
        receive(w, site);
        ministry(w, site);
    }
    if !w.year.is_multiple_of(24) {
        return;
    }
    let mut faiths = w.extra["faiths"].take();
    let mut held: HashSet<_> = CANON.iter().map(|c| c.0).collect();
    if w.extra["oracle"].yes() {
        held.extend(
            w.gods
                .iter()
                .filter(|g| !g["died"].yes())
                .map(|g| g["name"].s()),
        );
    }
    for t in &w.towns {
        held.extend(
            t.records.fields["beliefs"]
                .as_object()
                .unwrap()
                .keys()
                .map(String::as_str),
        );
        held.extend([
            t.records.fields["priest"]["faith"].s(),
            t.records.fields["claim"]["credit"].s(),
            t.records.fields["claim"]["original"].s(),
            t.records.fields["claim"]["rival"].s(),
            t.records.fields["prophecy"]["parent"].s(),
            t.records.fields["prophecy"]["faith"].s(),
        ]);
    }
    faiths
        .as_object_mut()
        .unwrap()
        .retain(|name, faith| held.contains(name.as_str()) || faith["relic"].yes());
    w.extra["faiths"] = faiths;
}
