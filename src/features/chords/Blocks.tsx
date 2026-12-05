import { useRef, useState } from 'react'
import { Fretboard, type FretBand, type FretDot } from '../../notation/Fretboard'
import { FretRef } from '../../notation/FretRef'
import { BeatGrid, Button, FactList, Field, FieldGrid, Segmented, Select, StickyNote, cx } from '../../ui'
import { fingerings, fretX, handReach, reachAt, tipX } from '../../theory/fingering'
import { handOf } from './fingers'
import { Along, patternRows } from './Along'
import { CText } from './CText'
import { LawOneDrill } from './LawOneDrill'
import { useFingers } from './fingers'
import { PATTERNS, type PatternId } from './patterns'
import { useLefty } from './progress'
import { info, patternNotes, type ShapeInfo } from './render'
import { degsOf, PenKey, pensOf, rootsOf, ShapesBlock } from './Shapes'
import { useClip } from './sound'
import { ChordShape } from '../../notation/ChordShape'
import { ShapeRef } from '../../notation/ShapeRef'
import type { Check } from '../harmony/types'
import type { CBlock } from './types'
import { BANDS, fourthsBetween, fretFor, gap, HARM, LIMITS, MAP_NAME, OPEN, pitchName, STRING_NAMES } from './voicing'
import { refString } from './retune'
import s from './Chords.module.css'
import { INST } from '../../theory/instrument'

// ───────────── Chapter 1: the map ─────────────

const ROOT = 36 // C2 at E‑8
const TOP = 48 // C3 at G‑5: the note you hold, for the map backwards

/** A note of the map's picture on the current bass: the string, and the fret that sounds the pitch (an octave up if the string cannot reach it). */
const placeOn = (str: number, midi: number) => {
  const f = fretFor(str, midi) ?? fretFor(str, midi + 12) ?? 0
  return { str, fret: f }
}

/**
 * The interval map, computed from Law 1. Every cell is 5 × strings + frets; click it to hear it.
 * `down` runs it backwards: from the note you hold, how far below each place is. Read a cell as
 * "if my note is the ♭7, the root is here".
 */
