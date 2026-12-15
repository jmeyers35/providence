use crate::*;

pub fn saying(kind: &str) -> Option<&'static str> {
    match kind {
        "offer" => Some("Share the cost of the granary and swear to spare this valley."),
        "counter" => Some("I can promise grain, but another town needs it first."),
        "accept" => Some("I will seal my share of grain beside yours."),
        "refuse" => Some("Your price is too high. I keep my freedom."),
        "claim" => Some("Read the sign again. It was my hand that answered."),
        _ => None,
    }
}

fn holdings(w: &V, id: usize) -> usize {
    w["towns"]
        .arr()
        .iter()
        .filter(|t| t["realm"].i() == id)
        .count()
}

fn cycle(w: &V) -> usize {
    w["gods"].arr().iter().filter(|g| !g["died"].yes()).count() * w["rules"]["interval"].i()
}

fn remember(g: &mut V, reference: &V, site: usize, text: &str) {
    let mut vow = reference.clone();
    vow["site"] = json!(site);
    vow["text"] = json!(text);
    let vows = g["vows"].list();
    vows.push(vow);
    if vows.len() > 5 {
        vows.remove(0);
    }
}

fn relation(w: &mut V, g: usize, other: usize, delta: f64) {
    let value = (w["gods"][g]["relations"][other].n() + delta).clamp(-3.0, 3.0);
    w["gods"][other]["relations"][g] = json!(value);
    w["gods"][g]["relations"][other] = json!(value);
}

fn sentiment(g: &mut V, faith: &str, delta: f64) {
    g["attitudes"][faith] = json!((g["attitudes"][faith].n() + delta).clamp(-3.0, 3.0));
}

fn score_town(w: &V, g: &V, t: &V) -> f64 {
    let favorite = t["realm"].i() == g["favorite"].i();
    let base = roll(w, t["id"].i(), 370 + g["id"].i()) + if favorite { 0.6 } else { 0.0 };
    match g["domain"].s() {
        "Harvest" | "Tides" | "Hearth" => {
            base + f64::from(t["shortage"].yes()) * 3.0 + t["stress"].n()
                - t["food"].n() / t["pop"].n()
        }
        "Dominion" => {
            base + f64::from(favorite) * 4.0
                + f64::from(
                    t["near"]
                        .arr()
                        .iter()
                        .any(|i| w["towns"][i.i()]["realm"].i() != t["realm"].i()),
                )
        }
        _ => {
            base + (5.0 - t["tech"].n()) * 2.0
                + if t["claim"]["god"].as_f64() == Some(g["id"].n()) {
                    0.5
                } else {
                    0.0
                }
        }
    }
}

pub fn plan(w: &V, g: usize) -> V {
    let god = &w["gods"][g];
    let towns = w["towns"].arr();
    let (_, t) = towns
        .iter()
        .map(|t| (score_town(w, god, t), t))
        .max_by(|a, b| a.0.total_cmp(&b.0))
        .unwrap();
    let name = t["name"].s();
    let realm = &w["realms"][t["realm"].i()];
    let since = w["year"].i();
    let until = since + cycle(w) * 3
        - if since == w["epoch"].i() {
            g * w["rules"]["interval"].i()
        } else {
            0
        };
    let mut objective = json!({"site":t["id"],"since":since,"until":until,"progress":0});
    let details = match god["domain"].s() {
        "Harvest" | "Tides" | "Hearth" => {
            let target = ((until - since) as f64 * 0.85).ceil();
            json!({"kind":"harvest","aim":format!("Keep {name} fed for {target} years."),"target":target,"unit":"years fed"})
        }
        "Dominion" => {
            let progress = holdings(w, realm["id"].i());
            let target = (progress + 1).min(towns.len());
            json!({"kind":"rule","realm":realm["id"],"aim":format!("See {} hold {target} towns in year {until}.",realm["name"].s()),
                "target":target,"progress":progress,"unit":"towns"})
        }
        domain if domain != "Night" && t["tech"].i() < 5 => {
            let target = (t["tech"].i() + 2).min(5);
            let ordinal = ["first", "second", "third", "fourth", "fifth"][target - 1];
            json!({"kind":"school","aim":format!("Bring {name} to its {ordinal} farming discovery."),
                "target":target,"progress":t["tech"],"unit":"discoveries"})
        }
        _ => {
            json!({"kind":"witness","aim":format!("Win a quarter of {name} for the worship of {}.",god["name"].s()),
            "target":25,"progress":(t["beliefs"][god["name"].s()].n()*100.0).floor(),"unit":"percent of town"})
        }
    };
    merge(&mut objective, details);
    objective
}

