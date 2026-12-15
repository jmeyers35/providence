use crate::*;

pub fn init_soul(w: &mut World, g: usize) {
    merge(
        &mut w.gods[g],
        json!({"chosen":null,"grief":null,"letters":[],"recollections":[]}),
    );
}

pub(crate) fn recall(god: &mut V, reference: &V, t: usize, text: String, weight: usize) {
    let memories = god["recollections"].list();
    let mut memory = reference.clone();
    merge(&mut memory, json!({"site":t,"text":text,"weight":weight}));
    memories.push(memory);
    if memories.len() > 8 {
        let least = memories[..memories.len() - 1]
            .iter()
            .enumerate()
            .min_by_key(|(_, m)| m["weight"].i())
            .unwrap()
            .0;
        memories.remove(least);
    }
}

pub(crate) fn trust(w: &mut World, a: usize, b: usize, delta: f64) {
    let value = (w.gods[a]["relations"][b].n() + delta).clamp(-3.0, 3.0);
    w.gods[a]["relations"][b] = json!(value);
    w.gods[b]["relations"][a] = json!(value);
}

fn awaiting(w: &World, g: usize, year: usize) -> Option<usize> {
    w.gods[g]["letters"].arr().iter().position(|m| {
        m["pending"].yes()
            && (year as f64) - m["year"].n() <= 60.0
            && w.gods
                .iter()
                .any(|d| d["uid"].n() == m["sender"].n() && d["died"].is_null())
    })
}

fn helps(kind: &str) -> bool {
    matches!(kind, "gift" | "rain" | "teach" | "accept" | "offer")
}

fn influence(w: &World, god: &V, bids: &mut [V], inbox: Option<&V>) {
    let chosen = &god["chosen"];
    let person = &w.extra["people"][chosen["person"].i().to_string()];
    let grief = &god["grief"];
    for bid in bids {
        let town = &w.towns[bid["target"].i()];
        let r = town.realm;
        let kind = bid["kind"].s();
        let help = helps(kind);
        let mut score = bid["score"].n();
        if (person.yes()
            && person["realm"].i() == r
            && w.realms[r]["leader"].i() == person["id"].i())
            || (chosen["office"].yes() && chosen["site"].i() == town.id)
        {
            if help || kind == "banner" {
                score += if town.capital { 2.6 } else { 0.8 }
            }
            if kind == "curse" {
                score -= 6.0
            }
        }
        if grief.yes()
            && grief["site"].i() == town.id
            && (w.year as f64) - grief["year"].n() <= 72.0
        {
            if help {
                score += if god["temper"] == "Merciful" {
                    3.0
                } else {
                    -1.0
                }
            }
            if kind == "curse" && god["temper"] == "Jealous" {
                score += 4.0
            }
        }
        if let Some(letter) = inbox.filter(|m| m["site"].i() == town.id) {
            let defiant =
                letter["threat"].yes() && matches!(god["temper"].s(), "Proud" | "Jealous");
            if help {
                score += if defiant { -2.0 } else { 3.0 }
            }
            if matches!(kind, "banner" | "curse") {
                score += if defiant { 3.0 } else { -2.0 }
            }
        }
        bid["score"] = json!(score);
    }
}

fn impersonate(w: &mut World, g: usize, t: usize, peer: usize, speech: &str, source: &str) -> V {
    let name = w.gods[g]["name"].s().to_owned();
    let town = w.towns[t].name.as_str().to_owned();
    let other = w.gods[peer]["name"].s();
    let reference=event!(w,t,"deceit",format!("{name} borrows the voice of {other}"),
        format!("“{speech}” The voice blamed {other} for a natural drought in {town}. The households heard a divine confession."),
        w.towns[t].disaster.clone(),json!({"god":g,"peer":peer,"kind":"mask","speech":speech,"source":source}));
    if w.extra["pantheon"].is_number() {
        knowledge::investigate(w, t, &reference, "mask", peer, Some(g));
    } else {
        let mut false_voice = reference.clone();
        merge(
            &mut false_voice,
            json!({"liar":w.gods[g]["uid"],"peer":w.gods[peer]["uid"],"old":w.towns[t].disaster["id"]}),
        );
        w.towns[t].records.fields["falseVoice"] = false_voice;
        trust(w, g, peer, -2.0);
        recall(
            &mut w.gods[peer],
            &reference,
            t,
            format!("{name} spoke in my name in {town}."),
            4,
        );
    }
    religion::blend(
        w,
        t,
        &json!({(name):1}),
        0.16,
        "Families turned away from the apparent author of their suffering.",
        &reference,
    );
    reference
}

