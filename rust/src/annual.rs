use super::*;
use world::{tie, CRAFTS};

pub fn upgrade(w: &mut World) {
    if w.extra["version"] == 2 {
        return;
    }
    assert!(w.extra["version"].is_null());
    w.extra["version"] = json!(2);
    w.extra["epoch"] = json!(w.year);
    religion::init_faith(w);
    courts::init_courts(w);
    strategy::init_strategy(w);
}
pub fn industrialize(w: &mut World) {
    upgrade(w);
    if !w.extra["economy"].yes() {
        economy::init_markets(w)
    }
}
pub fn awaken(w: &mut World) {
    industrialize(w);
    if !w.extra["oracle"].yes() {
        oracle::init_oracle(w);
        for g in 0..w.gods.len() {
            voices::init_soul(w, g)
        }
        temples::init_temples(w);
    }
}

pub fn enable_diplomacy(w: &mut World) {
    awaken(w);
    if w.extra["diplomacy"].is_null() {
        w.extra["diplomacy"] = json!(w.year);
    }
}

pub fn enable_pantheon(w: &mut World) {
    enable_diplomacy(w);
    if w.extra["pantheon"].is_null() {
        w.extra["pantheon"] = json!(w.year);
        ambitions::init(w);
        succession::init(w);
    }
}

pub fn enable_cultures(w: &mut World) {
    enable_pantheon(w);
    if w.extra["cultures"].is_null() {
        w.extra["cultures"] = json!(w.year);
        culture::init(w);
    }
}

fn sow(w: &mut World, i: usize) {
    let t = &w.towns[i];
    let r = t.realm;
    if t.stress == 0 && t.ward == 0 && roll(w, i, 3) < 0.009 {
        let title = format!("The wells of {} run dry", t.name.as_str());
        let text = format!(
            "The spring rains failed. {} had laid aside enough grain for {} months.",
            t.name.as_str(),
            (12. * t.food / t.pop).floor()
        );
        w.towns[i].stress = 3;
        w.towns[i].disaster = record(w, i, "drought", title, text, V::Null, V::Null);
    }
    if w.towns[i].plague == 0 && roll(w, i, 4) < 0.004 {
        w.towns[i].plague = 3;
        let title = format!("Fever reaches {}", w.towns[i].name.as_str());
        w.towns[i].records.fields["infection"] = record(
            w,
            i,
            "plague",
            title,
            "Healers marked the sick houses. The illness reached the fields before the harvest.",
            V::Null,
            V::Null,
        )
    }
    let court = &w.realms[r];
    let scholar = court["trait"] == "Scholar";
    let keep = if court["trait"] == "Steward" {
        0.9
    } else {
        0.79
    };
    let t = &w.towns[i];
    let study = t.tech < CRAFTS.len() && t.food > t.pop * 0.2;
    if t.study != 0 || (study && roll(w, i, 11) < if scholar { 0.011 } else { 0.003 }) {
        let tech = t.tech;
        let craft = CRAFTS.get(tech).unwrap_or(&"undefined");
        let title = format!("{} adopts {craft}", t.name.as_str());
        let text = format!(
            "Farmers can now feed another {} people in a season of good rain.",
            (t.base * 0.08).round()
        );
        let cause = if t.study != 0 {
            t.omen.clone()
        } else if scholar {
            court["decree"].clone()
        } else {
            V::Null
        };
        record(w, i, "invention", title, text, cause, V::Null);
        w.towns[i].tech = tech + 1;
        w.towns[i].study = 0;
    }
    let t = &w.towns[i];
    let weather = if t.ward != 0 {
        1.29
    } else if t.stress != 0 {
        0.51
    } else {
        0.82 + roll(w, i, 2) * 0.38
    };
    let markets = w.extra["economy"].yes();
    let t = &mut w.towns[i];
    let fields = t.base * (1. + (t.tech as f64) * 0.08);
    let labor = t.pop * if t.plague != 0 { 1.02 } else { 1.39 };
    let equipment = if markets { economy::produce(t) } else { 1. };
    let harvest = ((fields * t.soil).min(labor) * weather * equipment).round();
    if markets {
        t.market_mut().harvest = harvest
    }
    t.food = (t.food * keep).floor() + harvest;
    t.soil = (t.soil + 0.035 - 0.04 * (t.pop / fields).powi(2)).clamp(0.54, 1.);
}

