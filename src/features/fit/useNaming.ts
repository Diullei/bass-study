import { useEffect, useMemo, useState } from 'react'
import { useHandSize, useShowFingers } from '../../state/prefs'
import { nameChord, type ChordName } from '../../theory/chordName'
import { fingerings } from '../../theory/fingering'
import { INST } from '../../theory/instrument'
import { nm } from '../../theory/notes'
import { penOf } from '../chords/render'
import { useClip } from '../chords/sound'
import { pitchName } from '../chords/voicing'
import type { NeckDot } from './HandNeck'
import { readPlaced, writePlaced, type PlacedNote } from './NameMode'

/** What each placed note is in one reading of the chord, lowest note first: its name and its degree. */
export function noteTones(notes: PlacedNote[], n: ChordName) {
  return notes
    .map((x, k) => ({ k, x }))
    .sort((a, b) => a.x.midi - b.x.midi)
    .map(({ k, x }) => {
      const t = n.chord.tones.find((tt) => tt.pc === x.midi % 12) ?? (n.chord.bass?.pc === x.midi % 12 ? n.chord.bass : null)
      return { k, midi: x.midi, note: t ? nm(t.note) : pitchName(x.midi).replace(/-?\d+$/, ''), degree: n.degrees[k] }
    })
}

/**
 * Naming the notes put on the neck: the one logic of the Chord Fitter's "Name the notes" mode and of the floating
 * "Name a chord" widget. The caller keeps the notes (as a shape, "x-8-x-9-9": the page in its address, the widget in
 * this browser); this turns them into the notes, the ranked names, the dots of the neck and the sound.
 */
export function useNaming(shape: string, setShape: (shape: string) => void, labels: 'deg' | 'note') {
  const [hand] = useHandSize()
  const [showFingers] = useShowFingers()
  const clip = useClip<null>()
  const placed = useMemo(() => readPlaced(shape), [shape])
  const notes: PlacedNote[] = useMemo(() => placed.flatMap((f, str) => (f == null ? [] : [{ str, fret: f, midi: INST.open[str] + f }])), [placed])
  const names = useMemo(() => nameChord(notes.map((n) => n.midi), 8), [notes])
  // the reading shown first is the likeliest; new notes start over
  const [pick, setPick] = useState(0)
  useEffect(() => setPick(0), [names])
  const reading: ChordName | null = names[pick] ?? null
  const fingering = useMemo(() => (notes.length ? (fingerings(notes.map((n) => ({ str: n.str, fret: n.fret })), hand)[0] ?? null) : null), [notes, hand])

  /** A click on a fret: put the string's note there, move it, or (the same fret again) take it off. */
  const place = (str: number, fret: number) => {
    const next = [...placed]
    next[str] = next[str] === fret ? null : fret
    setShape(writePlaced(next))
  }
  const clear = () => setShape('')
  const dots: NeckDot[] = notes.map((n, i) => {
    const d = reading?.degrees[i]
    const t = reading ? (reading.chord.tones.find((x) => x.pc === n.midi % 12) ?? (reading.chord.bass?.pc === n.midi % 12 ? reading.chord.bass : null)) : null
    return {
      str: n.str,
      fret: n.fret,
      label: d && labels === 'deg' ? d : t ? nm(t.note) : pitchName(n.midi).replace(/-?\d+$/, ''),
      pen: d ? penOf(d) : undefined,
      root: d === 'R',
      finger: showFingers && fingering ? fingering.fingers[i] || undefined : undefined,
      title: `${INST.names[n.str]} string, ${n.fret ? `fret ${n.fret}` : 'open'}: ${pitchName(n.midi)}${d ? ` (${d})` : ''}`,
    }
  })
  /** Strum (all together) or roll (one after the other, low to high). */
  const play = (roll: boolean) => {
    const ms = [...notes].sort((a, b) => a.midi - b.midi).map((n) => n.midi)
    if (!ms.length) return
    clip.once([{ notes: ms.map((m, i) => ({ t: roll ? i * 0.3 : 0, midi: m, dur: roll ? 3.6 - i * 0.3 : 3.6, vel: 0.8 })), cues: [], beats: 4 }], 90)
  }
  return { notes, names, pick, setPick, reading, fingering, place, clear, dots, play }
}