pub fn init_strategy(w: &mut V) {
    w["pacts"] = json!([]);
    for g in 0..w["gods"].arr().len() {
        let mut attitudes = json!({});
        let name = w["gods"][g]["name"].s();
        for t in w["towns"].arr() {
            let claim = &t["claim"];
            if claim["god"].as_f64() == Some(g as f64) {
                let credit = claim["credit"].s();
                let change = if credit == name { 1.0 } else { -1.0 };
                attitudes[credit] = json!((attitudes[credit].n() + change).clamp(-3.0, 3.0));
            }
        }
        w["gods"][g]["vows"] = json!([]);
        w["gods"][g]["attitudes"] = attitudes;
        w["gods"][g]["plan"] = if w["rules"]["interval"].yes() {
            plan(w, g)
        } else {
            V::Null
        };
        w["gods"][g]["nextOffer"] = w["year"].clone();
    }
}

fn partner(w: &V, g: usize, t: &V) -> Option<usize> {
    let god = &w["gods"][g];
    let mut best_score = f64::NEG_INFINITY;
    let mut best = None;
    for peer in w["gods"].arr() {
        let id = peer["id"].i();
        if id == g || peer["died"].yes() {
            continue;
        }
        let score = god["relations"][id].n()
            + f64::from(peer["favorite"].i() == t["realm"].i())
            + roll(w, id, 384);
        if score > best_score {
            best_score = score;
            best = Some(id);
        }
    }
    best
}

fn pact_for(w: &V, g: usize) -> Option<usize> {
    w["pacts"]
        .arr()
        .iter()
        .position(|p| p["to"].i() == g || p["from"].i() == g)
}