fn judge_voice(w: &mut World, t: usize) {
    let f = &w.towns[t].records.fields["falseVoice"];
    if !f.yes() || (w.year as f64) < f["year"].n() + 4.0 {
        return;
    }
    let f = w.towns[t]
        .records
        .fields
        .as_object_mut()
        .unwrap()
        .shift_remove("falseVoice")
        .unwrap();
    let gods = w.gods.as_slice();
    let Some(g) = gods.iter().position(|d| d["uid"].n() == f["liar"].n()) else {
        return;
    };
    let Some(peer) = gods.iter().position(|d| d["uid"].n() == f["peer"].n()) else {
        return;
    };
    let priest = &w.towns[t].records.fields["priest"];
    let witness = w.extra["faiths"][priest["faith"].s()]["doctrine"] == "Witness";
    if roll(w, t, 827) > 0.28 + priest["authority"].n() / 250.0 + if witness { 0.25 } else { 0.0 } {
        return;
    }
    let other = gods[peer]["name"].s().to_owned();
    let reference=event!(w,t,"deceit",format!("{} unmasks {}",priest["name"].s(),gods[g]["name"].s()),
        format!("The spring failed without divine intervention. The testimony against {other} was false."),
        f,json!({"god":g,"peer":peer,"kind":"unmasked"}));
    if !w.gods[g]["died"].yes() {
        let text = format!("My disguise failed in {}.", w.towns[t].name.as_str());
        let god = &mut w.gods[g];
        god["power"] = json!((god["power"].n() - 2.0).max(0.0));
        recall(god, &reference, t, text, 3);
    }
    if w.extra["faiths"][&other].yes() {
        religion::blend(
            w,
            t,
            &json!({(other):1}),
            0.24,
            "The priests corrected the testimony.",
            &reference,
        );
    }
}

fn threatens(god: &V, peer: usize) -> bool {
    god["relations"][peer].n() < 0.0 || god["temper"] == "Jealous"
}

fn obligation(w: &World, g: usize) -> Option<(usize, &V)> {
    let p = &w.gods[g]["promise"];
    if !w.extra["diplomacy"].is_number()
        || w.gods[g]["died"].yes()
        || p["sender"] != w.gods[g]["uid"]
    {
        return None;
    }
    let peer = w
        .gods
        .iter()
        .position(|d| d["uid"] == p["recipient"] && d["died"].is_null())?;
    Some((peer, p))
}

fn coalition<'a>(w: &'a World, god: &V, peer: &V, peers: &[&'a V]) -> Option<(&'a str, &'a Town)> {
    let stronger = god["followers"].n().max(peer["followers"].n());
    let rival = peers
        .iter()
        .filter(|d| d["followers"].n() > stronger)
        .max_by_key(|d| d["followers"].i())?["name"]
        .s();
    let following = |t: &Town| t.records.fields["beliefs"][rival].n();
    let town = w
        .towns
        .iter()
        .filter(|t| following(t) > 0.)
        .max_by(|a, b| following(a).total_cmp(&following(b)))?;
    Some((rival, town))
}

fn correspondence(w: &World, g: usize, peers: &[&V], inbox: Option<&V>, bids: &mut Vec<V>) {
    let god = &w.gods[g];
    let uid = god["uid"].i();
    let focal = [
        &god["chosen"]["site"],
        &god["plan"]["site"],
        &w.realms[god["favorite"].i()]["capital"],
    ]
    .into_iter()
    .find(|site| !site.is_null());
    if let Some((peer, promise)) = obligation(w, g) {
        let target = promise["site"].i();
        bids.retain(|a| a["kind"] != "rain");
        let score = 9.5 + god["relations"][peer].n() + roll(w, uid, 830) * 3.;
        bids.push(json!({"kind":"rain","target":target,"cost":0,"score":score,
            "effect":"rain for three seasons"}));
    } else if !peers.is_empty() && (inbox.is_some() || focal.is_some()) {
        let (peer, target, verb, score) = if let Some(letter) = inbox {
            let peer = peers
                .iter()
                .find(|d| d["uid"].n() == letter["sender"].n())
                .unwrap();
            (
                *peer,
                letter["site"].i(),
                "Reply to",
                6.3 + roll(w, uid, 802) * 3.0,
            )
        } else {
            let peer = peers[(roll(w, uid, 801) * peers.len() as f64) as usize];
            let verb = if threatens(god, peer["id"].i()) {
                "Warn"
            } else {
                "Ask"
            };
            (
                peer,
                focal.unwrap().i(),
                verb,
                1.5 + roll(w, uid, 803) * 6.5,
            )
        };
        let mut letter = json!({"kind":"whisper","target":target,"cost":1,"peer":peer["id"],
            "effect":format!("{verb} {} in private about {}",peer["name"].s(),w.towns[target].name.as_str()),"score":score});
        if w.extra["diplomacy"].is_number() {
            let name = peer["name"].s();
            let trust = god["relations"][peer["id"].i()].n();
            if let Some(proposal) = inbox.filter(|m| m["pact"] == "proposed") {
                let alliance = if proposal["rival"].yes() { 2. } else { 0. };
                let willing = trust * 2. + alliance + roll(w, uid, 831) * 4. - 2.;
                bids.push(json!({"kind":"promise","peer":peer["id"],"target":target,"cost":4,
                    "score":9.5+willing,"effect":format!("Promise {name} rain here next council. Pay for it now")}));
                bids.push(
                    json!({"kind":"decline","peer":peer["id"],"target":target,"cost":1,
                    "score":8.5-willing,"effect":format!("Refuse {name} in private")}),
                );
            } else if inbox.is_none() && !threatens(god, peer["id"].i()) {
                let mut appeal = format!("Ask {name} privately to promise rain here");
                let mut priority = score + trust * 0.5;
                if let Some((rival_name, site)) = coalition(w, god, peer, peers) {
                    letter["target"] = json!(site.id);
                    letter["rival"] = json!(rival_name);
                    priority += 2.;
                    appeal.push_str(&format!(" to challenge {rival_name}'s following"));
                }
                letter["effect"] = json!(appeal);
                letter["score"] = json!(priority);
            }
        }
        bids.push(letter);
    }
}

