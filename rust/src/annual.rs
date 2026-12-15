use super::*;
use world::{tie, CRAFTS};

pub fn upgrade(w: &mut V) {
    if w["version"] == 2 {
        return;
    }
    assert!(w["version"].is_null());
    w["version"] = json!(2);
    w["epoch"] = w["year"].clone();
    religion::init_faith(w);
    courts::init_courts(w);
    strategy::init_strategy(w);
}
pub fn industrialize(w: &mut V) {
    upgrade(w);
    if !w["economy"].yes() {
        economy::init_markets(w)
    }
}
pub fn awaken(w: &mut V) {
    industrialize(w);
    if !w["oracle"].yes() {
        oracle::init_oracle(w);
        for g in 0..w["gods"].arr().len() {
            voices::init_soul(w, g)
        }
        temples::init_temples(w);
    }
}

fn sow(w: &mut V, i: usize) {
    let t = &w["towns"][i];
    let r = t["realm"].i();
    if !t["stress"].yes() && !t["ward"].yes() && roll(w, i, 3) < 0.009 {
        let title = format!("The wells of {} run dry", t["name"].s());
        let text = format!(
            "The spring rains failed. {} had laid aside enough grain for {} months.",
            t["name"].s(),
            (12. * t["food"].n() / t["pop"].n()).floor()
        );
        w["towns"][i]["stress"] = json!(3);
        w["towns"][i]["disaster"] = record(w, i, "drought", title, text, V::Null, V::Null);
    }
    if !w["towns"][i]["plague"].yes() && roll(w, i, 4) < 0.004 {
        w["towns"][i]["plague"] = json!(3);
        let title = format!("Fever reaches {}", w["towns"][i]["name"].s());
        w["towns"][i]["infection"] = record(
            w,
            i,
            "plague",
            title,
            "Healers marked the sick houses. The illness reached the fields before the harvest.",
            V::Null,
            V::Null,
        )
    }
    let court = &w["realms"][r];
    let scholar = court["trait"] == "Scholar";
    let keep = if court["trait"] == "Steward" {
        0.9
    } else {
        0.79
    };
    let t = &w["towns"][i];
    let study = t["tech"].i() < CRAFTS.len() && t["food"].n() > t["pop"].n() * 0.2;
    if t["study"].n() >= 1. || (study && roll(w, i, 11) < if scholar { 0.011 } else { 0.003 }) {
        let tech = t["tech"].i();
        let craft = CRAFTS.get(tech).unwrap_or(&"undefined");
        let title = format!("{} adopts {craft}", t["name"].s());
        let text = format!(
            "Farmers can now feed another {} people in a season of good rain.",
            (t["base"].n() * 0.08).round()
        );
        let cause = if t["study"].n() >= 1. {
            t["omen"].clone()
        } else if scholar {
            court["decree"].clone()
        } else {
            V::Null
        };
        record(w, i, "invention", title, text, cause, V::Null);
        w["towns"][i]["tech"] = json!(tech + 1);
        w["towns"][i]["study"] = json!(0);
    }
    let t = &w["towns"][i];
    let weather = if t["ward"].yes() {
        1.29
    } else if t["stress"].yes() {
        0.51
    } else {
        0.82 + roll(w, i, 2) * 0.38
    };
    let markets = w["economy"].yes();
    let t = &mut w["towns"][i];
    let fields = t["base"].n() * (1. + t["tech"].n() * 0.08);
    let labor = t["pop"].n() * if t["plague"].yes() { 1.02 } else { 1.39 };
    let equipment = if markets { economy::produce(t) } else { 1. };
    let harvest = ((fields * t["soil"].n()).min(labor) * weather * equipment).round();
    if markets {
        t["market"]["harvest"] = json!(harvest)
    }
    t["food"] = json!((t["food"].n() * keep).floor() + harvest);
    t["soil"] =
        json!((t["soil"].n() + 0.035 - 0.04 * (t["pop"].n() / fields).powi(2)).clamp(0.54, 1.));
}

