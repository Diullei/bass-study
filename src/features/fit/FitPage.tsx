import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'
import { Button, Checkbox, Lead, Notebook, PageTitle, Section, Segmented, UnitLabel } from '../../ui'
import { NotebookHeader } from '../shell/NotebookHeader'
import { ShapeRef } from '../../notation/ShapeRef'
import { useHandSize, useLefty, useLowTop, useShowFingers } from '../../state/prefs'
import { parseChord, type ParsedChord, type PTone } from '../../theory/chordParse'
import { fingerings, fingeringWords, reachAt } from '../../theory/fingering'
import { nameChord, type ChordName } from '../../theory/chordName'
import { NameAnswer, readPlaced, writePlaced } from './NameMode'
import { Composer } from './compose/Composer'
import { INST } from '../../theory/instrument'
import { nm } from '../../theory/notes'
import { penOf } from '../chords/render'
import { useClip } from '../chords/sound'
import { IV_NAME, LIMITS, pitchName } from '../chords/voicing'
import { fitChord, NECK_FRETS, type Density, type Fit, type FitOpts, type RootMode, type VoicingKind, type Win } from './fit'
import { HandNeck, windowWords, type NeckDot } from './HandNeck'
import { toQuery, useFitState, type FitState } from './state'
import s from './Fit.module.css'

const EXAMPLES = ['Cmaj7', 'Dm9', 'G13#11', 'Bb7alt', 'F#m7b5', 'Eb6/9', 'A7sus4b9', 'Cm(maj7)', 'D/F#', 'Gmaj7/B', 'Am7 2nd inversion', 'C7(b9,#11)', 'Edim7', 'Fadd9/A']

const VOICINGS: { value: VoicingKind; label: string; hint: string }[] = [
  { value: 'any', label: 'Any', hint: 'whatever sits best under the hand' },
  { value: 'closed', label: 'Closed', hint: 'every note inside one octave' },
  { value: 'open', label: 'Open', hint: 'spread wider than an octave' },
  { value: 'drop2', label: 'Drop 2', hint: 'a closed chord with its 2nd note from the top an octave down' },
  { value: 'drop3', label: 'Drop 3', hint: 'a closed chord with its 3rd note from the top an octave down' },
]
const ROOTS: { value: RootMode; label: string; hint: string }[] = [
  { value: 'bass', label: 'In the bass', hint: 'the root is the lowest note' },
  { value: 'free', label: 'Anywhere', hint: 'any chord tone may be lowest: inversions' },
  { value: 'none', label: 'Rootless', hint: 'no root: the loop, the band or your thumb plays it' },
]
const DENSITY: { value: Density; label: string; hint: string }[] = [
  { value: 'full', label: 'Full', hint: 'every note of the symbol that fits' },
  { value: 'essential', label: 'Essential', hint: 'without the plain 5th and the tensions the symbol only implies' },
  { value: 'shell', label: 'Shell', hint: 'root, 3rd and 7th (or 6th): the skeleton' },
]

const posName = (lo: number, hi: number) => (lo === 0 && hi === 0 ? 'open strings' : lo === hi ? `fret ${lo}` : `frets ${lo}–${hi}`)
const bottomName = (f: Fit) => {
  const t = f.notes[0].tone
  return t.role === 'root' ? 'root position' : t.role === 'bass' ? `${nm(t.note)} in the bass` : `${t.label} in the bass`
}