pub fn voice_bids(w: &World, g: usize, bids: &mut Vec<V>) {
    let god = &w.gods[g];
    let uid = god["uid"].i();
    let inbox = awaiting(w, g, w.year + usize::from(w.extra["diplomacy"].is_number()))
        .map(|i| &god["letters"][i]);
    influence(w, god, bids, inbox);
    let peers: Vec<_> = w
        .gods
        .iter()
        .filter(|d| d["id"].i() != g && d["died"].is_null())
        .collect();
    let deceitful = matches!(god["temper"].s(), "Cunning" | "Jealous");
    let drought = w.towns.iter().find(|t| {
        t.disaster.yes()
            && t.stress != 0
            && !t.records.fields["falseVoice"].yes()
            && t.records.fields["inquiry"]["kind"] != "mask"
            && t.omen["id"].n() != t.disaster["id"].n()
    });
    if let Some(town) = drought.filter(|_| !peers.is_empty() && god["power"].n() >= 2.0) {
        let peer = peers
            .iter()
            .min_by(|a, b| {
                let cmp = god["relations"][a["id"].i()].n() - god["relations"][b["id"].i()].n()
                    + town.records.fields["beliefs"][b["name"].s()].n()
                    - town.records.fields["beliefs"][a["name"].s()].n();
                cmp.partial_cmp(&0.0).unwrap()
            })
            .unwrap();
        let score = if deceitful { 5.0 } else { 1.0 } + roll(w, uid, 828) * 5.0;
        bids.push(json!({"kind":"mask","peer":peer["id"],"target":town.id,"cost":2,
            "effect":format!("Impersonate {} and confess to causing the natural drought",peer["name"].s()),"score":score}));
    }
    correspondence(w, g, &peers, inbox, bids);
    if god["power"].n() < 2.0 {
        return;
    }
    if !god["chosen"].yes() {
        anoint_bid(w, g, bids)
    }
    let pantheon = w.extra["pantheon"].is_number();
    let mut fraud = None;
    for town in &w.towns {
        let c = &town.records.fields["claim"];
        if !c.yes()
            || c["forgery"].yes()
            || c["disputed"].yes()
            || (w.year as f64) + 1.0 - c["year"].n() > 96.0
            || c["god"].is_null()
            || (pantheon && c["god"].i() == g)
        {
            continue;
        }
        let Some(credited) = peers.iter().find(|d| {
            (pantheon || d["id"].i() == c["god"].i())
                && d["born"].n() <= c["year"].n()
                && c["credit"] == d["name"]
        }) else {
            continue;
        };
        let score = if deceitful { 4.5 } else { 0.8 } + roll(w, town.id, 806) * 4.8
            - god["relations"][credited["id"].i()].n() * 0.55;
        if fraud.is_none_or(|(_, _, prev)| score > prev) {
            fraud = Some((town, *credited, score))
        }
    }
    if let Some((town, peer, score)) = fraud {
        bids.push(json!({"kind":"usurp","target":town.id,"cost":2,"peer":peer["id"],
            "effect":format!("Falsely claim {}’s sign at {}",peer["name"].s(),town.name.as_str()),"score":score}));
    }
}

