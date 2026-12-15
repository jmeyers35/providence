use super::*;
use world::{CRAFTS, FAITHS};
fn bonus(b: &V, w: &World, g: &V) -> f64 {
    let t = &w.towns[b["target"].i()];
    let kind = b["kind"].s();
    let mut score = match (g["temper"].s(), kind) {
        ("Patient", "offer" | "accept" | "counter") => 2.,
        ("Curious", "teach" | "whisper") | ("Proud", "banner" | "command" | "claim") => 1.,
        _ => 0.,
    };
    score += match g["intent"].s().split_whitespace().next().unwrap_or("") {
        "Answer" if t.shortage.yes() && kind == "rain" => 3.,
        "Punish" if kind == "claim" => 4.,
        "Favor"
            if matches!(kind, "gift" | "teach" | "rain")
                && t.records.fields["beliefs"][g["name"].s()].n() > 0.12
                && w.towns.iter().filter(|x| x.realm == t.realm).count() < 3 =>
        {
            2.
        }
        "Gather" if matches!(kind, "gift" | "rain") => 1.,
        "Protect" if kind == "anoint" || g["chosen"]["site"] == t.id => 2.,
        "Break"
            if kind == "banner"
                && t.realm == g["favorite"]
                && b["effect"].s().contains("Break oath") =>
        {
            4.
        }
        _ => 0.,
    };
    score
}

