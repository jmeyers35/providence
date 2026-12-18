use crate::V;
use serde::{Deserialize, Serialize};

#[derive(Deserialize, Serialize)]
pub struct World {
    pub seed: i64,
    pub year: usize,
    pub serial: usize,
    pub events: Vec<V>,
    pub routes: Vec<V>,
    pub rules: V,
    pub realms: Vec<V>,
    pub towns: Vec<Town>,
    pub gods: Vec<V>,
    #[serde(flatten)]
    pub extra: V,
}

#[derive(Deserialize, Serialize)]
pub struct Town {
    pub id: usize,
    pub name: String,
    pub realm: usize,
    pub origin: usize,
    pub capital: bool,
    pub quality: f64,
    pub base: f64,
    pub near: Vec<usize>,
    pub pop: f64,
    pub food: f64,
    pub soil: f64,
    pub tech: usize,
    pub faith: V,
    pub shrine: V,
    pub plague: usize,
    pub stress: usize,
    pub ward: usize,
    pub might: usize,
    pub study: usize,
    pub conquered: usize,
    pub scar: usize,
    pub shortage: V,
    pub occupation: V,
    pub omen: V,
    pub disaster: V,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub culture: Option<crate::culture::Culture>,
    #[serde(flatten)]
    pub records: Records,
}

#[derive(Deserialize, Serialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct Forge {
    pub ore: f64,
    pub charcoal: f64,
    pub iron: f64,
    pub ore_price: f64,
    pub charcoal_price: f64,
    pub iron_price: f64,
    pub mined: f64,
    pub burned: f64,
    pub smelted: f64,
    pub repaired: f64,
    pub limit: String,
}

#[derive(Deserialize, Serialize, Default)]
pub struct Bank {
    pub reserves: f64,
    pub loans: f64,
    pub deposits: f64,
    pub equity: f64,
    pub loss: f64,
    pub issued: f64,
    pub rate: f64,
}

#[derive(Deserialize, Serialize)]
pub struct Share {
    pub bank: usize,
    pub amount: f64,
}

#[derive(Deserialize, Serialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct Accounts {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub bank: Option<Bank>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub funding: Vec<Share>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub forge: Option<Forge>,
    pub alms: f64,
    pub specialty: String,
    pub cash: f64,
    pub debt: f64,
    pub creditor: Option<usize>,
    pub due: Option<f64>,
    pub embargo: usize,
    pub note: V,
    pub grove: f64,
    pub skill: f64,
    pub tools: f64,
    pub timber: f64,
    pub price: f64,
    pub tool_price: f64,
    pub wood_price: f64,
    pub grain: f64,
    pub harvest: f64,
    pub imports: f64,
    pub exports: f64,
    pub bought: f64,
    pub sold: f64,
    pub logged: f64,
    pub forged: f64,
    #[serde(flatten)]
    pub other: serde_json::Map<String, V>,
}

pub struct Records {
    pub fields: V,
    pub market: Option<Accounts>,
}

impl Default for Records {
    fn default() -> Self {
        Self {
            fields: crate::json!({}),
            market: None,
        }
    }
}
impl Records {
    pub fn open(&mut self, accounts: Accounts) {
        self.fields["market"] = V::Null;
        self.market = Some(accounts);
    }
}

impl<'de> Deserialize<'de> for Records {
    fn deserialize<D: serde::Deserializer<'de>>(deserializer: D) -> Result<Self, D::Error> {
        let mut fields = V::deserialize(deserializer)?;
        let market = fields
            .get_mut("market")
            .map(|item| serde_json::from_value(item.take()))
            .transpose()
            .map_err(serde::de::Error::custom)?;
        Ok(Self { fields, market })
    }
}

impl Serialize for Records {
    fn serialize<S: serde::Serializer>(&self, serializer: S) -> Result<S::Ok, S::Error> {
        use serde::ser::SerializeMap;
        let fields = self.fields.as_object().unwrap();
        let mut map = serializer.serialize_map(Some(fields.len()))?;
        for (key, value) in fields {
            if key == "market" {
                map.serialize_entry(key, &self.market)?;
            } else {
                map.serialize_entry(key, value)?;
            }
        }
        map.end()
    }
}

impl Town {
    pub fn market(&self) -> &Accounts {
        self.records
            .market
            .as_ref()
            .expect("market before industrialization")
    }
    pub fn market_mut(&mut self) -> &mut Accounts {
        self.records
            .market
            .as_mut()
            .expect("market before industrialization")
    }
}
