pub use serde_json::{json, Value as V};

mod model;
use model::{Town, World};

pub trait Fields {
    fn n(&self) -> f64;
    fn i(&self) -> usize;
    fn s(&self) -> &str;
    fn yes(&self) -> bool;
    fn arr(&self) -> &[V];
    fn list(&mut self) -> &mut Vec<V>;
}
impl Fields for V {
    fn n(&self) -> f64 {
        self.as_f64().unwrap_or_default()
    }
    fn i(&self) -> usize {
        self.n() as usize
    }
    fn s(&self) -> &str {
        self.as_str().unwrap_or_default()
    }
    fn yes(&self) -> bool {
        match self {
            V::Null => false,
            V::Bool(b) => *b,
            V::String(s) => !s.is_empty(),
            V::Number(_) => self.n() != 0.,
            _ => true,
        }
    }
    fn arr(&self) -> &[V] {
        self.as_array().map_or(&[], Vec::as_slice)
    }
    fn list(&mut self) -> &mut Vec<V> {
        self.as_array_mut().unwrap()
    }
}
pub fn js_round(x: f64) -> f64 {
    if x - x.floor() >= 0.5 {
        x.ceil()
    } else {
        x.floor()
    }
}
pub fn merge(target: &mut V, extra: V) {
    if let V::Object(m) = extra {
        target.as_object_mut().unwrap().extend(m)
    }
}
pub fn roll(w: &World, id: usize, channel: usize) -> f64 {
    draw(w.seed, w.year, id, channel)
}
fn draw(seed: i64, year: usize, id: usize, channel: usize) -> f64 {
    let v = seed as u32
        ^ (year as u32).wrapping_mul(0x7f4a7c15)
        ^ (id as u32).wrapping_mul(0xa5cb9243)
        ^ (channel as u32).wrapping_mul(0x9e3779b1);
    f64::from(mix(v)) / 4294967296.
}
fn mix(mut v: u32) -> u32 {
    v = (v ^ (v >> 16)).wrapping_mul(0x7feb352d);
    v = (v ^ (v >> 15)).wrapping_mul(0x846ca68b);
    v ^ (v >> 16)
}
pub fn valid_text(s: &str) -> bool {
    !s.chars().any(|c| {
        c.is_control()
            || matches!(
                c,
                '<'
                | '>'
                | '\u{ad}'
                | '\u{600}'..='\u{605}'
                | '\u{61c}'
                | '\u{6dd}'
                | '\u{70f}'
                | '\u{890}'..='\u{891}'
                | '\u{8e2}'
                | '\u{180e}'
                | '\u{200b}'..='\u{200f}'
                | '\u{202a}'..='\u{202e}'
                | '\u{2060}'..='\u{2064}'
                | '\u{2066}'..='\u{206f}'
                | '\u{feff}'
                | '\u{fff9}'..='\u{fffb}'
                | '\u{110bd}'
                | '\u{110cd}'
                | '\u{13430}'..='\u{1343f}'
                | '\u{1bca0}'..='\u{1bca3}'
                | '\u{1d173}'..='\u{1d17a}'
                | '\u{e0001}'
                | '\u{e0020}'..='\u{e007f}'
            )
    })
}
pub fn record(
    w: &mut World,
    site: usize,
    kind: &str,
    title: impl Into<String>,
    text: impl Into<String>,
    cause: V,
    extra: V,
) -> V {
    let year = w.year;
    let id = w.serial + 1;
    w.serial = id;
    let mut e = json!({
        "year": year, "id": id, "type": kind, "title": title.into(), "text": text.into(),
        "site": site, "realm": w.towns[site].realm,
        "cause": cause["id"], "causeYear": cause["year"]
    });
    merge(&mut e, extra);
    w.events.push(e);
    json!({"year":year,"id":id})
}
macro_rules! event {
    ($w:expr,$site:expr,$kind:expr,$title:expr,$text:expr,$cause:expr,$extra:expr $(,)?) => {{
        let (site, kind, title, text, cause, extra) = ($site, $kind, $title, $text, $cause, $extra);
        record($w, site, kind, title, text, cause, extra)
    }};
}
#[link(wasm_import_module = "math")]
extern "C" {
    fn pow(a: f64, b: f64) -> f64;
    fn sin(a: f64) -> f64;
    fn cos(a: f64) -> f64;
}
mod terrain;
fn first(values: &[&V]) -> V {
    values
        .iter()
        .find(|v| !v.is_null())
        .map_or(V::Null, |v| (*v).clone())
}
mod ambitions;
mod annual;
mod banks;
mod bridge;
mod courts;
mod culture;
use culture::Custom;
mod divinity;
mod economy;
mod knowledge;
mod ledger;
mod oracle;
mod religion;
mod rules;
mod society;
mod strategy;
mod succession;
mod temples;
mod voices;
mod world;