/** /fit — type a chord, put the hand somewhere on the neck, and get the best way to play the chord there. */
export function FitPage() {
  const [params, setParams] = useSearchParams()
  const [st, set] = useFitState(params)
  const [hand, setHand] = useHandSize()
  const [lefty] = useLefty()
  const [lowTop] = useLowTop()
  const [showFingers] = useShowFingers()
  const [text, setText] = useState(st.chord)
  const [pick, setPick] = useState<number | null>(null)
  const clip = useClip<null>()
  const strings = INST.open.length
  const opts: FitOpts = { ...st.opts, maxNotes: Math.min(st.opts.maxNotes, strings), off: st.opts.off.filter((x) => x < strings), hand }

  const parsed = useMemo(() => parseChord(text), [text])
  // the last chord that could be read stays on the neck while the next one is being typed
  const [chord, setChord] = useState<ParsedChord | null>(parsed.ok ? parsed.chord : null)
  useEffect(() => {
    if (parsed.ok) {
      setChord(parsed.chord)
      set({ chord: text })
    }
  }, [parsed, text, set])
  // a chord that stays typed for a moment goes into the recent list
  useEffect(() => {
    if (!parsed.ok) return
    const t = window.setTimeout(() => set((p) => ({ recent: [parsed.chord.input, ...p.recent.filter((x) => x !== parsed.chord.input)].slice(0, 8) })), 1500)
    return () => window.clearTimeout(t)
  }, [parsed, set])

  // the address follows the chord, the window and the settings, so the page can be shared as it is
  useEffect(() => {
    if (st.mode === 'compose') return
    const q = toQuery(st)
    if (q.toString() !== params.toString()) setParams(q, { replace: true })
  }, [st, params, setParams])

  const result = useMemo(() => (chord ? fitChord(chord, st.win, opts) : null), [chord, st.win, opts.voicing, opts.root, opts.density, opts.maxNotes, opts.open, opts.clarity, opts.off.join(), hand]) // eslint-disable-line react-hooks/exhaustive-deps
  const list = useMemo(() => (result ? [...result.inside, ...result.near] : []), [result])
  useEffect(() => setPick(null), [result])
  const cur: Fit | null = pick != null ? (list[pick] ?? null) : (result?.best ?? null)

  const setOpt = <K extends keyof FitState['opts']>(k: K, v: FitState['opts'][K]) => set((p) => ({ opts: { ...p.opts, [k]: v } }))
  const setWin = (w: Win) => set({ win: w })
  const toggleString = (str: number) => setOpt('off', opts.off.includes(str) ? opts.off.filter((x) => x !== str) : [...opts.off, str].sort())
  const moveTo = (f: Fit) => {
    const width = st.win.to - st.win.from
    const lo = Math.max(1, f.lo)
    // a shape wider than the window: the window takes its size
    if (f.hi - lo > width) return setWin({ from: lo, to: f.hi })
    const from = Math.max(1, Math.min(NECK_FRETS - width, f.shift > 0 ? f.hi - width : lo))
    setWin({ from, to: from + width })
  }

  // ── the neck ──
  const labelOf = (t: PTone) => (st.labels === 'note' ? nm(t.note) : t.label)
  const dots: NeckDot[] = cur
    ? cur.notes.map((n, i) => ({
        str: n.str,
        fret: n.fret,
        label: labelOf(n.tone),
        pen: n.tone.role === 'bass' ? 'pen-purple' : penOf(n.tone.label),
        root: n.tone.role === 'root',
        finger: showFingers ? cur.fingering.fingers[i] || undefined : undefined,
        title: `${INST.names[n.str]} string, fret ${n.fret}: ${nm(n.tone.note)} (${n.tone.label})`,
      }))
    : []
  const ghosts: NeckDot[] = useMemo(() => {
    if (!chord || !st.ghosts) return []
    const out: NeckDot[] = []
    const tones = [...chord.tones, ...(chord.bass?.role === 'bass' ? [chord.bass] : [])]
    INST.open.forEach((o, str) => {
      for (let f = 0; f <= NECK_FRETS; f++) {
        const t = tones.find((x) => x.pc === (o + f) % 12)
        if (t && f > 0) out.push({ str, fret: f, label: st.labels === 'note' ? nm(t.note) : t.label, pen: t.role === 'bass' ? 'pen-purple' : penOf(t.label), root: t.role === 'root' })
      }
    })
    return out.filter((g) => !cur?.notes.some((n) => n.str === g.str && n.fret === g.fret))
  }, [chord, st.ghosts, st.labels, cur])
  const target = cur && cur.outside > 0 ? { from: cur.lo, to: cur.hi, shift: cur.shift } : null

  // ── naming: the notes put on the neck, and what chord they are ──
  const naming = st.mode === 'name'
  const composing = st.mode === 'compose'
  const placed = useMemo(() => readPlaced(st.placed), [st.placed])
  const placedNotes = useMemo(() => placed.flatMap((f, str) => (f == null ? [] : [{ str, fret: f, midi: INST.open[str] + f }])), [placed])
  const names = useMemo(() => nameChord(placedNotes.map((n) => n.midi), 8), [placedNotes])
  const [namePick, setNamePick] = useState(0)
  useEffect(() => setNamePick(0), [names])
  const reading: ChordName | null = names[namePick] ?? null
  const placedFing = useMemo(() => (placedNotes.length ? (fingerings(placedNotes.map((n) => ({ str: n.str, fret: n.fret })), hand)[0] ?? null) : null), [placedNotes, hand])
  const place = (str: number, fret: number) => {
    const next = [...placed]
    next[str] = next[str] === fret ? null : fret
    set({ placed: writePlaced(next) })
  }
  const nameDots: NeckDot[] = placedNotes.map((n, i) => {
    const d = reading?.degrees[i]
    const t = reading ? (reading.chord.tones.find((x) => x.pc === n.midi % 12) ?? (reading.chord.bass?.pc === n.midi % 12 ? reading.chord.bass : null)) : null
    return {
      str: n.str,
      fret: n.fret,
      label: d && st.labels === 'deg' ? d : t ? nm(t.note) : pitchName(n.midi).replace(/-?\d+$/, ''),
      pen: d ? penOf(d) : undefined,
      root: d === 'R',
      finger: showFingers && placedFing ? placedFing.fingers[i] || undefined : undefined,
      title: `${INST.names[n.str]} string, ${n.fret ? `fret ${n.fret}` : 'open'}: ${pitchName(n.midi)}${d ? ` (${d})` : ''}`,
    }
  })
  const fitThis = (n: ChordName) => {
    const fr = placedNotes.map((x) => x.fret).filter((f) => f > 0)
    const from = fr.length ? Math.min(...fr) : 1
    const to = Math.max(from + 3, fr.length ? Math.max(...fr) : 4)
    setText(n.typed)
    // the strings these notes were played on may sound again
    set((p) => ({ mode: 'fit', chord: n.typed, win: { from, to: Math.min(NECK_FRETS, to) }, opts: { ...p.opts, off: p.opts.off.filter((x) => !placedNotes.some((pn) => pn.str === x)) } }))
  }

  const play = (roll: boolean) => {
    const ms = naming ? [...placedNotes].sort((a, b) => a.midi - b.midi).map((n) => n.midi) : (cur?.notes.map((n) => n.midi) ?? [])
    if (!ms.length) return
    clip.once([{ notes: ms.map((m, i) => ({ t: roll ? i * 0.3 : 0, midi: m, dur: roll ? 3.6 - i * 0.3 : 3.6, vel: 0.8 })), cues: [], beats: 4 }], 90)
  }

  const ww = windowWords(st.win, hand)
  const easy = reachAt(st.win.from, hand).easy

  return (
    <Notebook className={composing ? s.wide : undefined}>
      <NotebookHeader section="Fit" />
      <main>
        <Section>
          <UnitLabel>Section VIII · a tool for the whole notebook</UnitLabel>
          <PageTitle>Chord Fitter</PageTitle>
          {!composing && (
          <Lead>
            Type any chord and put your hand somewhere on the neck: the fitter finds the best way to play it right there, the nearest place it fits, or says it cannot be done. Or the other way round: put notes on the neck, and it tells you what chord they are. Or compose: write a bass part with its chords, and watch where it lies on the neck, step by step.
          </Lead>
          )}
          <div className={s.modeRow}>
          <Segmented
            className={s.modeSwitch}
            label="What to do"
            value={st.mode}
            options={[
              { value: 'fit', label: 'Fit a chord to the hand' },
              { value: 'name', label: 'Name the notes on the neck' },
              { value: 'compose', label: 'Compose a bass part' },
            ]}
            onChange={(m) => set({ mode: m })}
          />
          {/* the composer puts its saved / not saved state here, away from the busy tools */}
          {composing && <div id="compose-save-slot" className={s.saveSlot} />}
          </div>
        </Section>

        {composing && <Composer />}

        {naming && (
          <section className={s.sheet}>
            <div className={s.inputRow}>
              <span className={s.inputLabel}>Notes</span>
              <span className={s.placedLine}>
                {placedNotes.length
                  ? [...placedNotes].sort((a, b) => a.midi - b.midi).map((n) => (
                      <span key={n.str} className={s.placedNote}>
                        {pitchName(n.midi)}
                        <i>
                          {INST.names[n.str]} {n.fret || 'open'}
                        </i>
                      </span>
                    ))
                  : <span className={s.placedEmpty}>click the neck to put notes on it</span>}
              </span>
              <div className={s.playBtns}>
                <Button variant="ink" onClick={() => play(false)} disabled={!placedNotes.length} title="Play the notes together">
                  ▶ Strum
                </Button>
                <Button onClick={() => play(true)} disabled={!placedNotes.length} title="Play the notes one after the other, low to high">
                  ♪ Arpeggio
                </Button>
                <Button variant="pencil" onClick={() => set({ placed: '' })} disabled={!placedNotes.length}>
                  Clear
                </Button>
              </div>
            </div>
            <div className={s.checks}>
              <Segmented label="Dots show" value={st.labels} options={[{ value: 'deg', label: 'Degrees' }, { value: 'note', label: 'Notes' }]} onChange={(v) => set({ labels: v })} />
            </div>
          </section>
        )}

        {/* ── the chord ── */}
        {!naming && !composing && (
        <section className={s.sheet}>
          <div className={s.inputRow}>
            <label className={s.inputLabel} htmlFor="fit-chord">
              Chord
            </label>
            <input
              id="fit-chord"
              className={`${s.input} ${parsed.ok ? '' : s.inputBad}`}
              value={text}
              onChange={(e) => setText(e.target.value)}
              spellCheck={false}
              autoComplete="off"
              placeholder="Cmaj7, B♭13♯11, D/F♯, Am7 1st inversion…"
            />
            <div className={s.playBtns}>
              <Button variant="ink" onClick={() => play(false)} disabled={!cur} title="Play the shape: all notes together">
                ▶ Strum
              </Button>
              <Button onClick={() => play(true)} disabled={!cur} title="Play the shape: one note after the other, low to high">
                ♪ Arpeggio
              </Button>
            </div>
          </div>
          {parsed.ok ? <Reading c={parsed.chord} /> : <p className={s.error}>{parsed.error}</p>}
          <div className={s.chips}>
            {st.recent.length > 0 && (
              <>
                <span className={s.chipsLabel}>recent</span>
                {st.recent.map((x) => (
                  <button key={'r' + x} type="button" className={`${s.chip} ${s.chipRecent}`} onClick={() => setText(x)}>
                    {x}
                  </button>
                ))}
              </>
            )}
            <span className={s.chipsLabel}>try</span>
            {EXAMPLES.filter((x) => !st.recent.includes(x)).map((x) => (
              <button key={x} type="button" className={s.chip} onClick={() => setText(x)}>
                {x}
              </button>
            ))}
          </div>

          {/* ── how to voice it ── */}
          <div className={s.opts}>
            <Opt label="Voicing" hint={VOICINGS.find((v) => v.value === opts.voicing)!.hint}>
              <Segmented label="Voicing" value={opts.voicing} options={VOICINGS} onChange={(v) => setOpt('voicing', v)} />
            </Opt>
            <Opt label="Root" hint={chord?.bass ? `the symbol puts ${nm(chord.bass.note)} in the bass: that comes first` : ROOTS.find((v) => v.value === opts.root)!.hint}>
              <Segmented label="Root" value={opts.root} options={ROOTS} onChange={(v) => setOpt('root', v)} />
            </Opt>
            <Opt label="Notes" hint={DENSITY.find((v) => v.value === opts.density)!.hint}>
              <Segmented label="Notes" value={opts.density} options={DENSITY} onChange={(v) => setOpt('density', v)} />
            </Opt>
            <Opt label="At most" hint={`notes at once (your bass has ${strings} strings): the fitter fills the strings it can with good notes, and doubles the root or the 5th`}>
              <Segmented label="At most" value={opts.maxNotes} options={Array.from({ length: strings - 1 }, (_, i) => ({ value: i + 2, label: String(i + 2) }))} onChange={(v) => setOpt('maxNotes', v)} />
            </Opt>
            <Opt label="Strings" hint={opts.off.length ? `${opts.off.map((x) => INST.names[x]).join(', ')} silent: the shapes leave ${opts.off.length > 1 ? 'them' : 'it'} out` : 'every string may sound; click one to keep it silent (or its name on the neck)'}>
              <div className={s.strChips} role="group" aria-label="Strings that may sound">
                {INST.names
                  .map((name, i) => ({ name, i }))
                  // in the order of the neck drawing: the top string first
                  .sort((a, b) => (lowTop ? a.i - b.i : b.i - a.i))
                  .map(({ name, i }) => (
                    <button key={i} type="button" className={`${s.strChip} ${opts.off.includes(i) ? s.strChipOff : ''}`} aria-pressed={!opts.off.includes(i)} onClick={() => toggleString(i)}>
                      {name}
                    </button>
                  ))}
              </div>
            </Opt>
            <Opt label="Hand" hint="sets how far the fingers reach, for the whole notebook">
              <Segmented label="Hand" value={hand} options={[{ value: 'average', label: 'Average' }, { value: 'large', label: 'Large' }]} onChange={setHand} />
            </Opt>
            <div className={s.checks}>
              <Checkbox label="Open strings" checked={opts.open} onChange={(v) => setOpt('open', v)} />
              <Checkbox label="Keep it clear down low" checked={opts.clarity} onChange={(v) => setOpt('clarity', v)} />
              <Checkbox label="Every chord tone on the neck" checked={st.ghosts} onChange={(v) => set({ ghosts: v })} />
              <Segmented label="Dots show" value={st.labels} options={[{ value: 'deg', label: 'Degrees' }, { value: 'note', label: 'Notes' }]} onChange={(v) => set({ labels: v })} />
            </div>
          </div>
        </section>
        )}

        {/* ── the neck ── */}
        {!composing && (
        <section className={s.neckSheet}>
          {naming ? (
            <div className={s.neckBar}>
              <span className={s.neckTitle}>The neck</span>
              <span className={s.reach}>{placedNotes.length ? `${placedNotes.length} note${placedNotes.length > 1 ? 's' : ''} · click a note to take it off` : 'click a fret to put a note there'}</span>
            </div>
          ) : (
          <div className={s.neckBar}>
            <div>
              <span className={s.neckTitle}>Your hand</span>
              <span className={`${s.reach} ${s['reach_' + ww.tone]}`}>{ww.text}</span>
            </div>
            <div className={s.winBtns}>
              <Button size="sm" variant="pencil" icon title="Narrower" onClick={() => setWin({ from: st.win.from, to: Math.max(st.win.from, st.win.to - 1) })}>
                −
              </Button>
              <Button size="sm" variant="pencil" icon title="Wider" onClick={() => setWin({ from: st.win.from, to: Math.min(NECK_FRETS, st.win.to + 1) })}>
                +
              </Button>
              <Button size="sm" variant="pencil" title="As wide as your hand covers without effort, here" onClick={() => setWin({ from: st.win.from, to: Math.min(NECK_FRETS, st.win.from + easy) })}>
                Fit my hand
              </Button>
            </div>
          </div>
          )}
          <div className={s.neckWrap}>
            <HandNeck win={st.win} onWin={setWin} dots={naming ? nameDots : dots} ghosts={naming ? [] : ghosts} target={target} lefty={lefty} lowTop={lowTop} off={naming ? [] : opts.off} onToggleString={toggleString} place={naming ? place : undefined} hand={hand} />
          </div>
          {naming ? (
            <p className={s.neckHelp}>One note per string: a click on another fret moves it, a click on the note takes it off. Left of the nut is the open string.</p>
          ) : (
          <p className={s.neckHelp}>Drag the window along the neck, or click anywhere to move the hand there. Pull its edges to make it wider or narrower. With the keyboard: ← → move it, shift + ← → change its width.</p>
          )}
        </section>
        )}

        {naming && (
          <section className={s.answer}>
            <NameAnswer notes={placedNotes} names={names} pick={namePick} onPick={setNamePick} onFit={fitThis} fingering={placedFing} />
          </section>
        )}

        {/* ── the answer ── */}
        {!naming && !composing && result && chord && (
          <section className={s.answer}>
            <Status result={result} cur={cur} chord={chord} onMove={moveTo} onShow={(f) => setPick(list.indexOf(f))} onPatch={(p) => {
              const { hand: h, ...rest } = p
              if (h) setHand(h)
              if (Object.keys(rest).length) set((prev) => ({ opts: { ...prev.opts, ...rest } }))
            }} />
            {cur && (
              <div className={s.cols}>
                <Detail f={cur} chord={chord} />
                <Alternatives result={result} cur={cur} onPick={(i) => setPick(i)} list={list} />
              </div>
            )}
          </section>
        )}
      </main>
    </Notebook>
  )
}

