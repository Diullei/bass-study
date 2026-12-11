// Bundles scripts/check-analysis.ts with rolldown and runs it against the corpus files that exist.
// CORPUS_FILES=a.ts,b.ts overrides the corpus files (for tests).
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { spawnSync } from 'node:child_process'
import { rolldown } from 'rolldown'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const out = join(root, 'node_modules/.cache/check-analysis')
mkdirSync(out, { recursive: true })

const corpusDir = join(root, 'src/features/fit/compose/corpus')
const files = process.env.CORPUS_FILES
  ? process.env.CORPUS_FILES.split(',').map((f) => resolve(f))
  : ['functional.ts', 'modern.ts', 'holdout.ts'].map((f) => join(corpusDir, f)).filter((f) => existsSync(f))

// Each file contributes its first exported array (FUNCTIONAL, MODERN, HOLDOUT ...); the summary is printed per file.
const imports = files.map((f, i) => `import * as m${i} from ${JSON.stringify(f)}\nconst c${i} = Object.values(m${i}).find(Array.isArray) ?? []`)
const groups = files.map((f, i) => `{ name: ${JSON.stringify(f.split('/').pop())}, cases: c${i} }`)
const entry = join(out, 'entry.ts')
writeFileSync(
  entry,
  `import { main } from ${JSON.stringify(join(root, 'scripts/check-analysis.ts'))}\n${imports.join('\n')}\n` +
    `process.exitCode = main([${groups.join(', ')}], process.argv.slice(2))\n`,
)

const bundle = await rolldown({ input: entry, platform: 'node', logLevel: 'warn' })
await bundle.write({ file: join(out, 'check.mjs'), format: 'esm' })
await bundle.close()

const r = spawnSync(process.execPath, [join(out, 'check.mjs'), ...process.argv.slice(2)], { stdio: 'inherit' })
process.exit(r.status ?? 1)
