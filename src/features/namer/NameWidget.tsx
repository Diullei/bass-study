import { Fragment, useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { Link } from 'react-router'
import { useHandSize, useInstrument, useLefty, useLowTop } from '../../state/prefs'
import { KEYS, load, store } from '../../state/storage'
import { INST } from '../../theory/instrument'
import { Button, cx, Segmented, useFloating } from '../../ui'
import { pitchName } from '../chords/voicing'
import { penOf } from '../chords/render'
import { NECK_FRETS } from '../fit/fit'
import { HandNeck } from '../fit/HandNeck'
import { DEFAULT_FIT, FIT_PATH, toQuery } from '../fit/state'
import { noteTones, useNaming } from '../fit/useNaming'
import s from './NameWidget.module.css'

interface Saved {
  open: boolean
  /** Only the title bar and the answer's name are shown. */
  collapsed: boolean
  /** The notes on the neck, as a shape ("x-8-x-9-9"). Its own, apart from the Chord Fitter page's. */
  shape: string
  labels: 'deg' | 'note'
}

const CHIPS = 5
const degClass = (d: string) => (d === 'R' ? s.degRoot : penOf(d) === 'pen-green' ? s.degGuide : penOf(d) === 'pen-blue' ? s.degColour : '')

/** A line of the answer that is not a name yet: what to do next. */
function IdleNote({ mark, children }: { mark: string; children: ReactNode }) {
  return (
    <p className={s.idle}>
      <span className={s.mark} aria-hidden>
        {mark}
      </span>
      {children}
    </p>
  )
}
const WIN = { from: 1, to: 4 }
const none = () => {}

/**
 * "Name a chord", one click away on every page, like the interval ruler: a sticky note in the corner tools that opens
 * a card with a neck. Put notes on it and read what chord they make. The notes, whether it is open or collapsed and
 * where it was left are remembered in this browser; Esc closes it; double-click the title bar to send it back.
 */
export function NameWidget() {
  const [st, setSt] = useState<Saved>(() => ({ open: false, collapsed: false, shape: '', labels: 'deg', ...load<Partial<Saved>>(KEYS.namer, {}) }))
  const F = useFloating<HTMLElement>(KEYS.namerPos, st.open)
  const set = (p: Partial<Saved>) =>
    setSt((cur) => {
      const next = { ...cur, ...p }
      store(KEYS.namer, next)
      return next
    })
  useEffect(() => {
    if (!st.open) return
    const on = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') set({ open: false })
    }
    window.addEventListener('keydown', on)
    return () => window.removeEventListener('keydown', on)
  }, [st.open])
  // the widget lives outside the pages' InstrumentGate: when the bass changes it draws its neck again from nothing too
  useInstrument()
  // keys typed here are not for the page behind (the composer's Space, N, arrows…); Esc still closes
  const onKeyDown = (e: KeyboardEvent) => {
    e.stopPropagation()
    if (e.key === 'Escape') set({ open: false })
  }
  return (
    <>
      <button type="button" className={s.fab} onClick={() => set({ open: !st.open })} title="Name a chord: put notes on the neck, read their names" data-hint="notes on the neck, named" aria-expanded={st.open}>
        <span aria-hidden>♪</span>
        <span>Name a chord</span>
      </button>
      {st.open && (
        <aside ref={F.ref} className={cx(s.panel, st.collapsed && s.collapsed)} style={F.style} aria-label="Name a chord" tabIndex={-1} onKeyDown={onKeyDown}>
          <Fragment key={INST.key}>
            <Body st={st} set={set} F={F} />
          </Fragment>
        </aside>
      )}
    </>
  )
}

