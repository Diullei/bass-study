import { Link } from 'react-router'
import { parseChord } from '../../theory/chordParse'
import { FIT_PATH, readFit } from './state'
import s from '../method/MethodSummary.module.css'

/** The line on the contents page: the last chord and where the hand was. */
export function FitSummary() {
  const st = readFit()
  const p = parseChord(st.chord)
  return (
    <div className={s.summary}>
      <span className={s.count}>
        last: {p.ok ? p.chord.symbol : st.chord} at frets {st.win.from}–{st.win.to}
      </span>
      <Link className={s.go} to={FIT_PATH}>
        Open the fitter →
      </Link>
    </div>
  )
}
