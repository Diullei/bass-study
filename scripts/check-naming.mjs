// Bundles scripts/check-naming.ts with rolldown and runs it: the chord-naming engine against the table of cases.
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'
import { rolldown } from 'rolldown'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const out = join(root, 'node_modules/.cache/check-naming')
mkdirSync(out, { recursive: true })

const entry = join(out, 'entry.ts')
writeFileSync(entry, `import { main } from ${JSON.stringify(join(root, 'scripts/check-naming.ts'))}\nprocess.exitCode = main(process.argv.slice(2), ${JSON.stringify(out)})\n`)

const bundle = await rolldown({ input: entry, platform: 'node', logLevel: 'warn' })
await bundle.write({ file: join(out, 'check.mjs'), format: 'esm' })
await bundle.close()

const r = spawnSync(process.execPath, [join(out, 'check.mjs'), ...process.argv.slice(2)], { stdio: 'inherit' })
process.exit(r.status ?? 1)