fn actions(w: &World, id: usize) -> Vec<V> {
    let g = &w.gods[id];
    let power = g["power"].n();
    let mut bids = vec![];
    for (i, t) in w.towns.iter().enumerate() {
        let kin = (t.realm == g["favorite"]) as u8 as f64;
        let ally = if w.extra["pantheon"].is_number() {
            let credit = t.records.fields["claim"]["credit"].s();
            w.extra["faiths"][credit]["patron"]
                .as_u64()
                .map_or(0., |patron| g["relations"][patron as usize].n())
        } else if t.omen.yes() {
            g["relations"][t.omen["god"].i()].n()
        } else {
            0.
        };
        let hunger = (t.stress as f64) + t.shortage.yes() as u8 as f64 + 1. - t.food / t.pop;
        let frontier = t.near.iter().any(|&j| w.towns[j].realm != t.realm);
        let merit = roll(w, i, 44) * 0.5;
        let mut offer = |kind: &str, cost: usize, effect: &str, score: f64| {
            if power >= cost as f64 {
                bids.push(
                    json!({"kind":kind,"target":i,"cost":cost,"effect":effect,"score":score+merit}),
                )
            }
        };
        if t.ward == 0 {
            offer(
                "rain",
                3,
                "rain for three seasons",
                hunger * if g["domain"] == "Harvest" { 2. } else { 0.6 } + kin + ally * 0.1,
            )
        }
        if frontier && t.might == 0 {
            offer(
                "banner",
                4,
                "six years of military advantage",
                if g["domain"] == "Dominion" { 4. } else { 0. } + kin * 1.8 + ally * 0.2,
            )
        }
        if t.tech < CRAFTS.len() {
            offer(
                "teach",
                3,
                "an advance in farming",
                if g["domain"] == "Wisdom" { 3. } else { 0. } + (5. - (t.tech as f64)) * 0.3 + kin,
            )
        }
        if t.stress == 0 && kin == 0. {
            offer(
                "curse",
                4,
                "three years of drought",
                if g["domain"] == "Dominion" { 2. } else { 0. } - ally * 0.5
                    + frontier as u8 as f64,
            )
        }
    }
    let modern = w.extra["version"] == 2;
    if modern {
        strategy::strategize(w, id, &mut bids)
    }
    if w.extra["oracle"].yes() {
        oracle::signature_bid(w, id, &mut bids);
        temples::temple_bids(w, id, &mut bids);
        voices::voice_bids(w, id, &mut bids);
        ambitions::bids(w, id, &mut bids);
        for b in &mut bids {
            b["score"] = json!(b["score"].n() + bonus(b, w, g))
        }
    }
    bids.retain(|b| b["cost"].n() <= power);
    bids.sort_by(|a, b| b["score"].n().total_cmp(&a["score"].n()));
    let mut best: Vec<V> = vec![];
    let mut remaining = vec![];
    for mut b in bids {
        b.as_object_mut().unwrap().shift_remove("score");
        if best.iter().any(|x| x["kind"] == b["kind"]) {
            remaining.push(b)
        } else {
            best.push(b)
        }
    }
    let limit = if modern { 6.max(best.len()) } else { 6 };
    best.extend(remaining.into_iter().take(limit.saturating_sub(best.len())));
    best.truncate(limit);
    let target = best.first().map_or(0, |b| b["target"].i());
    let wait = json!({"kind":"wait","target":target,"cost":0,"effect":"save power"});
    if best.iter().any(|a| a["kind"] == "wait") {
        return best;
    }
    if !modern && id == 1 && power < 4. {
        best.insert(0, wait)
    } else {
        best.push(wait)
    }
    best
}
fn prompt(w: &World, id: usize, actions: &[V]) -> String {
    let g = &w.gods[id];
    let oracle = w.extra["oracle"].yes();
    let gain = if oracle { oracle::recovery(w, id) } else { 3. };
    let pantheon = w.extra["pantheon"].is_number();
    let mut lines=vec![format!("Year {}. You are {}. {} Favorite realm {}.",w.year+1,g["name"].s(),g["intent"].s(),w.realms[g["favorite"].i()]["name"].s()),
 format!("Power {}/7. Gain {gain} after acting. Speak one short sentence. For whisper address the named god.",g["power"].n())];
    if oracle {
        lines.push(format!(
            "{} deity of {}. Worshippers {}. Vitality {}/100.",
            g["temper"].s(),
            g["domain"].s(),
            g["followers"].n(),
            g["vitality"].n()
        ));
        if pantheon {
            lines.push(ambitions::prompt(w, id));
            lines.push(knowledge::prompt(w, id));
        }
        lines.push(voices::voice_prompt(w, id));
        lines.push(temples::temple_prompt(w, id));
    }
    if w.extra["version"] == 2 {
        lines.push(strategy::strategy_prompt(w, id))
    }
    if !pantheon {
        for d in w.gods.iter().filter(|d| !d["died"].yes()) {
            let last = d["memory"].arr().iter().rev().find(|m| {
                !w.extra["diplomacy"].is_number()
                    || d["id"] == id
                    || !matches!(m["kind"].s(), "whisper" | "promise" | "decline")
            });
            let (kind, town) = last.map_or(("silent", "none"), |m| {
                (m["kind"].s(), w.towns[m["site"].i()].name.as_str())
            });
            lines.push(format!(
                "{} {kind} at {town} affinity {}",
                d["name"].s(),
                g["relations"][d["id"].i()].n()
            ));
        }
    }
    let mut seen = vec![];
    for a in actions {
        let i = a["target"].i();
        if a["kind"] == "wait" || seen.contains(&i) {
            continue;
        }
        seen.push(i);
        let t = &w.towns[i];
        let market =
            if w.extra["economy"].yes() && (w.year as f64) > w.extra["economy"]["since"].n() {
                let m = t.market();
                format!(", grain {:.2} silver, debt {}", m.price, m.debt)
            } else {
                String::new()
            };
        lines.push(format!(
            "{i} {} of {}, {} people, {} stores, {} dry years left, skill {}{market}",
            t.name.as_str(),
            w.realms[t.realm]["name"].s(),
            t.pop,
            t.food,
            t.stress,
            t.tech
        ));
    }
    if !pantheon {
        let events = w.events.as_slice();
        lines.extend(
            events
                .iter()
                .skip(events.len().saturating_sub(3))
                .filter(|e| !w.extra["diplomacy"].is_number() || !e["private"].yes())
                .map(|e| e["title"].s().to_string()),
        );
    }
    let limit = if w.extra["version"] == 2 { 1550 } else { 1100 };
    String::from_utf16_lossy(
        &lines
            .join("\n")
            .encode_utf16()
            .take(limit)
            .collect::<Vec<_>>(),
    )
}
pub fn choice(w: &World, include_prompt: bool) -> V {
    let next = w.year + 1;
    let interval = w.rules["interval"].i();
    if interval == 0 {
        return V::Null;
    }
    let oracle = w.extra["oracle"].yes();
    let gods = w.gods.as_slice();
    if oracle
        && next >= w.extra["oracle"]["next"].i()
        && gods.iter().filter(|g| !g["died"].yes()).count() < 6
    {
        return oracle::consult(w);
    }
    if !next.is_multiple_of(interval) {
        return V::Null;
    }
    let id = if oracle {
        let Some(id) = oracle::next_god(w) else {
            return V::Null;
        };
        id
    } else {
        (next / interval - 1) % gods.len()
    };
    let actions = actions(w, id);
    let mut choice = json!({"god":id});
    if include_prompt {
        choice["prompt"] = V::String(prompt(w, id, &actions));
    }
    choice["actions"] = V::Array(actions);
    choice
}
fn matches_action(a: &V, d: &V) -> bool {
    a["kind"] == d["kind"] && a["target"] == d["target"]
}
pub fn valid(c: &V, d: &V) -> bool {
    if c["oracle"].yes() {
        return oracle::validate_birth(c, d);
    }
    let s = d["speech"].s();
    c["god"] == d["god"]
        && !s.trim().is_empty()
        && s.encode_utf16().count() <= 180
        && valid_text(s)
        && c["actions"].arr().iter().any(|a| matches_action(a, d))
}