fn exchange(w: &mut V, i: usize) {
    let t = &w["towns"][i];
    let need = t["pop"].n() - t["food"].n();
    if need <= 0. {
        return;
    }
    let (mut donor, mut surplus) = (0, 0.);
    for j in t["near"].arr().iter().map(V::i) {
        let n = &w["towns"][j];
        let r = n["realm"].i();
        let treaty = w["realms"][t["realm"].i()]["ties"][r].n();
        let keep = if w["realms"][r]["trait"] == "Merchant" {
            1.08
        } else if treaty > 0. {
            1.15
        } else {
            1.31
        };
        let available = n["food"].n() - (n["pop"].n() * keep).floor();
        if treaty >= 0. && available > surplus {
            donor = j;
            surplus = available
        }
    }
    if surplus > 0. {
        deliver(w, donor, i, need.min(surplus))
    }
}

pub fn deliver(w: &mut V, j: usize, i: usize, sent: f64) {
    let towns = &mut w["towns"];
    let pop = towns[i]["pop"].n();
    let full = towns[i]["food"].n() < 0.89 * pop;
    towns[i]["food"] = json!(towns[i]["food"].n() + sent);
    towns[j]["food"] = json!(towns[j]["food"].n() - sent);
    let (a, b) = (towns[i]["realm"].i(), towns[j]["realm"].i());
    w["routes"].list().push(json!([j, i]));
    if a != b && sent > 0.05 * pop {
        let old = w["realms"][a]["ties"][b].n();
        tie(w, a, b, 1.);
        if old == 0. && full {
            let t = &w["towns"][i];
            w["towns"][i]["relief"] = event!(
                w,i,"trade",
                format!("{} opens its grain stores",w["towns"][j]["name"].s()),
                format!("Caravans from {} carried {sent} rations to {}. The two courts agreed to keep the road open.",w["realms"][b]["name"].s(),t["name"].s()),
                first(&[&t["disaster"],&t["infection"],&t["shortage"]]),
                json!({"other":j}),
            );
        }
    }
    if w["towns"][j]["plague"].yes() && !w["towns"][i]["plague"].yes() && roll(w, i, 19) < 0.16 {
        w["towns"][i]["plague"] = json!(3);
        let n = &w["towns"][j];
        w["towns"][i]["infection"] = event!(
            w,
            i,
            "plague",
            "The grain road carries fever",
            format!(
                "Traders brought food from {} to {}. Fever arrived with them.",
                n["name"].s(),
                w["towns"][i]["name"].s()
            ),
            n["infection"].clone(),
            json!({"other":j})
        )
    }
    if w["version"] == 2 {
        courts::court_trade(w, j, i, sent);
        religion::spread(w, j, i, sent);
    } else {
        let (t, n) = (&w["towns"][i], &w["towns"][j]);
        if t["faith"] != n["faith"] && sent > 0.12 * pop && roll(w, i, 18) < 0.09 {
            event!(
                w,
                i,
                "faith",
                format!("Pilgrims bring {} to {}", n["faith"].s(), t["name"].s()),
                format!(
                    "The grain bearers of {} won converts in the hungry town. {} lost its shrine.",
                    n["name"].s(),
                    t["faith"].s()
                ),
                first(&[&t["relief"], &t["disaster"], &t["shortage"]]),
                V::Null
            );
            w["towns"][i]["faith"] = w["towns"][j]["faith"].clone();
        }
    }
}

