//! Numeric phases of a Providence year. The host supplies one row per town and
//! consumes shipments in order, so the same events fire during historical replay.
use std::cmp::Ordering;

const LIMIT: usize = 512;
const ROADS: usize = 4;
const GOODS: usize = 3;

#[link(wasm_import_module = "math")]
extern "C" {
    // Match the host's exponentiation for marginal crop yields and price rounding.
    fn pow(base: f64, exponent: f64) -> f64;
}

#[repr(C)]
#[derive(Clone, Copy, Default)]
pub struct Market {
    pop: f64,
    stock: [f64; GOODS],
    price: [f64; GOODS],
    skill: f64,
    cash: f64,
    credit: f64,
    merchant: f64,
    legitimacy: f64,
    neighbors: [f64; ROADS],
}

fn cents(x: f64) -> f64 {
    (x * 100.0).round() / 100.0
}

impl Market {
    fn quote(&mut self) {
        let wealth = ((self.cash - self.credit.max(0.0)) / self.pop).clamp(0.0, 1.75);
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

#[repr(C)]
#[derive(Clone, Copy, Default)]
pub struct Shipment {
    seller: f64,
    buyer: f64,
    good: f64,
    units: f64,
    value: f64,
    loan: f64,
}

#[repr(C)]
#[derive(Clone, Copy, Default)]
pub struct Season {
    pop: f64,
    base: f64,
    tech: f64,
    soil: f64,
    food: f64,
    sick: f64,
    ward: f64,
    stress: f64,
    equipment: f64,
    retention: f64,
    harvest: f64,
    hunger: f64,
}

static mut MARKET: [Market; LIMIT] = unsafe { std::mem::zeroed() };
static mut OUTPUT: [Shipment; LIMIT * ROADS * GOODS] = unsafe { std::mem::zeroed() };
static mut SEASON: [Season; LIMIT] = unsafe { std::mem::zeroed() };

#[no_mangle]
pub extern "C" fn abi_version() -> u32 {
    1
}

#[no_mangle]
pub extern "C" fn markets() -> *mut Market {
    std::ptr::addr_of_mut!(MARKET).cast()
}
#[no_mangle]
pub extern "C" fn shipments() -> *mut Shipment {
    std::ptr::addr_of_mut!(OUTPUT).cast()
}
#[no_mangle]
pub extern "C" fn seasons() -> *mut Season {
    std::ptr::addr_of_mut!(SEASON).cast()
}
#[no_mangle]
pub extern "C" fn capacity() -> usize {
    LIMIT
}

#[no_mangle]
pub extern "C" fn roll(seed: u32, year: u32, id: u32, channel: u32) -> f64 {
    let mut v = seed
        ^ year.wrapping_mul(0x7f4a7c15)
        ^ id.wrapping_mul(0xa5cb9243)
        ^ channel.wrapping_mul(0x9e3779b1);
    v = (v ^ (v >> 16)).wrapping_mul(0x7feb352d);
    v = (v ^ (v >> 15)).wrapping_mul(0x846ca68b);
    f64::from(v ^ (v >> 16)) / 4_294_967_296.0
}

// Calls are synchronous. The host never accesses the buffers during a phase.
#[no_mangle]
pub extern "C" fn harvest(n: usize, seed: u32, year: u32) {
    assert!(n <= LIMIT);
    let towns = unsafe { std::slice::from_raw_parts_mut(seasons(), n) };
    for (id, town) in towns.iter_mut().enumerate() {
        let weather = if town.ward > 0.0 {
            1.29
        } else if town.stress > 0.0 {
            0.51
        } else {
            0.82 + roll(seed, year, id as u32, 2) * 0.38
        };
        let fields = town.base * (1.0 + town.tech * 0.08);
        let labor = town.pop * if town.sick > 0.0 { 1.02 } else { 1.39 };
        town.harvest = ((fields * town.soil).min(labor) * weather * town.equipment).round();
        town.food = (town.food * town.retention).floor() + town.harvest;
        town.soil = (town.soil + 0.035 - 0.04 * (town.pop / fields).powi(2)).clamp(0.54, 1.0);
    }
}

#[no_mangle]
pub extern "C" fn winter(n: usize) {
    assert!(n <= LIMIT);
    for town in unsafe { std::slice::from_raw_parts_mut(seasons(), n) } {
        town.hunger = (1.0 - town.food / town.pop).max(0.0);
        let lost =
            (town.pop * (town.hunger * 0.36 + if town.sick > 0.0 { 0.065 } else { 0.0 })).round();
        town.food = (town.food - town.pop).clamp(0.0, town.pop * 0.64).round();
        let pressure = town.pop / (town.base * (1.0 + town.tech * 0.08) * town.soil);
        let births = town.pop * 0.038 * (1.0 - unsafe { pow(pressure, 7.0) }).max(0.05);
        town.pop += births.round() - lost;
    }
}

#[no_mangle]
pub extern "C" fn clear(n: usize, trade: bool) -> usize {
    assert!(n <= LIMIT);
    let towns = unsafe { std::slice::from_raw_parts_mut(markets(), n) };
    let out = unsafe { std::slice::from_raw_parts_mut(shipments(), n * ROADS * GOODS) };
    for t in towns.iter_mut() {
        t.quote();
    }
    if !trade {
        return 0;
    }
    let mut count = 0;
    let mut buyers = [0usize; LIMIT];
    for k in 0..GOODS {
        let mut len = 0;
        for (id, t) in towns.iter().enumerate() {
            if t.stock[k] < t.needs(k).floor() {
                buyers[len] = id;
                len += 1;
            }
        }
        let urgency = |id: usize| towns[id].stock[k] / towns[id].needs(k);
        buyers[..len].sort_unstable_by(|&a, &b| {
            urgency(a)
                .partial_cmp(&urgency(b))
                .unwrap_or(Ordering::Equal)
                .then(a.cmp(&b))
        });
        for &i in &buyers[..len] {
            let mut sellers = [0usize; ROADS];
            let mut num = 0;
            for raw in towns[i].neighbors {
                if raw < 0.0 {
                    continue;
                }
                let j = raw as usize;
                if j >= n || towns[j].spare(k) <= 0.0 {
                    continue;
                }
                // Keep road order for equal asks.
                let mut at = num;
                while at > 0 && towns[sellers[at - 1]].price[k] > towns[j].price[k] {
                    sellers[at] = sellers[at - 1];
                    at -= 1;
                }
                sellers[at] = j;
                num += 1;
            }
            for &j in &sellers[..num] {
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
                // A negative balance here is a temporary marker for an embargo.
                let allowance = if k == 0
                    && b.credit == 0.0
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
                out[count] = Shipment {
                    seller: j as f64,
                    buyer: i as f64,
                    good: k as f64,
                    units,
                    value,
                    loan,
                };
                count += 1;
                towns[i].stock[k] += units;
                towns[j].stock[k] -= units;
                towns[i].cash -= value - loan;
                towns[j].cash += value - loan;
                if loan > 0.0 {
                    towns[i].credit = loan
                }
                if units >= need {
                    break;
                }
            }
        }
    }
    count
}