fn exchange(w: &mut World, i: usize) {
    let t = &w.towns[i];
    let need = t.pop - t.food;
    if need <= 0. {
        return;
    }
    let (mut donor, mut surplus) = (0, 0.);
    for j in t.near.iter().copied() {
        let n = &w.towns[j];
        let r = n.realm;
        let treaty = w.realms[t.realm]["ties"][r].n();
        let keep = if w.realms[r]["trait"] == "Merchant" {
            1.08
        } else if treaty > 0. {
            1.15
        } else {
            1.31
        };
        let available = n.food - (n.pop * keep).floor();
        if treaty >= 0. && available > surplus {
            donor = j;
            surplus = available
        }
    }
    if surplus > 0. {
        deliver(w, donor, i, need.min(surplus))
    }
}

pub fn deliver(w: &mut World, j: usize, i: usize, sent: f64) {
    let towns = &mut w.towns;
    let pop = towns[i].pop;
    let full = towns[i].food < 0.89 * pop;
    towns[i].food += sent;
    towns[j].food -= sent;
    let (a, b) = (towns[i].realm, towns[j].realm);
    w.routes.push(json!([j, i]));
    if a != b && sent > 0.05 * pop {
        let old = w.realms[a]["ties"][b].n();
        tie(w, a, b, 1.);
        if old == 0. && full {
            let t = &w.towns[i];
            w.towns[i].records.fields["relief"] = event!(
                w,i,"trade",
                format!("{} opens its grain stores",w.towns[j].name.as_str()),
                format!("Caravans from {} carried {sent} rations to {}. The two courts agreed to keep the road open.",w.realms[b]["name"].s(),t.name.as_str()),
                first(&[&t.disaster,&t.records.fields["infection"],&t.shortage]),
                json!({"other":j}),
            );
        }
    }
    if w.towns[j].plague != 0 && w.towns[i].plague == 0 && roll(w, i, 19) < 0.16 {
        w.towns[i].plague = 3;
        let n = &w.towns[j];
        w.towns[i].records.fields["infection"] = event!(
            w,
            i,
            "plague",
            "The grain road carries fever",
            format!(
                "Traders brought food from {} to {}. Fever arrived with them.",
                n.name.as_str(),
                w.towns[i].name.as_str()
            ),
            n.records.fields["infection"].clone(),
            json!({"other":j})
        )
    }
    if w.extra["version"] == 2 {
        courts::court_trade(w, j, i, sent);
        religion::spread(w, j, i, sent);
    } else {
        let (t, n) = (&w.towns[i], &w.towns[j]);
        if t.faith != n.faith && sent > 0.12 * pop && roll(w, i, 18) < 0.09 {
            event!(
                w,
                i,
                "faith",
                format!("Pilgrims bring {} to {}", n.faith.s(), t.name.as_str()),
                format!(
                    "The grain bearers of {} won converts in the hungry town. {} lost its shrine.",
                    n.name.as_str(),
                    t.faith.s()
                ),
                first(&[&t.records.fields["relief"], &t.disaster, &t.shortage]),
                V::Null
            );
            w.towns[i].faith = w.towns[j].faith.clone();
        }
    }
}

