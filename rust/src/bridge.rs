use super::*;
use serde::{Deserialize, Serialize};
use std::cell::RefCell;

#[no_mangle]
pub extern "C" fn abi_version() -> u32 {
    3
}

#[no_mangle]
pub extern "C" fn allocate(len: usize) -> *mut u8 {
    Box::into_raw(vec![0u8; len].into_boxed_slice()).cast()
}
unsafe fn take(ptr: *mut u8, len: usize) -> Box<[u8]> {
    Box::from_raw(std::ptr::slice_from_raw_parts_mut(ptr, len))
}
#[no_mangle]
pub unsafe extern "C" fn release(ptr: *mut u8, len: usize) {
    drop(take(ptr, len))
}

fn output(bytes: Vec<u8>) -> u64 {
    let bytes = bytes.into_boxed_slice();
    ((bytes.len() as u64) << 32) | (Box::into_raw(bytes).cast::<u8>() as u64)
}

fn encode(value: &impl Serialize) -> u64 {
    output(serde_json::to_vec(value).unwrap())
}

#[derive(Deserialize)]
struct Simulation {
    op: String,
    #[serde(alias = "initial")]
    w: World,
    #[serde(flatten)]
    args: V,
}

#[derive(Serialize)]
struct History {
    world: World,
    rows: Vec<V>,
}

#[no_mangle]
pub unsafe extern "C" fn simulate(ptr: *mut u8, len: usize) -> u64 {
    let Ok(Simulation { op, mut w, args }) = serde_json::from_slice(&take(ptr, len)) else {
        return 0;
    };
    match op.as_str() {
        "ledger" => return output(ledger::ledger(w, &args)),
        "choice" => return encode(&divinity::choice(&w, true)),
        "recovery" => return encode(&oracle::recovery(&w, args["god"].i())),
        "step" => annual::step(&mut w, &args["decisions"]),
        "upgrade" => annual::upgrade(&mut w),
        "industrialize" => annual::industrialize(&mut w),
        "awaken" => annual::awaken(&mut w),
        "diplomacy" => annual::enable_diplomacy(&mut w),
        "pantheon" => annual::enable_pantheon(&mut w),
        "cultures" => annual::enable_cultures(&mut w),
        "advance" | "replay" | "survey" | "batch" => {
            let rows = ledger::advance(&mut w, &op, &args);
            if matches!(op.as_str(), "batch" | "survey") {
                return encode(&History { world: w, rows });
            }
        }
        _ => return 0,
    }
    encode(&w)
}

thread_local! {
    static LIVE: RefCell<Option<World>> = const { RefCell::new(None) };
}

#[no_mangle]
pub unsafe extern "C" fn restore(ptr: *mut u8, len: usize) -> bool {
    let Ok(world) = serde_json::from_slice(&take(ptr, len)) else {
        return false;
    };
    LIVE.set(Some(world));
    true
}

#[no_mangle]
pub extern "C" fn proposal() -> u64 {
    LIVE.with_borrow(|slot| encode(&divinity::choice(slot.as_ref().unwrap(), true)))
}

#[no_mangle]
pub unsafe extern "C" fn tick(ptr: *mut u8, len: usize) -> u64 {
    let Ok(args) = serde_json::from_slice(&take(ptr, len)) else {
        return 0;
    };
    LIVE.with_borrow_mut(|slot| {
        let w = slot.as_mut().unwrap();
        encode(&ledger::advance(w, "batch", &args))
    })
}

#[no_mangle]
pub extern "C" fn save() -> u64 {
    LIVE.with_borrow(|slot| encode(slot.as_ref().unwrap()))
}

#[no_mangle]
pub unsafe extern "C" fn run(ptr: *mut u8, len: usize) -> u64 {
    let Ok(mut q): Result<V, _> = serde_json::from_slice(&take(ptr, len)) else {
        return 0;
    };
    let seed = q["seed"].n() as i64;
    match q["op"].s() {
        "rules" => encode(&rules::run(q)),
        "create" => encode(&world::create(seed, q["options"].take())),
        "generate" => encode(&terrain::generate(seed)),
        "draws" => encode(
            &(0..q["count"].i())
                .map(|i| draw(seed, q["year"].i(), i, 2))
                .collect::<Vec<_>>(),
        ),
        "valid" => encode(&divinity::valid(&q["choice"], &q["decision"])),
        "cleanBirth" => encode(&oracle::clean_birth(&q["decision"])),
        "cleanDecision" => {
            let c = &q["choice"];
            let d = &q["decision"];
            if !divinity::valid(c, d) {
                encode(&V::Null)
            } else if c["oracle"].yes() {
                encode(&oracle::clean_birth(d))
            } else {
                encode(
                    &json!({"god":d["god"],"kind":d["kind"],"target":d["target"],"speech":d["speech"].s().trim()}),
                )
            }
        }
        _ => 0,
    }
}
