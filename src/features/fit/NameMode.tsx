import { Button } from '../../ui'
import type { ChordName } from '../../theory/chordName'
import type { Fingering } from '../../theory/fingering'
import { fingeringWords } from '../../theory/fingering'
import { INST } from '../../theory/instrument'
import { nm } from '../../theory/notes'
import { penOf } from '../chords/render'
import { IV_NAME, pitchName } from '../chords/voicing'
import s from './Fit.module.css'

export interface PlacedNote {
  str: number
  fret: number
  midi: number
}

/** "x-8-x-9-9" → a fret or null per string of the current bass. */
export function readPlaced(shape: string): (number | null)[] {
  const t = shape ? shape.split('-') : []
  return INST.open.map((_, i) => {
    const v = t[i]
    if (v == null || v === 'x' || v === '') return null
    const f = Number(v)
    return Number.isInteger(f) && f >= 0 && f <= 24 ? f : null
  })
}

export const writePlaced = (p: (number | null)[]) => p.map((f) => (f == null ? 'x' : String(f))).join('-')

const degClass = (d: string) => (d === 'R' ? s.degRoot : penOf(d) === 'pen-green' ? s.degGuide : penOf(d) === 'pen-blue' ? s.degColour : '')

/** The names of the notes on the neck, likeliest first, each with what every note does in it. */
export function NameAnswer({ notes, names, pick, onPick, onFit, fingering }: { notes: PlacedNote[]; names: ChordName[]; pick: number; onPick: (i: number) => void; onFit: (n: ChordName) => void; fingering: Fingering | null }) {
  if (!notes.length)
    return (
      <div className={`${s.status} ${s.statusIdle}`} role="status">
        <span className={s.statusMark}>?</span>
        <div>
          <b>Put notes on the neck.</b>
          <p>Click a fret on any string, or left of the nut for the open string. One note per string: a click on another fret moves it, a click on the note takes it off.</p>
        </div>
      </div>
    )
  const sorted = [...notes].sort((a, b) => a.midi - b.midi)
  const pcs = new Set(notes.map((n) => n.midi % 12))
  const hold = fingering ? `Fingers: ${fingeringWords(notes.map((n) => ({ str: n.str, fret: n.fret })), fingering, INST.names)}.` : notes.some((n) => n.fret > 0) ? 'Four fingers cannot hold these notes together.' : ''
  if (pcs.size < 2) {
    const iv = sorted.length > 1 ? sorted[sorted.length - 1].midi - sorted[0].midi : 0
    return (
      <div className={`${s.status} ${s.statusIdle}`} role="status">
        <span className={s.statusMark}>♪</span>
        <div>
          <b>{sorted.length > 1 ? `${pitchName(sorted[0].midi)} in ${iv / 12 > 1 ? `${iv / 12} octaves` : 'octaves'}` : pitchName(sorted[0].midi)}: one note is not a chord yet.</b>
          <p>Add a second note, on another string.</p>
        </div>
      </div>
    )
  }
  if (!names.length)
    return (
      <div className={`${s.status} ${s.statusNo}`} role="status">
        <span className={s.statusMark}>✗</span>
        <div>
          <b>No chord name fits these notes.</b>
          <p>
            {sorted.map((n) => pitchName(n.midi)).join(' ')}
            {sorted.length === 2 ? ` — a ${IV_NAME[(sorted[1].midi - sorted[0].midi) % 12] ?? 'unison'} apart.` : '.'} {hold}
          </p>
        </div>
      </div>
    )
  const cur = names[pick] ?? names[0]
  return (
    <>
      <div className={`${s.status} ${s.statusYes}`} role="status">
        <span className={s.statusMark}>✓</span>
        <div>
          <b>
            {cur.symbol} <span className={s.statusSub}>— {cur.chord.name}</span>
          </b>
          <p>
            {cur.tags.join(' · ')}. {hold}
          </p>
          <p className={s.tips}>
            <Button size="sm" variant="ink" onClick={() => onFit(cur)}>
              Fit {cur.symbol} to the hand →
            </Button>
          </p>
        </div>
      </div>
      <div className={s.nameList}>
        {names.map((n, i) => (
          <button key={n.symbol} type="button" className={`${s.nameCard} ${i === pick ? s.nameCardOn : ''}`} onClick={() => onPick(i)} aria-pressed={i === pick}>
            <span className={s.nameRank}>{i === 0 ? 'likeliest' : i < 3 ? 'also' : 'possible'}</span>
            <span className={s.nameSym}>{n.symbol}</span>
            <span className={s.nameQ}>{n.chord.name}</span>
            <span className={s.nameDegs}>
              {sorted.map((x) => {
                const k = notes.indexOf(x)
                const d = n.degrees[k]
                const t = n.chord.tones.find((tt) => tt.pc === x.midi % 12) ?? (n.chord.bass?.pc === x.midi % 12 ? n.chord.bass : null)
                return (
                  <span key={k} className={s.nameDeg} title={pitchName(x.midi)}>
                    <i>{t ? nm(t.note) : pitchName(x.midi).replace(/-?\d+$/, '')}</i>
                    <b className={`${s.deg} ${degClass(d)}`}>{d}</b>
                  </span>
                )
              })}
            </span>
            <span className={s.nameTags}>{n.tags.join(' · ')}</span>
          </button>
        ))}
      </div>
    </>
  )
}
