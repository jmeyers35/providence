# Which decisions benefit from a model?

See [OpenRouter candidates by role](openrouter.md) for the December 2026 writing and decision review, monthly costs and proposed comparison.

The engine sets prices, legal targets and the effects of each action. The god chooses one offer, including the option to keep its power. The model can depart from the highest-ranked choice and address mortals. It cannot supply its own consequences. A public utterance can be inaccurate. Look at the effect after the quotation to see what happened.

## Recorded trials

Each row pairs one 100-year simulation with instinct alone on the same seed. All 16 councils receive proposals in each complete model run. A missing or invalid answer invokes instinct. “Changed” compares a valid choice with the ranked first offer in that exact state. “Owners” counts towns that answer to a different realm at year 100. The baseline diverges after the first decision, so these two columns measure different effects.

| Model | Seed | Accepted | Changed | Owners | Baseline population | Model population |
|---|---:|---:|---:|---:|---:|---:|
| Inkling 2 Mini | 714 | 14 | 11 | 3 | 103,083 | 103,068 |
| Qwen 2.5 0.5B | 714 | 14 | 5 | 4 | 103,083 | 102,430 |
| Qwen 2.5 0.5B | 57 | 14 | 5 | 0 | 105,155 | 105,672 |
| Qwen 2.5 0.5B | 926 | 16 | 5 | 4 | 101,500 | 102,604 |

[Inkling responses](inkling.json) changed the outcome in Dorin, Edra and Nera. In year 6, Eira chose rain in Mirea over instruction at a different site. Two turns reached the output limit. The [local responses](oracle.json) often echo the instructions. Eleven recorded speeches contain “Speak to”. The live local adapter substitutes an authored line when it detects copied instructions. The choice of action remains with the model. An occasional false attribution still slips through. The sample supports testing model choice and speech at councils. It cannot establish superiority across seeds or whether people care more about those histories.

The [first trial](truncated.json) recorded ten responses, all cut off at 384 tokens, and was interrupted. Another in-flight request may have incurred a charge. The second trial increased the limit to 1,536 and asked the model to respond immediately. Those changes were simultaneous. [The Serving documentation](https://tinker-docs.thinkingmachines.ai/tinker/serving/features/) says “none” still allows reasoning and JSON schema enforcement is unavailable. The application discards private reasoning.

The complete century used 8,762 reported input tokens and 13,321 output tokens. At [uncached prices](https://tinker-docs.thinkingmachines.ai/tinker/models/models_and_pricing/) the estimate is **$0.007975**. The ten earlier responses add about $0.00274. The combined recorded estimate is **$0.01071**, before any discounts, taxes or unrecorded usage. This is not a verified bill. Read [the capacity plan](capacity.md) for request frequency and costs.

## Run locally without paid inference

The existing checkout has the model under `data/qwen.gguf`. In a clean copy, install dependencies and download the [official Qwen GGUF](https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF/blob/main/qwen2.5-0.5b-instruct-q4_k_m.gguf). The source archive omits weights.

```sh
npm ci
mkdir -p data
curl -fL https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF/resolve/main/qwen2.5-0.5b-instruct-q4_k_m.gguf -o data/qwen.gguf
echo '74a4da8c9fdbcd15bd1f6d01d621410d31c6fc00986f5eb687824e7b93d7a9db  data/qwen.gguf' | shasum -a 256 -c -
PROV_LOCAL_MODEL=data/qwen.gguf npm start
```

The child process loads the model for each council, then releases it. If the optional native module is unavailable, output is malformed or the process exceeds 40 seconds, the clock continues with instinct. Run `PROV_LOCAL_MODEL=data/qwen.gguf node verify-morning.js` to test the child process against a temporary database. In a separate copy, run `PROV_LOCAL_MODEL=data/qwen.gguf node oracle-trial.js` to regenerate the raw local trial file. New inference can vary by hardware and software version.

## Opt in to recurring paid inference

The local setup command `./enable-tinker` prompts for a key without echoing it. The file is plain text readable by its owner. If it already exists, do not enter the key again. Start a single server with `PROV_WATCH_TINKER=1 npm start` to activate paid decisions. Stop it with Control-C and restart with the free settings above to disable paid inference. Both commands use the same clock and history. See [the deployment guide](runtime.md) for Cloudflare secrets.

The standalone trial and the live server are separate. Run `node inkling-trial.js` to replay the existing tape with no calls. The explicit `--paid` option fills missing trial entries using the local key only. It never repeats a recorded turn. A complete trial is 16 calls independent of the live server. Preserve the original recording. The browser and regression tests depend on it.
