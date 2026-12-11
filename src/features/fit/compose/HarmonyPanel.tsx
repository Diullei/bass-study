import { useMemo, useState } from 'react'
import { parseChord } from '../../../theory/chordParse'
import { nameChord } from '../../../theory/chordName'
import { Button, Checkbox } from '../../../ui'
import { applyBridge, applyRewrite, bridges, improvOver, insertProgression, LINE_STYLES, PROGRESSIONS, readPassage, REHARMS, reharmonize, resolution, rewrites, writeLine, type LineStyle, type Progression, borrowings, localKeys, modes, relations, unsureChords, RELATION_SAYS } from './harmony'
import { KEYS, load, store } from '../../../state/storage'
import { DEFAULT_SOLO, SOLO_STYLES, varyMelody, writeSolo, type SoloOpts } from './improv'
import { barTicks, beatTicks, copyBars, emptyBars, insertBars, midiOfS, removeBars, type Song } from './song'
import { chordIdeas, harmonize, melodyFit, substitutes, type Fit } from './suggest'
import s from './Compose.module.css'

const show = (sym: string) => {
  const r = parseChord(sym)
  return r.ok ? r.chord.symbol : sym
}

interface CardProps {
  song: Song
  /** The chosen chord symbols (ids), one or more. */
  ids: number[]
  /** The Roman numeral of each chord, when the analysis is on. */
  romans: Map<number, string> | null
  /** The voicing the arranger plays on the chosen chord, in words. */
  voicing: string
  commit: (next: Song | ((s: Song) => Song)) => void
  setChord: (t: number, sym: string) => void
  hearChord: (sym: string) => void
  /** Draw these chords on the neck while a suggestion is pointed at (null: back to the piece). */
  onPreview: (syms: string[] | null) => void
  /** Take back the last change. */
  onUndo: () => void
  onEdit: (t: number) => void
  /** Take the chosen chords out of the piece. */
  onDelete: () => void
  /** Move the one chosen chord to the place before or after: the next note or half beat. */
  onNudge: (dir: 1 | -1) => void
  onClose: () => void
}

/**
 * The card of the chord (or chords) chosen on the page. One chord: what it is, how it goes into the next one, what could
 * stand there instead, what to play over it. Two or more: what the passage is, and what a writer would put between them.
 * Pointing at a suggestion says why; a click writes it and plays it.
 */
