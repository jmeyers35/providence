use super::*;

fn select(v: &V, keys: &[&str]) -> V {
    let mut out = json!({});
    for &key in keys {
        out[key] = v[key].clone()
    }
    out
}
fn events(w: &V) -> V {
    V::Array(
        w["events"]
            .arr()
            .iter()
            .filter(|e| e["year"] == w["year"])
            .cloned()
            .collect(),
    )
}
fn observe(w: &V) -> V {
    let economy = &w["economy"];
    let open = economy.yes() && w["year"].n() > economy["since"].n();
    let towns: Vec<_> = w["towns"]
        .arr()
        .iter()
        .map(|t| {
            let m = &t["market"];
            let mut town = select(t, &["id", "name", "realm", "pop", "food"]);
            town["reserve"] = json!(t["food"].n() * 12. / t["pop"].n());
            if m.yes() {
                merge(
                    &mut town,
                    select(
                        m,
                        &[
                            "cash",
                            "debt",
                            "timber",
                            "tools",
                            "creditor",
                            "due",
                            "specialty",
                        ],
                    ),
                )
            }
            if open {
                merge(
                    &mut town,
                    select(
                        m,
                        &[
                            "price",
                            "woodPrice",
                            "toolPrice",
                            "harvest",
                            "exports",
                            "imports",
                        ],
                    ),
                );
                town["trade"] = json!(m["exports"].n() + m["imports"].n());
                merge(&mut town, select(m, &["logged", "forged", "alms"]));
            }
            town
        })
        .collect();
    let total = |key: &str| towns.iter().map(|t| t[key].n()).sum::<f64>();
    let pop = total("pop");
    let food = total("food");
    let mut all = json!({"id":-1,"name":"World","pop":pop,"food":food,"reserve":12.*food/pop});
    if economy.yes() {
        for k in ["cash", "debt", "timber", "tools"] {
            all[k] = json!(total(k))
        }
    }
    if open {
        for k in ["harvest", "exports", "imports", "logged", "forged"] {
            all[k] = json!(total(k))
        }
        all["trade"] = all["exports"].clone();
        all["alms"] = json!(economy["gifts"]
            .arr()
            .iter()
            .map(|gift| gift["value"].n())
            .sum::<f64>());
        for k in ["price", "woodPrice", "toolPrice"] {
            all[k] = json!(total(k) / towns.len() as f64)
        }
    }
    let realms: Vec<_> = w["realms"]
        .arr()
        .iter()
        .map(|r| select(r, &["id", "name", "color"]))
        .collect();
    let mut out = json!({"year":w["year"]});
    out["all"] = all;
    out["towns"] = V::Array(towns);
    out["realms"] = V::Array(realms);
    out["gifts"] = V::Array(economy["gifts"].arr().to_vec());
    out["shipments"] = V::Array(economy["shipments"].arr().to_vec());
    out["events"] = events(w);
    out
}

pub fn ledger(mut q: V) -> V {
    let mut w = q["initial"].take();
    let mut rows = vec![observe(&w)];
    for decisions in q["tape"].arr() {
        if w["year"].i() + 1 == q["withoutCreditYear"].i() {
            w["rules"]["credit"] = json!(false)
        }
        annual::step(&mut w, decisions);
        if w["year"] == q["epoch"] {
            annual::upgrade(&mut w)
        }
        if w["year"] == q["markets"] {
            annual::industrialize(&mut w)
        }
        if w["year"] == q["divine"] {
            annual::awaken(&mut w)
        }
        rows.push(observe(&w));
        if w["year"] == q["withoutCreditYear"] {
            break;
        }
    }
    V::Array(rows)
}

pub fn advance(mut q: V) -> V {
    let mut w = q["w"].take();
    let tape = q["tape"].arr();
    let mode = q["op"].s();
    let count = if mode == "replay" {
        tape.len()
    } else {
        q["count"].i()
    };
    let spacing = q["spacing"].i();
    let mut rows = Vec::new();
    for i in 0..count {
        annual::step(&mut w, tape.get(i).unwrap_or(&q["decisions"]));
        match mode {
            "batch" => {
                let mut row = json!({"year":w["year"],"events":events(&w)});
                if spacing > 0 && w["year"].i().is_multiple_of(spacing) {
                    row["snapshot"] = w.clone()
                }
                rows.push(row);
            }
            "survey" => {
                let towns: Vec<_> = w["towns"]
                    .arr()
                    .iter()
                    .map(|t| select(t, &["id", "realm", "pop", "food", "tech", "capital"]))
                    .collect();
                rows.push(json!({"year":w["year"],"events":events(&w),"towns":towns,"routes":w["routes"].arr().len()}));
            }
            _ => {}
        }
    }
    let mut result = json!({});
    result["world"] = w;
    result["rows"] = V::Array(rows);
    result
}
