import { INST, REF } from '../../theory/instrument'
import { PencilNote } from '../../ui'
import { CText } from './CText'

/**
 * On a bass other than B E A D G: says once, at the top of the page, how the method's shapes are shown on it,
 * and where the rule of five half steps per string (Law 1) does not hold.
 */
export function TuningNote() {
  if (INST.reference) return null
  const broken = INST.open
    .map((o, i) => (i > 0 && o - INST.open[i - 1] !== 5 ? `${INST.names[i - 1]}–${INST.names[i]} ${o - INST.open[i - 1]}` : ''))
    .filter(Boolean)
  const noB = !INST.ids.includes('B')
  const text = [
    `**Your bass: ${INST.names.join(' ')}.** This method is written for ${REF.ids.join(' ')}; every shape, place and fingering on these pages is moved to your strings and keeps the same notes, so the chords sound the same.`,
    noB ? 'A note that needed the low B goes to another string, or an octave up when your lowest string cannot reach it; where the text speaks of the B string, read your lowest string.' : '',
    broken.length
      ? `Law 1 counts five half steps per string; on your tuning these neighbours are not a fourth apart (${broken.join(', ')} half steps), so across them the arithmetic of the text changes and the pictures show where the note really is.`
      : 'Your strings are all a fourth apart, so Law 1 holds as written.',
  ]
    .filter(Boolean)
    .join(' ')
  return (
    <PencilNote>
      <CText text={text} /> <small>(⚙ Settings, bottom right)</small>
    </PencilNote>
  )
}
