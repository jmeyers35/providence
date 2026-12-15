import { readFile } from 'node:fs/promises'

export async function routerKey(env = process.env) {
  const key =
    env.OPENROUTER_API_KEY ||
    (await readFile(env.PROV_OPENROUTER_FILE || 'data/openrouter.key', 'utf8').catch((error) => {
      if (error.code !== 'ENOENT') throw error
      return ''
    }))
  if (!key.trim()) throw new Error('Set OPENROUTER_API_KEY or provide data/openrouter.key')
  return key.trim()
}