function MapBlock({ down = false }: { down?: boolean }) {
  const P = useClip<string>()
  const N = OPEN.length
  const [pick, setPick] = useState<[number, number] | null>(down ? [2, 0] : [Math.min(3, N - 1), 1])
  // fret moves, in the order a player reads them across the neck
  const offs = down ? [2, 1, 0, -1, -2, -3] : [-2, -1, 0, 1, 2, 3]
  const ivOf = (su: number, f: number) => (down ? 5 * su - f : 5 * su + f)
  const hear = (su: number, f: number) => {
    setPick([su, f])
    const iv = ivOf(su, f)
    const notes = down
      ? [{ t: 0, midi: TOP, dur: 2.6 }, { t: 1, midi: TOP - iv, dur: 1.6 }]
      : [{ t: 0, midi: ROOT, dur: 2.6 }, { t: 1, midi: ROOT + iv, dur: 1.6 }]
    P.once([{ notes, cues: [{ t: 0, v: `${su},${f}` }], beats: 3 }], 90)
  }
  const name = (iv: number) => (iv === 12 ? 'octave' : iv === 15 ? '♭3 (minor 10th)' : iv === 16 ? '3 (major 10th)' : MAP_NAME[((iv % 12) + 12) % 12])
  const fw = (f: number) => (f === 0 ? 'same fret' : `${f > 0 ? '+' : '−'}${Math.abs(f)} fret${Math.abs(f) > 1 ? 's' : ''}`)
  const words = (f: number) => (f === 0 ? 'at the same fret' : `and ${Math.abs(f)} fret${Math.abs(f) > 1 ? 's' : ''} ${f > 0 ? 'forward' : 'back'}`)
  return (
    <figure className={s.tableFig}>
      <div className={s.tableWrap}>
        <table className={cx(s.table, s.mapTable)}>
          <thead>
            <tr>
              <th>{down ? 'Strings down' : 'Strings up'}</th>
              {offs.map((f) => (
                <th key={f}>{fw(f)}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {[1, 2, 3, 4].filter((su) => su < N).map((su) => (
              <tr key={su}>
                <th>{su}</th>
                {offs.map((f) => {
                  const iv = ivOf(su, f)
                  const on = pick?.[0] === su && pick?.[1] === f
                  return (
                    <td key={f}>
                      <button
                        type="button"
                        className={cx(s.mapCell, on && s.mapOn)}
                        onClick={() => hear(su, f)}
                        title={down ? `${5 * su} ${f > 0 ? '−' : '+'} ${Math.abs(f)} = ${iv} semitones below` : `${5 * su} ${f >= 0 ? '+' : '−'} ${Math.abs(f)} = ${iv} semitones`}
                      >
                        {name(iv)}
                      </button>
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {pick && (() => {
        const [su, f] = pick
        const iv = ivOf(su, f)
        // the picture is on the current bass: the root on the E string when there are enough strings above it
        const rStr = down ? N - 1 - su : Math.max(0, Math.min(refString(1), N - 1 - su))
        const held = down ? placeOn(N - 1, TOP) : placeOn(rStr, ROOT)
        const other = down ? placeOn(rStr, TOP - iv) : placeOn(rStr + su, ROOT + iv)
        const lo = Math.max(1, Math.min(held.fret, other.fret) - 1)
        const hi = Math.max(held.fret, other.fret, lo + 4) + 1
        const law = fourthsBetween(rStr, down ? N - 1 : rStr + su)
        const df = other.fret - held.fret
        const real = down ? -df : df
        const fretsSaid = real === 0 ? 'at the same fret' : `${Math.abs(real)} fret${Math.abs(real) > 1 ? 's' : ''} ${real > 0 ? 'forward' : 'back'}`
        const label = name(iv).split(' ')[0]
        return (
          <>
            <div className={s.mapBoard}>
              <Fretboard
                strings={N}
                from={lo}
                to={hi}
                allNumbers
                dots={
                  down
                    ? [
                        { ...held, label, pen: 'pen-green' },
                        { ...other, label: 'R', root: true, active: P.playing },
                      ]
                    : [
                        { ...held, label: 'R', root: true },
                        { ...other, label, pen: 'pen-green', active: P.playing },
                      ]
                }
              />
            </div>
            <p className={s.caption}>
              {down ? (
                <>
                  From your note, C at <FretRef string={STRING_NAMES[held.str]} fret={held.fret} />: {su} string{su > 1 ? 's' : ''} down {law ? words(f) : fretsSaid} is{' '}
                  {law ? `5 × ${su}${f === 0 ? '' : ` ${f > 0 ? '−' : '+'} ${Math.abs(f)}`}` : `${gap(rStr, N - 1)} ${real >= 0 ? '−' : '+'} ${Math.abs(real)}`} = <b>{iv} semitones below</b>. So if your note is the {name(iv)}, the root is there.
                  {!law && <> On your tuning those strings are {gap(rStr, N - 1)} half steps apart, not {5 * su}, so the place moves.</>} Click any cell to hear your note, then the root.
                </>
              ) : (
                <>
                  From C at <FretRef string={STRING_NAMES[held.str]} fret={held.fret} />: {su} string{su > 1 ? 's' : ''} up {law ? words(f) : fretsSaid} is{' '}
                  {law ? `5 × ${su}${f === 0 ? '' : ` ${f > 0 ? '+' : '−'} ${Math.abs(f)}`}` : `${gap(rStr, rStr + su)} ${real >= 0 ? '+' : '−'} ${Math.abs(real)}`} = <b>{iv} semitones</b>: the {name(iv)}.
                  {!law && <> On your tuning those strings are {gap(rStr, rStr + su)} half steps apart, not {5 * su}, so the place moves.</>} Click any cell to hear it.
                </>
              )}
            </p>
          </>
        )
      })()}
    </figure>
  )
}

// ───────────── Law 1: the reach solver ─────────────

const REACH_ROOTS = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B']
/** Degree → semitones above the root, at the height its name asks for (a 13 is above the octave, a 6 below it). */
const REACH_DEGS: [string, number][] = [
  ['♭3', 3], ['3', 4], ['5', 7], ['6', 9], ['♭7', 10], ['7', 11], ['♭9', 13], ['9', 14], ['♭10 (♭3 up an octave)', 15], ['10 (3 up an octave)', 16], ['11', 17], ['♯11', 18], ['♭13', 20], ['13', 21],
]

interface Place {
  /** Root and target: string, fret. */
  rs: number
  rf: number
  ts: number
  tf: number
  su: number
  df: number
  iv: number
  /** 'ok' inside the hand, 'stretch' near its limit, 'far' beyond it: measured where the notes are, so it changes along the neck. */
  reach: 'ok' | 'stretch' | 'far'
}

function place(rs: number, rf: number, ts: number, iv: number, hand: 'average' | 'large'): Place | null {
  const tf = OPEN[rs] + rf + iv - OPEN[ts]
  if (tf < 0 || tf > 20) return null
  const df = tf - rf
  const f = tf === 0 ? null : fingerings([{ str: rs, fret: rf }, { str: ts, fret: tf }], hand)[0]
  return { rs, rf, ts, tf, su: ts - rs, df, iv, reach: tf > 0 && !f ? 'far' : f && f.stretch > 0.93 ? 'stretch' : 'ok' }
}

/**
 * Law 1 when the first answer does not fit: from a root on a string, where can a degree go?
 * It tries the root where it is, the same root on the other strings, and the degree an octave lower,
 * and says which the hand can hold (measured by the fingering model).
 */
function ReachBlock({ root = 'C', string = 1, degree = '13' }: { root?: string; string?: number; degree?: string }) {
  const N = OPEN.length
  // the root strings: every string with at least two strings above it (the string the method names, moved to this bass)
  const rootStrings = [...Array(Math.max(1, N - 2)).keys()]
  const [r, setR] = useState(root)
  const [rs, setRs] = useState(Math.min(refString(string), rootStrings.length - 1))
  const [deg, setDeg] = useState(degree)
  const F = useFingers()
  const P = useClip<string>()
  const pc = REACH_ROOTS.indexOf(r)
  const iv = REACH_DEGS.find((d) => d[0] === deg)?.[1] ?? 21
  // the root on the chosen string, between frets 1 and 12
  const fretOn = (s: number, midi: number) => midi - OPEN[s]
  let rf = (pc - (OPEN[rs] % 12) + 12) % 12
  if (rf === 0) rf = 12
  const rootMidi = OPEN[rs] + rf
  const say = (p: Place) => `${p.su} string${p.su > 1 ? 's' : ''} up, ${p.df === 0 ? 'same fret' : `${Math.abs(p.df)} fret${Math.abs(p.df) > 1 ? 's' : ''} ${p.df > 0 ? 'forward' : 'back'}`}`
  // Law 1 where the strings are fourths; on another tuning, the real distance between the open strings
  const strs = (p: Place) => (fourthsBetween(p.rs, p.ts) ? `5 × ${p.su}` : `${gap(p.rs, p.ts)}`)
  const math = (p: Place) => `${strs(p)}${p.df === 0 ? '' : ` ${p.df > 0 ? '+' : '−'} ${Math.abs(p.df)}`} = ${p.iv}`
  const allOn = (s: number, f: number, interval: number) =>
    [1, 2, 3, 4, 5].map((su) => (s + su <= N - 1 ? place(s, f, s + su, interval, F.hand) : null)).filter((x): x is Place => !!x)
  // 1. from the root as it is
  const here = allOn(rs, rf, iv)
  const hereOk = here.filter((p) => p.reach !== 'far')
  // 2. the same root pitch on the other strings ("buy a string")
  const moved = rootStrings
    .filter((s) => s !== rs && fretOn(s, rootMidi) >= 1 && fretOn(s, rootMidi) <= 17)
    .flatMap((s) => allOn(s, fretOn(s, rootMidi), iv))
    .filter((p) => p.reach !== 'far')
  // 3. the degree an octave lower (the same note name)
  const lower = iv > 12 ? [...allOn(rs, rf, iv - 12), ...rootStrings.filter((s) => s !== rs && fretOn(s, rootMidi) >= 1 && fretOn(s, rootMidi) <= 17).flatMap((s) => allOn(s, fretOn(s, rootMidi), iv - 12))].filter((p) => p.reach !== 'far') : []
  // easiest first
  const easy = (a: Place, b: Place) => Math.abs(a.df) - Math.abs(b.df)
  hereOk.sort(easy)
  moved.sort(easy)
  lower.sort(easy)
  const best = here.slice().sort((a, b) => Math.abs(a.df) - Math.abs(b.df))[0]
  const hear = (p: Place) =>
    P.once([{ notes: [{ t: 0, midi: OPEN[p.rs] + p.rf, dur: 2.6 }, { t: 1, midi: OPEN[p.ts] + p.tf, dur: 1.6 }], cues: [{ t: 0, v: `${p.rs}${p.rf}${p.ts}${p.tf}` }], beats: 3 }], 90)
  const Card = ({ p, label }: { p: Place; label: string }) => {
    const toks = OPEN.map(() => 'x')
    toks[p.rs] = String(p.rf)
    toks[p.ts] = String(p.tf)
    const f = p.tf > 0 ? fingerings([{ str: p.rs, fret: p.rf }, { str: p.ts, fret: p.tf }], F.hand)[0] : null
    const fp = F.show && f ? { fingers: f.fingers, barres: f.barres, hand: handOf([p.rf, p.tf], f) } : {}
    return (
      <figure className={s.card}>
        <button type="button" className={s.cardHead} onClick={() => hear(p)}>
          <b className={s.cardSym}>
            <FretRef string={STRING_NAMES[p.rs]} fret={p.rf} inert /> → <FretRef string={STRING_NAMES[p.ts]} fret={p.tf} inert />
          </b>
          <span className={s.cardPlay}>▶</span>
        </button>
        <ChordShape shape={toks.join('-')} labels={['R', label]} pens={[undefined, 'pen-green']} roots={[true]} {...fp} />
        <figcaption>
          <span className={s.notes}>
            {say(p)}: {math(p)}
          </span>
          {p.reach === 'stretch' && <span className={s.stretch}>a stretch</span>}
        </figcaption>
      </figure>
    )
  }
  const short = deg.split(' ')[0]
  const lowName = iv > 12 ? ({ 13: '♭2 (♭9)', 14: '2 (9)', 15: '♭3', 16: '3', 17: '4 (11)', 18: '♯4 (♯11)', 20: '♭6 (♭13)', 21: '6 (13)' } as Record<number, string>)[iv] : ''
  return (
    <figure className={s.shapes}>
      <FieldGrid>
        <Field label="Root">
          <Select value={r} options={REACH_ROOTS.map((x) => ({ value: x, label: x }))} onChange={setR} />
        </Field>
        <Field label="Root on the">
          <Segmented label="Root string" value={rs} options={rootStrings.map((x) => ({ value: x, label: `${STRING_NAMES[x]} string` }))} onChange={setRs} />
        </Field>
        <Field label="You want the">
          <Select value={deg} options={REACH_DEGS.map(([d, n]) => ({ value: d, label: `${d} · ${n} semitones` }))} onChange={setDeg} />
        </Field>
      </FieldGrid>
      <p className={s.para}>
        The root {r} is at <FretRef string={STRING_NAMES[rs]} fret={rf} />, with {N - 1 - rs} string{N - 1 - rs > 1 ? 's' : ''} above it. The {short} is <b>{iv} semitones</b> up.{' '}
        {hereOk.length > 0 ? (
          <>It fits as it is:</>
        ) : best ? (
          <>
            The most the strings give is {strs(best)} = {gap(best.rs, best.ts)}, which leaves <b>{best.df > 0 ? '+' : '−'}{Math.abs(best.df)} frets</b> (<FretRef string={STRING_NAMES[best.ts]} fret={best.tf} />): out of reach for one hand. Law 1 has three ways out.
          </>
        ) : (
          <>There is no string above the root that holds it. Law 1 has three ways out.</>
        )}
      </p>
      {hereOk.length > 0 && (
        <div className={s.cards}>
          {hereOk.map((p, i) => (
            <Card key={i} p={p} label={short} />
          ))}
        </div>
      )}
      {moved.length > 0 && (
        <>
          <h4 className={s.h}>{hereOk.length ? 'Also: ' : '1. '}buy a string: the same {r} on a lower string, further up the neck</h4>
          <p className={s.caption}>{INST.fourths ? 'The root keeps its pitch, but now there is one more string above it, worth 5 semitones: five frets fewer to reach.' : 'The root keeps its pitch, but now there is one more string above it: as many frets fewer to reach as that string is tuned above the one below.'}</p>
          <div className={s.cards}>
            {moved.map((p, i) => (
              <Card key={i} p={p} label={short} />
            ))}
          </div>
        </>
      )}
      {lower.length > 0 && (
        <>
          <h4 className={s.h}>{hereOk.length ? 'Also: ' : '2. '}take an octave off: the {lowName} is the same note, 12 semitones lower</h4>
          <p className={s.caption}>{INST.fourths ? 'An octave is 12 = 5 + 5 + 2: two strings and two frets.' : 'An octave is 12 half steps.'}  Taking it off turns {iv} into {iv - 12}. The colour is the same note; it only sits lower, so check it against the clear zones (Law 2).</p>
          <div className={s.cards}>
            {lower.map((p, i) => (
              <Card key={i} p={p} label={lowName.split(' ')[0]} />
            ))}
          </div>
        </>
      )}
      {hereOk.length === 0 && (
        <>
          <h4 className={s.h}>3. split it in time</h4>
          <p className={s.caption}>
            <CText text={`Play the root, let it ring, and move the hand to ${best ? `${STRING_NAMES[best.ts]}‑${best.tf}` : 'the note'}: the ear joins the two ([[Law5]]). Tapping the high note with the plucking hand works too, but it is a special effect, not a grip.`} />
          </p>
        </>
      )}
    </figure>
  )
}

// ───────────── Chapter 1: clear zones ─────────────

const ZONES: [string, number[]][] = [
  ['2nds', [1, 2]],
  ['3rds', [3, 4]],
  ['4ths', [5]],
  ['5ths', [7]],
  ['6ths and 7ths', [8, 9, 10, 11]],
]

/** The clear zones: each interval's lowest clear pitch, converted to frets (fret = limit − open string). */
function ZonesBlock() {
  const cell = (limit: number, str: number) => {
    const f = limit - OPEN[str]
    return f < 0 ? 'anywhere' : f > 20 ? '–' : `fret ${f}`
  }
  return (
    <figure className={s.tableFig}>
      <div className={s.tableWrap}>
        <table className={s.table}>
          <thead>
            <tr>
              <th>Interval between neighbours</th>
              <th>Lowest clear pitch</th>
              {STRING_NAMES.map((n) => (
                <th key={n}>{n} string</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {ZONES.map(([label, ivs]) => {
              const limit = Math.min(...ivs.map((i) => LIMITS[i]))
              return (
                <tr key={label}>
                  <th>{label}</th>
                  <td>{pitchName(limit)}</td>
                  {STRING_NAMES.map((_, i) => (
                    <td key={i}>{cell(limit, i)}</td>
                  ))}
                </tr>
              )
            })}
            <tr>
              <th>tritone, 10ths, wider than an octave</th>
              <td colSpan={STRING_NAMES.length + 1}>anywhere</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p className={s.caption}>
        <CText text="Computed: the lower note of the pair should be at or above this fret. For 2nds the major 2nd's limit is shown (a minor 2nd needs one more fret), for 3rds the major 3rd's (a minor 3rd needs one more). Treat them as warnings, not walls ([[Law2]])." />
      </p>
    </figure>
  )
}

// ───────────── Law 2: the floors on the neck ─────────────

/** One line per interval family, each with a small whole neck: shaded = the lower note of the pair sounds clear there. */
function FloorsBlock({ rows }: { rows: { text: string; ivs?: number[] }[] }) {
  const [lefty] = useLefty()
  const LAST = 16
  return (
    <figure className={s.tableFig}>
      <ul className={s.floors}>
        {rows.map((r, i) => {
          const limit = r.ivs?.length ? Math.min(...r.ivs.map((v) => LIMITS[v])) : 0
          const bands: FretBand[] = []
          const dots: FretDot[] = []
          OPEN.forEach((o, str) => {
            const f = limit - o
            if (f > LAST) return
            bands.push({ str, from: Math.max(1, f), to: LAST, cls: 'band-clear' })
            // the floor itself: the first clear fret on this string
            if (f >= 1) dots.push({ str, fret: f, label: String(f), pen: 'pen-green' })
          })
          return (
            <li key={i} className={s.floorRow}>
              <p className={s.floorText}>
                <CText text={r.text} />
              </p>
              <Fretboard strings={OPEN.length} from={0} to={LAST} dots={dots} bands={bands} lefty={lefty} className={s.floorNeck} />
            </li>
          )
        })}
      </ul>
      <p className={s.caption}>
        <span className={cx(s.sw, s.swChord)} /> <CText text="clear: the **lower** note of the pair can sit here. The ring is the floor on each string, with its fret. The same pitch is five frets higher on each lower string ([[Law1]]), so the clear part is a diagonal. Blank = mud." />
      </p>
    </figure>
  )
}

// ───────────── the hand's reach along the neck ─────────────

/**
 * The neck to scale (a 34" bass, 20 frets) and one hand laid on it at four places. The bar has the same length in
 * every row: it is the hand. The frets under it are counted, and the count grows up the neck.
 */
function HandSpanBlock() {
  const [lefty] = useLefty()
  const F = useFingers()
  const END = fretX(20)
  const W = END + 14
  const X = (mm: number) => (lefty ? W - 7 - mm : mm + 7)
  const reach = handReach(F.hand)
  const rows = [1, 5, 9, 13].map((lo) => ({ lo, ...reachAt(lo, F.hand), x: tipX(lo) }))
  const top = 30
  const rowH = 30
  const H = top + 22 + rows.length * rowH
  const bar = (from: number, to: number, y: number, cls: string) => <rect className={cls} x={Math.min(X(from), X(to))} y={y} width={Math.abs(to - from)} height={12} rx={3} />
  return (
    <figure className={s.tableFig}>
      <svg className={s.spanFig} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`The reach of ${F.hand === 'large' ? 'a large' : 'an average'} hand at four places on the neck: ${rows.map((r) => `index at fret ${r.lo}, frets ${r.lo} to ${Math.min(20, r.lo + r.max)}`).join('; ')}`}>
        <rect className={s.spanNeck} x={Math.min(X(0), X(END))} y={4} width={END} height={top - 4} />
        <line className={s.spanNut} x1={X(0)} x2={X(0)} y1={2} y2={top + 2} />
        {Array.from({ length: 20 }, (_, i) => i + 1).map((n) => (
          <g key={n}>
            <line className={s.spanWire} x1={X(fretX(n))} x2={X(fretX(n))} y1={4} y2={top} />
            <text className={s.spanNum} x={X((fretX(n) + fretX(n - 1)) / 2)} y={top + 14} textAnchor="middle">
              {n}
            </text>
          </g>
        ))}
        {[3, 5, 7, 9, 15, 17, 19].map((n) => (
          <circle key={n} className={s.spanInlay} cx={X((fretX(n) + fretX(n - 1)) / 2)} cy={top / 2 + 2} r={3} />
        ))}
        {[-5, 5].map((d) => (
          <circle key={d} className={s.spanInlay} cx={X((fretX(12) + fretX(11)) / 2)} cy={top / 2 + 2 + d} r={3} />
        ))}
        {rows.map((r, i) => {
          const y = top + 24 + i * rowH
          const end = Math.min(END, r.x + reach)
          const easyEnd = Math.min(END, r.x + reach * 0.85)
          const last = Math.min(20, r.lo + r.max)
          const lastEasy = Math.min(20, r.lo + r.easy)
          const words = `frets ${r.lo}–${lastEasy}${last > lastEasy ? `, to ${last} at full stretch` : ''}`
          // the words go where there is room: after the bar, or before it near the end of the neck
          const after = END - end > 200
          return (
            <g key={r.lo}>
              {bar(r.x, end, y, s.spanMax)}
              {bar(r.x, easyEnd, y, s.spanEasy)}
              <text className={s.spanWords} x={after ? X(end + (lefty ? 8 : 8)) : X(r.x - 8)} y={y + 11} textAnchor={after !== lefty ? 'start' : 'end'}>
                {words}
              </text>
            </g>
          )
        })}
      </svg>
      <p className={s.caption}>
        <CText
          text={`The neck to scale, and **your hand** (${F.hand === 'large' ? 'large' : 'average'}; change it in ⚙ Settings) laid on it with the index finger at frets 1, 5, 9 and 13. The bar is the same length in every row: the hand does not grow. The frets get narrower, so more of them fit under it: **${rows[0].max + 1} frets at the nut, ${rows[3].max + 1} at fret 13**. Yellow is without effort; the open end is the full stretch. Every shape, fingering and voicing in this method is tested against this measure at the place where it sits, so the high positions offer wider shapes than the low ones. Past fret 16 the body is in the way, most of all on the low strings.`}
        />
      </p>
    </figure>
  )
}

// ───────────── Chapter 1: registers ─────────────

/** The neck shaded by register: each band is a range of pitch, so it runs diagonally across the strings. */
function RegistersBlock() {
  const [lefty] = useLefty()
  // one stretch per string and region: bass, chord, chord-and-melody (the overlap), melody
  const regions: [string, number, number][] = [
    ['band-bass', BANDS.bass[0], BANDS.chord[0] - 1],
    ['band-chord', BANDS.chord[0], BANDS.melody[0] - 1],
    ['band-both', BANDS.melody[0], BANDS.chord[1]],
    ['band-melody', BANDS.chord[1] + 1, BANDS.melody[1]],
  ]
  const bands: FretBand[] = []
  regions.forEach(([cls, lo, hi]) =>
    OPEN.forEach((o, str) => {
      const from = Math.max(1, lo - o)
      const to = Math.min(20, hi - o)
      if (to >= from) bands.push({ str, from, to, cls })
    }),
  )
  return (
    <figure className={s.tableFig}>
      <div className={s.wide}>
        <Fretboard strings={OPEN.length} from={0} to={20} dots={[]} bands={bands} lefty={lefty} allNumbers />
      </div>
      <ul className={s.penKey}>
        <li>
          <span className={cx(s.sw, s.swBass)} /> bass band, B0–F2: roots
        </li>
        <li>
          <span className={cx(s.sw, s.swChord)} /> chord band, F2–A3: 3rds, 7ths, colours
        </li>
        <li>
          <span className={cx(s.sw, s.swBoth)} /> both chord and melody, E3–A3
        </li>
        <li>
          <span className={cx(s.sw, s.swMelody)} /> melody band, E3 up: the top voice
        </li>
      </ul>
      <p className={s.caption}>
        <CText text="Computed from the pitch limits: fret = limit − open string. The same pitch sits five frets higher on each lower string ([[Law1]]), so every band is a diagonal. The bands overlap a little at the edges, as on a piano." />
      </p>
    </figure>
  )
}

// ───────────── Chapter 22: harmonics ─────────────

function HarmonicsBlock() {
  const P = useClip<string>()
  const hear = (str: number, f: number) =>
    P.once([{ notes: [{ t: 0, midi: OPEN[str] + HARM[f], dur: 3, harm: true }], cues: [{ t: 0, v: `${str}-${f}` }], beats: 3 }], 80)
  const frets = [12, 7, 5, 4, 3]
  const what: Record<number, string> = { 12: 'one octave up', 7: 'an octave and a fifth up', 5: 'two octaves up', 4: 'two octaves and a major 3rd (a little flat)', 3: 'two octaves and a fifth up' }
  const where: Record<number, string> = { 12: '12', 7: '7 (or 19)', 5: '5 (or 24)', 4: '4 (or 9, 16)', 3: 'just past 3' }
  return (
    <figure className={s.tableFig}>
      <div className={s.tableWrap}>
        <table className={s.table}>
          <thead>
            <tr>
              <th>Touch over fret</th>
              <th>Sounds</th>
              {STRING_NAMES.map((n) => (
                <th key={n}>{n}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {frets.map((f) => (
              <tr key={f}>
                <th>{where[f]}</th>
                <td>{what[f]}</td>
                {OPEN.map((o, str) => (
                  <td key={str}>
                    <button type="button" className={cx(s.mapCell, P.cue === `${str}-${f}` && s.mapOn)} onClick={() => hear(str, f)}>
                      {pitchName(o + HARM[f])}
                    </button>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className={s.caption}>Computed from the open strings. Click a note to hear the harmonic.</p>
    </figure>
  )
}

// ───────────── patterns ─────────────

/** One shape in several plucking patterns: the beat grid, and a loop to hear it. */
function PatternsBlock({ chord, shape, ids, caption }: { chord: string; shape: string; ids: PatternId[]; caption?: string }) {
  const [id, setId] = useState<PatternId>(ids[0])
  const P = useClip<number>()
  const [lefty] = useLefty()
  const I = info(chord, shape)
  const F = useFingers()
  const idRef = useRef(id)
  idRef.current = id
  const play = () =>
    P.live(
      (i) => {
        const p = PATTERNS[idRef.current]
        const { notes, at } = patternNotes([{ s: I, index: 0 }], p, i % p.bars, true)
        return { notes, beats: 4, drums: null, cues: Array.from({ length: 8 }, (_, k) => ({ t: at(k), v: (i % p.bars) * 8 + k })) }
      },
      () => (PATTERNS[idRef.current].feel === 'ballad' ? 66 : 92),
    )
  const p = PATTERNS[id]
  return (
    <figure className={s.patterns}>
      <figcaption className={s.shapesHead}>
        <span className={s.shapesTitle}>
          {chord} <ShapeRef shape={shape} />
        </span>
        <Button size="sm" variant={P.playing ? 'ink' : 'default'} onClick={P.playing ? P.stop : play}>
          {P.playing ? '■ Stop' : '▶ Loop it'}
        </Button>
      </figcaption>
      <Segmented label="Pattern" value={id} options={ids.map((x) => ({ value: x, label: PATTERNS[x].name }))} onChange={setId} />
      <div className={s.patRow}>
        <div className={s.patShape}>
          <ChordShape shape={shape} labels={degsOf(I)} pens={pensOf(I)} roots={rootsOf(I)} lefty={lefty} {...F.props(F.of(I))} />
          {I.thumb == null && <span className={s.pencil}>no root in the grip: the thumb plays it on a lower string</span>}
        </div>
        <div className={s.patGrid}>
          <p className={s.patHow}>
            <b>{p.name}:</b> {p.how} <span className={s.pencil}>Piano: {p.piano}.</span>
          </p>
          <BeatGrid rows={patternRows(p)} at={P.cue} />
        </div>
      </div>
      {caption && (
        <p className={s.caption}>
          <CText text={caption} />
        </p>
      )}
    </figure>
  )
}

// ───────────── checks ─────────────

export function CheckList({ items }: { items: Check[] }) {
  return (
    <ol className={s.checks}>
      {items.map((c, i) => (
        <CheckItem key={i} c={c} />
      ))}
    </ol>
  )
}

function CheckItem({ c }: { c: Check }) {
  const [open, setOpen] = useState(false)
  return (
    <li>
      <span className={s.q}>
        <CText text={c.q} />
      </span>
      {open ? (
        <div className={s.answer}>
          <b>
            <CText text={c.a} />
          </b>
          <span className={s.whyLine}>
            Why: <CText text={c.why} />
          </span>
        </div>
      ) : (
        <Button size="sm" variant="pencil" onClick={() => setOpen(true)}>
          Work it out, then show the answer
        </Button>
      )}
    </li>
  )
}

// ───────────── the dispatcher ─────────────

export function BlockView({ b }: { b: CBlock }) {
  switch (b.t) {
    case 'p':
      return (
        <p className={s.para}>
          <CText text={b.text} />
        </p>
      )
    case 'h':
      return (
        <h4 className={s.h}>
          <CText text={b.text} />
        </h4>
      )
    case 'list':
      return <FactList items={b.items.map((x, i) => <CText key={i} text={x} />)} />
    case 'steps':
      return (
        <ol className={s.steps}>
          {b.items.map((x, i) => (
            <li key={i}>
              <CText text={x} />
            </li>
          ))}
        </ol>
      )
    case 'tip':
      return (
        <StickyNote title={<CText text={b.title} />}>
          <CText text={b.text} />
        </StickyNote>
      )
    case 'big':
      return (
        <p className={s.big}>
          <CText text={b.text} />
        </p>
      )
    case 'table':
      return (
        <figure className={s.tableFig}>
          <div className={s.tableWrap}>
            <table className={s.table}>
              <thead>
                <tr>
                  {b.head.map((h, i) => (
                    <th key={i}>
                      <CText text={h} />
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {b.rows.map((r, i) => (
                  <tr key={i}>
                    {r.map((x, j) => (
                      <td key={j}>
                        <CText text={x} inert />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {b.caption && (
            <p className={s.caption}>
              <CText text={b.caption} />
            </p>
          )}
        </figure>
      )
    case 'shapes':
      return <ShapesBlock {...b} />
    case 'map':
      return <MapBlock down={b.down} />
    case 'reach':
      return <ReachBlock root={b.root} string={b.string} degree={b.degree} />
    case 'drill':
      return <LawOneDrill />
    case 'zones':
      return <ZonesBlock />
    case 'floors':
      return <FloorsBlock rows={b.rows} />
    case 'registers':
      return <RegistersBlock />
    case 'handspan':
      return <HandSpanBlock />
    case 'harmonics':
      return <HarmonicsBlock />
    case 'patterns':
      return <PatternsBlock chord={b.chord} shape={b.shape} ids={b.ids} caption={b.caption} />
    case 'along':
      return <Along title={b.title} bars={b.bars} pattern={b.pattern} tempo={b.tempo} walk={b.walk} caption={b.caption} />
  }
}

/** Blocks with the pen key shown once, before the first diagram. */
export function Blocks({ blocks }: { blocks: CBlock[] }) {
  const first = blocks.findIndex((b) => b.t === 'shapes' || b.t === 'along' || b.t === 'patterns')
  return (
    <div className={s.blocks}>
      {blocks.map((b, i) => (
        <div key={i} className={s.blockSlot}>
          {i === first && <PenKey />}
          <BlockView b={b} />
        </div>
      ))}
    </div>
  )
}

export type { ShapeInfo }
