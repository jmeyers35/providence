use crate::*;

fn domain_gift(domain: &str) -> &'static str {
    match domain {
        "Harvest" | "Hearth" | "Tides" => "rain",
        "Wisdom" => "teach",
        "Dominion" => "banner",
        _ => "",
    }
}

fn command(god: &V) -> (&'static str, &'static str) {
    match god["domain"].s() {
        "Harvest" | "Tides" => ("restore", "Leave seed in the ground to renew the soil."),
        "Dominion" | "Night" => ("testify", "Give the priesthood a voice at court."),
        _ => (
            "share",
            "Give a quarter of the shrine silver to the poorest neighbor.",
        ),
    }
}

fn agenda(w: &World, town: &Town) -> &'static str {
    match w.extra["faiths"][town.records.fields["priest"]["faith"].s()]["doctrine"].s() {
        "Hospitality" | "Sanctuary" => "relief",
        "Covenant" => "court",
        _ if town.capital => "court",
        _ => "missions",
    }
}

pub fn init_temples(w: &mut World) {
    for i in 0..w.towns.len() {
        let town = &w.towns[i];
        w.towns[i].records.fields["temple"] = json!({
            "faith":town.records.fields["priest"]["faith"],"treasury":0,
            "influence":town.records.fields["priest"]["authority"],"agenda":agenda(w,town),
            "prayer":null,"law":null,"last":null,"next":w.year
        });
    }
}

fn living(w: &World, p: &V) -> bool {
    let god = &w.gods[p["god"].i()];
    god["uid"].is_number() && god["uid"].n() == p["uid"].n() && god["died"].is_null()
}

fn mark(w: &mut World, t: usize, kind: &str, title: String, text: String, cause: V, extra: V) -> V {
    let reference = record(w, t, kind, title, text.clone(), cause, extra);
    w.towns[t].records.fields["temple"]["last"] =
        json!({"year":reference["year"],"id":reference["id"],"text":text});
    reference
}

fn petition(w: &mut World) {
    let interval = w.rules["interval"].n();
    let year = w.year as f64;
    if interval == 0.0 || year % (2.0 * interval) != 0.0 {
        return;
    }
    let mut best = None;
    for town in &w.towns {
        let temple = &town.records.fields["temple"];
        if temple["prayer"].yes() || temple["next"].n() > year {
            continue;
        }
        let court = &w.realms[town.realm];
        let need = town.shortage.yes() || town.stress != 0 || town.food < town.pop * 0.075;
        let frontier = town.near.iter().any(|&i| w.towns[i].realm != town.realm);
        let threat = town.capital
            && frontier
            && town.might == 0
            && (court["legitimacy"].n() < 54.0
                || w.extra["people"][court["leader"].i().to_string()]["grudge"].yes());
        let (kind, bonus) = if need && town.ward == 0 {
            ("rain", if town.shortage.yes() { 2.0 } else { 0.3 })
        } else if threat {
            ("banner", 1.6)
        } else if (town.tech as f64) < 5.0 && town.records.fields["priest"]["authority"].n() >= 50.0
        {
            ("teach", 0.0)
        } else {
            continue;
        };
        let t = town.id;
        let score = roll(w, t, 750) * 3.0 + bonus;
        if best.is_none_or(|(_, _, prev)| score > prev) {
            best = Some((t, kind, score));
        }
    }
    let Some((t, kind, _)) = best else { return };
    let town = &w.towns[t];
    let court = &w.realms[town.realm];
    let priest = &town.records.fields["priest"];
    let patron = &w.extra["faiths"][priest["faith"].s()]["patron"];
    let mut chosen = None;
    let mut living_count = 0;
    for god in w.gods.iter().filter(|g| g["died"].is_null()) {
        living_count += 1;
        let score = roll(w, god["uid"].i(), 751)
            + if domain_gift(god["domain"].s()) == kind {
                0.55
            } else {
                0.0
            }
            + if patron.is_number() && patron.i() == god["id"].i() {
                0.35
            } else {
                0.0
            }
            + town.records.fields["beliefs"][god["name"].s()].n();
        if chosen.is_none_or(|(_, prev)| score > prev) {
            chosen = Some((god, score))
        }
    }
    let Some((god, _)) = chosen else { return };
    let name = town.name.as_str();
    let mut extra =
        json!({"god":god["id"],"kind":"petition","request":kind,"faith":priest["faith"]});
    let (speaker, text, cause) = match kind {
        "rain" => {
            let text = if town.stress != 0 {
                format!("Send rain to {name}. The wells still run dry.")
            } else {
                format!("Feed us before another winter empties the granaries of {name}.")
            };
            let cause = first(&[
                &town.shortage,
                &town.disaster,
                &town.records.fields["infection"],
            ]);
            (format!("The families of {name}"), text, cause)
        }
        "banner" => {
            extra["person"] = court["leader"].clone();
            (
                format!("{} of House {}", court["ruler"].s(), court["dynasty"].s()),
                format!(
                    "Raise your banner over {name} and guard the frontier of {}.",
                    court["name"].s()
                ),
                w.extra["people"][court["leader"].i().to_string()]["grudge"].clone(),
            )
        }
        _ => (
            priest["name"].s().to_owned(),
            format!("Show the farmers of {name} how to raise another harvest on these fields."),
            V::Null,
        ),
    };
    let title = format!(
        "{speaker} petition{} {}",
        if kind == "rain" { "" } else { "s" },
        god["name"].s()
    );
    let until = year + f64::from(living_count + 1) * interval;
    let prayer = json!({"god":god["id"],"uid":god["uid"],"name":god["name"],"speaker":speaker,
        "kind":kind,"text":text,"until":until});
    let mut reference = record(w, t, "prayer", title, format!("“{text}”"), cause, extra);
    merge(&mut reference, prayer);
    w.towns[t].records.fields["temple"]["prayer"] = reference;
    w.towns[t].records.fields["temple"]["next"] = json!(until + 12.0);
}

