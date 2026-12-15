use crate::*;

pub fn run(mut q: V) -> V {
    if q["rule"] == "produce" {
        let mut town: Town = serde_json::from_value(q["w"].take()).unwrap();
        let result = economy::produce(&mut town);
        return json!([town, result]);
    }
    let mut w: World = serde_json::from_value(q["w"].take()).unwrap();
    let mut bids = q["bids"].take();
    let rule = q["rule"].s();
    let site = q["site"].i();
    let god = q["god"].i();
    let amount = q["amount"].n();
    let action = &q["action"];
    let reference = &q["ref"];
    let mut result = V::Null;
    match rule {
        "record" => {
            result = record(
                &mut w,
                site,
                q["kind"].s(),
                q["title"].s(),
                q["text"].s(),
                q["cause"].clone(),
                q["extra"].clone(),
            );
        }
        "politics" => courts::politics(&mut w),
        "courtTrade" => courts::court_trade(&mut w, q["donor"].i(), site, amount),
        "clearMarkets" => economy::clear(&mut w, false),

        "initFaith" => religion::init_faith(&mut w),
        "faithYear" => religion::faith_year(&mut w),
        "spread" => religion::spread(&mut w, q["donor"].i(), site, amount),
        "migrateFaith" => religion::migrate_faith(&mut w, site, q["refuge"].i(), amount),
        "interpret" => religion::interpret(&mut w, site, god, reference),
        "claimFaith" => religion::claim_faith(&mut w, site, god, reference),
        "divineYear" => oracle::divine_year(&mut w),
        "templeYear" => temples::temple_year(&mut w),
        "voicesYear" => voices::voices_year(&mut w),
        "consult" => return oracle::consult(&w),
        "birth" => result = json!(oracle::birth(&mut w, &q["choice"], &q["decision"])),
        "signatureBid" | "templeBids" | "voiceBids" => {
            let update = match rule {
                "signatureBid" => oracle::signature_bid,
                "templeBids" => temples::temple_bids,
                _ => voices::voice_bids,
            };
            update(&w, god, bids.list());
            return bids;
        }
        "gift" | "templeAct" | "voiceAct" => {
            let act = match rule {
                "gift" => oracle::gift,
                "templeAct" => temples::temple_act,
                _ => voices::voice_act,
            };
            result = act(&mut w, god, site, action, q["speech"].s(), q["source"].s());
        }
        "answer" => temples::answer(&mut w, god, site, action, reference),
        "hear" => voices::hear(&mut w, god, site, action, reference),
        "strategyPrompt" => return V::String(strategy::strategy_prompt(&w, god)),
        "templePrompt" => return V::String(temples::temple_prompt(&w, god)),
        "voicePrompt" => return V::String(voices::voice_prompt(&w, god)),
        "voiceLine" => return V::String(voices::voice_line(&w, god, site, action)),
        _ => panic!("unknown rule"),
    }
    json!([w, result])
}
