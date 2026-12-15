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

fn cleric(w: &V, site: usize, channel: usize) -> String {
    let first = NAMES[(roll(w, site, channel) * NAMES.len() as f64) as usize];
    let last = SURNAMES[(roll(w, site, channel + 1) * SURNAMES.len() as f64) as usize];
    let t = &w["towns"][site];
    let name = format!("{first} {last}");
    if t["priest"]["name"] == name || t["prophecy"]["name"] == name {
        format!("{name} of {}", t["name"].s())
    } else {
        name
    }
}

fn appoint(w: &mut V, site: usize) {
    let name = cleric(w, site, 701);
    w["towns"][site]["priest"] = json!({"name":name,"faith":w["towns"][site]["faith"],"since":w["year"],"authority":50,"office":"Keeper"});
}

pub fn init_faith(w: &mut V) {
    w["faiths"] = json!({});
    for &(name, doctrine, book, verse) in CANON {
        let patron = w["gods"]
            .arr()
            .iter()
            .find(|g| g["name"] == name)
            .map(|g| g["id"].clone())
            .unwrap_or_default();
        w["faiths"][name] = tradition(name, doctrine, book, verse, patron);
    }
    for site in 0..w["towns"].arr().len() {
        let t = &mut w["towns"][site];
        t["beliefs"] = json!({(t["faith"].s()):1});
        appoint(w, site);
        let t = &mut w["towns"][site];
        let omen = &t["omen"];
        t["claim"] = if omen.yes() && t["shrine"].yes() {
            json!({"id":omen["id"],"year":omen["year"],"god":omen["god"],"credit":t["shrine"],"rival":null,"priest":"Earlier keepers","challenger":null,"disputed":false})
        } else {
            V::Null
        };
        t["prophecy"] = V::Null;
        t["orders"] = json!({});
        t["arrivals"] = json!([]);
    }
}

pub fn blend(w: &mut V, site: usize, mix: &V, share: f64, reason: &str, cause: &V) {
    if share <= 0. {
        return;
    }
    let t = &mut w["towns"][site];
    let mut ranked: Vec<_> = t["beliefs"]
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
    t["beliefs"] = beliefs;
    if t["faith"] == winner {
        return;
    }
    let old = t["faith"].take();
    t["faith"] = json!(winner);
    t["priest"]["authority"] = json!((t["priest"]["authority"].n() - 12.).max(0.));
    let title = format!("{} turns to {winner}", t["name"].s());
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

pub fn spread(w: &mut V, donor: usize, site: usize, sent: f64) {
    let t = &w["towns"][site];
    if sent < 0.035 * t["pop"].n() {
        return;
    }
    let source = &w["towns"][donor];
    let customary = w["faiths"][source["faith"].s()]["doctrine"] == "Hospitality";
    let influence = (sent / t["pop"].n() * if customary { 0.46 } else { 0.29 }).min(0.16);
    let reason = format!(
        "The grain bearers of {} shared their prayers with hungry families.",
        source["name"].s()
    );
    let cause = if t["relief"].yes() {
        &t["relief"]
    } else if t["disaster"].yes() {
        &t["disaster"]
    } else {
        &t["shortage"]
    }
    .clone();
    let mix = source["beliefs"].clone();
    blend(w, site, &mix, influence, &reason, &cause);
}

pub fn migrate_faith(w: &mut V, site: usize, refuge: usize, leaving: f64) {
    let t = &w["towns"][site];
    let cause = if t["shortage"].yes() {
        &t["shortage"]
    } else if t["infection"].yes() {
        &t["infection"]
    } else {
        &t["disaster"]
    };
    let arrival = json!({"from":site,"mix":t["beliefs"],"count":leaving,"cause":cause});
    w["towns"][refuge]["arrivals"].list().push(arrival);
}

fn receive(w: &mut V, site: usize) {
    let t = &w["towns"][site];
    let groups = t["arrivals"].arr();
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
    let support = if w["faiths"][t["faith"].s()]["doctrine"] == "Sanctuary" {
        1.35
    } else {
        1.
    };
    let share = (total * support / t["pop"].n()).min(1.);
    let reason = format!(
        "Families fleeing {} brought their household rites.",
        w["towns"][largest["from"].i()]["name"].s()
    );
    let cause = largest["cause"].clone();
    blend(w, site, &mix, share, &reason, &cause);
    w["towns"][site]["arrivals"].list().clear();
}

fn predict(w: &mut V, site: usize, rival: &str, reference: &V) {
    let t = &w["towns"][site];
    let claim = &t["claim"];
    if t["prophecy"].yes() || claim["credit"] == rival {
        return;
    }
    let name = cleric(w, site, 704);
    let due = w["year"].i() + 3;
    let full = t["food"].n() * 6. < t["pop"].n();
    let court = &w["realms"][t["realm"].i()];
    let watch = if t["omen"]["kind"] == "banner" {
        json!({"realm":t["realm"],"leader":court["leader"]})
    } else {
        V::Null
    };
    let prediction = if watch.yes() {
        format!(
            "In year {due}, {} will still rule {}.",
            court["ruler"].s(),
            t["name"].s()
        )
    } else {
        format!(
            "In year {due}, {} will have {} two months of grain.",
            t["name"].s(),
            if full { "at least" } else { "less than" }
        )
    };
    let title = format!("{name} challenges the shrine of {}", t["name"].s());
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
    let t = &mut w["towns"][site];
    let mut prophecy = event.clone();
    merge(
        &mut prophecy,
        json!({"name":name,"due":due,"prediction":prediction,"faith":rival,"watch":watch,"full":full,"parent":t["claim"]["credit"],"priest":t["claim"]["priest"]}),
    );
    t["prophecy"] = prophecy;
    t["claim"]["rival"] = json!(rival);
    t["claim"]["challenger"] = json!(name);
    blend(
        w,
        site,
        &json!({(rival):1}),
        0.15,
        &format!("{name} gathered dissenters at the granary."),
        &event,
    );
}

pub fn interpret(w: &mut V, site: usize, god: usize, omen: &V) {
    let t = &w["towns"][site];
    let p = &t["priest"];
    let temple = p["faith"].s();
    let court = &w["realms"][t["realm"].i()];
    let official =
        court["government"] == "Theocracy" && w["towns"][court["capital"].i()]["faith"] == temple;
    let divine = w["gods"][god]["name"].s();
    let witness = w["faiths"][temple]["doctrine"] == "Witness";
    let recognition = 0.53 + (if witness { 0.2 } else { 0. }) + t["beliefs"][divine].n() * 0.28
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
        t["beliefs"]
            .as_object()
            .unwrap()
            .keys()
            .find(|f| **f != credit)
            .cloned()
    };
    let priest = p["name"].s().to_owned();
    let discredited = credit != temple;
    let cursed = t["omen"]["kind"] == "curse";
    let t = &mut w["towns"][site];
    t["shrine"] = json!(credit);
    t["claim"] = omen.clone();
    merge(
        &mut t["claim"],
        json!({"god":god,"credit":credit,"priest":priest,"rival":null,"challenger":null,"disputed":false}),
    );
    if discredited {
        t["priest"]["authority"] = json!((t["priest"]["authority"].n() - 15.).max(0.));
    }
    if let Some(act) = w["events"]
        .list()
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
    if let Some(rival) = rival {
        if roll(w, site, 706) < 0.43 + w["towns"][site]["beliefs"][&rival].n() * 0.5 {
            predict(w, site, &rival, omen);
        }
    }
}