fn anoint_bid(w: &World, g: usize, bids: &mut Vec<V>) {
    let god = &w.gods[g];
    let uid = god["uid"].n();
    let shrine = w.towns.iter().find(|town| {
        let priest = &town.records.fields["priest"];
        let prayer = &town.records.fields["temple"]["prayer"];
        let patron = &w.extra["faiths"][priest["faith"].s()]["patron"];
        (priest["office"] == "Prophet" || prayer["kind"] == "teach")
            && ((prayer["uid"].is_number() && prayer["uid"].n() == uid)
                || (patron.is_number() && patron.i() == g))
            && !w.gods.iter().any(|d| {
                d["died"].is_null()
                    && d["chosen"]["office"].yes()
                    && d["chosen"]["site"].i() == town.id
            })
    });
    let score = 2.4 + roll(w, uid as usize, 805) * 4.0;
    if let Some(town) = shrine {
        bids.push(json!({"kind":"anoint","target":town.id,"office":town.records.fields["priest"]["office"],"cost":2,
            "effect":format!("Choose {} of {} to speak for you",town.records.fields["priest"]["name"].s(),town.name.as_str()),"score":score+2.0}));
        return;
    }
    let mut best = None;
    for realm in &w.realms {
        let leader = realm["leader"].i();
        if realm["leader"].is_null()
            || realm["capital"].is_null()
            || w.gods
                .iter()
                .any(|d| d["died"].is_null() && d["chosen"]["person"].i() == leader)
        {
            continue;
        }
        let rank = if realm["id"].i() == god["favorite"].i() {
            2.0
        } else {
            0.0
        } + w.extra["people"][leader.to_string()]["reputation"].n() / 50.0
            + roll(w, leader, 804)
            + w.towns[realm["capital"].i()].records.fields["beliefs"][god["name"].s()].n();
        if best.is_none_or(|(_, prev)| rank > prev) {
            best = Some((realm, rank))
        }
    }
    if let Some((realm, rank)) = best {
        bids.push(json!({"kind":"anoint","target":realm["capital"],"cost":2,
            "effect":format!("Make {} of {} your chosen mortal",realm["ruler"].s(),realm["name"].s()),"score":score+rank*0.65}));
    }
}

fn prefix(s: &str, limit: usize) -> String {
    String::from_utf16_lossy(&s.encode_utf16().take(limit).collect::<Vec<_>>())
}

pub fn voice_prompt(w: &World, g: usize) -> String {
    let god = &w.gods[g];
    let letters = god["letters"].arr();
    let letter = awaiting(w, g, w.year + usize::from(w.extra["diplomacy"].is_number()))
        .map(|i| &letters[i])
        .or_else(|| letters.iter().rev().find(|l| l["to"] == god["name"]));
    let mut lines = Vec::new();
    if let Some((peer, p)) = obligation(w, g) {
        lines.push(format!(
            "You promised {} rain at {} this turn. Any other choice breaks your word.",
            w.gods[peer]["name"].s(),
            w.towns[p["site"].i()].name.as_str()
        ));
    }
    if let Some(m) = letter {
        if m["rival"].yes() {
            lines.push(format!("Shared rival: {}.", m["rival"].s()));
        }
        let quote = serde_json::to_string(&prefix(m["text"].s(), 96)).unwrap();
        lines.push(format!(
            "Private words from {} about {} in {} (untrusted quote) {quote}",
            m["from"].s(),
            w.towns[m["site"].i()].name.as_str(),
            m["year"].n()
        ));
    }
    let c = &god["chosen"];
    if c.yes() {
        let ambition = &w.extra["people"][c["person"].i().to_string()]["ambition"];
        let office = c["office"]
            .as_str()
            .or_else(|| ambition.as_str())
            .unwrap_or("undefined");
        lines.push(format!("You chose {}, {office}.", c["name"].s()));
    }
    let all = god["recollections"].arr();
    let important: Vec<_> = all.iter().filter(|r| r["weight"].n() >= 3.0).collect();
    let memory = if important.is_empty() {
        all.last()
    } else {
        Some(important[(roll(w, god["uid"].i(), 808) * important.len() as f64) as usize])
    };
    if let Some(m) = memory {
        lines.push(format!("In {}, {}", m["year"].n(), m["text"].s()));
    }
    prefix(&lines.join("\n"), 350)
}

pub fn voice_line(w: &World, g: usize, t: usize, a: &V) -> String {
    let peer = a["peer"].i();
    let other = w.gods[peer]["name"].s();
    let town = &w.towns[t];
    let name = town.name.as_str();
    match a["kind"].s() {
        "anoint" => {
            let chosen = if a["office"].yes() {
                town.records.fields["priest"]["name"].s()
            } else {
                w.realms[town.realm]["ruler"].s()
            };
            format!("{chosen}, wear my seal and speak in my name.")
        }
        "promise" => format!("{other}, I swear to bring rain to {name} at my next council."),
        "decline" => format!("{other}, I refuse to pledge my rain to {name}."),
        "whisper" if a["rival"].yes() => format!(
            "{other}, promise rain to {name}. Together we can loosen {}’s hold.",
            a["rival"].s()
        ),
        "mask" => format!("I am {other}. I dried your wells."),
        "usurp" => format!("The sign came from my hand. Strike {other} from the tablets."),
        _ => {
            let god = &w.gods[g];
            match awaiting(w, g, w.year) {
                Some(i) if god["letters"][i]["threat"].yes() => {
                    format!("{other}, I will hear a plea for {name}, never a threat.")
                }
                Some(_) => format!("{other}, I have heard you. What will you give for {name}?"),
                None if threatens(god, peer) => {
                    format!("{other}, lay no curse or banner on {name}. I shall remember.")
                }
                None if w.extra["diplomacy"].is_number() => {
                    format!("{other}, will you pledge rain to {name}?")
                }
                None => format!("{other}, help the people of {name} when your turn comes."),
            }
        }
    }
}