function Opt({ label, hint, children }: { label: string; hint: string; children: React.ReactNode }) {
  return (
    <div className={s.opt}>
      <span className={s.optLabel}>{label}</span>
      <div className={s.optCtl}>
        {children}
        <span className={s.optHint}>{hint}</span>
      </div>
    </div>
  )
}

/** How the symbol was read: its name, its notes and their degrees. */
function Reading({ c }: { c: ParsedChord }) {
  const nonChordBass = c.bass?.role === 'bass' ? c.bass : null
  return (
    <div className={s.reading}>
      <div className={s.readHead}>
        <span className={s.symbol}>{c.symbol}</span>
        <span className={s.qname}>{c.name}</span>
      </div>
      <div className={s.tones}>
        {nonChordBass && (
          <span className={`${s.tone} ${s.toneBass}`} title="the bass note of the slash: not a chord tone">
            <b>{nm(nonChordBass.note)}</b>
            <i>bass</i>
          </span>
        )}
        {c.tones.map((t) => (
          <span
            key={t.label}
            className={`${s.tone} ${t.role === 'root' ? s.toneRoot : penOf(t.label) === 'pen-green' ? s.toneGuide : penOf(t.label) === 'pen-blue' ? s.toneColour : ''} ${c.bass && c.bass.pc === t.pc ? s.toneLow : ''} ${t.weight <= 4 ? s.toneSoft : ''}`}
            title={`${t.label}: ${t.weight >= 9 ? 'the chord needs it' : t.weight >= 6 ? 'named in the symbol' : 'implied: left out first'}`}
          >
            <b>{nm(t.note)}</b>
            <i>{t.label}</i>
          </span>
        ))}
      </div>
      {c.notes.length > 0 && <p className={s.readNote}>{c.notes.join(' · ')}</p>}
    </div>
  )
}

