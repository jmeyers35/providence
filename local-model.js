import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { fileURLToPath } from 'node:url'
import { validDecision } from './public/engine.js'

// An isolated process releases the model between councils. It cannot hold the clock indefinitely.
export async function localDecide(choice) {
  try {
    const { stdout } = await promisify(execFile)(
      process.execPath,
      [fileURLToPath(import.meta.url), JSON.stringify(choice)],
      { timeout: 40000, killSignal: 'SIGKILL' },
    )
    const decision = JSON.parse(stdout.trim().split('\n').at(-1))
    return validDecision(choice, decision) ? decision : null
  } catch (error) {
    console.warn('No local oracle response', error.code ?? error.name)
    return null
  }
}

export async function openOracle() {
  const { getLlama, LlamaChatSession } = await import('node-llama-cpp')
  const llama = await getLlama({ build: 'never' })
  const model = await llama.loadModel({ modelPath: process.env.PROV_LOCAL_MODEL })
  async function decide({ prompt, actions, god, oracle }) {
    const context = await model.createContext({ contextSize: 2048, threads: 3 })
    try {
      const session = new LlamaChatSession({
        contextSequence: context.getSequence(),
        systemPrompt: oracle
          ? 'You are the Oracle who creates a new deity for a world of mortals. Use the world history to choose a name, domain, personality, ambition and hometown. Write one original sentence explaining the new god’s character in under 15 words. Output JSON only.'
          : 'You are a god in an ancient world. Pick one available deed to further your stated ambition. Return JSON with a deed and a short public blessing or warning in plain English. Never mention game mechanics or points.',
      })
      if (oracle) {
        const properties = Object.fromEntries(
          Object.entries(oracle).map(([key, values]) => [key, { enum: values }]),
        )
        const grammar = await llama.createGrammarForJsonSchema({
          type: 'object',
          properties: {
            ...properties,
            site: { enum: actions.map((a) => String(a.target)) },
            portrait: { type: 'string' },
          },
        })
        const result = await session.prompt(
          [
            prompt,
            'Choose from ' + JSON.stringify(oracle),
            'Birthplaces: ' + actions.map((a) => a.target + ' ' + a.effect).join('; '),
            'Complete the record with a brief character portrait.',
          ].join('\n'),
          { grammar, maxTokens: 152, temperature: 0 },
        )
        const { site, ...traits } = grammar.parse(result)
        return { god, kind: 'birth', target: Number(site), ...traits }
      }
      const deeds = actions.map((a) => a.kind + ' ' + a.target)
      const grammar = await llama.createGrammarForJsonSchema({
        type: 'object',
        properties: { deed: { enum: deeds }, speech: { type: 'string' } },
      })
      const menu = actions.map(
        (a, i) =>
          deeds[i] +
          ' costs ' +
          a.cost +
          (a.spendVow ? ' and one sanctuary vow' : '') +
          ' for ' +
          a.effect,
      )
      const output = await session.prompt(
        [
          prompt,
          'Available deeds by town number',
          ...menu,
          'Choose the deed first. Address private letters to the named god and public deeds to mortals in under 18 words.',
        ].join('\n'),
        { grammar, maxTokens: 80, temperature: 0 },
      )
      const { deed, speech } = grammar.parse(output)
      const { kind, target } = actions[deeds.indexOf(deed)]
      return { god, kind, target, speech }
    } finally {
      await context.dispose()
    }
  }
  return { decide, close: () => model.dispose() }
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const oracle = await openOracle()
  try {
    const choice = JSON.parse(process.argv[2])
    const proposal = await oracle.decide(choice)
    // The small model sometimes repeats instructions verbatim. Use an authored public
    // line for that action. Keep the model's choice and record the exact line used.
    const echo =
      /speak to|favorite realm|your next turn|chosen people|available deeds|power [0-9]|ban banners and curses here|over your sign of year|reject .+ and lose trust|promise the same terms to/i
    const copiesMenu =
      !choice.oracle &&
      choice.actions.some((a) =>
        proposal.speech.toLowerCase().includes(a.effect.toLowerCase().slice(0, 22)),
      )
    if (
      !choice.oracle &&
      (copiesMenu ||
        /costs? [0-9]|^offer to |chosen mortal of|site [0-9]|[0-9]{3,} years|^command [0-9]/i.test(
          proposal.speech,
        ) ||
        echo.test(proposal.speech) ||
        choice.prompt.includes(proposal.speech))
    ) {
      proposal.speech = {
        miracle: 'Here the rains will shelter your children and their children.',
        abandon: 'I will raise my sanctuary elsewhere.',
        mask: 'It was I who dried your wells.',
        anoint: 'My seal goes with you for as long as you live.',
        command: 'Keep this law in my name.',
        usurp: 'Look again. It was I who sent the sign.',
        whisper: 'Hear my appeal before you choose.',
        promise: 'I give you my word. I will send rain at my next council.',
        decline: 'I will make no such promise.',
        gift: 'Let this be my gift to you.',
        teach: 'Mark each furrow and pass the measure on to your children.',
        rain: 'Leave your jars beneath the eaves tonight.',
        curse: 'Take stock of every well. The sky will give you nothing.',
        banner: 'Raise the banner high enough for the next valley to see.',
        wait: 'I will listen a little longer.',
        claim: 'Read the sign again. Your priests have mistaken its author.',
        offer: 'Let us bind our promises before these witnesses.',
        counter: 'I will pledge the grain if we change its destination.',
        accept: 'I will keep my part of this covenant.',
        refuse: 'I will make no such promise.',
      }[proposal.kind]
    }
    console.log(JSON.stringify(proposal))
  } finally {
    await oracle.close()
  }
}