pub(crate) fn answers(god: &V, prayer: &V, action: &V) -> bool {
    if !prayer.yes() || prayer["uid"].n() != god["uid"].n() {
        return false;
    }
    let kind = match action["kind"].s() {
        "gift" => domain_gift(god["domain"].s()),
        "miracle" => "rain",
        kind => kind,
    };
    kind == prayer["kind"].s()
}

pub fn answer(w: &mut World, g: usize, t: usize, a: &V, reference: &V) {
    let god = &w.gods[g];
    let town = &w.towns[t];
    let prayer = &town.records.fields["temple"]["prayer"];
    if !reference.yes() || !answers(god, prayer, a) {
        return;
    }
    let name = god["name"].s().to_owned();
    let title = format!("{name} answers {}", town.name.as_str());
    let text = format!(
        "{} asked for help in year {}. The shrine honors {name} for hearing the plea.",
        prayer["speaker"].s(),
        prayer["year"].n()
    );
    let cause = prayer.clone();
    let answer = mark(
        w,
        t,
        "prayer",
        title,
        text,
        cause,
        json!({"kind":"answer","god":g,"act":reference["id"]}),
    );
    let shrine = &mut w.towns[t].records.fields["temple"];
    shrine["prayer"] = V::Null;
    shrine["influence"] = json!((shrine["influence"].n() + 9.0).clamp(0.0, 100.0));
    religion::blend(
        w,
        t,
        &json!({(name):1}),
        0.11,
        "The petition was heard.",
        &answer,
    );
}

pub fn temple_bids(w: &World, g: usize, bids: &mut Vec<V>) {
    let god = &w.gods[g];
    for bid in bids.iter_mut() {
        let p = &w.towns[bid["target"].i()].records.fields["temple"]["prayer"];
        if answers(god, p, bid) {
            bid["score"] = json!(
                bid["score"].n()
                    + if god["temper"] == "Merciful" {
                        9.0
                    } else {
                        5.5
                    }
            );
            bid["effect"] = json!(format!("{} (answers prayer)", bid["effect"].s()));
        }
    }
    if god["power"].n() < 2.0 {
        return;
    }
    let mut best = None;
    for town in &w.towns {
        if town.records.fields["temple"]["law"].yes() {
            continue;
        }
        let t = town.id;
        let score = 1.4
            + roll(w, t, 752) * 3.9
            + town.records.fields["beliefs"][god["name"].s()].n() * 2.2
            + if god["favorite"].i() == town.realm {
                0.8
            } else {
                0.0
            }
            + if god["temper"] == "Proud" { 1.0 } else { 0.0 };
        if best.is_none_or(|(_, prev)| score > prev) {
            best = Some((t, score))
        }
    }
    if let Some((t, score)) = best {
        bids.push(
            json!({"kind":"command","target":t,"cost":2,"effect":command(god).1,"score":score}),
        );
    }
}