pub fn strategize(w: &V, g: usize, bids: &mut Vec<V>) {
    let god = &w["gods"][g];
    let p = &god["plan"];
    let site = p["site"].i();
    let pact = pact_for(w, g).map_or(&V::Null, |i| &w["pacts"][i]);
    for bid in bids.iter_mut() {
        let t = &w["towns"][bid["target"].i()];
        let kind = bid["kind"].s();
        let feeling = god["attitudes"][t["faith"].s()].n();
        let mut score = bid["score"].n() + feeling * if kind == "curse" { -0.6 } else { 0.35 };
        if t["id"].i() == site
            && (matches!((p["kind"].s(), kind), ("harvest" | "witness", "rain"))
                || (p["kind"] == "school" && kind == "teach" && t["tech"].i() < p["target"].i()))
        {
            score += 2.5;
        }
        if p["kind"] == "rule" && t["realm"].i() == p["realm"].i() && kind == "banner" {
            score += 2.0;
        }
        if pact["status"] == "sworn"
            && t["id"].i() == pact["site"].i()
            && matches!(kind, "curse" | "banner")
        {
            let lost = t["realm"].i() != pact["realm"].i();
            let retaliation = lost
                && kind == "curse"
                && (god["domain"] == "Dominion" || god["favorite"].i() == pact["realm"].i());
            let backing = lost && kind == "banner" && god["favorite"].i() == t["realm"].i();
            score += if retaliation || backing { 6.0 } else { -5.0 };
            bid["effect"] = json!(format!(
                "{}. Break oath, lose one power and forfeit the granary",
                bid["effect"].s()
            ));
        }
        bid["score"] = json!(score);
    }
    let mut bid = |kind: &str,
                   target: usize,
                   score: f64,
                   effect: String,
                   peer: Option<usize>,
                   cost: usize| {
        if god["power"].n() >= cost as f64 {
            let mut proposal =
                json!({"kind":kind,"target":target,"score":score,"effect":effect,"cost":cost});
            if let Some(id) = peer {
                proposal["peer"] = json!(id);
            }
            bids.push(proposal);
        }
    };
    for t in w["towns"].arr() {
        let claim = &t["claim"];
        let credit = claim["credit"].s();
        if claim["god"].as_f64() != Some(g as f64)
            || credit == god["name"].s()
            || claim["disputed"].yes()
            || w["year"].n() + 1.0 - claim["year"].n() > 120.0
            || !w["faiths"][credit].yes()
        {
            continue;
        }
        let anger = -god["attitudes"][credit].n();
        let id = t["id"].i();
        let score = 2.0
            + anger * 0.75
            + roll(w, id, 389) * 3.0
            + if p["kind"] == "witness" && site == id {
                3.0
            } else {
                0.0
            };
        bid(
            "claim",
            id,
            score,
            format!(
                "Challenge {credit} over your sign of year {}",
                claim["year"].i()
            ),
            None,
            2,
        );
    }
    if pact["status"] == "offered" && pact["to"].i() == g {
        let other = pact["from"].i();
        let name = w["gods"][other]["name"].s();
        let id = pact["site"].i();
        let t = &w["towns"][id];
        let trust = god["relations"][other].n()
            + f64::from(t["realm"].i() == god["favorite"].i())
            + f64::from(t["shortage"].yes());
        let rivals = god["domain"] == "Dominion" && p["realm"].as_f64() == Some(t["realm"].n());
        let willing = trust + roll(w, id, 388) * 2.0 > if rivals { 1.75 } else { 0.4 };
        bid(
            "accept",
            id,
            if willing { 15.0 } else { 12.0 },
            format!("Swear to {name}. {}", pact["terms"].s()),
            None,
            2,
        );
        bid(
            "refuse",
            id,
            if willing { 12.0 } else { 15.0 },
            format!("Reject {name} and lose trust"),
            Some(other),
            1,
        );
        if !pact["revised"].yes() && site != id {
            bid(
                "counter",
                site,
                if !willing && trust >= 0.0 { 16.0 } else { 12.0 },
                format!(
                    "Promise the same terms to {name} only at {}",
                    w["towns"][site]["name"].s()
                ),
                Some(other),
                2,
            );
        }
    }
    if w["pacts"].arr().is_empty() && god["nextOffer"].n() <= w["year"].n() + 1.0 {
        let t = &w["towns"][site];
        if let Some(peer) = partner(w, g, t) {
            let urgency = f64::from(t["stress"].n() > 0.0 || t["shortage"].yes());
            let score =
                2.0 + roll(w, site, 390) * 4.5 + urgency + god["relations"][peer].n() * 0.25;
            bid(
                "offer",
                site,
                score,
                format!(
                    "Ask {} to share a granary and ban banners and curses here",
                    w["gods"][peer]["name"].s()
                ),
                Some(peer),
                2,
            );
        }
    }
}

