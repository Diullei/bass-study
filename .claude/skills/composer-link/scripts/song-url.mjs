#!/usr/bin/env node
// Read and write the piece that a composer link of Bass Study carries (the `song=` and `a=` parts of /fit?mode=compose).
//
//   node song-url.mjs decode '<link or song code>'   → JSON of the piece (and the arrangement settings, if the link has a=)
//   node song-url.mjs encode piece.json [--base URL] → the link (piece.json as `decode` prints it; "-" reads stdin)
//   node song-url.mjs text   '<link or song code>'   → the piece, one bar a line, in note names (to read it fast)
//
// The format is the one of src/features/fit/compose/song.ts (encodeSong / decodeSong). Keep the two the same.
import { readFileSync } from 'node:fs'

const LET = 'CDEFGAB'
const NAT = [0, 2, 4, 5, 7, 9, 11]
const ACC = { '-2': 'bb', '-1': 'b', 0: '', 1: '#', 2: '##' }
const STYLES = { f: 'full', s: 'shell', r: 'rootless' }

const b64dec = (s) => Buffer.from(s.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8')
const b64enc = (s) => Buffer.from(s, 'utf8').toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')

function split(input) {
  input = input.trim()
  if (!input.includes('song=')) return { song: input, a: null, base: null }
  const u = new URL(input.startsWith('http') ? input : 'http://x/?' + input.replace(/^\?/, ''))
  return { song: u.searchParams.get('song'), a: u.searchParams.get('a'), base: input.startsWith('http') ? u.origin + u.pathname : null }
}

export function decode(input) {
  const { song, a } = split(input)
  const [title, ts, tempo, bars, key, notes, chords, rests, reps] = b64dec(song).split('~')
  const nums = (x) => (x ? x.split('.').map(Number) : [])
  const piece = {
    title,
    ts: ts.split('/').map(Number),
    tempo: +tempo,
    bars: +bars,
    key,
    notes: (notes ? notes.split('_') : []).map((x) => {
      const [t, d, l, acc, o, tie] = x.split('.').map(Number)
      return { t, d, note: LET[l] + ACC[acc] + o, ...(tie ? { tie: true } : {}) }
    }),
    chords: (chords ? chords.split('_') : []).map((x) => {
      const i = x.indexOf('.')
      return { t: +x.slice(0, i), sym: x.slice(i + 1) }
    }),
    rests: (rests ? rests.split('_') : []).map((x) => {
      const [t, d] = x.split('.').map(Number)
      return { t, d }
    }),
    repeats: { open: nums(reps?.split('!')[0]), close: nums(reps?.split('!')[1]), ending1: nums(reps?.split('!')[2]), ending2: nums(reps?.split('!')[3]) },
  }
  if (a) {
    const p = a.split('.')
    piece.arrangement = { fill: p[0] === '1', every: p[1] === '1', style: STYLES[p[2]], maxNotes: +p[3], open: p[4] === '1', melodyTop: p[5] === '1', band: p[6] }
  }
  return piece
}

function parseNote(s) {
  const m = String(s).match(/^([A-G])(bb|b|##|#|)(-?\d)$/)
  if (!m) throw new Error(`not a note: "${s}" (write it like E3, F#2, Bb1)`)
  return { l: LET.indexOf(m[1]), a: { bb: -2, b: -1, '': 0, '#': 1, '##': 2 }[m[2]], o: +m[3] }
}

export function encode(piece, base = 'http://127.0.0.1:5191/fit') {
  for (const c of piece.chords ?? []) if (/[~_]/.test(c.sym)) throw new Error(`a chord symbol cannot hold ~ or _: ${c.sym}`)
  if (/~/.test(piece.title ?? '')) throw new Error('the title cannot hold ~')
  const notes = (piece.notes ?? []).map((n) => {
    const p = parseNote(n.note)
    return [n.t, n.d, p.l, p.a, p.o, ...(n.tie ? [1] : [])].join('.')
  })
  const reps = piece.repeats ?? { open: [], close: [] }
  const code = [
    piece.title ?? 'Untitled',
    (piece.ts ?? [4, 4]).join('/'),
    piece.tempo ?? 96,
    piece.bars,
    piece.key ?? 'C',
    notes.join('_'),
    (piece.chords ?? []).map((c) => `${c.t}.${c.sym}`).join('_'),
    (piece.rests ?? []).map((r) => `${r.t}.${r.d}`).join('_'),
    [reps.open, reps.close, reps.ending1, reps.ending2].map((x) => (x ?? []).join('.')).join('!'),
  ].join('~')
  const q = new URLSearchParams({ mode: 'compose', song: b64enc(code) })
  const A = piece.arrangement
  if (A) q.set('a', [A.fill ? 1 : 0, A.every ? 1 : 0, (A.style ?? 'full')[0], A.maxNotes ?? 4, A.open ? 1 : 0, A.melodyTop ? 1 : 0, A.band ?? 'none'].join('.'))
  return `${base}?${q}`
}

const midi = (s) => {
  const p = parseNote(s)
  return 12 * (p.o + 1) + NAT[p.l] + p.a
}

export function text(piece) {
  const BT = (piece.ts[0] * 48) / piece.ts[1]
  const len = { 48: 'w', 36: 'h.', 24: 'h', 18: 'q.', 12: 'q', 9: 'e.', 8: 'q3', 6: 'e', 4: 'e3', 3: 's' }
  const out = []
  for (let b = 0; b < piece.bars; b++) {
    const at = (t) => t >= b * BT && t < (b + 1) * BT
    const ev = new Map()
    const put = (t, s) => ev.set(t, [...(ev.get(t) ?? []), s])
    for (const c of piece.chords.filter((c) => at(c.t))) put(c.t, `[${c.sym}]`)
    for (const r of piece.rests.filter((r) => at(r.t))) put(r.t, `r${len[r.d] ?? r.d}`)
    const byT = new Map()
    for (const n of piece.notes.filter((n) => at(n.t))) byT.set(n.t, [...(byT.get(n.t) ?? []), n])
    for (const [t, ns] of byT) {
      ns.sort((x, y) => midi(x.note) - midi(y.note))
      put(t, ns.map((n) => n.note + (n.tie ? '~' : '')).join('+') + (len[ns[0].d] ?? `(${ns[0].d})`))
    }
    const end = piece.repeats.ending1?.includes(b) ? '[1. ' : piece.repeats.ending2?.includes(b) ? '[2. ' : ''
    const open = (piece.repeats.open.includes(b) ? '|: ' : '') + end
    const close = piece.repeats.close.includes(b) ? ' :|' : ''
    const body = [...ev.keys()].sort((x, y) => x - y).map((t) => `@${(t - b * BT) / 12 + 1}:${ev.get(t).join(' ')}`).join('  ')
    out.push(`bar ${String(b + 1).padStart(2)}  ${open}${body || '(empty)'}${close}`)
  }
  return `${piece.title} · ${piece.key} · ${piece.ts.join('/')} · ${piece.tempo} bpm · ${piece.bars} bars\n` + out.join('\n')
}

const [cmd, arg, ...rest] = process.argv.slice(2)
if (cmd === 'decode') console.log(JSON.stringify(decode(arg), null, 1))
else if (cmd === 'text') console.log(text(decode(arg)))
else if (cmd === 'encode') {
  const src = arg === '-' || !arg ? readFileSync(0, 'utf8') : readFileSync(arg, 'utf8')
  const i = rest.indexOf('--base')
  console.log(encode(JSON.parse(src), i >= 0 ? rest[i + 1] : undefined))
} else if (cmd) {
  console.error('usage: song-url.mjs decode|text <link> · encode <piece.json|-> [--base URL]')
  process.exit(1)
}