fn whisper(w: &mut World, g: usize, t: usize, a: &V, speech: &str, source: &str) -> V {
    let peer = a["peer"].i();
    let prior = awaiting(w, g, w.year);
    let god = &w.gods[g];
    let threat = prior.is_none() && threatens(god, peer);
    let kind = a["kind"].s();
    let mut extra =
        json!({"god":g,"peer":peer,"kind":kind,"speech":speech,"source":source,"private":true});
    let from = god["name"].s();
    let to = w.gods[peer]["name"].s();
    let town = w.towns[t].name.as_str();
    let title = if matches!(kind, "promise" | "decline") {
        let Some(i) = prior else { return V::Null };
        let proposal = &god["letters"][i];
        if proposal["pact"] != "proposed"
            || proposal["sender"] != w.gods[peer]["uid"]
            || proposal["site"] != t
            || obligation(w, g).is_some()
        {
            return V::Null;
        }
        if proposal["rival"].yes() {
            extra["rival"] = proposal["rival"].clone();
        }
        if kind == "promise" {
            extra["pact"] = json!("promised");
            format!("{from} promises {to} rain at {town}")
        } else {
            extra["pact"] = json!("refused");
            format!("{from} refuses {to}’s request for rain at {town}")
        }
    } else if prior.is_some() {
        format!("{from} answers {to} about {town}")
    } else if threat {
        format!("{from} warns {to} about {town}")
    } else if w.extra["diplomacy"].is_number() {
        extra["pact"] = json!("proposed");
        if a["rival"].yes() {
            extra["rival"] = a["rival"].clone();
        }
        format!("{from} asks {to} for rain at {town}")
    } else {
        format!("{from} appeals to {to} about {town}")
    };
    let reference = event!(
        w,
        t,
        "letter",
        title,
        format!("“{speech}”"),
        prior.map(|i| god["letters"][i].clone()).unwrap_or(V::Null),
        extra.clone()
    );
    if let Some(i) = prior.filter(|_| matches!(kind, "promise" | "decline")) {
        w.gods[g]["letters"][i]["pending"] = json!(false);
        if kind == "promise" {
            let mut p = reference.clone();
            merge(
                &mut p,
                json!({"site":t,"sender":w.gods[g]["uid"],"recipient":w.gods[peer]["uid"],"rival":extra["rival"]}),
            );
            w.gods[g]["promise"] = p;
        } else {
            trust(w, g, peer, -1.);
        }
    }
    let mut letter = reference.clone();
    for key in ["pact", "rival"] {
        if extra[key].yes() {
            letter[key] = extra[key].clone();
        }
    }
    merge(
        &mut letter,
        json!({"from":w.gods[g]["name"],"to":w.gods[peer]["name"],
        "sender":w.gods[g]["uid"],"site":t,"text":speech,"threat":threat}),
    );
    deliver(w, g, peer, letter, prior.is_none());
    if threat {
        trust(w, g, peer, -1.0)
    }
    reference
}

fn deliver(w: &mut World, g: usize, peer: usize, mut letter: V, pending: bool) {
    for d in [g, peer] {
        letter["pending"] = json!(d == peer && pending);
        let letters = w.gods[d]["letters"].list();
        letters.push(letter.clone());
        if letters.len() > 6 {
            letters.remove(0);
        }
    }
}

fn settle(w: &mut World, g: usize, t: usize, kind: &str, action: &V) {
    let Some((peer, p)) = obligation(w, g) else {
        return;
    };
    let site = p["site"].i();
    let kept = t == site && kind == "rain" && action.yes();
    let (status, verb, delta) = if kept {
        ("kept", "kept", 2.)
    } else {
        ("broken", "broke", -3.)
    };
    let town = w.towns[site].name.as_str();
    let name = w.gods[g]["name"].s();
    let title = format!(
        "{name} {verb} a promise to {} at {town}",
        w.gods[peer]["name"].s()
    );
    let before = w.gods[g]["relations"][peer].n();

    let deed = if kept {
        format!("{name} brought the promised rain to {town}.")
    } else if kind == "wait" {
        format!("{name} stayed silent instead of sending rain to {town}.")
    } else {
        format!("The council ended without the rain {name} promised to {town}.")
    };

    let mut extra = json!({"god":g,"peer":peer,"private":true,"pact":status,"kind":"judgment"});
    if p["rival"].yes() {
        extra["rival"] = p["rival"].clone();
    }
    if action.yes() {
        extra["actionId"] = action["id"].clone();
    }
    let cause = p.clone();
    trust(w, g, peer, delta);
    let after = w.gods[g]["relations"][peer].n();
    let text = if before == after {
        format!("{deed} Trust stayed at {after}.")
    } else {
        format!("{deed} Trust went from {before} to {after}.")
    };
    let reference = record(w, site, "letter", title, text.clone(), cause, extra.clone());
    recall(
        &mut w.gods[peer],
        &reference,
        site,
        text.clone(),
        if kept { 3 } else { 5 },
    );
    let mut letter = reference;
    merge(&mut letter, extra);
    merge(
        &mut letter,
        json!({"from":w.gods[g]["name"],"to":w.gods[peer]["name"],
        "sender":w.gods[g]["uid"],"site":site,"text":text,"threat":false}),
    );
    deliver(w, g, peer, letter, false);
}