pub fn strategy_prompt(w: &V, g: usize) -> String {
    let god = &w["gods"][g];
    let p = &god["plan"];
    let mut lines = vec![format!(
        "Goal by {}. {} Site {}, {}/{} {}.",
        p["until"].n(),
        p["aim"].s(),
        p["site"].i(),
        p["progress"].n(),
        p["target"].n(),
        p["unit"].s()
    )];
    if let Some(i) = pact_for(w, g) {
        let pact = &w["pacts"][i];
        lines.push(format!(
            "Pact {}, {} to {} at {} through {}. {}",
            pact["status"].s(),
            w["gods"][pact["from"].i()]["name"].s(),
            w["gods"][pact["to"].i()]["name"].s(),
            pact["site"].i(),
            pact["until"].n(),
            pact["terms"].s()
        ));
    }
    let mut ties: Vec<_> = god["attitudes"]
        .as_object()
        .unwrap()
        .iter()
        .filter(|(_, v)| v.yes())
        .collect();
    ties.sort_by(|a, b| b.1.n().abs().total_cmp(&a.1.n().abs()));
    if !ties.is_empty() {
        let list = ties
            .iter()
            .take(3)
            .map(|(name, v)| format!("{name} {}", v.n()))
            .collect::<Vec<_>>()
            .join(", ");
        lines.push(format!("Faith affinity {list}."));
    }
    if let Some(vow) = god["vows"].arr().last().filter(|v| v["text"].yes()) {
        lines.push(vow["text"].s().to_owned());
    }
    lines.join("\n").chars().take(450).collect()
}

fn close_pact(w: &mut V, index: usize) {
    let pact = w["pacts"].list().remove(index);
    let next = w["year"].i() + cycle(w);
    for id in [pact["from"].i(), pact["to"].i()] {
        w["gods"][id]["nextOffer"] = json!(next);
    }
}

pub fn special(w: &mut V, g: usize, t: usize, action: &V, speech: &str, source: &str) -> V {
    let kind = action["kind"].s();
    let name = w["gods"][g]["name"].s();
    let town = &w["towns"][t];
    let place = town["name"].s();
    if kind == "claim" {
        let credit = town["claim"]["credit"].s().to_owned();
        let text = format!("{name} challenges the priests of {credit} in {place}.");
        let reference = event!(
            w,
            t,
            "dispute",
            format!("{name} claims the sign at {place}"),
            format!("“{speech}” {text}"),
            town["claim"].clone(),
            json!({"god":g,"kind":kind,"speech":speech,"source":source,"faith":credit})
        );
        remember(&mut w["gods"][g], &reference, t, &text);
        religion::claim_faith(w, t, g, &reference);
        sentiment(&mut w["gods"][g], &credit, -1.0);
        return reference;
    }
    let year = w["year"].i();
    let period = cycle(w);
    let (peer, terms, text, cause) = if kind == "offer" {
        let peer = action["peer"].i();
        let terms = format!(
            "Store grain for {} years. Neither god may send a banner or curse here.",
            period * 2
        );
        let text = format!(
            "{name} asks {} to protect {place}.",
            w["gods"][peer]["name"].s()
        );
        let cause = if town["shortage"].is_null() {
            town["disaster"].clone()
        } else {
            town["shortage"].clone()
        };
        (peer, terms, text, cause)
    } else {
        let pact = &w["pacts"][pact_for(w, g).unwrap()];
        let peer = pact["from"].i();
        let other = w["gods"][peer]["name"].s();
        let text = match kind {
            "counter" => format!(
                "{name} asks {other} to spare {place} instead of {}.",
                w["towns"][pact["site"].i()]["name"].s()
            ),
            "accept" => format!("{name} swears to protect {place} with {other}."),
            _ => format!("{name} refuses to protect {place} with {other}."),
        };
        (peer, pact["terms"].s().to_owned(), text, pact.clone())
    };
    let detail = if kind == "refuse" {
        "The granary will stand empty."
    } else {
        &terms
    };
    let reference = record(
        w,
        t,
        "pact",
        text.clone(),
        format!("“{speech}” {detail}"),
        cause,
        json!({"god":g,"peer":peer,"kind":kind,"speech":speech,"source":source}),
    );
    for id in [g, peer] {
        remember(&mut w["gods"][id], &reference, t, &text);
    }
    if kind == "offer" {
        let mut offer = reference.clone();
        merge(
            &mut offer,
            json!({"from":g,"to":peer,"site":t,"status":"offered","until":year+period,"terms":terms}),
        );
        w["pacts"].list().push(offer);
        return reference;
    }
    let index = pact_for(w, g).unwrap();
    let changes = match kind {
        "counter" => json!({"from":g,"to":peer,"site":t,"revised":true,"until":year+period}),
        "accept" => {
            relation(w, g, peer, 1.0);
            json!({"status":"sworn","realm":w["towns"][t]["realm"],"until":year+period*2,"grain":(w["towns"][t]["pop"].n()*0.45).round()})
        }
        _ => {
            relation(w, g, peer, -1.0);
            close_pact(w, index);
            return reference;
        }
    };
    let pact = &mut w["pacts"][index];
    merge(pact, reference.clone());
    merge(pact, changes);
    reference
}