pub fn temple_prompt(w: &World, g: usize) -> String {
    let uid = w.gods[g]["uid"].n();
    let mut lines = Vec::new();
    for town in &w.towns {
        let p = &town.records.fields["temple"]["prayer"];
        if p.yes() && p["uid"].n() == uid {
            lines.push(format!(
                "Prayer at {} ({}), {} seeks {} by {}.",
                town.name.as_str(),
                town.id,
                p["speaker"].s(),
                p["kind"].s(),
                p["until"].n()
            ));
        }
    }
    lines.join(" ").chars().take(330).collect()
}

pub fn temple_act(w: &mut World, g: usize, t: usize, _action: &V, speech: &str, source: &str) -> V {
    let god = &w.gods[g];
    let (code, text) = command(god);
    let until = (w.year as f64) + 6.0;
    let title = format!(
        "{} lays a charge on {}",
        god["name"].s(),
        w.towns[t].name.as_str()
    );
    let reference = record(
        w,
        t,
        "command",
        title,
        format!("“{speech}” {text} The court must decide by year {until}."),
        V::Null,
        json!({"kind":"command","god":g,"source":source,"speech":speech}),
    );
    let god = &w.gods[g];
    let mut law = reference.clone();
    merge(
        &mut law,
        json!({"god":g,"uid":god["uid"],"name":god["name"],"text":text,"until":until,"code":code}),
    );
    w.towns[t].records.fields["temple"]["law"] = law;
    reference
}

fn aid(w: &mut World, t: usize, n: usize) -> f64 {
    if w.rules["alms"] == false || !w.rules["trade"].yes() {
        return 0.0;
    }
    let town = &mut w.towns[t];
    let amount = (town.records.fields["temple"]["treasury"].n() / 4.0).floor();
    if amount == 0.0 {
        return 0.0;
    }
    town.records.fields["temple"]["treasury"] =
        json!(town.records.fields["temple"]["treasury"].n() - amount);
    let gift =
        json!({"from":t,"to":n,"value":amount,"faith":town.records.fields["temple"]["faith"]});
    for (i, delta) in [(t, -amount), (n, amount)] {
        let market = w.towns[i].market_mut();
        market.cash += delta;
        market.alms += delta;
    }
    w.extra["economy"]["gifts"].list().push(gift);
    amount
}

fn poor_neighbor(w: &World, t: usize) -> Option<usize> {
    let net = |i: usize| {
        let town = &w.towns[i];
        (town.market().cash - town.market().debt) / town.pop
    };
    w.towns[t]
        .near
        .iter()
        .copied()
        .min_by(|&a, &b| net(a).total_cmp(&net(b)))
}

fn obey(w: &mut World, t: usize, code: &str) -> Option<String> {
    match code {
        "restore" => {
            let town = &mut w.towns[t];
            let seed = town.food.min((town.pop * 0.05).ceil());
            if seed == 0.0 {
                return None;
            }
            town.food -= seed;
            town.soil = (town.soil + 0.1).min(1.0);
            Some(format!(
                "Farmers set aside {seed} rations as seed and tended the soil."
            ))
        }
        "share" => {
            let n = poor_neighbor(w, t)?;
            let amount = aid(w, t, n);
            (amount != 0.0).then(|| {
                format!(
                    "The priests sent {amount} silver to {}.",
                    w.towns[n].name.as_str()
                )
            })
        }
        _ => {
            let r = w.towns[t].realm;
            let priest = &mut w.towns[t].records.fields["priest"];
            priest["authority"] = json!((priest["authority"].n() + 18.0).clamp(0.0, 100.0));
            Some(format!(
                "{} gave {} a seat beside the throne.",
                w.realms[r]["ruler"].s(),
                w.towns[t].records.fields["priest"]["name"].s()
            ))
        }
    }
}