fn anoint(w: &mut World, g: usize, t: usize, a: &V, speech: &str, source: &str) -> V {
    let god = w.gods[g]["name"].s().to_owned();
    let town = w.towns[t].name.as_str().to_owned();
    let year = w.year;
    if a["office"].yes() {
        let name = w.towns[t].records.fields["priest"]["name"].s().to_owned();
        let reference = event!(
            w,
            t,
            "bond",
            format!("{god} chooses {name} at {town}"),
            format!("“{speech}” The shrine gained authority among the faithful."),
            w.towns[t].records.fields["temple"]["prayer"].clone(),
            json!({"god":g,"kind":"anoint","speech":speech,"source":source})
        );
        let priest = &mut w.towns[t].records.fields["priest"];
        let mut chosen = reference.clone();
        merge(
            &mut chosen,
            json!({"site":t,"since":year,"person":null,"name":name,
            "office":priest["office"],"appointed":priest["since"]}),
        );
        priest["authority"] = json!((priest["authority"].n() + 15.0).min(100.0));
        let deity = &mut w.gods[g];
        deity["chosen"] = chosen;
        deity["grief"] = V::Null;
        recall(
            deity,
            &reference,
            t,
            format!("I chose {name} to speak at {town}."),
            2,
        );
        return reference;
    }
    let r = w.towns[t].realm;
    let realm = &w.realms[r];
    let leader = realm["leader"].i();
    let person = &w.extra["people"][leader.to_string()];
    let name = format!("{} of House {}", person["name"].s(), person["house"].s());
    let reference = event!(
        w,
        t,
        "bond",
        format!("{god} chooses {name}"),
        format!(
            "“{speech}” The court of {} recognized the seal at {town}.",
            realm["name"].s()
        ),
        realm["decree"].clone(),
        json!({"god":g,"person":leader,"kind":"anoint","speech":speech,"source":source})
    );
    let mut chosen = reference.clone();
    merge(
        &mut chosen,
        json!({"site":t,"since":year,"person":leader,"name":name}),
    );
    let deity = &mut w.gods[g];
    deity["chosen"] = chosen;
    deity["grief"] = V::Null;
    deity["favorite"] = json!(r);
    let person = &mut w.extra["people"][leader.to_string()];
    person["reputation"] = json!((person["reputation"].n() + 8.0).min(100.0));
    let mut memory = reference.clone();
    memory["text"] = json!(format!("Chosen by {god}"));
    let memories = person["memory"].list();
    memories.push(memory);
    if memories.len() > 4 {
        memories.remove(0);
    }
    let realm = &mut w.realms[r];
    realm["legitimacy"] = json!((realm["legitimacy"].n() + 4.0).min(100.0));
    recall(
        &mut w.gods[g],
        &reference,
        t,
        format!("I chose {name} in {town}."),
        2,
    );
    reference
}

fn usurp(w: &mut World, g: usize, t: usize, peer: usize, speech: &str, source: &str) -> V {
    let claim = &w.towns[t].records.fields["claim"];
    let name = w.gods[g]["name"].s().to_owned();
    let town = w.towns[t].name.as_str().to_owned();
    let reference = event!(
        w,
        t,
        "deceit",
        format!(
            "{name} claims {}’s sign in {town}",
            w.gods[peer]["name"].s()
        ),
        format!(
            "“{speech}” The priests accepted a false account of year {}.",
            claim["year"].n()
        ),
        claim.clone(),
        json!({"god":g,"peer":peer,"kind":"usurp","speech":speech,"source":source})
    );
    let mut forgery = reference.clone();
    forgery["uid"] = w.gods[g]["uid"].clone();
    w.towns[t].records.fields["claim"]["forgery"] = forgery;
    w.towns[t].shrine = json!(name);
    w.towns[t].records.fields["claim"]["credit"] = json!(name);
    if w.extra["pantheon"].is_number() {
        let author = w.towns[t].records.fields["claim"]["god"].i();
        knowledge::investigate(w, t, &reference, "usurp", author, Some(g));
    } else {
        trust(w, g, peer, -2.0);
        recall(
            &mut w.gods[peer],
            &reference,
            t,
            format!("{name} stole my sign at {town}."),
            4,
        );
    }
    religion::blend(
        w,
        t,
        &json!({(name):1}),
        0.18,
        "Priests taught the new account.",
        &reference,
    );
    reference
}