pub fn claim_faith(w: &mut V, site: usize, god: usize, reference: &V) {
    let name = w["gods"][god]["name"].s().to_owned();
    let t = &mut w["towns"][site];
    let c = &mut t["claim"];
    let prior = c["credit"].take();
    c["disputed"] = json!(true);
    c["original"] = prior.clone();
    c["credit"] = json!(name);
    c["rival"] = prior.clone();
    c["challenger"] = json!(name);
    t["shrine"] = json!(name);
    t["priest"]["authority"] = json!((t["priest"]["authority"].n() - 18.).max(0.));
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

fn judge_prophecy(w: &mut V, site: usize) {
    let q = w["towns"][site]["prophecy"].take();
    let t = &w["towns"][site];
    let months = 12. * t["food"].n() / t["pop"].n();
    let realm = t["realm"].i();
    let court = &w["realms"][realm];
    let watch = &q["watch"];
    let correct = if watch.yes() {
        watch["realm"].i() == realm && watch["leader"].i() == court["leader"].i()
    } else {
        (months >= 2.) == q["full"].yes()
    };
    let town = t["name"].s();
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
        w["towns"][site]["priest"]["authority"] =
            json!((t["priest"]["authority"].n() + 14.).min(100.));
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
    let split = t["beliefs"][parent].n() >= 0.2 && t["beliefs"][faith].n() >= 0.11;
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
        w["towns"][site]["priest"] = json!({"name":prophet,"faith":faith,"office":"Prophet","authority":72,"since":w["year"]});
        return;
    }
    let need = if watch.yes() {
        "Covenant"
    } else if t["shortage"].yes() {
        "Hospitality"
    } else if t["soil"].n() < 0.9 {
        "Fallow"
    } else if t["priest"]["authority"].n() < 40. {
        "Penance"
    } else if t["occupation"].yes() {
        "Sanctuary"
    } else {
        "Witness"
    };
    let doctrine = if w["faiths"][parent]["doctrine"] != need {
        need
    } else {
        let choices: Vec<_> = CUSTOMS.iter().map(|c| c.0).filter(|d| *d != need).collect();
        choices[(roll(w, site, 710) * choices.len() as f64) as usize]
    };
    let style = STYLES[(roll(w, site, 711) * STYLES.len() as f64) as usize];
    let title = format!("{style} of {town}");
    let serial = t["orders"][&title].i() + 1;
    let name = if serial == 1 {
        title.clone()
    } else {
        format!("{title} ({})", w["year"].i())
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
        w["faiths"][faith]["patron"].clone(),
    );
    let heading = format!("{town} divides over the sign");
    let text = format!("{verdict} {prophet} founded {name} after the priests of {parent} condemned the teaching as heresy. {}",branch["tenet"].s());
    let support =
        0.31 + 0.24 * t["beliefs"][faith].n() + (100. - t["priest"]["authority"].n()) / 500.;
    w["towns"][site]["orders"][title] = json!(serial);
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
        json!({"parent":parent,"founder":prophet,"founded":w["year"],"seat":site,"origin":origin}),
    );
    w["faiths"][&name] = branch;
    blend(
        w,
        site,
        &json!({(&name):1}),
        support,
        "The new scripture won a hearing.",
        &origin,
    );
    w["towns"][site]["priest"] =
        json!({"name":prophet,"faith":name,"office":"Prophet","authority":70,"since":w["year"]});
    let court = &mut w["realms"][realm];
    let loss = if court["government"] == "Theocracy" {
        12.
    } else {
        5.
    };
    court["legitimacy"] = json!((court["legitimacy"].n() - loss).max(0.));
}

