use super::*;
use std::cmp::Ordering;
const GOODS: usize = 3;
#[derive(Default)]
pub struct Market {
    pop: f64,
    stock: [f64; GOODS],
    price: [f64; GOODS],
    skill: f64,
    cash: f64,
    debt: f64,
    can_borrow: bool,
    merchant: f64,
    legitimacy: f64,
    neighbors: Vec<usize>,
}

fn cents(x: f64) -> f64 {
    (x * 100.0).round() / 100.0
}

impl Market {
    fn quote(&mut self) {
        let wealth = ((self.cash - self.debt) / self.pop).clamp(0.0, 1.75);
        let purse = 0.78 + 0.38 * wealth;
        let scarcity = (1.32 - self.stock[0] / self.pop).clamp(-0.55, 0.95);
        self.price[0] =
            cents(0.43 * self.price[0] + 0.57 * purse * unsafe { pow(2.0, 2.0 * scarcity) });
        self.price[1] = cents(
            0.42 * self.price[1]
                + 0.58 * 1.3 * purse * (1.5 - 6.0 * self.stock[1] / self.pop).clamp(0.42, 1.6),
        );
        self.price[2] = cents(
            0.42 * self.price[2]
                + 0.58
                    * purse
                    * (1.3 * self.price[1]
                        + 2.3 * (1.85 - 10.0 * self.stock[2] / self.pop).clamp(0.35, 1.85)),
        );
    }
    fn needs(&self, k: usize) -> f64 {
        self.pop
            * match k {
                0 => 1.0,
                1 => 0.048 + 0.038 * self.skill,
                _ => 0.081,
            }
    }
    fn spare(&self, k: usize) -> f64 {
        let reserve = match k {
            0 if self.merchant > 0.0 => 1.08,
            0 => 1.16,
            1 => 0.055 + 0.038 * self.skill,
            _ => 0.089,
        };
        self.stock[k] - (self.pop * reserve).ceil()
    }
}

#[derive(Default)]
pub struct Shipment {
    seller: usize,
    buyer: usize,
    good: usize,
    units: f64,
    value: f64,
    loan: f64,
}