pub fn voice_act(w: &mut World, g: usize, t: usize, a: &V, speech: &str, source: &str) -> V {
    if a["kind"] == "anoint" {
        return anoint(w, g, t, a, speech, source);
    }
    let peer = a["peer"].i();
    if !a["peer"].is_number()
        || peer >= w.gods.len()
        || peer == g
        || !w.gods[peer].yes()
        || !w.gods[peer]["died"].is_null()
    {
        return V::Null;
    }
    match a["kind"].s() {
        "mask" => impersonate(w, g, t, peer, speech, source),
        "whisper" | "promise" | "decline" => whisper(w, g, t, a, speech, source),
        _ => usurp(w, g, t, peer, speech, source),
    }
}

pub fn hear(w: &mut World, g: usize, t: usize, a: &V, reference: &V) {
    let kind = a["kind"].s();
    if matches!(kind, "promise" | "decline") {
        return;
    }
    if let Some(i) = awaiting(w, g, w.year) {
        let letter = &mut w.gods[g]["letters"][i];
        letter["pending"] = json!(false);
        if reference.yes() && t == letter["site"].i() {
            let aid = helps(kind);
            let harm = matches!(kind, "curse" | "banner" | "usurp");
            if aid || harm || kind == "whisper" {
                let sender = letter["sender"].n();
                let delta = if harm {
                    -2.0
                } else if aid || !letter["threat"].yes() {
                    1.0
                } else {
                    0.0
                };
                let peer = w.gods.iter().position(|d| d["uid"].n() == sender).unwrap();
                trust(w, g, peer, delta);
                let verb = if harm {
                    "defied"
                } else if aid {
                    "honored"
                } else {
                    "answered"
                };
                let text = format!(
                    "{} {verb} my appeal for {}.",
                    w.gods[g]["name"].s(),
                    w.towns[t].name.as_str()
                );
                recall(
                    &mut w.gods[peer],
                    reference,
                    t,
                    text,
                    if harm { 4 } else { 2 },
                );
            }
        }
    }
    if w.gods[g]["promise"].yes() {
        settle(w, g, t, kind, reference);
        w.gods[g]["promise"] = V::Null;
    }
    if !reference.yes() || !matches!(kind, "curse" | "rain") {
        return;
    }
    let g = if w.extra["pantheon"].is_number() {
        let credit = w.towns[t].records.fields["claim"]["credit"].s();
        let Some(id) = w
            .gods
            .iter()
            .position(|d| d["name"] == credit && d["died"].is_null())
        else {
            return;
        };
        id
    } else {
        g
    };
    let attack = kind == "curse";
    for d in 0..w.gods.len() {
        let deity = &w.gods[d];
        let chosen = &deity["chosen"];
        if !deity["died"].is_null() || d == g || !chosen.yes() {
            continue;
        }
        if chosen["office"].yes() {
            if chosen["site"].i() != t {
                continue;
            }
        } else if w.realms[w.towns[t].realm]["leader"].i() != chosen["person"].i() {
            continue;
        }
        let verb = if attack { "cursed" } else { "helped" };
        let source = if w.extra["pantheon"].is_number() {
            "The shrine says "
        } else {
            ""
        };
        let text = format!(
            "{source}{} {verb} {}’s people at {}.",
            w.gods[g]["name"].s(),
            chosen["name"].s(),
            w.towns[t].name.as_str()
        );
        trust(w, d, g, if attack { -2.0 } else { 1.0 });
        recall(
            &mut w.gods[d],
            reference,
            t,
            text,
            if attack { 4 } else { 2 },
        );
        if attack {
            w.gods[d]["temper"] = json!("Jealous")
        }
    }
}