fn adjudicate(w: &mut World, t: usize) {
    let town = &w.towns[t];
    let shrine = &town.records.fields["temple"];
    let law = shrine["law"].clone();
    let r = town.realm;
    let court = &w.realms[r];
    let support = town.records.fields["beliefs"][law["name"].s()].n();
    let backing = 0.12
        + support * 0.57
        + shrine["influence"].n() / 250.0
        + if court["government"] == "Theocracy" {
            0.19
        } else {
            0.0
        };
    let accept = roll(w, t, 755);
    let effect = if accept < backing {
        obey(w, t, law["code"].s())
    } else {
        None
    };
    let (kind, verb, delta, effect) = if let Some(text) = effect {
        let court = &mut w.realms[r];
        court["legitimacy"] = json!((court["legitimacy"].n() + 3.0).clamp(0.0, 100.0));
        ("obedience", "obeys", 1.0, text)
    } else if accept < backing + 0.19 {
        let town = &mut w.towns[t];
        town.records.fields["temple"]["influence"] =
            json!((town.records.fields["temple"]["influence"].n() + 12.0).clamp(0.0, 100.0));
        ("interpretation","reinterprets",0.0,format!("{} declared that a public vigil would meet the charge. The shrine gained influence.",town.records.fields["priest"]["name"].s()))
    } else {
        let priest = &mut w.towns[t].records.fields["priest"];
        priest["authority"] = json!((priest["authority"].n() - 8.0).clamp(0.0, 100.0));
        let court = &mut w.realms[r];
        court["legitimacy"] = json!((court["legitimacy"].n() - 5.0).clamp(0.0, 100.0));
        (
            "defiance",
            "defies",
            -1.0,
            format!(
                "{} refused to carry out the decree. The dispute weakened the court.",
                court["ruler"].s()
            ),
        )
    };
    let faith = w.towns[t].records.fields["temple"]["faith"].s().to_owned();
    let mut extra = json!({"kind":kind});
    if living(w, &law) {
        let g = law["god"].i();
        let attitudes = &mut w.gods[g]["attitudes"];
        attitudes[&faith] = json!((attitudes[&faith].n() + delta).clamp(-3.0, 3.0));
        extra["god"] = json!(g);
    }
    extra["faith"] = json!(faith);
    let name = law["name"].s().to_owned();
    let title = format!("{} {verb} {name}", w.towns[t].name.as_str());
    let reference = mark(w, t, "command", title, effect, law, extra);
    if kind == "obedience" && w.extra["faiths"][&name].yes() {
        religion::blend(
            w,
            t,
            &json!({(name):1}),
            0.07,
            "The court honored the decree.",
            &reference,
        );
    }
    w.towns[t].records.fields["temple"]["law"] = V::Null;
}

fn ministry(w: &mut World, t: usize) {
    let town = &w.towns[t];
    let plan = agenda(w, town);
    let priest = &town.records.fields["priest"];
    let changed = town.records.fields["temple"]["faith"] != priest["faith"];
    let adherents = town.records.fields["beliefs"][priest["faith"].s()].n();
    let cash = town.market().cash;
    let pop = town.pop;
    let gifts = (cash.min(pop) * adherents * 0.012).floor();
    let treasury = (cash * 0.35)
        .floor()
        .min(town.records.fields["temple"]["treasury"].n() + gifts);
    let weight =
        0.5 * priest["authority"].n() + 35.0 * adherents + (100.0 * treasury / pop).min(15.0);
    if changed {
        w.towns[t].records.fields["temple"]["faith"] = priest["faith"].clone();
    }
    let shrine = &mut w.towns[t].records.fields["temple"];
    let mut influence = shrine["influence"].n();
    if changed {
        influence = (influence / 2.0).round()
    }
    shrine["agenda"] = json!(plan);
    shrine["treasury"] = json!(treasury);
    shrine["influence"] =
        json!((influence + (weight.round() - influence).clamp(-1.0, 1.0)).clamp(0.0, 100.0));
    let p = &w.towns[t].records.fields["temple"]["prayer"];
    if p.yes() && ((w.year as f64) >= p["until"].n() || !living(w, p)) {
        let mut extra = json!({"kind":"silence"});
        let result = if living(w, p) {
            extra["god"] = p["god"].clone();
            "No answer came."
        } else {
            "The god died before an answer came."
        };
        let title = format!("Silence at {}", w.towns[t].name.as_str());
        let text = format!(
            "{} waited for {}. {result} The shrine lost influence.",
            p["speaker"].s(),
            p["name"].s()
        );
        let cause = p.clone();
        mark(w, t, "prayer", title, text, cause, extra);
        let shrine = &mut w.towns[t].records.fields["temple"];
        shrine["prayer"] = V::Null;
        shrine["influence"] = json!((shrine["influence"].n() - 10.0).clamp(0.0, 100.0));
    }
    let law = &w.towns[t].records.fields["temple"]["law"];
    if law.yes() && (w.year as f64) >= law["until"].n() {
        adjudicate(w, t)
    }
}