fn speech(w: &World, id: usize, t: usize, a: &V) -> String {
    let town = &w.towns[t];
    let name = town.name.as_str();
    let r = &w.realms[town.realm];
    let kind = a["kind"].s();
    if let Some(line) = strategy::saying(kind) {
        return line.to_owned();
    }
    let lines = match kind {
        "miracle" => return format!("Let the wells of {name} run full for a generation."),
        "abandon" => return format!("I release {name} from my unfinished work."),
        "whisper" | "promise" | "decline" | "anoint" | "usurp" | "mask" => {
            return voices::voice_line(w, id, t, a)
        }
        "command" => return "I give you this law. Let your children remember it.".into(),
        "gift" => return format!("Witness the work of {}.", w.gods[id]["name"].s()),
        "rain" => [
            "I will fill the wells while the earth still drinks.".into(),
            format!("Drink your fill, people of {name}. Save the seed grain."),
            format!("Raise a cistern in {name}. I promise three seasons, and no more."),
        ],
        "banner" => [
            "Carry my colors to the next valley.".into(),
            format!(
                "Raise my standard, {}. The pass is yours to claim.",
                r["ruler"].s()
            ),
            format!("Show the next valley the colors of {}.", r["name"].s()),
        ],
        "teach" => {
            let craft = CRAFTS[town.tech];
            [
                "Let each child learn the reckoning of seeds.".into(),
                format!("Teach every household in {name} the art of {craft}."),
                format!("The next harvest belongs to those who study {craft}."),
            ]
        }
        "curse" => [
            "Let the fields remember what the court forgot.".into(),
            format!("Let {name} pay its debt in dust."),
            format!("Three summers without rain for the fields of {name}."),
        ],
        "wait" => [
            "I shall keep my silence this year.".into(),
            "I will hear the other petitions first.".into(),
            "There will be no sign from me this year.".into(),
        ],
        _ => unreachable!(),
    };
    lines[(roll(w, t, 45) * 3.) as usize].clone()
}