fn ministry(w: &mut V, site: usize) {
    let year = w["year"].n();
    if w["towns"][site]["prophecy"]["due"].as_f64() == Some(year) {
        judge_prophecy(w, site);
    }
    let t = &w["towns"][site];
    let p = &t["priest"];
    let share = t["beliefs"][p["faith"].s()].n();
    let difficulty = t["shortage"].yes() || t["stress"].yes() || t["plague"].yes();
    let change = if difficulty {
        -7.
    } else if share >= 0.45 {
        1.
    } else {
        -2.
    };
    let authority = (p["authority"].n() + change).clamp(0., 100.);
    let tenure = year - p["since"].n();
    let limit = if w["faiths"][p["faith"].s()]["doctrine"] == "Penance" {
        36.
    } else {
        17.
    };
    w["towns"][site]["priest"]["authority"] = json!(authority);
    if tenure > 40. || authority <= limit || (tenure >= 14. && roll(w, site, 712) < 0.065) {
        appoint(w, site);
    }
    let t = &w["towns"][site];
    let realm = t["realm"].i();
    let r = &w["realms"][realm];
    let faith = t["faith"].s();
    match w["faiths"][faith]["doctrine"].s() {
        "Fallow" => {
            w["towns"][site]["soil"] =
                json!((t["soil"].n() + 0.004 * t["beliefs"][faith].n()).min(1.))
        }
        "Covenant"
            if w["towns"][r["capital"].i()]["faith"] == faith
                && t["priest"]["authority"].n() >= 60.
                && roll(w, site, 713) < 0.28 =>
        {
            w["realms"][realm]["legitimacy"] = json!((r["legitimacy"].n() + 1.).min(100.));
        }
        _ => {}
    }
    let t = &w["towns"][site];
    if t["priest"]["authority"].n() >= 65.
        && t["beliefs"].as_object().unwrap().len() > 1
        && roll(w, site, 714) < 0.2
    {
        let reason = format!(
            "The shrine of {} drew new worshippers.",
            t["priest"]["name"].s()
        );
        let mix = json!({(t["priest"]["faith"].s()):1});
        blend(w, site, &mix, 0.04, &reason, &V::Null);
    }
}

pub fn faith_year(w: &mut V) {
    for site in 0..w["towns"].arr().len() {
        receive(w, site);
        ministry(w, site);
    }
    if w["year"].i() % 24 != 0 {
        return;
    }
    let mut faiths = w["faiths"].take();
    let mut held: HashSet<_> = CANON.iter().map(|c| c.0).collect();
    if w["oracle"].yes() {
        held.extend(
            w["gods"]
                .arr()
                .iter()
                .filter(|g| !g["died"].yes())
                .map(|g| g["name"].s()),
        );
    }
    for t in w["towns"].arr() {
        held.extend(t["beliefs"].as_object().unwrap().keys().map(String::as_str));
        held.extend([
            t["priest"]["faith"].s(),
            t["claim"]["credit"].s(),
            t["claim"]["original"].s(),
            t["claim"]["rival"].s(),
            t["prophecy"]["parent"].s(),
            t["prophecy"]["faith"].s(),
        ]);
    }
    faiths
        .as_object_mut()
        .unwrap()
        .retain(|name, _| held.contains(name.as_str()));
    w["faiths"] = faiths;
}