pub fn council(w: &mut V, g: usize, t: usize, action: &V, reference: &V) {
    if !reference.yes() {
        return;
    }
    let claim = &w["towns"][t]["claim"];
    if claim["id"].as_f64() == Some(reference["id"].n()) && claim["god"].as_f64() == Some(g as f64)
    {
        let credit = claim["credit"].s().to_owned();
        let change = if credit == w["gods"][g]["name"].s() {
            1.0
        } else {
            -1.0
        };
        sentiment(&mut w["gods"][g], &credit, change);
        let patron = &w["faiths"][&credit]["patron"];
        if !patron.is_null() && patron.i() != g && !w["gods"][patron.i()]["died"].yes() {
            let other = patron.i();
            relation(w, g, other, -1.0);
        }
    }
    let p = &w["gods"][g]["plan"];
    let kind = action["kind"].s();
    let realm = w["towns"][t]["realm"].i();
    if (p["kind"] == "rule" && p["realm"].i() == realm && kind == "banner")
        || (p["site"].i() == t
            && matches!(
                (p["kind"].s(), kind),
                ("harvest", "rain") | ("school", "teach") | ("witness", "claim")
            ))
    {
        w["gods"][g]["plan"]["cause"] = reference.clone();
    }
    let Some(index) = pact_for(w, g) else { return };
    let pact = &w["pacts"][index];
    if pact["status"] != "sworn" || pact["site"].i() != t || !matches!(kind, "curse" | "banner") {
        return;
    }
    let peer = if pact["from"].i() == g {
        pact["to"].i()
    } else {
        pact["from"].i()
    };
    let god = w["gods"][g]["name"].s();
    let held = if realm == pact["realm"].i() {
        String::new()
    } else {
        format!(", now held by {}", w["realms"][realm]["name"].s())
    };
    let text = format!(
        "{god} broke the oath to {} in {}{held}. The priests lost {} stored rations.",
        w["gods"][peer]["name"].s(),
        w["towns"][t]["name"].s(),
        pact["grain"].n()
    );
    let breach = event!(
        w,
        t,
        "pact",
        format!("{god} breaks the granary oath"),
        text.clone(),
        reference.clone(),
        json!({"god":g,"peer":peer,"kind":"breach","oath":pact["id"]})
    );
    for id in [g, peer] {
        remember(&mut w["gods"][id], &breach, t, &text);
    }
    relation(w, g, peer, -3.0);
    w["gods"][g]["power"] = json!((w["gods"][g]["power"].n() - 1.0).max(0.0));
    close_pact(w, index);
}