/** "the 3rd in the bass, the root on top, without the 5th": what is weak about a voicing, in words. */
function poorWords(f: Fit): string {
  const low = f.notes[0].tone
  const top = f.notes[f.notes.length - 1].tone
  const parts = [bottomName(f), top.role === 'root' ? 'the root on top' : top.role === 'fifth' ? 'the 5th on top' : `${top.label} on top`]
  if (f.left.length) parts.push(`without ${f.left.map((t) => t.label).join(', ')}`)
  if (f.mud > 0) parts.push(low.role === 'root' ? 'close and low, so muddy' : 'muddy down low')
  return `${f.kind}, ${parts.join(', ')}`
}

function Status({ result, cur, chord, onMove, onShow, onPatch }: { result: ReturnType<typeof fitChord>; cur: Fit | null; chord: ParsedChord; onMove: (f: Fit) => void; onShow: (f: Fit) => void; onPatch: (p: Partial<FitOpts>) => void }) {
  if (result.status === 'impossible')
    return (
      <div className={`${s.status} ${s.statusNo}`} role="status">
        <span className={s.statusMark}>✗</span>
        <div>
          <b>Not possible: {chord.symbol} cannot be played this way.</b>
          <p>{result.why}</p>
          {result.tips.length > 0 ? (
            <div className={s.tips}>
              <span>It works with:</span>
              {result.tips.map((t) => (
                <Button key={t.label} size="sm" onClick={() => onPatch(t.patch)}>
                  {t.label}
                </Button>
              ))}
            </div>
          ) : (
            <p>No single change of the settings makes it playable on this bass.</p>
          )}
        </div>
      </div>
    )
  const f = cur ?? result.best!
  const left = f.left
  if (f.outside === 0)
    return (
      <div className={`${s.status} ${s.statusYes}`} role="status">
        <span className={s.statusMark}>✓</span>
        <div>
          <b>
            {chord.symbol} fits under your hand, at {posName(f.lo, f.hi)}.
          </b>
          {left.length > 0 && <p>Left out: {left.map((t) => t.label).join(', ')}{f.left.some((t) => t.weight >= 6) ? (result.fuller ? ' — the window has no room for them.' : ' — no shape with them fits these settings anywhere on the neck.') : '.'}</p>}
          {result.fuller && f === result.best && (
            <p className={s.fuller}>
              With {result.fuller.left.length < f.left.length ? 'more of its notes' : 'its colours'} ({result.fuller.notes.map((n) => n.tone.label).join(' ')}) it sits at {posName(result.fuller.lo, result.fuller.hi)}.{' '}
              <Button size="sm" variant="pencil" onClick={() => onMove(result.fuller!)}>
                Move the hand there
              </Button>
            </p>
          )}
        </div>
      </div>
    )
  const n = Math.abs(f.shift)
  const poor = result.poorInside
  const where = `${n} fret${n > 1 ? 's' : ''} ${f.shift > 0 ? 'higher' : 'lower'}, at ${posName(f.lo, f.hi)}`
  return (
    <div className={`${s.status} ${s.statusNear}`} role="status">
      <span className={s.statusMark}>→</span>
      <div>
        <b>{poor && f === result.best ? `It sounds better ${where}.` : `Not inside the window. The nearest is ${where}.`}</b>
        {poor && f === result.best && (
          <p>
            Inside the window it only fits as {poorWords(poor)} — playable, but it does not say the chord as well. The window is a wish, not a cage.
          </p>
        )}
        {f.left.length > 0 && <p>Left out: {f.left.map((t) => t.label).join(', ')}.</p>}
        <p className={s.tips}>
          <Button size="sm" variant="ink" onClick={() => onMove(f)}>
            Move the hand there
          </Button>
          {poor && f === result.best && (
            <Button size="sm" variant="pencil" onClick={() => onShow(poor)}>
              Show the one in the window
            </Button>
          )}
        </p>
      </div>
    </div>
  )
}

