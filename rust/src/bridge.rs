use super::*;
#[no_mangle]
pub extern "C" fn abi_version() -> u32 {
    2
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

#[no_mangle]
pub unsafe extern "C" fn run(ptr: *mut u8, len: usize) -> u64 {
    let input = take(ptr, len);
    let Ok(request) = serde_json::from_slice(&input) else {
        return 0;
    };
    drop(input);
    let response = dispatch(request);
    let bytes = serde_json::to_vec(&response).unwrap().into_boxed_slice();
    ((bytes.len() as u64) << 32) | (Box::into_raw(bytes).cast::<u8>() as u64)
}
fn dispatch(mut q: V) -> V {
    let seed = q["seed"].n() as i64;
    match q["op"].s() {
        "rules" => rules::run(q),
        "ledger" => ledger::ledger(q),
        "batch" | "advance" | "survey" | "replay" => ledger::advance(q),
        "recovery" => json!(oracle::recovery(&q["w"], q["god"].i())),
        "valid" => json!(divinity::valid(&q["choice"], &q["decision"])),
        "cleanBirth" => oracle::clean_birth(&q["decision"]),
        "cleanDecision" => {
            let c = &q["choice"];
            let d = &q["decision"];
            if !divinity::valid(c, d) {
                V::Null
            } else if c["oracle"].yes() {
                oracle::clean_birth(d)
            } else {
                json!({"god":d["god"],"kind":d["kind"],"target":d["target"],"speech":d["speech"].s().trim()})
            }
        }
        "draws" => V::Array((0..q["count"].i()).map(|i| json!(roll(&q, i, 2))).collect()),
        "generate" => terrain::generate(seed),
        "create" => world::create(seed, q["options"].take()),
        "choice" => divinity::choice(&q["w"], true),
        "step" | "upgrade" | "industrialize" | "awaken" => {
            let mut w = q["w"].take();
            match q["op"].s() {
                "step" => annual::step(&mut w, &q["decisions"]),
                "upgrade" => annual::upgrade(&mut w),
                "industrialize" => annual::industrialize(&mut w),
                _ => annual::awaken(&mut w),
            };
            w
        }
        _ => panic!("unknown operation"),
    }
}
