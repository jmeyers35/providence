use super::*;
use std::cmp::Ordering;
const GOODS: [&str; 6] = ["grain", "timber", "tools", "ore", "charcoal", "iron"];
#[derive(Default)]
pub struct Market {
    rate: f64,
    solvent: bool,
    pop: f64,
    stock: [f64; GOODS.len()],
    price: [f64; GOODS.len()],
    skill: f64,
    cash: f64,
    debt: f64,
    can_borrow: bool,
    grain_reserve: f64,
    legitimacy: f64,
    neighbors: Vec<usize>,
}

fn cents(x: f64) -> f64 {
    (x * 100.0).round() / 100.0
}

impl Market {
    fn quote(&mut self, industrial: bool) {
        let wealth = ((self.cash - self.debt) / self.pop).clamp(0.0, 1.75);
        let purse = 0.78 + 0.38 * wealth;
        let scarcity = (1.32 - self.stock[0] / self.pop).clamp(-0.55, 0.95);
        self.price[0] =
            cents(0.43 * self.price[0] + 0.57 * purse * unsafe { pow(2.0, 2.0 * scarcity) });
        self.price[1] = cents(
            0.42 * self.price[1]
                + 0.58 * 1.3 * purse * (1.5 - 6.0 * self.stock[1] / self.pop).clamp(0.42, 1.6),
        );
        if industrial {
            let scarcity = |stock: f64| (1.5 - 20. * stock / self.pop).clamp(0.45, 1.5);
            self.price[3] = cents(0.42 * self.price[3] + 0.58 * purse * scarcity(self.stock[3]));
            self.price[4] =
                cents(0.42 * self.price[4] + 0.58 * 2. * self.price[1] * scarcity(self.stock[4]));
            self.price[5] = cents(
                0.42 * self.price[5]
                    + 0.58 * (self.price[3] + self.price[4]) * scarcity(self.stock[5]),
            );
            self.price[2] = cents(
                0.42 * self.price[2]
                    + 0.58
                        * (self.price[5]
                            + purse * (1.85 - 10. * self.stock[2] / self.pop).clamp(0.35, 1.85)),
            );
            return;
        }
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
                2 => 0.081,
                _ => 0.01 + 0.017 * self.skill,
            }
    }
    fn spare(&self, k: usize) -> f64 {
        let reserve = match k {
            0 => self.grain_reserve,
            1 => 0.055 + 0.038 * self.skill,
            2 => 0.089,
            _ => 0.014 + 0.017 * self.skill,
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

fn match_orders(towns: &mut [Market], industrial: bool) -> Vec<Shipment> {
    let mut out = Vec::new();
    let mut buyers = Vec::new();
    for k in 0..if industrial { GOODS.len() } else { 3 } {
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
                let spread = (b.rate / s.rate - 1.).clamp(0., 0.5);
                let unit = cents((0.65 * ask + 0.35 * bid) * (1. + spread));
                let cash = if k == 0 {
                    b.cash
                } else {
                    (b.cash - (0.1 * b.pop).round()).max(0.0)
                };
                let allowance = if k == 0
                    && b.can_borrow
                    && s.solvent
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
pub fn init_markets(w: &mut World) {
    let seed = w.seed;
    let industrial = w.rules["production"] == 1;
    let mut silver = 0.;
    for t in &mut w.towns {
        let pop = t.pop;
        let cash = (0.56 * pop).round();
        silver += cash;
        let grove = cents(draw(seed, 0, t.id, 3001));
        let skill = cents(draw(seed, 0, t.id, 3002));
        let specialty = if grove > 0.63 {
            "Timber"
        } else if industrial && grove < 0.3 {
            "Ore"
        } else if skill > 0.51 {
            "Tools"
        } else {
            "Grain"
        };
        t.records.open(model::Accounts {
            specialty: specialty.to_owned(),
            forge: industrial.then(|| model::Forge {
                ore_price: 1.,
                charcoal_price: 2.6,
                iron_price: 3.6,
                ..Default::default()
            }),
            cash,
            grove,
            skill,
            tools: (0.08 * pop).round(),
            timber: (0.09 * pop).round(),
            price: 1.,
            tool_price: 4.,
            wood_price: 1.3,
            ..Default::default()
        });
        if w.rules["banks"] == 1 {
            banks::open(t.market_mut(), w.rules["currency"] == "local");
        }
    }
    w.extra["economy"] = json!({"since":w.year,"silver":silver,"shipments":[],"gifts":[]})
}
pub fn produce(t: &mut Town) -> f64 {
    let pop = t.pop;
    let workers = pop * if t.plague != 0 { 0.7 } else { 1. } * if t.scar != 0 { 0.85 } else { 1. };
    let m = t.market_mut();
    m.alms = 0.;
    m.grain = 0.;
    m.bought = 0.;
    m.sold = 0.;
    m.imports = 0.;
    m.exports = 0.;
    let (wood, grain, tools) = (m.wood_price, m.price, m.tool_price);
    let cutting = unsafe { pow(wood / grain, 0.45) }.clamp(0.63, 1.45);
    let (grove, skill) = (m.grove, m.skill);
    let logged = (workers * (0.023 + 0.065 * grove) * cutting).round();
    let timber = (0.84 * m.timber).floor() + logged;
    if let Some(f) = &mut m.forge {
        let deposit = 1. - grove;
        let mine = workers * (0.004 + 0.042 * deposit) * (f.ore_price / grain).clamp(0.6, 1.35);
        let kiln =
            workers * (0.005 + 0.04 * grove) * (f.charcoal_price / (2. * wood)).clamp(0.6, 1.35);
        let furnace = workers
            * (0.009 + 0.03 * skill)
            * (f.iron_price / (f.ore_price + f.charcoal_price)).clamp(0.6, 1.35);
        let demand =
            (workers * (0.006 + 0.025 * skill) * (tools / (f.iron_price + grain)).clamp(0.5, 1.65))
                .round();
        let room = |stock: f64| ((0.085 * pop).ceil() - stock).max(0.);
        f.mined = mine.round().min(room(f.ore));
        f.burned = kiln
            .round()
            .min(room(f.charcoal))
            .min((timber / 2.).floor());
        f.ore += f.mined;
        f.charcoal += f.burned;
        f.smelted = furnace.round().min(room(f.iron)).min(f.ore).min(f.charcoal);
        f.ore -= f.smelted;
        f.charcoal -= f.smelted;
        f.iron += f.smelted;
        m.forged = f.iron.min(demand);
        f.iron -= m.forged;
        m.logged = logged;
        m.timber = (timber - 2. * f.burned - (0.013 * pop).round()).max(0.);
        let kept = (m.tools * 0.76).floor();
        f.repaired = (demand - m.forged)
            .min(m.timber)
            .min(((m.tools - kept) / 2.).floor());
        m.timber -= f.repaired;
        m.tools = kept + m.forged + f.repaired;
        f.limit = if m.forged == demand {
            "Smiths"
        } else if f.ore == 0. {
            "Ore"
        } else if f.charcoal == 0. {
            "Charcoal"
        } else {
            "Smelting"
        }
        .into();
        let labor = (logged / (1. + grove)
            + f.mined / (1. + deposit)
            + 0.3 * f.burned
            + (0.5 * f.smelted + m.forged + f.repaired) / (1. + skill))
            / pop;
        return 0.94 + 0.14 * (m.tools / (0.1 * pop)).min(1.) - 0.76 * labor;
    }
    let crafting = unsafe { pow(tools / (2. * wood + grain), 0.55) }.clamp(0.5, 1.65);
    let forged = (timber / 2.)
        .floor()
        .min((workers * (0.006 + 0.025 * skill) * crafting).round());
    let stock = (m.tools * 0.76).floor() + forged;
    m.logged = logged;
    m.forged = forged;
    m.tools = stock;
    m.timber = (timber - 2. * forged - (0.013 * pop).round()).max(0.);
    let labor = (logged / (1. + grove) + 2. * forged / (1. + skill)) / pop;
    0.94 + 0.14 * (stock / (0.1 * pop)).min(1.) - 0.76 * labor
}
fn transfer(towns: &mut [Town], a: usize, b: usize, n: f64) {
    towns[a].market_mut().cash -= n;
    towns[b].market_mut().cash += n;
}
fn tithe(w: &mut World) {
    for i in 0..w.towns.len() {
        let source = &w.towns[i];
        let m = source.market();
        if m.debt != 0. {
            continue;
        }
        let faith = source.faith.s();
        let generous = w.extra["faiths"][faith]["doctrine"] == "Hospitality";
        let gift = ((m.cash - 0.38 * source.pop) * if generous { 0.12 } else { 0.08 }).floor();
        if gift <= 0. {
            continue;
        }
        let mut priority = 0.;
        let mut j = i;
        for (id, t) in w.towns.iter().enumerate() {
            let m = t.market();
            let need = (0.38 * t.pop - m.cash + m.debt) * t.records.fields["beliefs"][faith].n();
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
        transfer(&mut w.towns, i, j, amount);
        w.extra["economy"]["gifts"].list().push(item);
        w.towns[i].market_mut().alms -= amount;
        w.towns[j].market_mut().alms += amount;
    }
}
fn settle(w: &mut World, i: usize) {
    let m = w.towns[i].market();
    let debt = m.debt;
    if debt == 0. {
        return;
    }
    let j = m.creditor.expect("loan without creditor");
    let due = (w.year as f64) >= m.due.expect("loan without expiry");
    let payment = debt.min(if due { m.cash } else { (m.cash / 3.).ceil() });
    transfer(&mut w.towns, i, j, payment);
    let loss = debt - payment;
    w.towns[i].market_mut().debt = loss;
    let banked = w.rules["banks"] == 1;
    let supplier_loss = if banked {
        banks::service(w, i, j, payment, due)
    } else {
        loss
    };
    if loss > 0. && !due {
        return;
    }
    let (t, lender) = (&w.towns[i], &w.towns[j]);
    let (a, b) = (t.realm, lender.realm);
    let court = &w.realms[a];
    let support = court["legitimacy"].n();
    let m = t.market();
    let note = m.note.clone();
    let (name, from, ruler) = (t.name.as_str(), lender.name.as_str(), court["ruler"].s());
    if loss > 0. {
        let penalty = support.min((6. * (loss / (t.pop * 0.08)).min(1.)).ceil());
        let embargo = w.year + 9;
        let title = format!("{name} defaults on its grain debt");
        let mut text = format!("{from} wrote off {supplier_loss} silver. {ruler} lost {penalty} legitimacy. Merchants will demand cash until year {embargo}.");
        let mut details = json!({"kind":"default","other":j});
        if banked {
            details["supplierLoss"] = json!(supplier_loss);
            if supplier_loss < loss {
                text.push_str(&format!(
                    " Banks lost another {} silver.",
                    loss - supplier_loss
                ));
            }
        }
        w.realms[a]["legitimacy"] = json!(support - penalty);
        w.towns[i].market_mut().embargo = embargo;
        world::tie(w, a, b, -2.);
        record(w, i, "market", title, text, note, details);
    } else {
        let alms = m.alms;
        let shrines = if alms > 0. {
            format!(" Local shrines received {alms} silver in alms that year.")
        } else {
            String::new()
        };
        let title = format!("{name} honors its grain bond");
        let text = format!("The last {payment} silver reached {from}.{shrines} The merchants vouched for {ruler} before the court.");
        w.realms[a]["legitimacy"] = json!((support + 2.).min(100.));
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
    let m = w.towns[i].market_mut();
    m.debt = 0.;
    m.creditor = None;
    m.due = None;
    m.note = V::Null;
}

fn ship(w: &mut World, shipment: Shipment, consequences: bool) {
    let Shipment {
        seller: j,
        buyer: i,
        good: k,
        units,
        value,
        loan,
    } = shipment;
    let good = GOODS[k];
    transfer(&mut w.towns, i, j, value - loan);
    w.towns[i].market_mut().imports += value;
    w.towns[j].market_mut().exports += value;
    w.extra["economy"]["shipments"]
        .list()
        .push(json!({"from":j,"to":i,"good":good,"units":units,"value":value,"credit":loan}));
    if loan > 0. {
        let banked = w.rules["banks"] == 1;
        if banked {
            banks::fund(w, i, j, loan);
        }
        let term = &w.rules["term"];
        let due = (w.year as f64) + term.as_f64().unwrap_or(6.);
        let t = &w.towns[i];
        let (from, to) = (w.towns[j].name.as_str(), t.name.as_str());
        let mut details = json!({"kind":"loan","other":j});
        let mut text = format!(
            "{from} sent {units} rations. {to} must pay the remaining {loan} silver by year {due}."
        );
        if banked {
            details["funding"] = json!(t.market().funding);
            text.push_str(&format!(
                " The court of {} guarantees the bond.",
                w.realms[t.realm]["name"].s()
            ));
            for share in &t.market().funding {
                text.push_str(&format!(
                    " The bank of {} advanced {} silver.",
                    w.towns[share.bank].name, share.amount
                ));
            }
        }
        let note = event!(
            w,
            i,
            "market",
            format!("{from} extends grain credit to {to}"),
            text,
            first(&[
                &t.disaster,
                &t.records.fields["infection"],
                &t.shortage,
                if t.scar != 0 { &t.occupation } else { &V::Null }
            ]),
            details,
        );
        let m = w.towns[i].market_mut();
        m.debt = loan;
        m.creditor = Some(j);
        m.due = Some(due);
        m.note = note;
    }
    let towns = &mut w.towns;
    if k == 0 {
        towns[i].market_mut().grain += units;
        towns[j].market_mut().grain += units;
        towns[i].market_mut().bought += units;
        towns[j].market_mut().sold += units;
        if consequences {
            annual::deliver(w, j, i, units)
        } else {
            towns[i].food += units;
            towns[j].food -= units;
        }
    }
}
pub fn clear(w: &mut World, consequences: bool) {
    w.extra["economy"]["shipments"] = json!([]);
    w.extra["economy"]["gifts"] = json!([]);
    let trade = w.rules["trade"].yes();
    let industrial = w.rules["production"] == 1;
    if w.rules["banks"] == 1 {
        banks::renew(w);
    }
    if trade && w.rules["alms"] != false {
        tithe(w)
    }
    for i in 0..w.towns.len() {
        settle(w, i)
    }
    if w.rules["banks"] == 1 && w.rules["currency"] == "local" {
        banks::exchange(w);
    }
    let mut rows: Vec<_> = w
        .towns
        .iter()
        .map(|t| {
            let m = t.market();
            let court = &w.realms[t.realm];
            let debt = m.debt;
            let can_borrow = debt == 0. && w.rules["credit"] != false && w.year >= m.embargo;
            let neighbors = t
                .near
                .iter()
                .copied()
                .filter(|&j| court["ties"][w.towns[j].realm].n() >= 0.)
                .collect();
            let mut row = Market {
                rate: m.bank.as_ref().map_or(1., |b| b.rate),
                solvent: m.bank.as_ref().is_none_or(|b| b.equity > 0.),
                pop: t.pop,
                stock: [t.food, m.timber, m.tools, 0., 0., 0.],
                price: [m.price, m.wood_price, m.tool_price, 0., 0., 0.],
                skill: m.skill,
                cash: m.cash,
                debt,
                can_borrow,
                grain_reserve: match t.custom() {
                    Some(Custom::Scarcity) => 1.25,
                    Some(Custom::Trade) => 1.04,
                    _ if court["trait"] == "Merchant" => 1.08,
                    _ => 1.16,
                },
                legitimacy: court["legitimacy"].n(),
                neighbors,
            };
            if let Some(f) = &m.forge {
                row.stock[3..].copy_from_slice(&[f.ore, f.charcoal, f.iron]);
                row.price[3..].copy_from_slice(&[f.ore_price, f.charcoal_price, f.iron_price]);
            }
            row.quote(industrial);
            row
        })
        .collect();
    if trade {
        for shipment in match_orders(&mut rows, industrial) {
            ship(w, shipment, consequences)
        }
    }
    for (t, row) in w.towns.iter_mut().zip(&rows) {
        let m = t.market_mut();
        [_, m.timber, m.tools, ..] = row.stock;
        [m.price, m.wood_price, m.tool_price, ..] = row.price;
        if let Some(f) = &mut m.forge {
            [.., f.ore, f.charcoal, f.iron] = row.stock;
            [.., f.ore_price, f.charcoal_price, f.iron_price] = row.price;
        }
    }
}