/** The shape string by string, high to low as on the neck, with its fingering and what to listen for. */
function Detail({ f, chord }: { f: Fit; chord: ParsedChord }) {
  const rows = [...f.notes].reverse()
  const words = fingeringWords(
    f.notes.map((n) => ({ str: n.str, fret: n.fret })),
    f.fingering,
    INST.names,
  )
  const mud: string[] = []
  for (let k = 1; k < f.notes.length; k++) {
    const a = f.notes[k - 1]
    const b = f.notes[k]
    const iv = b.midi - a.midi
    if (iv >= 12 || (k === 1 && a.tone.role === 'root' && iv >= 8)) continue
    if (LIMITS[iv] != null && a.midi < LIMITS[iv]) mud.push(`${a.tone.label}–${b.tone.label} (a ${IV_NAME[iv]} from ${pitchName(a.midi)})`)
  }
  const span = f.notes[f.notes.length - 1].midi - f.notes[0].midi
  return (
    <div className={s.detail}>
      <div className={s.detailHead}>
        <span className={s.detailSym}>{chord.symbol}</span>
        <span className={s.tag}>{f.kind}</span>
        <span className={s.tag}>{bottomName(f)}</span>
        <span className={s.tag}>{posName(f.lo, f.hi)}</span>
        {f.fingering.stretch > 0.93 && <span className={`${s.tag} ${s.tagWarn}`}>stretch</span>}
      </div>
      <table className={s.table}>
        <thead>
          <tr>
            <th>string</th>
            <th>fret</th>
            <th>note</th>
            <th>degree</th>
            <th>finger</th>
          </tr>
        </thead>
        <tbody>
          {INST.open
            .map((_, str) => INST.open.length - 1 - str)
            .map((str) => {
              const n = rows.find((r) => r.str === str)
              const i = f.notes.findIndex((x) => x.str === str)
              return (
                <tr key={str} className={n ? '' : s.muted}>
                  <td className={s.strName}>{INST.names[str]}</td>
                  <td>{n ? (n.fret === 0 ? 'open' : n.fret) : '×'}</td>
                  <td>{n ? `${nm(n.tone.note)}${Math.floor(n.midi / 12) - 1}` : ''}</td>
                  <td>{n && <span className={`${s.deg} ${n.tone.role === 'root' ? s.degRoot : penOf(n.tone.label) === 'pen-green' ? s.degGuide : penOf(n.tone.label) === 'pen-blue' ? s.degColour : n.tone.role === 'bass' ? s.degBass : ''}`}>{n.tone.label}</span>}</td>
                  <td>{n ? f.fingering.fingers[i] || (n.fret === 0 ? '–' : '') : ''}</td>
                </tr>
              )
            })}
        </tbody>
      </table>
      <p className={s.words}>
        <b>Fingers:</b> {words || 'open strings only'}
      </p>
      <p className={s.words}>
        <b>Sound:</b> {pitchName(f.notes[0].midi)} to {pitchName(f.notes[f.notes.length - 1].midi)}, {span >= 12 ? `${Math.floor(span / 12)} octave${span >= 24 ? 's' : ''}${span % 12 ? ` and a ${IV_NAME[span % 12]}` : ''}` : `a ${IV_NAME[span] ?? 'unison'}`} wide.
        {mud.length > 0 ? ` Low and close: ${mud.join(', ')} — below its clear floor, it can sound muddy.` : ' Every pair of neighbours is clear at this height.'}
      </p>
    </div>
  )
}