pub fn intervene(w: &mut World, c: &V, d: &V) {
    if c["oracle"].yes() {
        let g = oracle::birth(w, c, d);
        voices::init_soul(w, g);
        return;
    }
    let id = c["god"].i();
    let oracle = w.extra["oracle"].yes();
    if oracle {
        w.extra["oracle"]["last"] = json!(id)
    }
    let external = valid(c, d);
    let actions = c["actions"].arr();
    let a = if external {
        actions.iter().find(|a| matches_action(a, d)).unwrap()
    } else {
        &actions[0]
    };
    let i = a["target"].i();
    let kind = a["kind"].s();
    let line = if external {
        d["speech"].s().to_string()
    } else {
        speech(w, id, i, a)
    };
    let source = if external { "model" } else { "instinct" };
    let gain = if oracle { oracle::recovery(w, id) } else { 3. };
    let memory = json!({"year":w.year,"site":i,"speech":line,"kind":kind,"source":source});
    let g = &mut w.gods[id];
    g["power"] = json!((g["power"].n() - a["cost"].n() + gain).min(7.));
    let history = g["memory"].list();
    history.push(memory);
    if history.len() > 5 {
        history.remove(0);
    }
    let reference = match kind {
        "whisper" | "promise" | "decline" | "anoint" | "usurp" | "mask" => {
            voices::voice_act(w, id, i, a, &line, source)
        }
        "command" => temples::temple_act(w, id, i, a, &line, source),
        "gift" => oracle::gift(w, id, i, a, &line, source),
        "miracle" | "abandon" => ambitions::act(w, id, a, &line, source),
        "wait" if a["saving"].yes() => ambitions::act(w, id, a, &line, source),
        "wait" => V::Null,
        _ if strategy::saying(kind).is_some() => strategy::special(w, id, i, a, &line, source),
        _ => sign(w, id, i, a, &line, source),
    };
    if w.extra["version"] == 2 {
        strategy::council(w, id, i, a, &reference);
        if oracle {
            temples::answer(w, id, i, a, &reference);
            if a["spendVow"].yes() {
                ambitions::sacrifice(w, id, i, &reference);
            }
            voices::hear(w, id, i, a, &reference);
        }
    }
}

fn sign(w: &mut World, id: usize, i: usize, a: &V, line: &str, source: &str) -> V {
    let kind = a["kind"].s();
    let did = match kind {
        "rain" => "sends rain to",
        "banner" => "raises a banner in",
        "teach" => "teaches",
        "curse" => "withers",
        _ => unreachable!(),
    };
    let t = &w.towns[i];
    let cause = if kind == "rain" {
        first(&[&t.shortage, &t.disaster])
    } else {
        V::Null
    };
    let omen = event!(
        w,
        i,
        "divine",
        format!("{} {did} {}", w.gods[id]["name"].s(), t.name.as_str()),
        format!("“{line}” {} receives {}.", t.name.as_str(), a["effect"].s()),
        cause,
        json!({"god":id,"kind":kind,"speech":line,"source":source})
    );
    let old = &w.towns[i].omen;
    let other = old["god"].i();
    if old.yes()
        && (w.year as f64) - old["year"].n() <= 36.
        && other != id
        && !w.gods[other]["died"].yes()
    {
        let delta = if (kind == "curse") == (old["kind"] == "curse") {
            1.
        } else {
            -1.
        };
        let score = (w.gods[id]["relations"][other].n() + delta).clamp(-3., 3.);
        w.gods[id]["relations"][other] = json!(score);
        w.gods[other]["relations"][id] = json!(score);
    }
    let t = &mut w.towns[i];
    t.omen = omen.clone();
    merge(&mut t.omen, json!({"god":id,"kind":kind}));
    match kind {
        "rain" => {
            t.ward = 3;
            t.stress = 0;
            t.disaster = V::Null;
        }
        "banner" => {
            t.might = 6;
            t.records.fields["standard"] = t.omen.clone();
        }
        "teach" => t.study = 1,
        "curse" => {
            t.stress = 3;
            t.disaster = omen.clone();
            t.ward = 0;
        }
        _ => unreachable!(),
    }
    if kind != "curse" && roll(w, i, 38) < 0.45 {
        w.gods[id]["favorite"] = json!(w.towns[i].realm)
    }
    if w.extra["version"] == 2 {
        religion::interpret(w, i, id, &omen);
        return omen;
    }
    let mistaken = roll(w, i, 39) < 0.6;
    let name = w.gods[id]["name"].s().to_owned();
    let t = &w.towns[i];
    let shrine = if mistaken { FAITHS[t.origin] } else { &name };
    w.towns[i].shrine = json!(shrine);
    if mistaken {
        let event = w.events.last_mut().unwrap();
        event["text"] = json!(format!(
            "{} Its priests credit {shrine}.",
            event["text"].s()
        ));
    }
    let t = &w.towns[i];
    if t.faith != shrine {
        event!(
            w,
            i,
            "faith",
            format!("{} turns to {shrine}", t.name.as_str()),
            format!(
                "Priests abandoned {}. They credited {shrine} with the sign sent by {name}.",
                t.faith.s()
            ),
            omen.clone(),
            V::Null
        );
        w.towns[i].faith = json!(shrine)
    }
    omen
}
