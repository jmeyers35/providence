use crate::*;

pub fn prompt(w: &World, g: usize) -> String {
    let god = &w.gods[g];
    let home = &w.towns[god["plan"]["site"].i()];
    let latest = |key: &str| {
        w.towns
            .iter()
            .filter(|t| t.records.fields[key].yes())
            .max_by_key(|t| t.records.fields[key]["id"].i())
    };
    let observed = w
        .events
        .iter()
        .rev()
        .find(|e| e["type"] == "evidence" && e["kind"] == "accepted")
        .map(|e| e["title"].s().to_owned())
        .unwrap_or_else(|| format!("{} has {} people", home.name, home.pop));
    let attributed = latest("claim")
        .map(|t| {
            let claim = &t.records.fields["claim"];
            format!(
                "{} credits {} for the sign of {}",
                t.name,
                claim["credit"].s(),
                claim["year"].i()
            )
        })
        .unwrap_or_else(|| "no sign reported".into());
    let rumor = if let Some(t) = w
        .towns
        .iter()
        .filter(|t| t.records.fields["inquiry"]["kind"] == "mask")
        .max_by_key(|t| t.records.fields["inquiry"]["id"].i())
    {
        let name = t.records.fields["inquiry"]["name"].s();
        format!("{name} blamed for drought at {}", t.name)
    } else if let Some(t) =
        latest("evidence").filter(|t| t.records.fields["evidence"]["status"] == "contested")
    {
        format!("witnesses dispute the shrine at {}", t.name)
    } else if let Some(t) = latest("prophecy") {
        format!(
            "{} backs {} at {}",
            t.records.fields["prophecy"]["name"].s(),
            t.records.fields["prophecy"]["faith"].s(),
            t.name
        )
    } else {
        "none".into()
    };
    format!("Observed: {observed}.\nAttribution: {attributed}.\nRumor: {rumor}.\nHidden: others' motives and private letters.")
        .chars().take(350).collect()
}

pub fn investigate(
    w: &mut World,
    t: usize,
    source: &V,
    kind: &str,
    vindicated: usize,
    liar: Option<usize>,
) {
    let claim = &w.towns[t].records.fields["claim"];
    let mut inquiry = source.clone();
    merge(
        &mut inquiry,
        json!({"kind":kind,"uid":w.gods[vindicated]["uid"],
        "name":w.gods[vindicated]["name"],"sign":claim["id"],"credit":claim["credit"],
        "liar":liar.map(|i| &w.gods[i]["uid"]), "accused":liar.map(|i| &w.gods[i]["name"])}),
    );
    w.towns[t].records.fields["inquiry"] = inquiry;
}

fn finding(w: &mut World, t: usize, status: &str, title: String, text: String, cause: &V) -> V {
    let mut reference = record(
        w,
        t,
        "evidence",
        &title,
        &text,
        cause.clone(),
        json!({"kind":status}),
    );
    merge(
        &mut reference,
        json!({"status":status,"title":title,"text":text}),
    );
    w.towns[t].records.fields["evidence"] = reference.clone();
    reference
}

pub fn year(w: &mut World) {
    for site in 0..w.towns.len() {
        let town = &w.towns[site];
        let inquiry = &town.records.fields["inquiry"];
        if !inquiry.yes() {
            continue;
        }
        let age = w.year - inquiry["year"].i();
        let priest = &town.records.fields["priest"];
        if age == 2 {
            let clue = match inquiry["kind"].s() {
                "mask" => "Well keepers dated the drought before the confession.",
                "usurp" => "The temple seal on the first tablet differs from the new one.",
                _ => "Witnesses to the sign named a different patron than the shrine.",
            };
            let title = format!("Witnesses challenge the shrine at {}", town.name);
            let text = format!(
                "{clue} {} asked the court to examine the records.",
                priest["name"].s()
            );
            let cause = inquiry.clone();
            finding(w, site, "contested", title, text, &cause);
        } else if age == 4 {
            let witness = w.extra["faiths"][priest["faith"].s()]["doctrine"] == "Witness";
            let beneficiary = if inquiry["kind"] == "mask" {
                &inquiry["accused"]
            } else {
                &inquiry["credit"]
            };
            let protected = w.realms[town.realm]["government"] == "Theocracy"
                || (priest["faith"] == *beneficiary && priest["authority"].n() >= 70.);
            let cause = town.records.fields["evidence"].clone();
            let inquiry = w.towns[site].records.fields["inquiry"].take();
            if protected && !witness {
                let title = format!("The court seals the records at {}", w.towns[site].name);
                finding(
                    w,
                    site,
                    "suppressed",
                    title,
                    "The court protected the shrine. Its account still stands.".into(),
                    &cause,
                );
            } else {
                publish(w, site, &inquiry, &cause);
            }
        }
    }
}

fn publish(w: &mut World, t: usize, inquiry: &V, cause: &V) {
    let name = inquiry["name"].s();
    let liar = inquiry["accused"].s();
    let town = &w.towns[t];
    let priest = town.records.fields["priest"]["name"].s();
    let place = &town.name;
    let (title, mut text) = match inquiry["kind"].s() {
        "mask" => (
            format!("{priest} unmasks {liar} at {place}"),
            format!("The well records clear {name}. {liar} forged the confession."),
        ),
        "usurp" => (
            format!("{priest} exposes {liar} at {place}"),
            format!("The earlier seal identifies {name} as the author of the sign."),
        ),
        _ => (
            format!("{priest} credits {name} at {place}"),
            format!(
                "The witnesses convinced the temple to correct its account. It had credited {}.",
                inquiry["credit"].s()
            ),
        ),
    };
    let living = |uid: &V| {
        w.gods
            .iter()
            .position(|d| d["uid"] == *uid && d["died"].is_null())
    };
    let actors = (living(&inquiry["uid"]), living(&inquiry["liar"]));
    if let (Some(peer), Some(g)) = actors {
        let before = w.gods[g]["relations"][peer].n();
        voices::trust(w, g, peer, -2.);
        let after = w.gods[g]["relations"][peer].n();
        if before != after {
            text.push_str(&format!(
                " Trust between {name} and {liar} went from {before} to {after}."
            ));
        }
        w.gods[g]["power"] = json!((w.gods[g]["power"].n() - 2.).max(0.));
    }
    let fields = &mut w.towns[t].records.fields;
    let converts = w.extra["faiths"][name].yes() && fields["beliefs"][name].n() < 1.;
    let c = &mut fields["claim"];
    if inquiry["kind"] != "mask" && c["id"] == inquiry["sign"] && !c["disputed"].yes() {
        c["original"] = c["credit"].clone();
        c["credit"] = json!(name);
        c["disputed"] = json!(true);
        w.towns[t].shrine = json!(name);
    }
    if converts {
        text.push_str(&format!(
            " Nearly a quarter of other households joined {name}’s faith."
        ));
    }
    let result = finding(w, t, "accepted", title, text, cause);
    if converts {
        religion::blend(
            w,
            t,
            &json!({(name):1}),
            0.24,
            "The court accepted the witnesses.",
            &result,
        );
    }
    if let Some(peer) = actors.0 {
        voices::recall(
            &mut w.gods[peer],
            &result,
            t,
            result["title"].s().to_owned(),
            4,
        );
    }
}
