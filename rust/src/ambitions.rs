use crate::*;

const VOWS: usize = 2;

fn begin(w: &mut World, g: usize, site: usize) {
    let aim = format!("Raise a sanctuary at {}.", w.towns[site].name);
    w.gods[g]["ambition"] =
        json!({"aim":aim,"site":site,"since":w.year,"progress":0,"target":VOWS});
}

pub fn init(w: &mut World) {
    if !w.extra["pantheon"].is_number() || w.rules["ambitions"] == false {
        return;
    }
    for g in 0..w.gods.len() {
        let god = &w.gods[g];
        if !god["died"].yes() && !god["ambition"].yes() && god["plan"].yes() {
            let site = god["plan"]["site"].i();
            begin(w, g, site);
            w.gods[g]["milestones"] = json!([]);
        }
    }
}

pub fn prompt(w: &World, g: usize) -> String {
    let goal = &w.gods[g]["ambition"];
    if !goal.yes() {
        return String::new();
    }
    format!(
        "{} {}/{} vows ready. Save 7 power to build.",
        goal["aim"].s(),
        goal["progress"].i(),
        VOWS
    )
}

fn milestone(
    w: &mut World,
    g: usize,
    site: usize,
    kind: &str,
    text: &str,
    cause: V,
    mut extra: V,
) -> V {
    let name = w.gods[g]["name"].s();
    merge(
        &mut extra,
        json!({"god":g,"uid":w.gods[g]["uid"],"kind":kind}),
    );
    let title = match kind {
        "miracle" => format!("{name} raises a sanctuary at {}", w.towns[site].name),
        "abandon" => format!("{name} abandons a sanctuary at {}", w.towns[site].name),
        "wait" => format!("{name} saves power for a sanctuary"),
        "milestone" => format!("{name} earns a sanctuary vow"),
        _ => format!("{name} loses ground on a sanctuary"),
    };
    let reference = record(w, site, "ambition", title, text, cause, extra);
    let mut entry = reference.clone();
    merge(&mut entry, json!({"site":site,"text":text,"kind":kind}));
    let history = w.gods[g]["milestones"].list();
    history.push(entry);
    if history.len() > 6 {
        history.remove(0);
    }
    reference
}

pub fn year(w: &mut World) {
    if !w.extra["pantheon"].is_number() || w.rules["ambitions"] == false {
        return;
    }
    init(w);
    for g in 0..w.gods.len() {
        let god = &w.gods[g];
        let goal = &god["ambition"];
        if god["died"].yes() || !goal.yes() || goal["since"] == w.year {
            continue;
        }
        let Some(vow) = w
            .events
            .iter()
            .rev()
            .take_while(|e| e["year"] == w.year)
            .find(|e| e["kind"] == "vow" && e["god"] == g)
        else {
            continue;
        };
        let (kind, result, progress) = if vow["success"].yes() {
            ("milestone", "kept", (goal["progress"].i() + 1).min(VOWS))
        } else {
            ("setback", "missed", goal["progress"].i().saturating_sub(1))
        };
        if progress == goal["progress"].i() {
            continue;
        }
        let site = goal["site"].i();
        let text = format!(
            "{} {result} a vow at {}. The sanctuary at {} now has {progress} of {VOWS} vows.",
            god["name"].s(),
            w.towns[vow["site"].i()].name,
            w.towns[site].name
        );
        let cause = json!({"id":vow["id"],"year":w.year});
        w.gods[g]["ambition"]["progress"] = json!(progress);
        milestone(w, g, site, kind, &text, cause, json!({}));
    }
}

pub fn bids(w: &World, g: usize, bids: &mut Vec<V>) {
    let god = &w.gods[g];
    let goal = &god["ambition"];
    if !goal.yes() {
        return;
    }
    let site = goal["site"].i();
    let progress = goal["progress"].i();
    if progress > 0 {
        for bid in bids.iter_mut() {
            let p = &w.towns[bid["target"].i()].records.fields["temple"]["prayer"];
            if p["kind"] == "rain" && temples::answers(god, p, bid) {
                bid["spendVow"] = json!(true);
                bid["score"] = json!(bid["score"].n() + 3.);
            }
        }
    }
    if progress == VOWS {
        if god["power"].n() >= 7. {
            bids.push(json!({"kind":"miracle","target":site,"score":14,"cost":7,"effect":"Raise a sanctuary with 24 seasons of rain"}));
        } else if w.rules["saving"] != false && !god["promise"].yes() {
            bids.push(json!({"kind":"wait","target":site,"saving":true,"score":10.5,"cost":0,"effect":"Save power for a sanctuary (7)"}));
        }
    }
    if w.year >= goal["since"].i() + 72 && w.towns.len() > 1 {
        let score = if progress == 0 && w.year >= goal["since"].i() + 144 {
            10.
        } else {
            0.
        };
        bids.push(json!({"kind":"abandon","target":site,"score":score,"cost":1,"effect":"Forfeit vows and choose another sanctuary site"}));
    }
}

pub fn act(w: &mut World, g: usize, a: &V, line: &str, source: &str) -> V {
    let site = a["target"].i();
    let kind = a["kind"].s();
    let god = &w.gods[g];
    let name = god["name"].s();
    let town = w.towns[site].name.as_str();
    let cause = god["milestones"].arr().last().cloned().unwrap_or(V::Null);
    let extra = json!({"source":source,"speech":line});
    if kind == "wait" {
        let text = format!(
            "“{line}” {name} now has {} of 7 power for the sanctuary at {town}.",
            god["power"].n()
        );
        return milestone(w, g, site, kind, &text, cause, extra);
    }
    let next = w
        .towns
        .iter()
        .filter(|t| t.id != site)
        .min_by(|a, b| (a.food / a.pop).total_cmp(&(b.food / b.pop)))
        .unwrap_or(&w.towns[site])
        .id;
    let result = if kind == "miracle" {
        format!("{name} spent seven power to give {town} 24 seasons of rain.")
    } else {
        format!(
            "{name} gave up the sanctuary at {town} and its {} vows.",
            god["ambition"]["progress"].i()
        )
    };
    let mut text = format!("“{line}” {result}");
    if next != site {
        text.push_str(&format!(
            " {} needs help next. Its grain reserve per person is lowest among the other towns.",
            w.towns[next].name
        ));
    }
    let reference = milestone(w, g, site, kind, &text, cause, extra);
    if kind == "miracle" {
        let town = &mut w.towns[site];
        town.ward = 24;
        town.stress = 0;
        town.disaster = V::Null;
    }
    begin(w, g, next);
    reference
}

pub fn sacrifice(w: &mut World, g: usize, site: usize, action: &V) {
    let god = &w.gods[g];
    let goal = &god["ambition"];
    let text = format!(
        "{} spent a vow for the sanctuary at {} to answer a plea for rain at {}.",
        god["name"].s(),
        w.towns[goal["site"].i()].name,
        w.towns[site].name
    );
    let progress = goal["progress"].i() - 1;
    w.gods[g]["ambition"]["progress"] = json!(progress);
    milestone(
        w,
        g,
        site,
        "setback",
        &text,
        action.clone(),
        json!({"prayer":true}),
    );
}
