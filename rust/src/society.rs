use crate::*;

const GROUPS: [&str; 5] = ["peasants", "artisans", "merchants", "nobility", "clergy"];

fn divide(total: f64, weights: [f64; 5]) -> [f64; 5] {
    let sum = weights.iter().sum::<f64>();
    let mut cumulative = 0.;
    let mut paid = 0.;
    weights.map(|weight| {
        cumulative += weight;
        let due = (total * cumulative / sum).round();
        let amount = due - paid;
        paid = due;
        amount
    })
}

pub fn settle(w: &mut World) {
    let mut pressure = vec![0.; w.towns.len()];
    for sale in w.extra["economy"]["shipments"].arr() {
        let seller = &w.towns[sale["from"].i()];
        let buyer = &w.towns[sale["to"].i()];
        if seller.realm != buyer.realm {
            let capital = seller.records.fields["society"]["groups"]["merchants"]["wealth"].n();
            pressure[buyer.id] += sale["value"].n() * capital / seller.pop.max(1.);
        }
    }
    for (id, patronage) in pressure.into_iter().enumerate() {
        let town = &w.towns[id];
        let m = town.market();
        let treasury = town.records.fields["temple"]["treasury"].n();
        let cash = m.cash - treasury;
        let prev = &town.records.fields["society"];
        let old = &prev["groups"];
        let prior = GROUPS.map(|g| old[g]["wealth"].n());
        let balance = prior.iter().sum::<f64>();
        let opening = divide(
            cash,
            if balance > 0. {
                prior
            } else {
                [25., 17., 19., 31., 8.]
            },
        );
        let residents = GROUPS.map(|g| old[g]["pop"].n());
        let mut pop = divide(
            town.pop,
            if prev.yes() {
                residents
            } else {
                [65., 17., 8., 4., 6.]
            },
        );
        let trade = m.exports + m.imports;
        let mobility = if town.shortage.yes() {
            -(pop[1] * 0.04).round()
        } else {
            let apprentices = old["peasants"]["wealth"].n() / pop[0].max(1.);
            let demand = (m.forged + trade / 4.) * (2. * apprentices).min(1.);
            (demand * 0.1)
                .round()
                .min((pop[0] - town.pop * 0.45).max(0.).floor())
        };
        pop[0] -= mobility;
        pop[1] += mobility;
        let spending = opening.map(|coins| (coins / 5.).round());
        let income = divide(
            spending.iter().sum(),
            [
                pop[0],
                2. * pop[1] + m.forged,
                3. * pop[2] + trade,
                7. * pop[3],
                2. * pop[4],
            ],
        );
        let foreign = (patronage * 600. / town.pop.max(1.)).round().min(45.);
        let popular = match w.rules["representation"].s() {
            "popular" => 0.8,
            "property" => 0.1,
            _ => 0.35,
        };
        let mut voice = [0.; 5];
        for i in 0..5 {
            voice[i] = (100.
                * (popular * pop[i] / town.pop.max(1.)
                    + (1. - popular) * opening[i] / cash.max(1.))
                + old[GROUPS[i]]["grievance"].n() / 4.)
                .round();
        }
        voice[2] += foreign;
        let mut coalition = prev["coalition"].s();
        if !prev.yes() || w.year % 5 == 0 {
            let commons = voice[0] + voice[1];
            let guilds = voice[1] + voice[2];
            let estates = voice[3] + voice[4] + 10.;
            coalition = if guilds > commons.max(estates) {
                "guilds"
            } else if commons > estates {
                "commons"
            } else {
                "estates"
            };
        }
        let (members, policy, grants) = match coalition {
            "commons" => (
                "Peasants and artisans",
                "grain relief",
                [8., 2., 0., 0., 0.],
            ),
            "guilds" => (
                "Artisans and merchants",
                "workshop contracts",
                [0., 6., 4., 0., 0.],
            ),
            _ => (
                "Nobility and clergy",
                "court stipends",
                [0., 0., 0., 7., 3.],
            ),
        };
        let rates = match w.rules["tax"].s() {
            "flat" => [0.2; 5],
            "progressive" => [0.05, 0.15, 0.25, 0.4, 0.2],
            _ if coalition == "estates" => [0.3, 0.2, 0.15, 0.05, 0.1],
            _ if coalition == "guilds" => [0.2, 0.1, 0.1, 0.3, 0.2],
            _ => [0.05, 0.15, 0.25, 0.4, 0.2],
        };
        let taxes: [f64; 5] = std::array::from_fn(|i| (income[i] * rates[i]).round());
        let benefit = divide(taxes.iter().sum(), grants);
        let mut groups = json!({});
        let mut unrest = 0.;
        for (i, group) in GROUPS.iter().enumerate() {
            let wealth = opening[i] - spending[i] + income[i] - taxes[i] + benefit[i];
            let burden = (taxes[i] - benefit[i]) / income[i].max(1.);
            let poverty = (pop[i] / town.pop.max(1.) - wealth / cash.max(1.)).max(0.);
            let grievance = (old[*group]["grievance"].n() * 0.75
                + 30. * burden
                + 20. * poverty
                + if town.shortage.yes() { 12. } else { 0. })
            .round()
            .clamp(0., 100.);
            unrest += grievance * pop[i] / town.pop.max(1.);
            groups[*group] = json!({"pop":pop[i], "opening":opening[i], "spending":spending[i],
                "income":income[i], "taxes":taxes[i], "benefit":benefit[i], "wealth":wealth,
                "grievance":grievance as u8, "voice":voice[i]});
        }
        let realm = town.realm;
        let support = w.realms[realm]["legitimacy"].n();
        let mut last = prev["last"].clone();
        let reform = prev.yes() && coalition != prev["coalition"].s();
        let crisis = unrest >= 45. && prev["unrest"].n() < 45.;
        let delta = if crisis {
            -2.
        } else if reform {
            1.
        } else {
            0.
        };
        let legitimacy = (support + delta).clamp(0., 100.) - support;
        let mut society = json!({"groups":groups,"treasury":treasury,"net":cash-balance,
            "coalition":coalition,"policy":policy,"mobility":mobility as i64,"foreign":foreign,
            "unrest":unrest,"legitimacy":legitimacy});
        if reform || crisis {
            let kind = if crisis { "crisis" } else { "reform" };
            let title = format!("A {kind} in {}", town.name);
            let text = format!("{members} directed {} silver to {policy}. Foreign merchants supplied {foreign} votes. Grievances reached {unrest:.0}. Court legitimacy changed by {legitimacy:+}.", taxes.iter().sum::<f64>());
            let detail = json!({"kind":kind,"previous":prev["coalition"],"coalition":coalition,
                "policy":policy,"voices":voice,"rates":rates,"taxes":taxes,"legitimacy":legitimacy,"foreign":foreign});
            let cause = first(&[&town.shortage, &last]);
            last = record(w, id, "reform", title, text, cause, detail);
            w.realms[realm]["legitimacy"] = json!(support + legitimacy);
        }
        society["last"] = last;
        w.towns[id].records.fields["society"] = society;
    }
}