function Body({ st, set, F }: { st: Saved; set: (p: Partial<Saved>) => void; F: ReturnType<typeof useFloating<HTMLElement>> }) {
  const [lefty] = useLefty()
  const [lowTop] = useLowTop()
  const [hand] = useHandSize()
  const N = useNaming(st.shape, (shape) => set({ shape }), st.labels)
  const { notes, names, reading } = N
  const sorted = [...notes].sort((a, b) => a.midi - b.midi)
  const pcs = new Set(notes.map((n) => n.midi % 12))
  const fitQuery = toQuery({ ...DEFAULT_FIT, mode: 'name', placed: st.shape }).toString()
  const tones = reading ? noteTones(notes, reading) : []
  // the neck scrolls sideways: a note kept from last time, up high, must not wait out of sight
  const wrap = useRef<HTMLDivElement>(null)
  const top = Math.max(0, ...notes.map((n) => n.fret))
  useEffect(() => {
    const w = wrap.current
    if (!w || !top) return
    // about where that fret lies along the drawing (the frets get closer going up, so this errs a little far)
    const at = Math.min(1, (top + 1.5) / NECK_FRETS) * w.scrollWidth
    if (at > w.scrollLeft + w.clientWidth - 24) w.scrollLeft = at - w.clientWidth + 24
  }, [top])

  return (
    <>
      <div className={s.head} {...F.handle} onDoubleClick={F.reset} title="Drag to move · double-click to put it back">
        <span className={s.title}>
          <span className={s.grip} aria-hidden>
            ⠿
          </span>{' '}
          ♪ Name a chord
          {st.collapsed && reading && <b className={s.headName}>{reading.symbol}</b>}
        </span>
        <span className={s.headBtns}>
          <button type="button" className={s.hbtn} onClick={() => set({ collapsed: !st.collapsed })} aria-expanded={!st.collapsed} title={st.collapsed ? 'Open the neck' : 'Fold it to the title bar'} aria-label={st.collapsed ? 'Expand' : 'Collapse'}>
            {st.collapsed ? '▢' : '–'}
          </button>
          <button type="button" className={s.hbtn} onClick={() => set({ open: false })} aria-label="Close" title="Close (Esc)">
            ×
          </button>
        </span>
      </div>
      {!st.collapsed && (
        <>
          <div ref={wrap} className={s.neckWrap}>
            <HandNeck win={WIN} onWin={none} dots={N.dots} ghosts={[]} lefty={lefty} lowTop={lowTop} off={[]} onToggleString={none} place={N.place} hand={hand} />
          </div>
          <div className={s.bar}>
            <span className={s.placed}>
              {sorted.length ? (
                sorted.map((n) => (
                  <span key={n.str} className={s.pn} title={`${INST.names[n.str]} string, ${n.fret || 'open'}`}>
                    {pitchName(n.midi)}
                  </span>
                ))
              ) : (
                <span className={s.empty}>click the neck: one note per string</span>
              )}
            </span>
            <Button size="sm" variant="ink" onClick={() => N.play(false)} disabled={!notes.length} title="Play the notes together">
              ▶ Strum
            </Button>
            <Button size="sm" onClick={() => N.play(true)} disabled={!notes.length} title="Play the notes one after the other, low to high">
              ♪ Arpeggio
            </Button>
            <Button size="sm" variant="pencil" onClick={N.clear} disabled={!notes.length}>
              Clear
            </Button>
          </div>
          <div className={s.answer} role="status">
            {!notes.length ? (
              <IdleNote mark="?">Put notes on the neck, on any string. Left of the nut is the open string. Slide the neck sideways for the high frets.</IdleNote>
            ) : pcs.size < 2 ? (
              <IdleNote mark="♪">
                {pitchName(sorted[0].midi)}: one note is not a chord yet. Add a note on another string.
              </IdleNote>
            ) : !reading ? (
              <IdleNote mark="✗">No chord name fits {sorted.map((n) => pitchName(n.midi)).join(' ')}.</IdleNote>
            ) : (
              <>
                <div className={s.big}>
                  <span className={s.sym}>{reading.symbol}</span>
                  <span className={s.qual}>
                    {reading.chord.name}
                    <i>{reading.tags.join(' · ')}</i>
                  </span>
                </div>
                <div className={s.tones}>
                  {tones.map((x) => (
                    <span key={x.k} className={s.tone} title={pitchName(x.midi)}>
                      <i>{x.note}</i>
                      <b className={cx(s.deg, degClass(x.degree))}>{x.degree}</b>
                    </span>
                  ))}
                </div>
                {names.length > 1 && (
                  <div className={s.chips} role="group" aria-label="Other names">
                    {names.slice(0, CHIPS).map((n, i) => (
                      <button
                        key={n.symbol}
                        type="button"
                        className={cx(s.chip, i === N.pick && s.chipOn)}
                        aria-pressed={i === N.pick}
                        onClick={() => N.setPick(i)}
                        title={`${n.chord.name}: ${noteTones(notes, n).map((x) => `${x.note} (${x.degree})`).join(' ')}`}
                      >
                        {n.symbol}
                      </button>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
          <div className={s.foot}>
            <Segmented label="Dots show" value={st.labels} options={[{ value: 'deg', label: 'Degrees' }, { value: 'note', label: 'Notes' }]} onChange={(v) => set({ labels: v })} />
            <span className={s.links}>
              {reading && (
                <Link to={`${FIT_PATH}?c=${encodeURIComponent(reading.typed)}`} title={`Find the best way to play ${reading.symbol} under the hand`}>
                  fit {reading.symbol} to the hand →
                </Link>
              )}
              <Link to={`${FIT_PATH}?${fitQuery}`} title="The same notes, in the Chord Fitter">
                open in the Chord Fitter →
              </Link>
            </span>
          </div>
        </>
      )}
    </>
  )
}