fn winter(w: &mut V, i: usize) {
    let t = &w["towns"][i];
    let pop = t["pop"].n();
    let hunger = (1. - t["food"].n() / pop).max(0.);
    if hunger > 0.29 && !t["shortage"].yes() {
        w["towns"][i]["shortage"] = event!(
            w,
            i,
            "famine",
            format!("Bread runs out in {}", t["name"].s()),
            format!(
                "The grain stores fell {}% short of a full ration for every household.",
                (hunger * 100.).round()
            ),
            first(&[
                &t["relief"],
                &t["disaster"],
                &t["infection"],
                if t["scar"].yes() {
                    &t["occupation"]
                } else {
                    &V::Null
                }
            ]),
            V::Null
        );
    }
    let t = &mut w["towns"][i];
    if hunger < 0.02 {
        t["shortage"] = V::Null
    }
    let lost = (pop * (hunger * 0.36 + if t["plague"].yes() { 0.065 } else { 0. })).round();
    t["food"] = json!((t["food"].n() - pop).clamp(0., pop * 0.64).round());
    let fields = t["base"].n() * (1. + t["tech"].n() * 0.08);
    let pressure = pop / (fields * t["soil"].n());
    let births = pop * 0.038 * (1. - unsafe { pow(pressure, 7.) }).max(0.05);
    t["pop"] = json!(pop + births.round() - lost);
    if hunger > 0.14 || t["plague"].yes() {
        let towns = &w["towns"];
        let mut refuge = i;
        for j in towns[i]["near"].arr().iter().map(V::i) {
            let (n, r) = (&towns[j], &towns[refuge]);
            if !n["stress"].yes()
                && !n["plague"].yes()
                && n["pop"].n() / n["base"].n() < r["pop"].n() / r["base"].n()
            {
                refuge = j
            }
        }
        if i != refuge {
            let leaving = (towns[i]["pop"].n() * (0.01 + hunger * 0.12)).round();
            let towns = &mut w["towns"];
            towns[i]["pop"] = json!(towns[i]["pop"].n() - leaving);
            towns[refuge]["incoming"] = json!(towns[refuge]["incoming"].n() + leaving);
            if w["version"] == 2 && leaving > 0. {
                religion::migrate_faith(w, i, refuge, leaving)
            }
            if leaving > fields * 0.035 {
                let t = &w["towns"][i];
                event!(
                    w,i,"migration",
                    format!("{leaving} flee {}",t["name"].s()),
                    format!("Families left their fields for {} where there were fewer mouths to feed per acre.",w["towns"][refuge]["name"].s()),
                    first(&[&t["shortage"],&t["disaster"],&t["infection"]]),
                    json!({"other":refuge}),
                );
            }
        }
    }
    let t = &mut w["towns"][i];
    for key in ["stress", "plague", "ward", "scar"] {
        if t[key].yes() {
            t[key] = json!(t[key].n() - 1.)
        }
    }
    if !t["stress"].yes() {
        t["disaster"] = V::Null
    }
    if !t["plague"].yes() {
        t["infection"] = V::Null
    }
    t["relief"] = V::Null;
}

pub fn step(w: &mut V, decisions: &V) {
    let choice = divinity::choice(w, false);
    w["year"] = json!(w["year"].i() + 1);
    if choice.yes() {
        divinity::intervene(w, &choice, &decisions[0])
    }
    w["routes"] = json!([]);
    let count = w["towns"].arr().len();
    for i in 0..count {
        sow(w, i)
    }
    if w["economy"].yes() {
        economy::clear(w, true)
    } else if w["rules"]["trade"].yes() {
        for i in 0..count {
            exchange(w, i)
        }
    }
    for t in w["towns"].list() {
        t["incoming"] = json!(0)
    }
    for i in 0..count {
        winter(w, i)
    }
    for t in w["towns"].list() {
        t["pop"] = json!(t["pop"].n() + t["incoming"].n());
        t["incoming"] = json!(0);
    }
    if w["version"] == 2 {
        religion::faith_year(w);
        courts::politics(w);
        strategy::strategy_year(w);
        if w["oracle"].yes() {
            temples::temple_year(w);
            voices::voices_year(w);
            oracle::divine_year(w);
        }
    } else {
        world::politics(w)
    }
    let events = w["events"].list();
    if events.len() > 120 {
        events.drain(..events.len() - 120);
    }
}
