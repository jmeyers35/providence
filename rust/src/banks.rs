use super::*;
use model::{Accounts, Bank, Share};

pub fn open(m: &mut Accounts, local: bool) {
    let reserves = (m.cash * 0.18).round();
    let equity = (reserves * 0.2).round();
    let deposits = reserves - equity;
    m.cash -= reserves;
    m.bank = Some(Bank {
        reserves,
        equity,
        deposits,
        issued: if local { deposits } else { 0. },
        rate: 1.,
        ..Default::default()
    });
}

pub fn renew(w: &mut World) {
    for t in &mut w.towns {
        let pop = t.pop;
        let treasury = t.records.fields["temple"]["treasury"].n();
        let m = t.market_mut();
        let b = m.bank.as_mut().unwrap();
        b.loss = 0.;
        let surplus = (m.cash - treasury - (0.35 * pop).ceil()).max(0.);
        let capital = ((0.02 * pop).round() - b.equity)
            .max(0.)
            .min((surplus / 10.).floor());
        m.cash -= capital;
        b.reserves += capital;
        b.equity += capital;
        if w.rules["currency"] == "local" {
            b.issued -= ((b.issued - b.deposits) / 4.).ceil();
        }
    }
}

pub fn fund(w: &mut World, buyer: usize, seller: usize, loan: f64) {
    let origin = &w.towns[seller];
    let ties = &w.realms[origin.realm]["ties"];
    let partner = origin.near.iter().copied().find(|&i| {
        i != buyer
            && ties[w.towns[i].realm].n() >= 0.
            && w.towns[i].market().bank.as_ref().unwrap().equity > 0.
    });
    for (id, fraction) in [(Some(seller), 0.5), (partner, 0.25)] {
        let Some(bank) = id else { continue };
        let b = w.towns[bank].market_mut().bank.as_mut().unwrap();
        let available = b.reserves - (b.deposits / 4.).ceil();
        let amount = (fraction * loan).floor().min(available);
        if amount <= 0. || b.equity == 0. {
            continue;
        }
        b.reserves -= amount;
        b.loans += amount;
        w.towns[seller].market_mut().cash += amount;
        w.towns[buyer]
            .market_mut()
            .funding
            .push(Share { bank, amount });
    }
}

pub fn service(w: &mut World, buyer: usize, seller: usize, mut payment: f64, due: bool) -> f64 {
    let m = w.towns[buyer].market_mut();
    let mut supplier_loss = m.debt;
    let mut funding = std::mem::take(&mut m.funding);
    for share in &mut funding {
        let id = share.bank;
        let paid = payment.min(share.amount);
        payment -= paid;
        share.amount -= paid;
        w.towns[seller].market_mut().cash -= paid;
        let b = w.towns[id].market_mut().bank.as_mut().unwrap();
        b.reserves += paid;
        b.loans -= paid;
        if !due || share.amount == 0. {
            continue;
        }
        let loss = share.amount;
        supplier_loss -= loss;
        share.amount = 0.;
        let equity_loss = loss.min(b.equity);
        let deposit_loss = loss - equity_loss;
        b.loans -= loss;
        b.equity -= equity_loss;
        b.deposits -= deposit_loss;
        b.loss += loss;
        let insolvent = b.equity == 0. && equity_loss > 0.;
        if w.rules["currency"] == "local" {
            b.issued += loss;
        }
        event!(
            w, id, "market",
            format!("{}'s bank loses {loss} silver", w.towns[id].name),
            format!("{} failed to pay for grain from {}. Owners lost {equity_loss} silver and depositors lost {deposit_loss}.", w.towns[buyer].name, w.towns[seller].name),
            w.towns[buyer].market().note.clone(),
            json!({"kind":"bankLoss", "other":buyer, "supplier":seller, "loss":loss,
                "equityLoss":equity_loss,"depositLoss":deposit_loss,"insolvent":insolvent}),
        );
    }
    funding.retain(|s| s.amount > 0.);
    w.towns[buyer].market_mut().funding = funding;
    supplier_loss
}

pub fn exchange(w: &mut World) {
    let mut pools = vec![(0., 0.); w.realms.len()];
    for t in &w.towns {
        let b = t.market().bank.as_ref().unwrap();
        let (issued, backing) = &mut pools[t.realm];
        *issued += b.issued;
        *backing += b.deposits;
    }
    for t in &mut w.towns {
        let (issued, backing) = pools[t.realm];
        t.market_mut().bank.as_mut().unwrap().rate = (issued / backing.max(1.)).max(1.);
    }
}
