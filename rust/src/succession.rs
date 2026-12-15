use crate::*;

pub fn enabled(w: &World) -> bool {
    w.extra["pantheon"].is_number() && w.rules["succession"] != false
}

pub fn init(w: &mut World) {
    if enabled(w) && w.extra["oracle"]["pressure"].is_null() {
        merge(
            &mut w.extra["oracle"],
            json!({"pressure":{}, "windows":{}, "vacancies":{}}),
        );
        let departed = w.extra["oracle"]["departed"].arr().to_vec();
        for notice in departed.iter().rev() {
            let domain = notice["domain"].s();
            let name = notice["name"].s();
            if w.gods
                .iter()
                .any(|g| g["domain"] == domain && g["died"].is_null())
                || w.extra["oracle"]["vacancies"][domain].yes()
                || w.extra["faiths"][name].is_null()
            {
                continue;
            }
            if let Some(g) = w
                .gods
                .iter()
                .position(|g| g["name"] == name && g["died"] == notice["year"])
            {
                let death = json!({"id":notice["id"],"year":notice["year"]});
                let site = w.gods[g]["plan"]["site"].i();
                vacate(w, g, site, &death);
            }
        }
    }
}

pub fn observe(w: &mut World) {
    let towns = &w.towns;
    let signs = [
        (
            "Harvest",
            towns.iter().any(|t| t.shortage.yes() || t.stress > 0),
        ),
        ("Dominion", towns.iter().any(|t| t.might > 0)),
        ("Wisdom", towns.iter().any(|t| t.tech < world::CRAFTS.len())),
        (
            "Tides",
            w.extra["economy"]["shipments"].arr().len() * 2 >= towns.len(),
        ),
        ("Hearth", towns.iter().any(|t| t.plague > 0)),
        ("Night", towns.iter().any(|t| t.scar > 0)),
    ];
    let oracle = &mut w.extra["oracle"];
    for (domain, sign) in signs {
        let mask = (oracle["windows"][domain].i() << 1 | sign as usize) & 0xffffff;
        oracle["windows"][domain] = json!(mask);
        oracle["pressure"][domain] = json!(mask.count_ones());
    }
}

fn believers(w: &World, name: &str) -> usize {
    w.towns
        .iter()
        .map(|town| {
            town.records.fields["beliefs"]
                .as_object()
                .unwrap()
                .iter()
                .filter(|(faith, _)| {
                    *faith == name || w.extra["faiths"][*faith]["lostPatron"] == name
                })
                .map(|(_, share)| (town.pop * share.n()).round() as usize)
                .sum::<usize>()
        })
        .sum()
}

pub fn rank(w: &World, domains: &mut Vec<&str>) -> String {
    let oracle = &w.extra["oracle"];
    let mut context = vec![];
    let mut scores = json!({});
    for &domain in domains.iter() {
        let years = oracle["pressure"][domain].i();
        let mut score = years;
        let mut reason = format!("{domain} {years}/24 years");
        if let Some(name) = oracle["vacancies"][domain].as_str() {
            let count = believers(w, name);
            reason.push_str(&format!(", {name} left {count} believers"));
            score += if count > 0 { 8 } else { 3 };
        }
        scores[domain] = json!(score);
        context.push(reason);
    }
    domains.sort_by_key(|domain| std::cmp::Reverse(scores[*domain].i()));
    domains.truncate(3);
    context.join(". ")
}

pub fn vacate(w: &mut World, g: usize, site: usize, death: &V) {
    let god = &w.gods[g];
    let name = god["name"].s();
    let domain = god["domain"].s();
    let mut relic = death.clone();
    merge(
        &mut relic,
        json!({"uid":god["uid"],"site":site,"domain":domain,"name":god["signature"]}),
    );
    w.extra["faiths"][name]["relic"] = relic;
    for faith in w.extra["faiths"].as_object_mut().unwrap().values_mut() {
        if faith["patron"] == g {
            faith["patron"] = V::Null;
            faith["lostPatron"] = json!(name);
        }
    }
    let oracle = &mut w.extra["oracle"];
    oracle["vacancies"][domain] = json!(name);
    oracle["next"] = json!(oracle["next"].i().max(death["year"].i() + 6));
}

pub fn inherit(w: &mut World, id: usize, text: &mut String, extra: &mut V, cause: &mut V) {
    let god = &w.gods[id];
    let name = god["name"].s();
    let domain = god["domain"].s();
    let oracle = &mut w.extra["oracle"];
    let years = oracle["pressure"][domain].i();
    extra["domain"] = json!(domain);
    extra["pressure"] = json!(years);
    let condition = match domain {
        "Harvest" => "hunger or drought",
        "Dominion" => "fortified frontiers",
        "Wisdom" => "unfinished studies",
        "Tides" => "busy trade",
        "Hearth" => "fever",
        "Night" => "the scars of conquest",
        _ => unreachable!(),
    };
    text.push_str(&format!(
        " The Oracle counted {years} years of {condition} in the last 24."
    ));
    let Some(former) = oracle["vacancies"]
        .as_object_mut()
        .unwrap()
        .shift_remove(domain)
    else {
        return;
    };
    extra["predecessor"] = former.clone();
    let relic = &mut w.extra["faiths"][former.s()]["relic"];
    *cause = json!({"id":relic["id"],"year":relic["year"]});
    relic["successor"] = json!(name);
    let town = &w.towns[relic["site"].i()];
    let support = |g: &V| town.records.fields["beliefs"][g["name"].s()].n();
    let rival = w
        .gods
        .iter()
        .filter(|other| other["id"] != id && other["died"].is_null() && support(other) >= 0.05)
        .max_by(|a, b| support(a).total_cmp(&support(b)));
    text.push_str(&format!(
        " After {} years without a patron of {domain}, {name} claims {}’s relic at {}.",
        w.year - relic["year"].i(),
        former.s(),
        town.name
    ));
    if let Some(other) = rival {
        let peer = other["id"].i();
        relic["claimant"] = other["name"].clone();
        extra["claimant"] = other["name"].clone();
        text.push_str(&format!(" {} disputes the claim. Only nine households in a hundred join the new rites. Trust starts at −2.",other["name"].s()));
        w.gods[id]["relations"][peer] = json!(-2);
        w.gods[peer]["relations"][id] = json!(-2);
    }
}