fn match_orders(towns: &mut [Market]) -> Vec<Shipment> {
    let mut out = Vec::new();
    let mut buyers = Vec::new();
    for k in 0..GOODS {
        buyers.clear();
        for (id, t) in towns.iter().enumerate() {
            if t.stock[k] < t.needs(k).floor() {
                buyers.push(id);
            }
        }
        let urgency = |id: usize| towns[id].stock[k] / towns[id].needs(k);
        buyers.sort_unstable_by(|&a, &b| {
            urgency(a)
                .partial_cmp(&urgency(b))
                .unwrap_or(Ordering::Equal)
                .then(a.cmp(&b))
        });
        for &i in &buyers {
            let mut sellers: Vec<_> = towns[i]
                .neighbors
                .iter()
                .copied()
                .filter(|&j| towns[j].spare(k) > 0.)
                .collect();
            sellers.sort_by(|&a, &b| towns[a].price[k].total_cmp(&towns[b].price[k]));
            for j in sellers {
                let b = &towns[i];
                let s = &towns[j];
                let ask = s.price[k];
                let bid = b.price[k];
                if ask > bid && k != 0 {
                    break;
                }
                let unit = cents(0.65 * ask + 0.35 * bid);
                let cash = if k == 0 {
                    b.cash
                } else {
                    (b.cash - (0.1 * b.pop).round()).max(0.0)
                };
                let allowance = if k == 0
                    && b.can_borrow
                    && b.stock[0] < b.pop * 0.88
                    && s.cash > 0.2 * s.pop
                {
                    (s.cash * 0.32)
                        .min(b.pop * (b.legitimacy + 15.0) / 260.0)
                        .floor()
                } else {
                    0.0
                };
                let need = b.needs(k).floor() - b.stock[k];
                let mut units = need
                    .min(s.spare(k))
                    .min(((cash + allowance) / unit).floor());
                if units * unit - cash < 0.04 * b.pop {
                    units = units.min((cash / unit).floor())
                }
                if units <= 0.0 {
                    continue;
                }
                let value = (units * unit).round().max(1.0);
                let loan = (value - cash).max(0.0);
                out.push(Shipment {
                    seller: j,
                    buyer: i,
                    good: k,
                    units,
                    value,
                    loan,
                });
                towns[i].stock[k] += units;
                towns[j].stock[k] -= units;
                towns[i].cash -= value - loan;
                towns[j].cash += value - loan;
                if loan > 0.0 {
                    towns[i].can_borrow = false
                }
                if units >= need {
                    break;
                }
            }
        }
    }
    out
}
pub fn init_markets(w: &mut V) {
    let origin = json!({"seed":w["seed"],"year":0});
    let mut silver = 0.;
    for t in w["towns"].list() {
        let pop = t["pop"].n();
        let cash = (0.56 * pop).round();
        silver += cash;
        let grove = cents(roll(&origin, t["id"].i(), 3001));
        let skill = cents(roll(&origin, t["id"].i(), 3002));
        let specialty = if grove > 0.63 {
            "Timber"
        } else if skill > 0.51 {
            "Tools"
        } else {
            "Grain"
        };
        t["market"] = json!({
            "alms": 0, "specialty": specialty, "cash": cash, "debt": 0, "creditor": null,
            "due": null, "embargo": 0, "note": null, "grove": grove, "skill": skill,
            "tools": (0.08 * pop).round(), "timber": (0.09 * pop).round(),
            "price": 1, "toolPrice": 4, "woodPrice": 1.3, "grain": 0, "harvest": 0,
            "imports": 0, "exports": 0, "bought": 0, "sold": 0, "logged": 0, "forged": 0
        });
    }
    w["economy"] = json!({"since":w["year"],"silver":silver,"shipments":[],"gifts":[]})
}
pub fn produce(t: &mut V) -> f64 {
    let pop = t["pop"].n();
    let workers =
        pop * if t["plague"].yes() { 0.7 } else { 1. } * if t["scar"].yes() { 0.85 } else { 1. };
    let m = &mut t["market"];
    for k in ["alms", "grain", "bought", "sold", "imports", "exports"] {
        m[k] = json!(0)
    }
    let (wood, grain, tools) = (m["woodPrice"].n(), m["price"].n(), m["toolPrice"].n());
    let cutting = unsafe { pow(wood / grain, 0.45) }.clamp(0.63, 1.45);
    let crafting = unsafe { pow(tools / (2. * wood + grain), 0.55) }.clamp(0.5, 1.65);
    let (grove, skill) = (m["grove"].n(), m["skill"].n());
    let logged = (workers * (0.023 + 0.065 * grove) * cutting).round();
    let timber = (0.84 * m["timber"].n()).floor() + logged;
    let forged = (timber / 2.)
        .floor()
        .min((workers * (0.006 + 0.025 * skill) * crafting).round());
    let stock = (m["tools"].n() * 0.76).floor() + forged;
    m["logged"] = json!(logged);
    m["forged"] = json!(forged);
    m["tools"] = json!(stock);
    m["timber"] = json!((timber - 2. * forged - (0.013 * pop).round()).max(0.));
    let labor = (logged / (1. + grove) + 2. * forged / (1. + skill)) / pop;
    0.94 + 0.14 * (stock / (0.1 * pop)).min(1.) - 0.76 * labor
}
fn add(t: &mut V, k: &str, n: f64) {
    let m = &mut t["market"];
    m[k] = json!(m[k].n() + n);
}
fn transfer(towns: &mut V, a: usize, b: usize, n: f64) {
    add(&mut towns[a], "cash", -n);
    add(&mut towns[b], "cash", n);
}
fn tithe(w: &mut V) {
    for i in 0..w["towns"].arr().len() {
        let source = &w["towns"][i];
        let m = &source["market"];
        if m["debt"].yes() {
            continue;
        }
        let faith = source["faith"].s();
        let generous = w["faiths"][faith]["doctrine"] == "Hospitality";
        let gift = ((m["cash"].n() - 0.38 * source["pop"].n())
            * if generous { 0.12 } else { 0.08 })
        .floor();
        if gift <= 0. {
            continue;
        }
        let mut priority = 0.;
        let mut j = i;
        for (id, t) in w["towns"].arr().iter().enumerate() {
            let m = &t["market"];
            let need =
                (0.38 * t["pop"].n() - m["cash"].n() + m["debt"].n()) * t["beliefs"][faith].n();
            if need > priority && id != i {
                priority = need;
                j = id
            }
        }
        if j == i {
            continue;
        }
        let amount = gift.min(priority.ceil());
        let item = json!({"from":i,"to":j,"value":amount,"faith":faith});
        transfer(&mut w["towns"], i, j, amount);
        w["economy"]["gifts"].list().push(item);
        add(&mut w["towns"][i], "alms", -amount);
        add(&mut w["towns"][j], "alms", amount);
    }
}
fn settle(w: &mut V, i: usize) {
    let m = &w["towns"][i]["market"];
    let debt = m["debt"].n();
    if debt == 0. {
        return;
    }
    let j = m["creditor"].i();
    let due = w["year"].n() >= m["due"].n();
    let payment = debt.min(if due {
        m["cash"].n()
    } else {
        (m["cash"].n() / 3.).ceil()
    });
    transfer(&mut w["towns"], i, j, payment);
    let loss = debt - payment;
    w["towns"][i]["market"]["debt"] = json!(loss);
    if loss > 0. && !due {
        return;
    }
    let (t, lender) = (&w["towns"][i], &w["towns"][j]);
    let (a, b) = (t["realm"].i(), lender["realm"].i());
    let court = &w["realms"][a];
    let support = court["legitimacy"].n();
    let m = &t["market"];
    let note = m["note"].clone();
    let (name, from, ruler) = (t["name"].s(), lender["name"].s(), court["ruler"].s());
    if loss > 0. {
        let penalty = support.min((6. * (loss / (t["pop"].n() * 0.08)).min(1.)).ceil());
        let embargo = w["year"].i() + 9;
        let title = format!("{name} defaults on its grain debt");
        let text = format!("{from} wrote off {loss} silver. {ruler} lost {penalty} legitimacy. Merchants will demand cash until year {embargo}.");
        w["realms"][a]["legitimacy"] = json!(support - penalty);
        w["towns"][i]["market"]["embargo"] = json!(embargo);
        world::tie(w, a, b, -2.);
        record(
            w,
            i,
            "market",
            title,
            text,
            note,
            json!({"kind":"default","other":j}),
        );
    } else {
        let alms = m["alms"].n();
        let shrines = if alms > 0. {
            format!(" Local shrines received {alms} silver in alms that year.")
        } else {
            String::new()
        };
        let title = format!("{name} honors its grain bond");
        let text = format!("The last {payment} silver reached {from}.{shrines} The merchants vouched for {ruler} before the court.");
        w["realms"][a]["legitimacy"] = json!((support + 2.).min(100.));
        record(
            w,
            i,
            "market",
            title,
            text,
            note,
            json!({"kind":"repaid","other":j}),
        );
    }
    let m = &mut w["towns"][i]["market"];
    m["debt"] = json!(0);
    for k in ["creditor", "due", "note"] {
        m[k] = V::Null
    }
}

