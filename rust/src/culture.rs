use super::*;
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
use Custom::*;

#[derive(Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Deserialize, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Custom {
    Scarcity,
    Invasion,
    Trade,
    Abandonment,
    Revolt,
    Isolation,
}

impl Custom {
    fn policy(self) -> (&'static str, &'static str, &'static str) {
        match self {
            Scarcity => ("Winter Tithe", "the famine", "Granaries keep fifteen months of grain before selling any surplus."),
            Invasion => ("Night Watch", "the invasion", "Local watches strengthen the town’s defenses by 15%."),
            Trade => ("Open Scales", "the caravans", "Traders may sell grain above 104% of the town’s annual needs."),
            Abandonment => ("Empty Shrine", "divine silence", "Priests lose ten points of authority in hard years instead of seven."),
            Revolt => ("Voice of the Square", "the uprising", "When this town holds the capital, delegates can reject a successor below 48 legitimacy unless the ruler seeks to secure the succession."),
            Isolation => ("Guest Fire", "a year without trade", "Families seeking refuge count this town as 10% less crowded."),
        }
    }
}

#[derive(Clone, Copy, Deserialize, Serialize)]
struct Memory {
    strength: u8,
    site: usize,
    year: usize,
    id: Option<usize>,
}

#[derive(Clone, Default, Deserialize, Serialize)]
pub struct Culture {
    custom: Option<Custom>,
    since: usize,
    past: Vec<Custom>,
    memories: BTreeMap<Custom, Memory>,
}

impl Town {
    pub fn custom(&self) -> Option<Custom> {
        self.culture.as_ref()?.custom
    }
}

impl Culture {
    fn remember(&mut self, key: Custom, source: Memory, limit: u8) {
        let memory = self.memories.entry(key).or_insert(Memory {
            strength: 0,
            ..source
        });
        if memory.strength >= limit {
            return;
        }
        let strength = (memory.strength + source.strength).min(limit);
        if self.custom != Some(key) && source.strength > memory.strength {
            *memory = source;
        }
        memory.strength = strength;
    }

    fn learn(&mut self, from: &Culture, share: f64) {
        for (&key, &memory) in &from.memories {
            let strength = (f64::from(memory.strength) * share).round() as u8;
            if strength > 0 && memory.strength > 1 {
                self.remember(key, Memory { strength, ..memory }, memory.strength - 1);
            }
        }
    }

    fn choose(&mut self, year: usize) -> bool {
        self.memories.retain(|_, m| m.strength > 0);
        let leading = self.memories.iter().max_by_key(|(_, m)| m.strength);
        let current = self
            .custom
            .and_then(|key| self.memories.get(&key))
            .map_or(0, |m| m.strength);
        let next = match leading {
            Some((&key, m)) if m.strength >= 20 && m.strength >= current + 10 => Some(key),
            _ if current >= 6 => self.custom,
            _ => None,
        };
        if self.custom == next {
            return false;
        }
        if let Some(old) = self.custom {
            if !self.past.contains(&old) {
                self.past.push(old);
            }
        }
        self.custom = next;
        self.since = year;
        true
    }
}

fn remember_events(w: &World, cultures: &mut [Culture], since: usize) {
    let start = w.events.partition_point(|e| e["year"].i() < since);
    for e in &w.events[start..] {
        let site = e["site"].i();
        let year = e["year"].i();
        let (key, weight): (_, usize) = match (e["type"].s(), e["kind"].s()) {
            ("famine", _) => (Scarcity, 62),
            ("war", _) => (Invasion, 66),
            ("trade", _) => (Trade, 32),
            ("founding" | "revolt", _) => (Revolt, 80),
            ("prayer", "silence") => (Abandonment, 56),
            ("death", _) => (Abandonment, 74),
            ("schism" | "dispute", _) | ("command", "defiance") => {
                let c = &mut cultures[site];
                if let Some(m) = c.custom.and_then(|k| c.memories.get_mut(&k)) {
                    m.strength /= 2;
                }
                continue;
            }
            _ => continue,
        };
        let strength = weight.saturating_sub(w.year - year) as u8;
        if strength == 0 {
            continue;
        }
        let source = Memory {
            strength,
            site,
            year,
            id: Some(e["id"].i()),
        };
        if e["type"] == "death" {
            for (town, c) in w.towns.iter().zip(cultures.iter_mut()) {
                if town.faith == e["faith"]
                    || w.extra["faiths"][town.faith.s()]["lostPatron"] == e["faith"]
                {
                    c.remember(key, source, 100);
                }
            }
        } else {
            cultures[site].remember(key, source, 100);
        }
    }
}

pub fn init(w: &mut World) {
    let mut cultures: Vec<_> = w
        .towns
        .iter()
        .map(|_| Culture {
            since: w.year,
            ..Culture::default()
        })
        .collect();
    remember_events(w, &mut cultures, w.year.saturating_sub(80));
    for (t, mut culture) in w.towns.iter_mut().zip(cultures) {
        culture.choose(w.year);
        t.culture = Some(culture);
    }
}

pub fn year(w: &mut World, migrations: &[(usize, usize, f64)]) {
    let mut cultures: Vec<_> = w.towns.iter().map(|t| t.culture.clone().unwrap()).collect();
    for (site, c) in cultures.iter_mut().enumerate() {
        let market = w.towns[site].market();
        let trading = market.exports + market.imports > 0.;
        for (key, m) in &mut c.memories {
            let loss = if *key == Isolation && trading { 6 } else { 1 };
            m.strength = m.strength.saturating_sub(loss);
        }
        let (key, strength) = if trading { (Trade, 4) } else { (Isolation, 3) };
        c.remember(
            key,
            Memory {
                strength,
                site,
                year: w.year,
                id: None,
            },
            42,
        );
    }
    remember_events(w, &mut cultures, w.year);
    for &(a, b, leaving) in migrations {
        let share = (4. * leaving / w.towns[b].pop).min(0.6);
        cultures[b].learn(w.towns[a].culture.as_ref().unwrap(), share);
    }
    for shipment in w.extra["economy"]["shipments"].arr() {
        let a = shipment["from"].i();
        let b = shipment["to"].i();
        cultures[b].learn(w.towns[a].culture.as_ref().unwrap(), 0.02);
        cultures[a].learn(w.towns[b].culture.as_ref().unwrap(), 0.02);
    }
    for (site, mut c) in cultures.into_iter().enumerate() {
        if c.choose(w.year) {
            if let Some(key) = c.custom {
                let memory = c.memories[&key];
                let (custom, experience, effect) = key.policy();
                let title = format!("{} adopts the {custom}", w.towns[site].name);
                let text = format!(
                    "Residents remember {experience} at {} in year {}. {effect}",
                    w.towns[memory.site].name, memory.year
                );
                let cause = memory
                    .id
                    .map_or(V::Null, |id| json!({"id":id,"year":memory.year}));
                record(w, site, "custom", title, text, cause, json!({"kind":key}));
            }
        }
        w.towns[site].culture = Some(c);
    }
}
