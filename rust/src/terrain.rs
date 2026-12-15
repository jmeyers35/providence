use super::*;

#[no_mangle]
pub extern "C" fn next_seed(seed: u32) -> u32 {
    seed.wrapping_mul(1664525).wrapping_add(1013904223)
}

fn random(mut seed: u32) -> impl FnMut() -> f64 {
    move || {
        seed = next_seed(seed);
        f64::from(seed) / 4294967296.
    }
}

#[no_mangle]
pub extern "C" fn noise(x: f64, y: f64, seed: u32) -> f64 {
    let hash = |i: u32, j: u32| {
        let v = i.wrapping_mul(3266489917) ^ j.wrapping_mul(668265263) ^ seed;
        f64::from(mix(v) as i32) / 2147483648.
    };
    let (i, j) = (x.floor() as i32 as u32, y.floor() as i32 as u32);
    let (a, b) = (i.wrapping_add(1), j.wrapping_add(1));
    let smooth = |v: f64| {
        let f = v - v.floor();
        f * (f * (3. - 2. * f))
    };
    let (x, y) = (smooth(x), smooth(y));
    (hash(i, j) * (1. - x) + hash(a, j) * x) * (1. - y)
        + (hash(i, b) * (1. - x) + hash(a, b) * x) * y
}

fn geography(seed: u32) -> impl Fn(f64, f64) -> f64 {
    let mut rng = random(seed ^ 209013);
    let plates: Vec<_> = (0..7)
        .map(|i| {
            let angle = (i as f64 + rng() * 0.4) * std::f64::consts::TAU / 7.;
            (
                0.5 + unsafe { cos(angle) } * (0.22 + rng() * 0.085),
                0.5 + unsafe { sin(angle) } * (0.24 + rng() * 0.095),
                0.122 + rng() * 0.086,
                0.147 + rng() * 0.082,
            )
        })
        .collect();
    move |x, y| {
        let u = x * 1.32;
        let n = |scale: f64, delta| noise(u * scale, y * scale, seed.wrapping_add(delta));
        let dx = n(7., 2) * 0.068 + n(28., 5) * 0.021;
        let dy = n(7., 3) * 0.089 + n(24., 6) * 0.023;
        let mut dist = 16_f64;
        for &(a, b, c, d) in &plates {
            dist = dist.min(((x + dx - a) / c).powi(2) + ((y + dy - b) / d).powi(2));
        }
        let rim = 18. * x.min(y).min(1. - x).min(1. - y) - 0.2;
        rim.min(
            1. - dist.sqrt()
                + n(11., 0) * 0.32
                + n(30., 0) * 0.139
                + n(73., 0) * 0.071
                + n(181., 0) * 0.052,
        )
    }
}

#[no_mangle]
pub extern "C" fn moisture(seed: u32, x: f64, y: f64) -> f64 {
    noise(x * 5., y * 5., seed.wrapping_add(831))
        + noise(x * 16., y * 13., seed.wrapping_add(44)) * 0.4
        - (y - 0.5) * 0.48
}

#[no_mangle]
pub extern "C" fn heights(seed: u32, width: usize, height: usize) -> *mut u8 {
    let elevation = geography(seed);
    let mut bytes = Vec::with_capacity(width * height * 8);
    for row in 0..height {
        for column in 0..width {
            let value = elevation(column as f64 / width as f64, row as f64 / height as f64);
            bytes.extend_from_slice(&value.to_le_bytes());
        }
    }
    Box::into_raw(bytes.into_boxed_slice()).cast()
}

pub struct Site {
    pub x: f64,
    pub y: f64,
    pub quality: f64,
}
impl Site {
    pub fn distance(&self, b: &Site) -> f64 {
        ((self.x - b.x) * 1.32).powi(2) + (self.y - b.y).powi(2)
    }
}
pub fn sites(seed: u32) -> Vec<Site> {
    let elevation = geography(seed);
    let mut rng = random(seed);
    let mut candidates = vec![];
    let mut i = 0;
    while i < 700 || candidates.len() < 48 {
        i += 1;
        let x = 0.07 + rng() * 0.86;
        let y = 0.105 + rng() * 0.79;
        let h = elevation(x, y);
        if !(0.11..=0.79).contains(&h) {
            continue;
        }
        let humidity = moisture(seed, x, y);
        let quality = (1.15 + humidity * 0.24 - h * 0.33).clamp(0.7, 1.3);
        candidates.push((Site { x, y, quality }, 2.));
    }
    let mut sites = Vec::new();
    for _ in 0..24 {
        let mut best = 0;
        let mut score = -1.;
        for (i, (c, d)) in candidates.iter().enumerate() {
            let merit = d * (1. + 0.1 * c.quality);
            if merit > score {
                best = i;
                score = merit
            }
        }
        let (site, _) = candidates.remove(best);
        for (c, d) in &mut candidates {
            *d = c.distance(&site).min(*d)
        }
        sites.push(site);
    }
    sites
}
pub fn generate(seed: i64) -> V {
    let sites: Vec<_> = sites(seed as u32)
        .iter()
        .map(|s| json!({"x":s.x,"y":s.y,"quality":s.quality}))
        .collect();
    json!({"seed":seed,"sites":sites})
}