fn ship(w: &mut V, shipment: Shipment, consequences: bool) {
    let Shipment {
        seller: j,
        buyer: i,
        good: k,
        units,
        value,
        loan,
    } = shipment;
    let good = ["grain", "timber", "tools"][k];
    transfer(&mut w["towns"], i, j, value - loan);
    add(&mut w["towns"][i], "imports", value);
    add(&mut w["towns"][j], "exports", value);
    w["economy"]["shipments"]
        .list()
        .push(json!({"from":j,"to":i,"good":good,"units":units,"value":value,"credit":loan}));
    if loan > 0. {
        let term = &w["rules"]["term"];
        let due = w["year"].n() + term.as_f64().unwrap_or(6.);
        let t = &w["towns"][i];
        let (from, to) = (w["towns"][j]["name"].s(), t["name"].s());
        let note = event!(
            w,i,"market",
            format!("{from} extends grain credit to {to}"),
            format!("{from} sent {units} rations. {to} must pay the remaining {loan} silver by year {due}."),
            first(&[&t["disaster"],&t["infection"],&t["shortage"],if t["scar"].yes(){&t["occupation"]}else{&V::Null}]),
            json!({"kind":"loan","other":j}),
        );
        let m = &mut w["towns"][i]["market"];
        m["debt"] = json!(loan);
        m["creditor"] = json!(j);
        m["due"] = json!(due);
        m["note"] = note;
    }
    let towns = &mut w["towns"];
    if k == 0 {
        add(&mut towns[i], "grain", units);
        add(&mut towns[j], "grain", units);
        add(&mut towns[i], "bought", units);
        add(&mut towns[j], "sold", units);
        if consequences {
            annual::deliver(w, j, i, units)
        } else {
            towns[i]["food"] = json!(towns[i]["food"].n() + units);
            towns[j]["food"] = json!(towns[j]["food"].n() - units);
        }
    } else {
        add(&mut towns[i], good, units);
        add(&mut towns[j], good, -units);
    }
}
pub fn clear(w: &mut V, consequences: bool) {
    w["economy"]["shipments"] = json!([]);
    w["economy"]["gifts"] = json!([]);
    let trade = w["rules"]["trade"].yes();
    if trade && w["rules"]["alms"] != false {
        tithe(w)
    }
    for i in 0..w["towns"].arr().len() {
        settle(w, i)
    }
    let mut rows: Vec<_> = w["towns"]
        .arr()
        .iter()
        .map(|t| {
            let m = &t["market"];
            let court = &w["realms"][t["realm"].i()];
            let debt = m["debt"].n();
            let can_borrow =
                debt == 0. && w["rules"]["credit"] != false && w["year"].n() >= m["embargo"].n();
            let neighbors = t["near"]
                .arr()
                .iter()
                .map(V::i)
                .filter(|&j| court["ties"][w["towns"][j]["realm"].i()].n() >= 0.)
                .collect();
            let mut row = Market {
                pop: t["pop"].n(),
                stock: [t["food"].n(), m["timber"].n(), m["tools"].n()],
                price: [m["price"].n(), m["woodPrice"].n(), m["toolPrice"].n()],
                skill: m["skill"].n(),
                cash: m["cash"].n(),
                debt,
                can_borrow,
                merchant: if court["trait"] == "Merchant" { 1. } else { 0. },
                legitimacy: court["legitimacy"].n(),
                neighbors,
            };
            row.quote();
            row
        })
        .collect();
    for (t, row) in w["towns"].list().iter_mut().zip(&rows) {
        for (key, price) in ["price", "woodPrice", "toolPrice"]
            .into_iter()
            .zip(row.price)
        {
            t["market"][key] = json!(price)
        }
    }
    if trade {
        for shipment in match_orders(&mut rows) {
            ship(w, shipment, consequences)
        }
    }
}