fn politics(w: &mut World) {
    let mut eligible = Vec::new();
    for town in &w.towns {
        let shrine = &town.records.fields["temple"];
        let cost = (0.025 * town.pop).ceil();
        if shrine["influence"].n() >= 50.0 && shrine["treasury"].n() >= cost && !shrine["law"].yes()
        {
            let t = town.id;
            let weight = shrine["influence"].n() + roll(w, t, 758) * 42.0;
            eligible.push((t, cost, weight));
        }
    }
    eligible.sort_by(|a, b| b.2.total_cmp(&a.2));
    for (t, cost, _) in eligible {
        let town = &w.towns[t];
        let shrine = &town.records.fields["temple"];
        let faith = shrine["faith"].s().to_owned();
        let priest = town.records.fields["priest"]["name"].s().to_owned();
        let (kind, text, cause, other) = match shrine["agenda"].s() {
            "relief" => {
                let Some(n) = poor_neighbor(w, t) else {
                    continue;
                };
                let neighbor = &w.towns[n];
                if neighbor.market().cash >= neighbor.pop * 0.38 && neighbor.market().debt == 0. {
                    continue;
                }
                let gift = aid(w, t, n);
                if gift == 0.0 {
                    continue;
                }
                let neighbor = &w.towns[n];
                (
                    "relief",
                    format!(
                        "{priest} sent {gift} silver from the shrine of {faith} to the poor of {}.",
                        neighbor.name.as_str()
                    ),
                    neighbor.market().note.clone(),
                    Some(n),
                )
            }
            "court" => {
                let r = town.realm;
                let same = w.towns[w.realms[r]["capital"].i()].faith == faith;
                w.towns[t].records.fields["priest"]["authority"] =
                    json!((town.records.fields["priest"]["authority"].n() + 9.0).clamp(0.0, 100.0));
                let court = &mut w.realms[r];
                let (delta, stance, result) = if same {
                    (6.0, "endorse", "gained")
                } else {
                    (-8.0, "condemn", "lost")
                };
                court["legitimacy"] = json!((court["legitimacy"].n() + delta).clamp(0.0, 100.0));
                ("court",format!("{priest} paid local scribes {cost} silver to {stance} {}. The court {result} legitimacy.",court["ruler"].s()),court["decree"].clone(),None)
            }
            _ => {
                if town.records.fields["beliefs"][&faith].n() > 0.9 {
                    continue;
                }
                ("mission",format!("{priest} spent {cost} silver on local festivals to win converts to {faith}."),V::Null,None)
            }
        };
        let shrine = &mut w.towns[t].records.fields["temple"];
        if kind != "relief" {
            shrine["treasury"] = json!(shrine["treasury"].n() - cost)
        }
        shrine["influence"] = json!(shrine["influence"].n() - 14.0);
        let mut extra = json!({"kind":kind,"faith":faith});
        if let Some(n) = other {
            extra["other"] = json!(n)
        }
        let title = format!("{faith} intervenes in {}", w.towns[t].name.as_str());
        let reference = mark(w, t, "church", title, text, cause, extra);
        if kind == "mission" {
            religion::blend(
                w,
                t,
                &json!({(faith):1}),
                0.14,
                "The festivals drew new worshippers.",
                &reference,
            );
        }
        return;
    }
}

pub fn temple_year(w: &mut World) {
    for t in 0..w.towns.len() {
        ministry(w, t)
    }
    if w.year.is_multiple_of(9) {
        politics(w)
    }
    petition(w);
}