function Alternatives({ result, cur, list, onPick }: { result: ReturnType<typeof fitChord>; cur: Fit; list: Fit[]; onPick: (i: number) => void }) {
  const card = (f: Fit) => {
    const i = list.indexOf(f)
    return (
      <button key={f.shape} type="button" className={`${s.alt} ${f === cur ? s.altOn : ''}`} onClick={() => onPick(i)} aria-pressed={f === cur}>
        <ShapeRef shape={f.shape} />
        <span className={s.altDegs}>{f.notes.map((n) => n.tone.label).join(' ')}</span>
        <span className={s.altMeta}>
          {f.kind} · {f.outside ? `${f.shift > 0 ? '↑' : '↓'} ${Math.abs(f.shift)} fret${Math.abs(f.shift) > 1 ? 's' : ''}` : posName(f.lo, f.hi)}
        </span>
      </button>
    )
  }
  return (
    <div className={s.alts}>
      {result.inside.length > 0 && (
        <>
          <h3 className={s.altTitle}>In the window · {result.inside.length}</h3>
          <div className={s.altList}>{result.inside.map(card)}</div>
        </>
      )}
      {result.near.length > 0 && (
        <>
          <h3 className={s.altTitle}>Nearby, outside it</h3>
          <div className={s.altList}>{result.near.slice(0, result.inside.length ? 6 : 10).map(card)}</div>
        </>
      )}
    </div>
  )
}