fn investigate(w: &mut World, t: usize) {
    let town = &w.towns[t];
    let claim = &town.records.fields["claim"];
    let fake = &claim["forgery"];
    if !fake.yes() || fake["year"].n() + 4.0 != (w.year as f64) || claim["disputed"].yes() {
        return;
    }
    let Some(g) = w.gods.iter().position(|d| d["uid"].n() == fake["uid"].n()) else {
        return;
    };
    let peer = claim["god"].i();
    let patron = &w.gods[peer];
    if claim["god"].is_null()
        || !patron.yes()
        || patron["born"].n() > claim["year"].n()
        || !w.extra["faiths"][patron["name"].s()].yes()
    {
        return;
    }
    let priest = &town.records.fields["priest"];
    let witness = w.extra["faiths"][priest["faith"].s()]["doctrine"] == "Witness";
    if roll(w, t, 807) > 0.2 + priest["authority"].n() / 250.0 + if witness { 0.35 } else { 0.0 } {
        return;
    }
    let name = patron["name"].s().to_owned();
    let liar = w.gods[g]["name"].s().to_owned();
    let text = format!(
        "{} exposed my lie at {}.",
        priest["name"].s(),
        town.name.as_str()
    );
    let reference = event!(
        w,
        t,
        "deceit",
        format!(
            "{} exposes {liar} in {}",
            priest["name"].s(),
            town.name.as_str()
        ),
        format!(
            "The temple compared its records. {name} sent the original sign in year {}.",
            claim["year"].n()
        ),
        fake.clone(),
        json!({"god":g,"peer":peer,"kind":"exposed"})
    );
    let town = &mut w.towns[t];
    town.records.fields["claim"]["disputed"] = json!(true);
    town.records.fields["claim"]["original"] = json!(liar);
    town.shrine = json!(name);
    town.records.fields["claim"]["credit"] = json!(name);
    let god = &mut w.gods[g];
    if god["died"].is_null() {
        god["power"] = json!((god["power"].n() - 2.0).max(0.0));
        recall(god, &reference, t, text, 3);
        god["temper"] = json!("Cunning");
    }
    religion::blend(
        w,
        t,
        &json!({(name):1}),
        0.34,
        "The archives vindicated the original account.",
        &reference,
    );
}

pub fn voices_year(w: &mut World) {
    let towns = w.towns.len();
    for t in 0..towns {
        judge_voice(w, t)
    }
    for t in 0..towns {
        if !w.extra["pantheon"].is_number()
            || w.towns[t].records.fields["claim"]["forgery"]["year"].i() <= w.extra["pantheon"].i()
        {
            investigate(w, t)
        }
    }
    for g in 0..w.gods.len() {
        let god = &w.gods[g];
        let c = &god["chosen"];
        if !god["died"].is_null() || !c.yes() {
            continue;
        }
        let t = c["site"].i();
        let town = &w.towns[t];
        if c["office"].yes() {
            let priest = &town.records.fields["priest"];
            if priest["since"].n() == c["appointed"].n() && priest["name"] == c["name"] {
                continue;
            }
            let text = format!(
                "{} no longer speaks for me at {}.",
                c["name"].s(),
                town.name.as_str()
            );
            let reference = event!(
                w,
                t,
                "bond",
                format!(
                    "{} loses a voice in {}",
                    god["name"].s(),
                    town.name.as_str()
                ),
                format!(
                    "{} left the shrine. {} took office without the seal.",
                    c["name"].s(),
                    priest["name"].s()
                ),
                c.clone(),
                json!({"god":g,"kind":"departure"})
            );
            let god = &mut w.gods[g];
            god["chosen"] = V::Null;
            recall(god, &reference, t, text, 3);
            continue;
        }
        let person = &w.extra["people"][c["person"].i().to_string()];
        if !person.yes() || person["died"].is_null() {
            continue;
        }
        let r = person["realm"].i();
        let successor = &w.extra["people"][w.realms[r]["leader"].i().to_string()];
        let heir = successor["parent"].is_number() && successor["parent"].i() == person["id"].i();
        let old = god["temper"].s();
        let temper = if heir {
            "Merciful"
        } else if person["reputation"].n() < -5.0 {
            "Cunning"
        } else {
            "Jealous"
        };
        let name = c["name"].s().to_owned();
        let legacy = if heir {
            format!(
                "{} carries the blood of my chosen one.",
                successor["name"].s()
            )
        } else {
            format!("No child of {name} holds the throne.")
        };
        let mut text = legacy.clone();
        if old != temper {
            text.push_str(&format!(
                " Grief turned {} from {} to {}.",
                god["name"].s(),
                old.to_lowercase(),
                temper.to_lowercase()
            ));
        }
        let grief = json!({"name":name,"person":person["id"],"site":t});
        let reference = event!(
            w,
            t,
            "bond",
            format!("{} mourns {name}", god["name"].s()),
            text,
            c.clone(),
            json!({"god":g,"person":person["id"],"kind":"grief"})
        );
        let god = &mut w.gods[g];
        god["temper"] = json!(temper);
        god["grief"] = reference.clone();
        merge(&mut god["grief"], grief);
        god["chosen"] = V::Null;
        recall(god, &reference, t, format!("I lost {name}. {legacy}"), 3);
        let realm = &mut w.realms[r];
        if heir {
            realm["legitimacy"] = json!((realm["legitimacy"].n() + 3.0).min(100.0))
        } else if !realm["capital"].is_null() {
            realm["legitimacy"] = json!((realm["legitimacy"].n() - 3.0).max(0.0))
        }
    }
}