fn settle_pacts(w: &mut V) {
    let mut i = 0;
    while i < w["pacts"].arr().len() {
        let pact = &w["pacts"][i];
        let t = pact["site"].i();
        let (a, b) = (pact["from"].i(), pact["to"].i());
        let sworn = pact["status"] == "sworn";
        let town = &w["towns"][t];
        if sworn && pact["grain"].n() > 0.0 && (town["shortage"].yes() || town["stress"].yes()) {
            let sent = pact["grain"].n().min((town["pop"].n() * 0.15).ceil());
            w["towns"][t]["food"] = json!(town["food"].n() + sent);
            w["pacts"][i]["grain"] = json!(w["pacts"][i]["grain"].n() - sent);
            event!(
                w,
                t,
                "pact",
                format!("The oath feeds {}", w["towns"][t]["name"].s()),
                format!(
                    "{} and {} released {sent} rations for next year.",
                    w["gods"][a]["name"].s(),
                    w["gods"][b]["name"].s()
                ),
                w["pacts"][i].clone(),
                json!({"god":a,"peer":b,"kind":"relief"})
            );
        }
        if w["year"].n() < w["pacts"][i]["until"].n() {
            i += 1;
            continue;
        }
        let place = w["towns"][t]["name"].s();
        let from = w["gods"][a]["name"].s();
        let to = w["gods"][b]["name"].s();
        let (text, detail, kind) = if sworn {
            (
                format!("{from} and {to} kept their oath at {place}."),
                "The unused stores passed to the town.",
                "fulfilled",
            )
        } else {
            (
                format!("{to} gave no answer to {from} about {place}."),
                "The offer expired.",
                "expired",
            )
        };
        let reference = event!(
            w,
            t,
            "pact",
            text.clone(),
            detail,
            w["pacts"][i].clone(),
            json!({"god":a,"peer":b,"kind":kind})
        );
        if sworn {
            w["towns"][t]["food"] = json!(w["towns"][t]["food"].n() + w["pacts"][i]["grain"].n());
        }
        relation(w, a, b, if sworn { 1.0 } else { -1.0 });
        for id in [a, b] {
            remember(&mut w["gods"][id], &reference, t, &text);
        }
        close_pact(w, i);
    }
}

pub fn strategy_year(w: &mut V) {
    if !w["rules"]["interval"].yes() {
        return;
    }
    settle_pacts(w);
    for g in 0..w["gods"].arr().len() {
        if w["gods"][g]["died"].yes() {
            continue;
        }
        let expired: Vec<_> = w["gods"][g]["attitudes"]
            .as_object()
            .unwrap()
            .keys()
            .filter(|name| !w["faiths"][*name].yes())
            .cloned()
            .collect();
        for key in expired {
            w["gods"][g]["attitudes"]
                .as_object_mut()
                .unwrap()
                .shift_remove(&key);
        }
        let favorite = w["gods"][g]["favorite"].i();
        let site = w["gods"][g]["plan"]["site"].i();
        if w["realms"][favorite]["capital"].is_null() {
            w["gods"][g]["favorite"] = w["towns"][site]["realm"].clone();
        }
        let t = &w["towns"][site];
        let god = &w["gods"][g];
        let p = &god["plan"];
        let progress = match p["kind"].s() {
            "harvest" => p["progress"].n() + f64::from(!t["shortage"].yes()),
            "school" => t["tech"].n(),
            "rule" => holdings(w, p["realm"].i()) as f64,
            "witness" => (t["beliefs"][god["name"].s()].n() * 100.0).floor(),
            _ => p["progress"].n(),
        };
        if w["year"].n() < p["until"].n() {
            w["gods"][g]["plan"]["progress"] = json!(progress);
            continue;
        }
        let success = progress >= p["target"].n();
        let verb = if success {
            "keeps a vow at"
        } else {
            "falls short at"
        };
        let title = format!("{} {verb} {}", god["name"].s(), t["name"].s());
        let vow = format!("{title}. {}", p["aim"].s());
        let reference = event!(
            w,
            site,
            "divine",
            title,
            format!(
                "{} The tally was {progress} {}.",
                p["aim"].s(),
                p["unit"].s()
            ),
            p["cause"].clone(),
            json!({"god":g,"kind":"vow","success":success})
        );
        remember(&mut w["gods"][g], &reference, site, &vow);
        if success {
            w["gods"][g]["power"] = json!((w["gods"][g]["power"].n() + 1.0).min(7.0));
        } else {
            let faith = w["towns"][site]["faith"].s().to_owned();
            sentiment(&mut w["gods"][g], &faith, -1.0);
        }
        w["gods"][g]["plan"] = plan(w, g);
    }
}