fn winter(w: &mut World, i: usize, migrations: &mut Vec<(usize, usize, f64)>) {
    let t = &w.towns[i];
    let pop = t.pop;
    let hunger = (1. - t.food / pop).max(0.);
    if hunger > 0.29 && !t.shortage.yes() {
        w.towns[i].shortage = event!(
            w,
            i,
            "famine",
            format!("Bread runs out in {}", t.name.as_str()),
            format!(
                "The grain stores fell {}% short of a full ration for every household.",
                (hunger * 100.).round()
            ),
            first(&[
                &t.records.fields["relief"],
                &t.disaster,
                &t.records.fields["infection"],
                if t.scar != 0 { &t.occupation } else { &V::Null }
            ]),
            V::Null
        );
    }
    let t = &mut w.towns[i];
    if hunger < 0.02 {
        t.shortage = V::Null
    }
    let lost = (pop * (hunger * 0.36 + if t.plague != 0 { 0.065 } else { 0. })).round();
    t.food = (t.food - pop).clamp(0., pop * 0.64).round();
    let fields = t.base * (1. + (t.tech as f64) * 0.08);
    let pressure = pop / (fields * t.soil);
    let births = pop * 0.038 * (1. - unsafe { pow(pressure, 7.) }).max(0.05);
    t.pop = pop + births.round() - lost;
    if hunger > 0.14 || t.plague != 0 {
        let towns = &w.towns;
        let crowding = |town: &Town| {
            let density = town.pop / town.base;
            if town.id != i && town.custom() == Some(Custom::Isolation) {
                density * 0.9
            } else {
                density
            }
        };
        let mut refuge = i;
        for j in towns[i].near.iter().copied() {
            let (n, r) = (&towns[j], &towns[refuge]);
            if n.stress == 0 && n.plague == 0 && crowding(n) < crowding(r) {
                refuge = j
            }
        }
        if i != refuge {
            let leaving = (towns[i].pop * (0.01 + hunger * 0.12)).round();
            let towns = &mut w.towns;
            towns[i].pop -= leaving;
            towns[refuge].records.fields["incoming"] =
                json!(towns[refuge].records.fields["incoming"].n() + leaving);
            if w.extra["version"] == 2 && leaving > 0. {
                migrations.push((i, refuge, leaving));
                religion::migrate_faith(w, i, refuge, leaving)
            }
            if leaving > fields * 0.035 {
                let t = &w.towns[i];
                event!(
                    w,i,"migration",
                    format!("{leaving} flee {}",t.name.as_str()),
                    format!("Families left their fields for {} where there were fewer mouths to feed per acre.",w.towns[refuge].name.as_str()),
                    first(&[&t.shortage,&t.disaster,&t.records.fields["infection"]]),
                    json!({"other":refuge}),
                );
            }
        }
    }
    let t = &mut w.towns[i];
    t.stress = t.stress.saturating_sub(1);
    t.plague = t.plague.saturating_sub(1);
    t.ward = t.ward.saturating_sub(1);
    t.scar = t.scar.saturating_sub(1);
    if t.stress == 0 {
        t.disaster = V::Null
    }
    if t.plague == 0 {
        t.records.fields["infection"] = V::Null
    }
    t.records.fields["relief"] = V::Null;
}

pub fn step(w: &mut World, decisions: &V) {
    let choice = divinity::choice(w, false);
    w.year += 1;
    if choice.yes() {
        divinity::intervene(w, &choice, &decisions[0])
    }
    w.routes.clear();
    let count = w.towns.len();
    for i in 0..count {
        sow(w, i)
    }
    if w.extra["economy"].yes() {
        economy::clear(w, true)
    } else if w.rules["trade"].yes() {
        for i in 0..count {
            exchange(w, i)
        }
    }
    for t in &mut w.towns {
        t.records.fields["incoming"] = json!(0)
    }
    let mut migrations = Vec::new();
    for i in 0..count {
        winter(w, i, &mut migrations)
    }
    for t in &mut w.towns {
        t.pop += t.records.fields["incoming"].n();
        t.records.fields["incoming"] = json!(0);
    }
    if w.extra["version"] == 2 {
        religion::faith_year(w);
        courts::politics(w);
        strategy::strategy_year(w);
        if w.extra["oracle"].yes() {
            temples::temple_year(w);
            voices::voices_year(w);
            if w.extra["pantheon"].is_number() {
                knowledge::year(w);
                ambitions::year(w);
            }
            oracle::divine_year(w);
        }
    } else {
        world::politics(w)
    }
    if w.extra["cultures"].is_number() {
        culture::year(w, &migrations);
    }
    if w.rules["classes"] == 1 && w.extra["oracle"].yes() {
        society::settle(w);
    }
    let events = &mut w.events;
    if events.len() > 120 {
        events.drain(..events.len() - 120);
    }
}
