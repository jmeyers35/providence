# Which models should tell the story of Providence?

December 15, 2026 · One world at five minutes per year

## Local results

**Trial results.** The strongest result was a council counteroffer that served a god's existing vow. The biggest risk is chapter publication. The writer found real connections and also added invented history. The reviewer caught the invention.

The local configuration uses GLM 5.3 Flash for councils, births and Gazette leads, GLM 5.3 for chapters and Claude Haiku 5.5 for both reviews. The [adapter](../openrouter.js) caps rates per model and allows OpenRouter to select providers under those prices. The Worker uses the same mix with Gemini 4 Neon at low effort for chapter drafts. The [monthly estimate](#monthly-costs-and-exposure) for the local mix is $2.03 at planning usage with 100-year chapters. Actual cost per published chapter remains unknown.

### Century chapters and reviewer checks

The [Lorebook](runtime.md#lorebook) now assigns 100 years per chapter. At five minutes per year, 30 days span 86.4 chapters on average, down from 135. The writer still sees at most 36 events. Code checks citation coverage. Haiku sees each paragraph with its own citations, including record titles and cause IDs, and checks factual support. Gazette review is unchanged.

On the final pass Haiku approved both corrected Neon chapters and rejected both corrupted copies. It caught the reversed shipment of 238 rations and the exchange of Eira and Vael as the god who sent rain and the god who got credit. It rejected both original GLM drafts. One GLM objection to “kept the field” is debatable. Of the two original Neon drafts, it rejected an unsupported explanation for an election and approved years 257–320. That approval missed a possible overstatement about why Mali Bracken recanted. These were development cases.

On a fresh local assignment for years 129–228, Neon low cost $0.06898 and the final Haiku review cost $0.00165. Haiku rejected the phrase “from Orinth” because the oath named two realms without specifying the shipment’s origin. The draft also asserted that religious division caused a change of allegiance. Across two reviewer versions, one new draft and 18 reviews cost $0.08889 in reported usage.

| Neon low scenario, all roles including 5.5% credit fee | One try per chapter | Two tries per chapter |
|---|---:|---:|
| Original 64-year cadence and original unit costs | $12.45 | $24.41 |
| 100-year cadence with the same unit costs | $8.14 | $15.80 |
| 100-year cadence at the single new sample’s cost | $6.93 | $13.36 |

These estimates include $0.46 for other roles before fees. The last row uses $0.07063 per attempt. A failed chapter remains eligible for another attempt every six years. The cadence reduces scheduled chapter volume by 36%. Actual spend depends on retries.

### Same-state comparison

The [trial](../research/openrouter-trial.js) reconstructs the original states through year 327 before requesting new proposals. Only turns with an existing recorded choice enter the comparison. This selects successful historical turns and excludes fallback years. Later states always use the original decisions. No model call occurs inside replay.

| Role | Final result | Judgment |
|---|---|---|
| Council | 24 legal choices from 24 states, 18 identical action and target pairs to Inkling | Some sharper decisions, similar recurring vocabulary. Ione still taught on all five turns. |
| Birth | Both choices legal and both portraits retained | Both chose Merciful, Night and the same drive. These were independent states with different available domains. They do little to demonstrate distinct voices. |
| Gazette | Three of four published, matching the historical count | Year 300 restored Kelmar in the headline but omitted House Crane there. The story named Senna of House Crane in the second sentence. |
| Gazette review | Approved the accurate control and rejected a reversed conquest | Also rejected the original archive headline about bread running out because a 31% deficit did not prove total exhaustion. A conservative call. |
| Lorebook | No publishable draft for years 257–320 in three variations | The last draft followed Voss from hunger to lending, then claimed a century of timely payments from one recorded debt. |
| Chapter review | Both drafts reaching review rejected | Haiku identified the unsupported century and named the two inadequate citations. The first draft failed local checks before review. |

In **year 270**, Inkling chose rain at Fen. Flash countered a granary pact offered at Solun with a proposal for Fen, where Serreis had pledged to keep the town fed. The offer's duration and location both matched the legal action.

> Taleis, meet me at Fen: sixty years of stored grain, no banners, no curses—only tides and patience.

In **year 312**, Flash addressed Ione as “keeper of night's mercy.” Ione governs Wisdom. The speaker, Noron, governs Night. The prompt supplies the speaker's domain but omits the other gods' domains. Fixing that information gap should precede any claim of better characterization.

The first pass with the original prompts accepted 23 of 24 council decisions, neither birth and one lead. Flash copied placeholder IDs and sometimes paired a legal action with the wrong site. The second pass used constrained action pairs, enumerated birth traits and a sentence field per source ID. The final pass reused those decisions and leads, requested specific defects from reviewers and revised the chapter instructions. These are development cases, not a blind benchmark. A comparison with the original Inkling results also includes prompt differences.

The final set of 38 responses cost $0.01255 according to returned usage. The slowest decision took 3.58 seconds and the chapter draft took 28.97 seconds. The three iterations used 80 distinct requests costing $0.03092 in total, excluding the separate world run. No recurring process is required to inspect the results.

### Separate running world

A fresh seed-714 database advanced one tick at a time from year 128 through 193 with the final mix. All 11 councils and one birth produced accepted actions. Three of seven Gazette leads published. After closing and reopening SQLite, the engine replayed the same world without further inference.

- In year 150 Rynora selected rain for Ilia but promised to fill Vale's wells. Legal choices can still produce misleading dialogue. Include the target name alongside its ID in the action menu in a future experiment.
- Haiku rejected a headline naming Lina as the conqueror of Vale. The source names Lina in the facts and Kelmar in the title. Both can be true. Conservative reviewing costs coverage.
- GLM's chapter took 68 seconds. It identified Joen as being from Doran when the cited oath was between Orinth and Veyra. Haiku caught it. Both complete chapter attempts with the final configuration failed review. The clock retries failed chapters, so the one-attempt cost estimate understates the risk.

The separate run added 28 responses costing $0.02294. All 108 responses together cost $0.05386 according to returned usage, before account fees. No paid clock was left running. The next trial replaced the chapter writer.

### Gemini 4 Neon historian comparison

The [historian trial](../research/neon-trial.js) reused both GLM assignments, including the previous endings, same chapter instructions and the same Haiku reviewer. The two high-effort Neon requests each consumed all 16,384 output tokens in reasoning and returned no draft. Together they cost $0.50189. The local Neon option now uses low effort.

| Years | GLM 5.3 high, draft + review | Neon low, draft + review | Neon draft time | Neon words |
|---|---:|---:|---:|---:|
| 129–192 | $0.01916 | $0.08379 | 43.6 s | 503 |
| 257–320 | $0.00804 | $0.08418 | 42.9 s | 454 |

The four low-effort draft and review calls cost $0.16797. All six new charges matched the OpenRouter generation ledger, totaling $0.66987. GLM costs were from the previous run. At the original 135 attempts a month plus the observed $0.46 for other roles and 5.5% on credit purchases, Neon projects to $12.45 for one attempt per chapter or $24.41 for two. Neither writer achieved a publishable chapter under this reviewer, so those numbers do not predict the cost of keeping up.

Neon avoided both clear GLM inventions and connected Mirea's allegiance to the Seven Lamps with the credit given for Ione's teaching. It still implied that religious disagreement drove elections at Belis without an explicit causal link. Its 454-word chapter passed the 400-word floor but missed the 500-word target. Haiku rejected both drafts. Its claims about missing coverage did not hold up. Neon cited 8, 3, 6 and 5 events across the first assignment's four intervals and 6, 3, 5 and 8 across the second. This led to the [revised chapter review](#century-chapters-and-reviewer-checks).

### Local commands

- `npm run openrouter` starts a **paid** local clock with all six roles. Supply `OPENROUTER_API_KEY` or the ignored file `data/openrouter.key` (override with `PROV_OPENROUTER_FILE`). The default save is `data/openrouter.sqlite`. An explicit `PROVIDENCE_DB` takes precedence. Stop with Control-C. The regular start command retains its existing behavior.
- `node research/openrouter-trial.js --paid` fetches the public inputs and requests only missing responses, up to 38 calls on a fresh checkout. The local files under `artifacts/openrouter/evaluated/` hold the packets, replies, usage, review defects and summary. The trials use no production secrets or saves. Run without `--paid` to check a completed recording offline. Use a fresh artifact directory after changing prompts, since existing replies are reused by packet.
- `node research/model-costs.js` compares monthly scenarios offline. The Local and Neon rows use the same models outside chapter drafting.
- `PROV_LORE_MODEL=neon npm run openrouter` selects Neon for paid local chapter drafts only. GLM remains the default. With the previous trial files in `artifacts/openrouter/` (world-27 and evaluated/chapter-320), run `node research/neon-trial.js` to recheck the low-effort recordings. Add `--paid` only to buy missing drafts and reviews, at most four calls.

## Original shortlist

The initial candidate list below includes alternatives that have not been run on these cases.

| Role | First candidate | USD / 30 days | What should improve |
|---|---|---:|---|
| Council action and speech | GLM 5.3 Flash | 0.80 | Choose a legal action that serves this god's interests. Make the speaker identifiable without saying their name. Compare Gemini 3.8 Flash for $4.71 more. |
| Oracle birth | Gemini 4 Neon | 1.48 | Pick a coherent response to a town's need and a distinctive portrait. Hydrogen costs half as much if it ties. |
| Gazette lead | GLM 5.3 Flash | 0.38 | Preserve the actor, place and change of hands under tight sentence rules. Compare against the free digest as well as Mini. |
| Gazette review | Claude Haiku 5.5 | 0.20 | Catch a reversed actor or misattributed sign without discarding precise paraphrases. |
| Lorebook draft | GLM 5.3 | 0.53 | Carry two or three threads across 100 years. Compare directly with Opus 5.5 and Neon. |
| Lorebook review | Claude Haiku 5.5 | 0.08 | Check the cited evidence for each paragraph, especially promises, attribution and causality. Try GPT-6 Luna at the same price for either review. |

## What the archive reveals

I replayed the [public ledger for years 168–327](https://providence-atlas.jacobmeyers065.workers.dev/api/ledger?start=167&until=327) from its initial state with the tracked engine. All 416 event IDs, titles and texts matched the [public record](https://providence-atlas.jacobmeyers065.workers.dev/api/gazette?since=167&until=327). I reconstructed the prompts with a mock transport. The public token header at year 327 reported 38 calls, 32,231 input and 37,333 output tokens cumulatively. It combines roles and cannot establish per-role cost or a failure rate.

**Councils.** There were 24 recorded model decisions in 27 council slots and two additional births. Of the 24 decisions, 14 differed from the first ranked action in that state. Yet all five Vael decisions were banners and all five Ione decisions were teaching. That's plausible specialization. To test judgment, use a case where loyalties compete. In year 300 Serreis passed over the first offer to anoint Pere and instead brought rain to Fen, already 64 years into a 77-year food goal. The speech referred vaguely to a tally. A stronger line could make the stakes legible even without opening the Pantheon.

> Fen, I have counted sixty-four years at your table, and I owe you thirteen more.

This is an illustrative rewrite. The action buys three seasons of rain. The vow remains unfulfilled. Score the decision and line separately. The [council prompt](../rust/src/divinity.rs) only includes a short history and truncates at 1,550 UTF-16 units under the current rules. Test a second prompt with the last utterance and an explicit unresolved obligation before paying more for every turn.

**Births.** Taleis and Noron both chose the same drive and both portraits evoke lights kept for forgotten names. The [Oracle](../rust/src/oracle.rs) sees the living gods' names, domains and temperaments, but misses their portraits and drives. Include those in a separate prompt experiment. Check the stored portrait too. A legal birth can silently lose a line outside the allowed characters or 11–140 length.

**Gazette.** Issues 290–310 had written leads and 320 used a digest. Earlier digests may predate activation. The [year 300 headline](https://providence-atlas.jacobmeyers065.workers.dev/?view=gazette&edition=300) reads “Garo ends his term as delegates choose a new house.” It drops both House Crane and Kelmar. “House Crane takes the lead in Kelmar” passed [local validation](../newsroom.js) with an illustrative two-sentence article and a stubbed reviewer. Ask for the new ruler and realm in a succession headline. Only the lead and up to two effects reach the writer. The other stories cannot benefit from an expensive model today.

**Lorebook.** The [first four chapters](runtime.md#lorebook) include human selection and editing. Use them as a quality target. Compare new raw drafts against fresh Small drafts. The [writer](../lore-writer.js) selected 36 events for years 257–320. Here is an illustrative passage using [records 594, 621, 625, 639, 644, 648 and 650](https://providence-atlas.jacobmeyers065.workers.dev/api/events?since=298&until=320).

> Senna of House Crane took Voss from Selka. Ten years later the grain stores fell 31% short of a full ration for every household, and the elders raised Selka’s colors again.
>
> Six years after the shortage, Voss had grain to lend. It sent 586 rations to Durn. The next year Durn still fell 49% short. Eira sent three seasons of rain, and Idis Vine gave Vael the credit. In year 320 the last 151 silver reached Voss.

A useful writer finds the reversal from hunger to lending. A useful reviewer distinguishes who sent the rain from who got credit, and refuses to infer that rain paid off the loan. The two paragraphs are examples written for this note.

## Evidence behind the shortlist

Rates are paired input and output USD per million tokens at the indicated provider. Links go to [Tinker](https://thinkingmachines.ai/tinker/pricing/) or the OpenRouter model page. The columns use [Arena creative writing preferences](https://llmbenchmark.ai/benchmarks/lmarena-creative-writing) and the [Artificial Analysis Intelligence Index](https://llmbenchmark.ai/rankings/intelligence) as published on December 15. Higher is better within each column. Neither measures Providence factual accuracy, short-response latency or performance at low effort. Small gaps can fall within sampling error, especially for Mini and Small with only 423 and 644 writing votes.

| Model | Provider | Input / output | Writing | Intelligence |
|---|---|---:|---:|---:|
| Inkling 2 Mini | Tinker | 0.15 / 0.50 | 1207 | 20 |
| Inkling 2 Small | Tinker | 0.30 / 1.00 | 1345 | 31 |
| [GLM 5.3 Flash](https://openrouter.ai/z-ai/glm-5.3-flash) | Fireworks standard | 0.15 / 0.50 | 1443 | 28 |
| [Claude Haiku 5.5](https://openrouter.ai/anthropic/claude-haiku-5.5) | Anthropic | 0.10 / 0.50 | 1335 | 37 |
| [GPT-6 Luna](https://openrouter.ai/openai/gpt-6-luna) | OpenAI | 0.10 / 0.50 | 1361 | 28 |
| [GLM 5.3](https://openrouter.ai/z-ai/glm-5.3) | Cloudflare | 0.56 / 1.76 | 1459 | 32 |
| [Gemini 3.8 Flash](https://openrouter.ai/google/gemini-3.8-flash) | Google AI Studio, 50% off | 0.75 / 3.75 | 1495 | 31 |
| [Gemini 4 Hydrogen](https://openrouter.ai/google/gemini-4-hydrogen) | Google AI Studio | 1.50 / 7.50 | 1510 | 54 |
| [Claude Sonnet 5.5](https://openrouter.ai/anthropic/claude-sonnet-5.5) | Anthropic | 2 / 10 | 1465 | 55 |
| [Gemini 4 Neon](https://openrouter.ai/google/gemini-4-neon) | Google AI Studio | 3 / 15 | 1521 | 62 |
| [Claude Opus 5.5](https://openrouter.ai/anthropic/claude-opus-5.5) | Anthropic | 4 / 20 | 1532 | 59 |

[EQ-Bench long-form writing](https://www.benchmarkalmanac.com/benchmarks/eqbench-longform-writing/) puts GLM 5.3 at 81.8 and Opus 5.5 at 84.6. GLM is worth testing at about a tenth the draft cost, though its always-on reasoning defaults to maximum. Start with low effort and measure the actual bill. Sonnet costs $2.68 per month for drafts and is a reasonable intermediate choice if GLM fails on source discipline. Haiku's intelligence score makes it an interesting inexpensive reviewer. Its writing score gives little reason to replace Small as author.

## Monthly costs and exposure

Run `node research/model-costs.js` for every model by role and edit the [assumptions](../research/model-costs.js) to reprice. These are scenarios in USD for 30 days, before [OpenRouter fees](https://openrouter.ai/pricing) (5.5% on the pay-as-you-go plan), taxes and cache discounts. All comparisons hold token counts constant. With the discount removed, Gemini 3.8 Flash councils add another $5.51 per month to the Voice and Both rows.

| Mix | One try per chapter | Two tries per chapter | One try, all calls use full output limits |
|---|---:|---:|---:|
| Inkling as configured | 1.93 | 2.40 | 7.10 |
| Local, GLM Flash births and GLM chapters | 2.03 | 2.64 | 7.45 |
| Neon, Local with Neon chapters | 5.53 | 9.62 | 26.83 |
| Value, first candidates above | 3.47 | 4.07 | 9.25 |
| Voice, Value with Gemini 3.8 Flash councils | 8.18 | 8.78 | 17.18 |
| Book, Value with Opus 5.5 chapters | 8.30 | 13.73 | 35.97 |
| Both council and chapter upgrades | 13.01 | 18.44 | 43.89 |

| Job | Calls | Mean prompt characters sampled | Assumed input / billed output tokens per call |
|---|---:|---:|---:|
| Council | 1,440 | 2,598 across 27 | 850 / 850 |
| Birth | 76 | 1,502 across 2 | 500 / 1,200 |
| Gazette draft | 864 | 855 across 15 | 300 / 800 |
| Gazette review | 864 | 1,018 across 3 | 350 / 400 |
| Lorebook draft | 86.4 | 9,022 for year 320 | 3,000 / 2,500 |
| Lorebook review | 86.4 | 11,254 using the previous chapter as a size proxy | 3,700 / 1,000 |

The clock advances 8,640 years. Birth volume scales the [127 births in 14,400 seeded years](oracle.md). Prompt lengths include system and user content. Input estimates allow for formatting and tokenization. Output estimates include reasoning. Anchors are [833 output tokens per recorded council](models.md), [1,194 for a birth](runtime.md) and [1,232 for one lead draft](gazette.md). Review and chapter outputs are planning assumptions. No role-level production usage is available. A model spending twice as many output tokens can erase a price advantage.

Cost per job is calls × (input tokens × input rate + output tokens × output rate) / 1,000,000. The scenarios charge a review on every attempt. Local rejection can skip that cost. Chapter failure can trigger another attempt on a later eligible tick, up to roughly 1,440 attempts per month. The [clock](../archive.js) has no daily spending cap. Treat the full-output column as a stress case, never a ceiling.

## Proposed broader comparison, pending authorization

Freeze identical inputs outside the live world. Keep inference separate from replay. The [calculator](../research/model-costs.js) prices 282 requests at **$1.10** with planning usage or **$4.88** at current completion limits with the same inputs. Set a $6 experiment ceiling across providers and stop before exhausting it. No retries. Use the existing byte, output and 25/120-second time limits.

1. Give Mini, GLM Flash, Haiku and Gemini 3.8 Flash the 24 council states with recorded answers. Shuffle and blind the results. Grade legal action, response to obligations, voice and consistency between speech and effect. Compare to ranked instinct too. Include timeouts as losses. Follow up with paired seeded runs only if an alternative wins on fixed states.
2. Give Mini, Hydrogen and Neon six birth states, including years 235 and 307 plus four seeded vacancies. Check valid traits, portrait survival, fit to the prayer and distinctness across the pantheon.
3. Give Mini, GLM Flash and Haiku 12 identical Gazette leads. Give Small, GLM 5.3, Neon and Opus six identical 100-year assignments, using separate seeded eras as needed. Check all drafts locally. Blind-rank factual survivors for concrete changes readers can recall, narrative continuity and fresh language. Require a clear preference before paying the premium.
4. Give Haiku, Luna and the current reviewer 24 Gazette and 12 chapter checks, half correct and half deliberately corrupted. Swap actors in event 594, reverse the credit in 648, or turn a promise into fulfillment. Use mutations that pass the deterministic checks. Track false approvals and false rejections separately. Reject any reviewer that approves a planted material error, then expand the sample before rollout.
5. Record provider, model version, effort, usage, cost, latency, validation and verdict. Compare cost per correct publication or usable turn including failed requests. Check p95 against the clock. Keep the winning prompt fixed while comparing models, then test prompt changes separately.

The [provider routing controls](https://openrouter.ai/docs/guides/routing/provider-selection) require supported parameters and cap rates. The application keeps engine validation, fallback digests, instinct and replay. The versioned Lorebook view reads Inkling, GLM and Neon chapters. Archived Gazette articles without an author retain the original Inkling attribution.