export function ChordCard({ song, ids, romans, voicing, commit, setChord, hearChord, onPreview, onUndo, onEdit, onDelete, onNudge, onClose }: CardProps) {
  const [why, setWhy] = useState('')
  const [msg, setMsgRaw] = useState('')
  // what was just written can be taken back from the card itself
  const [applied, setApplied] = useState(false)
  const setMsg = (m: string, done = true) => {
    setMsgRaw(m)
    setApplied(done && !/^No room|nothing to change/.test(m))
  }
  const BT = barTicks(song)
  const sorted = useMemo(() => [...song.chords].sort((a, b) => a.t - b.t), [song.chords])
  const chosen = useMemo(() => sorted.filter((c) => ids.includes(c.id)), [sorted, ids])
  const one = chosen.length === 1 ? chosen[0] : null
  const next = one ? (sorted.find((c) => c.t > one.t) ?? null) : null
  const until = one ? Math.min(next?.t ?? song.bars * BT, (Math.floor(one.t / BT) + 1) * BT) : 0
  const ideas = useMemo(() => (one ? chordIdeas({ ...song, chords: song.chords.filter((c) => c.id !== one.id) }, one.t, until, 7).filter((x) => show(x.sym) !== show(one.sym)) : []), [song, one, until])
  const subs = useMemo(() => (one ? substitutes(song, one.sym, one.t, until, next?.sym ?? null) : { family: '', groups: [] }), [song, one, until, next])
  const hasMelody = one ? song.notes.some((n) => n.t < until && n.t + n.d > one.t) : false
  const improv = useMemo(() => (one ? improvOver(song, one.sym, next?.sym ?? null, localKeys(song).get(one.id), one.id) : null), [song, one, next])
  const lent = useMemo(() => (one ? (borrowings(song).get(one.id) ?? '') : ''), [song, one])
  // what the analysis says of this chord: the marks it is in, its mode, whether it has no explanation
  const about = useMemo(() => {
    if (!one) return { mode: '', marks: [] as { key: string; head: string; say: string }[], unsure: false }
    const mode = modes(song).get(one.id) ?? ''
    const marks = relations(song)
      .filter((r) => (r.ids ? r.ids.includes(one.id) : r.from === one.id || r.to === one.id))
      .map((r, i) => ({ r, i }))
      .filter(({ r }) => r.kind !== 'modal')
      .map(({ r, i }) => ({
        key: `${r.kind}${i}`,
        head: r.kind === 'hybrid' ? `read as ${r.label}` : r.kind === 'vamp' ? 'vamp' : 'part of',
        say: r.say ?? RELATION_SAYS[r.kind],
      }))
    const modal = relations(song).find((r) => r.kind === 'modal' && r.ids?.includes(one.id))
    const say = modal?.say ?? 'every chord takes the notes of the mode'
    return { mode: mode ? (say.startsWith(mode) ? say : `${mode}: ${say}`) : '', marks, unsure: unsureChords(song).has(one.id) }
  }, [song, one])
  // what the notes written together at this chord say, read with the key and the chords around: shown only where it is another chord than the chart's
  // (another bass, other tones): Am11/G where the chart says Am11
  const asWritten = useMemo(() => {
    if (!one) return ''
    const here = song.notes.filter((n) => n.t === one.t)
    if (here.length < 2) return ''
    const i = sorted.indexOf(one)
    const read = nameChord(here.map(midiOfS), 1, { key: song.key, prev: sorted[i - 1]?.sym ?? null, next: sorted[i + 1]?.sym ?? null, expect: one.sym })[0]
    const chart = parseChord(one.sym)
    return read && (!chart.ok || chart.chord.symbol !== read.chord.symbol) ? read.symbol : ''
  }, [song.notes, song.key, sorted, one])
  const pair = chosen.length === 2 && !sorted.some((c) => c.t > chosen[0].t && c.t < chosen[1].t) ? chosen : null
  if (!chosen.length) return null
  const place = (c: { t: number }) => `bar ${Math.floor(c.t / BT) + 1}${c.t % BT ? `, beat ${Math.floor((c.t % BT) / beatTicks(song)) + 1}` : ''}`
  const chip = (key: string, label: string, tag: string, reason: string, onClick: () => void, fit: Fit = 'none', syms: string[] = []) => (
    <button
      key={key}
      type="button"
      className={`${s.chipBtn} ${fit === 'fits' ? s.chipFits : fit === 'clash' ? s.chipClash : ''}`}
      onPointerEnter={() => {
        setWhy(`${label} — ${tag}. ${reason}`)
        if (syms.length) onPreview(syms)
      }}
      onPointerLeave={() => onPreview(null)}
      onFocus={() => setWhy(`${label} — ${tag}. ${reason}`)}
      onClick={() => {
        onPreview(null)
        onClick()
      }}
    >
      <b>{label}</b>
      <i>{tag}</i>
    </button>
  )

  return (
    <div className={s.card} role="dialog" aria-label="The chosen chord" onPointerDown={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
      <div className={s.cardTop}>
      <div className={s.cardHead}>
        <b>{chosen.map((c) => show(c.sym)).join(' → ')}</b>
        {one && romans?.get(one.id) && <em>{romans.get(one.id)}</em>}
        <span>{one ? place(one) : `${chosen.length} chords`}</span>
        {one && (
          <>
            <button type="button" className={s.cardBtn} onClick={() => hearChord(one.sym)} title="Hear it">
              ♪ hear
            </button>
            <button type="button" className={s.cardBtn} onClick={() => onNudge(-1)} title="Move it earlier: onto the note or half beat before (← key)">
              ◀
            </button>
            <button type="button" className={s.cardBtn} onClick={() => onNudge(1)} title="Move it later: onto the next note or half beat (→ key)">
              ▶
            </button>
            <button type="button" className={s.cardBtn} onClick={() => onEdit(one.t)} title="Type another symbol (or double-click the chord)">
              ✎
            </button>
          </>
        )}
        <button type="button" className={`${s.cardBtn} ${s.cardDel}`} onClick={onDelete} title={one ? 'Delete this chord (Delete key)' : `Delete these ${chosen.length} chords (Delete key)`}>
          ✕ delete
        </button>
        {applied && (
          <button
            type="button"
            className={s.undoBtn}
            title="Take back what was just written from this card (Ctrl+Z)"
            onClick={() => {
              onUndo()
              setApplied(false)
              setMsgRaw('Taken back.')
            }}
          >
            ↶ Undo
          </button>
        )}
        <button type="button" className={s.cardBtn} onClick={onClose} title="Close (Esc)">
          ✕
        </button>
      </div>
      <p className={s.cardDone}>{msg}</p>
      <div className={s.cardWhy}>
        <span>{why || (one ? 'Point at a chord: read why it fits, and see it on the neck. Click to write it and hear it. Ctrl+click another chord symbol to work on a passage.' : 'Point at a suggestion: read why, and see it on the neck. Click to apply it.')}</span>
      </div>
      </div>

      {one && (
        <>
          {voicing && (
            <p className={s.cardLine}>
              <i>played here</i> {voicing}
            </p>
          )}
          {asWritten && (
            <p className={s.cardLine}>
              <i>as written</i> {asWritten}
            </p>
          )}
          {next && (
            <p className={s.cardLine}>
              <i>into {show(next.sym)}</i> {resolution(one.sym, next.sym).slice(0, 4).join(' · ')}
            </p>
          )}
          {improv?.scale && (
            <p className={s.cardLine}>
              <i>to improvise</i> {improv.scale.title}; aim at {improv.guides.join(' and ') || 'the root'}; {improv.pents[0]}
            </p>
          )}
          {about.mode && (
            <p className={s.cardLine}>
              <i>its mode</i> {about.mode}
            </p>
          )}
          {about.marks.map((m) => (
            <p key={m.key} className={s.cardLine}>
              <i>{m.head}</i> {m.say}
            </p>
          ))}
          {about.unsure && (
            <p className={s.cardLine}>
              <i>?</i> The analysis has no explanation for this chord here: check it yourself.
            </p>
          )}
          {lent && (
            <p className={s.cardLine}>
              <i>its colour</i> {lent} (modal interchange)
            </p>
          )}
          {subs.family && (
            <p className={s.cardLine}>
              <i>its job</i> {subs.family}
              {hasMelody ? ` · with the melody: ${melodyFit(song, one.sym, one.t, until).say}` : ''}
            </p>
          )}
          <div className={s.cardRow}>
            <span className={s.cardLabel} title="Ranked by the melody of this stretch, the chords around it and the voice leading">
              best here
            </span>
            {ideas.slice(0, 5).map((x) => {
              const f = melodyFit(song, x.sym, one.t, until)
              return chip(x.sym, show(x.sym), x.role, x.why, () => (setChord(one.t, x.sym), hearChord(x.sym), setMsg(`${show(x.sym)} written in place of ${show(one.sym)}.`)), f.fit, [x.sym])
            })}
          </div>
          {subs.groups.map((g) => (
            <div key={g.title} className={s.cardRow} title={g.say}>
              <span className={s.cardLabel}>{g.title}</span>
              {g.items.map((x) => chip(g.title + x.sym, show(x.sym), x.role, `${x.why}${x.fit !== 'none' ? ` With the melody: ${x.fitSay}.` : ''}`, () => (setChord(one.t, x.sym), hearChord(x.sym), setMsg(`${show(x.sym)} written in place of ${show(one.sym)}.`)), x.fit, [x.sym]))}
            </div>
          ))}
          {hasMelody && (
            <p className={s.cardKey}>
              <span className={s.keyFits} /> every melody note is in the chord <span className={s.keyClash} /> a melody note rubs against it
            </p>
          )}
        </>
      )}

      {chosen.length >= 2 && (
        <>
          <ul className={s.cardList}>
            {readPassage(song, chosen.map((c) => c.sym)).map((x) => (
              <li key={x}>{x}</li>
            ))}
            {chosen.slice(0, -1).map((c, i) => {
              const r = resolution(c.sym, chosen[i + 1].sym).slice(1, 3)
              return r.length ? (
                <li key={c.id}>
                  voices, {show(c.sym)} → {show(chosen[i + 1].sym)}: {r.join('; ')}
                </li>
              ) : null
            })}
          </ul>
          {pair && (
            <div className={s.cardRow}>
              <span className={s.cardLabel}>put between</span>
              {bridges(pair[0].sym, pair[1].sym).map((br) =>
                chip(br.id, br.syms.map(show).join(' '), br.name, br.why, () => {
                  const nextSong = applyBridge(song, pair[0].id, pair[1].id, br)
                  if (!nextSong) return setMsg(`No room: ${show(pair[0].sym)} needs ${br.syms.length > 1 ? 'four' : 'two'} beats or more before ${show(pair[1].sym)}.`)
                  commit(nextSong)
                  br.syms.forEach((x, i) => window.setTimeout(() => hearChord(x), i * 900))
                  setMsg(`${br.syms.map(show).join(' ')} written between them.`)
                }, 'none', br.syms),
              )}
            </div>
          )}
          {rewrites(song, ids).length > 0 && (
            <div className={s.cardRow}>
              <span className={s.cardLabel}>write it as</span>
              {rewrites(song, ids).map((rw) =>
                chip(rw.id, rw.chords.map((x) => show(x.sym)).join(' '), rw.name, rw.why, () => {
                  commit(applyRewrite(song, ids, rw))
                  rw.chords.slice(0, 4).forEach((x, i) => window.setTimeout(() => hearChord(x.sym), i * 900))
                  setMsg(`${rw.name}: written.`)
                }, 'none', rw.chords.map((x) => x.sym)),
              )}
            </div>
          )}
          {(() => {
            // only the moves that change something here, each with the chords it would leave
            const from2 = chosen[0].t
            const to2 = chosen[chosen.length - 1].t + 1
            const opts = REHARMS.map((r) => {
              let nextSong = song
              for (const c of chosen) nextSong = reharmonize(nextSong, r.id, c.t, c.t + 1)
              const after = nextSong.chords.filter((c) => c.t >= from2 && c.t < Math.max(to2, (sorted.find((x) => x.t >= to2)?.t ?? to2))).sort((x, y) => x.t - y.t)
              const changed = nextSong.chords.map((c) => c.sym).join('|') !== song.chords.map((c) => c.sym).join('|')
              return { r, nextSong, after, changed }
            }).filter((x) => x.changed)
            if (!opts.length) return null
            return (
              <div className={s.cardRow}>
                <span className={s.cardLabel}>on these chords</span>
                {opts.map(({ r, nextSong, after }) =>
                  chip(r.id, after.map((c) => show(c.sym)).join(' '), r.name.toLowerCase(), r.say, () => {
                    commit(nextSong)
                    setMsg(`${r.name}: ${after.map((c) => show(c.sym)).join(' ')}.`)
                  }, 'none', after.map((c) => c.sym)),
                )}
              </div>
            )
          })()}
        </>
      )}
    </div>
  )
}

interface MenuProps {
  song: Song
  cursor: number
  commit: (next: Song | ((s: Song) => Song)) => void
  analysis: boolean
  setAnalysis: (v: boolean) => void
  onClose: () => void
}

/** The writing tools that work on bars, not on one chord: stock progressions, reharmonization, a bass line from the chords. */
export function HarmonyMenu({ song, cursor, commit, analysis, setAnalysis, onClose }: MenuProps) {
  const BT = barTicks(song)
  const curBar = Math.min(song.bars - 1, Math.floor(cursor / BT))
  const [range, setRange] = useState<{ a: number; b: number } | null>(null)
  const a = Math.max(1, Math.min(song.bars, range?.a ?? curBar + 1))
  const b = Math.max(a, Math.min(song.bars, range?.b ?? curBar + 1))
  const [over, setOver] = useState(false)
  const [msg, setMsg] = useState('')
  const groups = [...new Set(PROGRESSIONS.map((p) => p.group))]
  const Range = (
    <div className={s.range}>
      <span>bars</span>
      <input type="number" min={1} max={song.bars} value={a} onChange={(e) => setRange({ a: +e.target.value || 1, b: Math.max(+e.target.value || 1, b) })} aria-label="From bar" />
      <span>to</span>
      <input type="number" min={a} max={song.bars} value={b} onChange={(e) => setRange({ a, b: +e.target.value || a })} aria-label="To bar" />
      <button type="button" className={`${s.rangeBtn} ${!range ? s.rangeOn : ''}`} onClick={() => setRange(null)} title="The bar the cursor is in">
        this bar
      </button>
      <button type="button" className={s.rangeBtn} onClick={() => setRange({ a: curBar + 1, b: Math.min(song.bars, curBar + 4) })}>
        4 bars
      </button>
      <button type="button" className={s.rangeBtn} onClick={() => setRange({ a: curBar + 1, b: Math.min(song.bars, curBar + 8) })}>
        8 bars
      </button>
      <button type="button" className={s.rangeBtn} onClick={() => setRange({ a: 1, b: song.bars })}>
        all
      </button>
    </div>
  )
  return (
    <div className={`${s.shelf} ${s.hmenu}`} role="dialog" aria-label="Harmony tools" onKeyDown={(e) => e.stopPropagation()}>
      <div className={s.shelfHead}>
        <b>✦ Harmony tools</b>
        <span>for bars. For one chord, click its symbol on the page.</span>
      </div>
      {msg && <p className={s.panelMsg}>{msg}</p>}
      <details className={s.acc}>
        <summary>Progressions: write a stock one from bar {curBar + 1}</summary>
        {groups.map((g) => (
          <div key={g}>
            <h4 className={s.panelH}>{g}</h4>
            <ul className={s.ideaList}>
              {PROGRESSIONS.filter((p) => p.group === g).map((p: Progression) => {
                const preview = insertProgression({ ...song, bars: 1, notes: [], chords: [] }, p, 0)
                const byBar = Array.from({ length: p.bars.length }, (_, i) => preview.chords.filter((c) => Math.floor(c.t / BT) === i).map((c) => show(c.sym)).join(' '))
                return (
                  <li key={p.id}>
                    <button
                      type="button"
                      onClick={() => {
                        commit((S) => insertProgression(S, p, curBar))
                        setMsg(`${p.name}: written into bars ${curBar + 1}–${Math.min(64, curBar + p.bars.length)}.`)
                      }}
                    >
                      <b>{p.name}</b>
                      <em>{p.bars.length} bars</em>
                      <span className={s.progBars}>{byBar.join(' | ')}</span>
                      <i>{p.say}</i>
                    </button>
                  </li>
                )
              })}
            </ul>
          </div>
        ))}
      </details>
      <details className={s.acc}>
        <summary>Reharmonize the chords of some bars</summary>
        {Range}
        <ul className={s.ideaList}>
          {REHARMS.map((r) => (
            <li key={r.id}>
              <button
                type="button"
                onClick={() => {
                  const before = song.chords.map((c) => c.sym).join('|')
                  const next = reharmonize(song, r.id, (a - 1) * BT, b * BT)
                  if (next.chords.map((c) => c.sym).join('|') === before) return setMsg(`${r.name}: nothing to change in bars ${a}–${b}.`)
                  commit(next)
                  setMsg(`${r.name}: done in bars ${a}–${b}.`)
                }}
              >
                <b>{r.name}</b>
                <i>{r.say}</i>
              </button>
            </li>
          ))}
        </ul>
      </details>
      <details className={s.acc}>
        <summary>Write a bass line from the chords</summary>
        {Range}
        <Checkbox label="Write over the notes already there" checked={over} onChange={setOver} />
        <ul className={s.ideaList}>
          {LINE_STYLES.map((l) => (
            <li key={l.id}>
              <button
                type="button"
                onClick={() => {
                  const r = writeLine(song, l.id as LineStyle, a - 1, b, over)
                  if (!r.bars) return setMsg(r.why ?? 'Nothing written.')
                  commit(r.song)
                  setMsg(`${l.name}: ${r.bars} bar${r.bars > 1 ? 's' : ''} written.`)
                }}
              >
                <b>{l.name}</b>
                <i>{l.say}</i>
              </button>
            </li>
          ))}
        </ul>
      </details>
      <div className={s.shelfBtns}>
        <Button size="sm" onClick={() => (commit((S) => harmonize(S, 'jazz')), setMsg('Harmonized: chords written over the bars that had notes and no chord.'))} title="A chord for every bar that has notes and no chord, chosen for the whole piece at once: melody, function (tonic, subdominant, dominant), root motion, voice leading, cadences every four bars. With secondary dominants, substitutes and borrowed chords.">
          Harmonize (jazz)
        </Button>
        <Button size="sm" variant="pencil" onClick={() => (commit((S) => harmonize(S, 'plain')), setMsg('Harmonized with the chords of the key.'))} title="The same search, with the chords of the key only">
          Harmonize (plain)
        </Button>
        <Checkbox label="Analysis on the page" checked={analysis} onChange={setAnalysis} />
        <span className={s.spacer} />
        <Button size="sm" variant="pencil" onClick={onClose}>
          Close
        </Button>
      </div>
    </div>
  )
}

// ───────────── the card of the chosen bars ─────────────


interface BarCardProps {
  song: Song
  /** First and last chosen bar, from 0. */
  a: number
  b: number
  commit: (next: Song | ((s: Song) => Song)) => void
  onUndo: () => void
  onClose: () => void
  /** Play the chosen bars round and round (or stop). */
  onLoop: () => void
  playing: boolean
  /** The selection moved (bars were removed or added before it). */
  onSel: (sel: { a: number; b: number } | null) => void
}

const SLIDERS: { k: 'leaps' | 'chromatic' | 'space' | 'motif' | 'outside'; label: string; lo: string; hi: string; say: string }[] = [
  { k: 'leaps', label: 'leaps', lo: 'steps', hi: 'jumps', say: 'From a line that moves by step to one that jumps fourths, sixths and octaves across the neck.' },
  { k: 'chromatic', label: 'chromatic', lo: 'scale', hi: 'approach', say: 'How often the line arrives on a target by a half step or an enclosure (the note above, the note below, then the target).' },
  { k: 'space', label: 'space', lo: 'full', hi: 'air', say: 'How much silence: rests between the phrases, the first thing a good solo needs.' },
  { k: 'motif', label: 'motif', lo: 'new', hi: 'repeat', say: 'How often the rhythm and the direction of the opening bar come back: a solo that develops one idea.' },
  { k: 'outside', label: 'outside', lo: 'inside', hi: 'out', say: 'Side-slips on the dominants: a few notes a half step outside the scale, pulled back in before the chord resolves.' },
]

/**
 * The card of the bars chosen on the page: what to do with a stretch of the piece. The bars themselves, their chords
 * (harmonize, reharmonize, a stock progression), a bass line from the chords, and a solo written over them.
 */
export function BarCard({ song, a, b, commit, onUndo, onClose, onLoop, playing, onSel }: BarCardProps) {
  const BT = barTicks(song)
  const [why, setWhy] = useState('')
  const [said, setSaid] = useState<string[]>([])
  const [applied, setApplied] = useState(false)
  const [solo, setSoloRaw] = useState<SoloOpts>(() => ({ ...DEFAULT_SOLO, ...load<Partial<SoloOpts>>(KEYS.composeOpts + '.solo', {}) }))
  const setSolo = (p: Partial<SoloOpts>) =>
    setSoloRaw((s0) => {
      const n = { ...s0, ...p }
      store(KEYS.composeOpts + '.solo', n)
      return n
    })
  const [prog, setProg] = useState(PROGRESSIONS[0].id)
  const [vary, setVary] = useState({ amount: 0.5, seed: 1 })
  const vary1 = (seed: number) => {
    const r = varyMelody(song, a, b + 1, { amount: vary.amount, seed })
    if (r.why) return (setSaid([r.why]), setApplied(false))
    commit(r.song)
    done(r.say)
  }
  const from = a * BT
  const to = (b + 1) * BT
  const n = b - a + 1
  const name = n === 1 ? `Bar ${a + 1}` : `Bars ${a + 1}–${b + 1}`
  const done = (lines: string[]) => {
    setSaid(lines)
    setApplied(true)
  }
  const act = (label: string, reason: string, run: () => void, danger = false) => (
    <button key={label} type="button" className={`${s.chipBtn} ${danger ? s.chipClash : ''}`} onPointerEnter={() => setWhy(`${label}. ${reason}`)} onFocus={() => setWhy(`${label}. ${reason}`)} onClick={run}>
      <b>{label}</b>
    </button>
  )
  const inRange = <T extends { t: number }>(x: T) => x.t >= from && x.t < to
  const solo1 = (seed: number) => {
    const r = writeSolo(song, a, b + 1, { ...solo, seed })
    if (r.why) return (setSaid([r.why]), setApplied(false))
    commit(r.song)
    done(r.say)
  }

  return (
    <div className={s.card} role="dialog" aria-label="The chosen bars" onPointerDown={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
      <div className={s.cardTop}>
      <div className={s.cardHead}>
        <b>{name}</b>
        <span>{song.notes.filter(inRange).length} notes · {song.chords.filter(inRange).map((c) => show(c.sym)).join(' ') || 'no chords'}</span>
        <button type="button" className={s.cardBtn} onClick={onLoop} title="Play these bars round and round">
          {playing ? '■ stop' : '▶ loop'}
        </button>
        {applied && (
          <button type="button" className={s.undoBtn} title="Take back what was just written from this card (Ctrl+Z)" onClick={() => (onUndo(), setApplied(false), setSaid(['Taken back.']))}>
            ↶ Undo
          </button>
        )}
        <button type="button" className={s.cardBtn} onClick={onClose} title="Close (Esc)">
          ✕
        </button>
      </div>
      <p className={s.cardHintLine}>{why || 'Point at anything to read what it does.'}</p>
      <div className={s.cardWhy}>
        {said.length ? (
          <ul>
            {said.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
        ) : (
          <span>A stretch of the piece: write a solo over its chords, give it chords, a bass line, or move the bars themselves. What is written is described here.</span>
        )}
      </div>
      </div>

      <div className={s.cardRow}>
        <span className={s.cardLabel}>solo</span>
        <select className={s.cardSel} value={solo.style} onChange={(e) => setSolo({ style: e.target.value as SoloOpts['style'] })} title={SOLO_STYLES.find((x) => x.id === solo.style)!.say}>
          {SOLO_STYLES.map((x) => (
            <option key={x.id} value={x.id}>
              {x.name}
            </option>
          ))}
        </select>
        <select className={s.cardSel} value={solo.density} onChange={(e) => setSolo({ density: +e.target.value as 1 | 2 | 3 })} title="How many notes">
          <option value={1}>sparse</option>
          <option value={2}>medium</option>
          <option value={3}>busy</option>
        </select>
        <select className={s.cardSel} value={solo.register} onChange={(e) => setSolo({ register: e.target.value as SoloOpts['register'] })} title="Where on the bass the line lives">
          <option value="low">low register</option>
          <option value="mid">middle register</option>
          <option value="high">high register</option>
          <option value="wide">the whole neck</option>
        </select>
        <select className={s.cardSel} value={solo.contour} onChange={(e) => setSolo({ contour: e.target.value as SoloOpts['contour'] })} title="The shape of the solo over these bars">
          <option value="arch">arch: up, then down</option>
          <option value="rise">rising</option>
          <option value="fall">falling</option>
          <option value="wave">waves</option>
          <option value="free">free</option>
        </select>
      </div>
      <div className={s.sliders}>
        {SLIDERS.map((x) => (
          <label key={x.k} className={s.sliderBox} onPointerEnter={() => setWhy(`${x.label}: ${x.say}`)}>
            <span>
              {x.label} <i>{Math.round(solo[x.k] * 100)}</i>
            </span>
            <input type="range" min={0} max={1} step={0.05} value={solo[x.k]} onChange={(e) => setSolo({ [x.k]: +e.target.value } as Partial<SoloOpts>)} aria-label={x.label} />
            <em>
              {x.lo}
              <b />
              {x.hi}
            </em>
          </label>
        ))}
      </div>
      <div className={s.cardRow}>
        <span className={s.cardLabel} />
        <button type="button" className={s.soloBtn} onClick={() => solo1(solo.seed)} title="Write a solo over the chords of these bars, with these settings. The notes in these bars are replaced.">
          ✎ Write a solo here
        </button>
        <button
          type="button"
          className={s.chipBtn}
          onClick={() => {
            const seed = solo.seed + 1
            setSolo({ seed })
            if (applied) onUndo()
            window.setTimeout(() => solo1(seed), 0)
          }}
          title="The same settings, another line"
        >
          <b>↻ another take</b>
          <i>#{solo.seed}</i>
        </button>
      </div>

      <div className={s.cardRow} onPointerEnter={() => setWhy('Vary the melody: the melody already written in these bars stays as the frame (every note keeps its pitch); long notes get a run into the next note, quarters get passing tones, some notes come an eighth early. How a player states a tune the second time.')}>
        <span className={s.cardLabel}>melody</span>
        <label className={s.sliderInline}>
          <span>
            vary <i>{Math.round(vary.amount * 100)}</i>
          </span>
          <input type="range" min={0.1} max={1} step={0.05} value={vary.amount} onChange={(e) => setVary((v) => ({ ...v, amount: +e.target.value }))} aria-label="How much the melody is varied" />
        </label>
        <button type="button" className={s.soloBtn} onClick={() => vary1(vary.seed)} title="Embellish the melody written in these bars: it stays recognisable, the gaps are filled">
          ✎ Vary the melody
        </button>
        <button
          type="button"
          className={s.chipBtn}
          onClick={() => {
            const seed = vary.seed + 1
            setVary((v) => ({ ...v, seed }))
            if (applied) onUndo()
            window.setTimeout(() => {
              const r = varyMelody(song, a, b + 1, { amount: vary.amount, seed })
              if (r.why) return (setSaid([r.why]), setApplied(false))
              commit(r.song)
              done(r.say)
            }, 0)
          }}
          title="The same amount, other choices"
        >
          <b>↻ another take</b>
          <i>#{vary.seed}</i>
        </button>
      </div>
      <div className={s.cardRow}>
        <span className={s.cardLabel}>chords</span>
        {act('harmonize (jazz)', 'New chords for these bars from their melody, chosen with the bars around them: functions, root motion, voice leading, cadences. With secondary dominants, substitutes and borrowed chords.', () => (commit((S) => harmonize({ ...S, chords: S.chords.filter((c) => !inRange(c)) }, 'jazz', [a, b + 1])), done([`${name}: harmonized.`])))}
        {act('harmonize (plain)', 'The same, with the chords of the key only.', () => (commit((S) => harmonize({ ...S, chords: S.chords.filter((c) => !inRange(c)) }, 'plain', [a, b + 1])), done([`${name}: harmonized with the chords of the key.`])))}
        {REHARMS.map((r) => ({ r, next: reharmonize(song, r.id, from, to) }))
          .filter((x) => x.next.chords.map((c) => c.sym).join('|') !== song.chords.map((c) => c.sym).join('|'))
          .map(({ r, next }) =>
            act(r.name.toLowerCase(), `${r.say} Here: ${next.chords.filter(inRange).map((c) => show(c.sym)).join(' ')}.`, () => {
              commit(next)
              done([`${r.name}: ${next.chords.filter(inRange).map((c) => show(c.sym)).join(' ')}.`])
            }),
          )}
      </div>
      <div className={s.cardRow}>
        <span className={s.cardLabel}>progression</span>
        <select className={s.cardSel} value={prog} onChange={(e) => setProg(e.target.value)}>
          {PROGRESSIONS.map((p) => (
            <option key={p.id} value={p.id}>
              {p.group}: {p.name} ({p.bars.length} bars)
            </option>
          ))}
        </select>
        {act(`write from bar ${a + 1}`, PROGRESSIONS.find((p) => p.id === prog)!.say, () => {
          const p = PROGRESSIONS.find((x) => x.id === prog)!
          commit((S) => insertProgression(S, p, a))
          done([`${p.name}: written from bar ${a + 1}. ${p.say}`])
        })}
      </div>
      <div className={s.cardRow}>
        <span className={s.cardLabel}>bass line</span>
        {LINE_STYLES.map((l) =>
          act(l.name.toLowerCase(), `${l.say} The notes in these bars are replaced.`, () => {
            const r = writeLine(song, l.id as LineStyle, a, b + 1, true)
            if (!r.bars) return (setSaid([r.why ?? 'Nothing written.']), setApplied(false))
            commit(r.song)
            done([`${l.name}: ${r.bars} bar${r.bars > 1 ? 's' : ''} written.`])
          }),
        )}
      </div>
      <div className={s.cardRow}>
        <span className={s.cardLabel}>the bars</span>
        {act('copy after', 'These bars again, right after themselves.', () => {
          if (song.bars + n > 64) return setSaid(['A piece has 64 bars at most.'])
          commit((S) => copyBars(S, a, b))
          done([`${name} copied after ${n === 1 ? 'itself' : 'themselves'}.`])
        })}
        {act('empty: notes', 'The notes of these bars go; the chords stay.', () => (commit((S) => emptyBars(S, a, b, false)), done([`${name}: notes erased.`])))}
        {act('empty: all', 'Notes and chords of these bars go; the bars stay.', () => (commit((S) => emptyBars(S, a, b, true)), done([`${name}: emptied.`])))}
        {act('insert a bar before', 'An empty bar before these.', () => {
          if (song.bars >= 64) return setSaid(['A piece has 64 bars at most.'])
          commit((S) => insertBars(S, a))
          onSel({ a: a + 1, b: b + 1 })
          done(['An empty bar was put before them.'])
        })}
        {act(
          'delete',
          'These bars are taken out of the piece: what follows moves up.',
          () => {
            commit((S) => removeBars(S, a, b))
            onSel(null)
          },
          true,
        )}
      </div>
    </div>
  )
}
