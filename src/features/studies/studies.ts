/**
 * Progression studies: a short, practical companion to the chord method. One progression and one voicing per study,
 * a diagram for every chord, a play-along, and the twelve keys. Few words: what to do, what to watch, and where the
 * idea is explained (the chapter).
 *
 * The shapes are not stored: the voicing engine works them out for the key, the bass and the hand in Settings.
 */
import type { Layer, Style } from '../chords/finder'
import type { PatternId } from '../chords/patterns'

export interface Study {
  id: string
  title: string
  /** A progression of chords/progressions.ts. */
  prog: string
  layer: Layer
  style?: Style
  /** The fret the hand works around (default 9). */
  around?: number
  pattern?: PatternId
  tempo: number
  /** What to do, in one line. */
  play: string
  /** What to watch while doing it, in one line. */
  watch: string
  /** The chapters that explain it (ids of the chord method). */
  ch: string[]
}

export const STEPS: { title: string; studies: Study[] }[] = [
  {
    title: 'Two notes',
    studies: [
      {
        id: 'two-five-two-notes',
        title: 'II–V–I with two notes',
        prog: 'two-five',
        layer: 'root2',
        style: 'closed',
        pattern: 'split',
        tempo: 70,
        play: 'Root with the thumb on 1 and 3, the other note with a finger on 2 and 4.',
        watch: 'Each chord is the root plus its 7th or its 10th: say which one before you play it.',
        ch: ['root-shells'],
      },
      {
        id: 'blues-pairs',
        title: 'A blues with guide tones',
        prog: 'blues',
        layer: 'pair',
        pattern: 'charleston',
        tempo: 90,
        play: 'Only two notes per chord, high on the neck; the loop plays the roots.',
        watch: 'From one chord to the next each finger moves a half step at most, or stays.',
        ch: ['guide-tone-pairs'],
      },
    ],
  },
  {
    title: 'Three notes: shells',
    studies: [
      {
        id: 'shells-in-the-key',
        title: 'The seven chords of a key',
        prog: 'dia-major-up',
        layer: 'shell',
        style: 'closed',
        pattern: 'block',
        tempo: 66,
        play: 'Up the scale, one chord per bar.',
        watch: 'The kinds come in the same order in every key: maj7, m7, m7, maj7, 7, m7, m7♭5.',
        ch: ['shell-forms'],
      },
      {
        id: 'shells-two-five',
        title: 'II–V–I in shells',
        prog: 'two-five',
        layer: 'shell',
        style: 'closed',
        pattern: 'split',
        tempo: 72,
        play: 'Root, 3rd and 7th, the hand in one place.',
        watch: 'The upper two fingers: at each change one stays, the other falls one fret.',
        ch: ['two-five-one'],
      },
      {
        id: 'shells-turnaround',
        title: 'Turnaround I–VI–II–V',
        prog: 'turnaround',
        layer: 'shell',
        style: 'closed',
        pattern: 'split',
        tempo: 72,
        play: 'Two chords per bar: change on beats 1 and 3.',
        watch: 'Look at the next diagram while you play this one.',
        ch: ['two-five-one'],
      },
      {
        id: 'shells-minor',
        title: 'Minor II–V–I',
        prog: 'minor-two-five',
        layer: 'shell',
        style: 'closed',
        pattern: 'split',
        tempo: 66,
        play: 'The first chord adds its ♭5 when the hand can reach it.',
        watch: 'Follow the ♭5 into the next chord: it moves a half step.',
        ch: ['minor-dim'],
      },
      {
        id: 'shells-blues',
        title: 'A blues in one hand position',
        prog: 'blues',
        layer: 'shell',
        style: 'closed',
        pattern: 'four',
        tempo: 96,
        play: 'Four short chords per bar, the thumb on the root.',
        watch: 'The three chords sit close together: see how little the hand travels.',
        ch: ['b-string', 'two-five-one'],
      },
      {
        id: 'shells-rhythm',
        title: 'Rhythm changes, first four bars',
        prog: 'rhythm-a',
        layer: 'shell',
        style: 'closed',
        pattern: 'charleston',
        tempo: 100,
        play: 'Two chords per bar, Charleston rhythm: a hit on 1 and a short one before 3.',
        watch: 'Bars 2 and 4 are the same II–V: play them the same both times.',
        ch: ['two-five-one', 'comping'],
      },
    ],
  },
  {
    title: 'Colour',
    studies: [
      {
        id: 'grand-two-five',
        title: 'II–V–I with a note on top',
        prog: 'two-five',
        layer: 'grand',
        style: 'closed',
        pattern: 'roll',
        tempo: 64,
        play: 'Roll each chord from the root up and let it ring.',
        watch: 'Sing the top notes: they make a small melody of their own.',
        ch: ['top-note-menu'],
      },
      {
        id: 'rootless-two-five',
        title: 'Rootless II–V–I',
        prog: 'two-five',
        layer: 'rootless',
        pattern: 'split',
        tempo: 72,
        play: 'No root in the hand: the loop plays it. Comp on 2 and 4.',
        watch: 'Name the colour note of each chord (9, 13, 5).',
        ch: ['rootless'],
      },
      {
        id: 'rootless-tritone',
        title: 'The tritone substitute',
        prog: 'subv',
        layer: 'rootless',
        pattern: 'split',
        tempo: 72,
        play: 'Play it, then the plain II–V–I in the same key.',
        watch: 'The middle chord: almost the same shape as the V7, a new root under it.',
        ch: ['dominant-colours'],
      },
      {
        id: 'grid-two-five',
        title: 'Four notes, four strings',
        prog: 'two-five',
        layer: 'grid',
        pattern: 'roll',
        tempo: 60,
        play: '3rd, 7th and two colours on the four upper strings.',
        watch: 'Count the fingers that move at each change: one or two.',
        ch: ['grid'],
      },
      {
        id: 'minor-key-jazz',
        title: 'A minor key, chord by chord',
        prog: 'dia-minor-jazz',
        layer: 'shell',
        style: 'closed',
        pattern: 'block',
        tempo: 64,
        play: 'Up the minor scale, one chord per bar.',
        watch: 'The V is a real dominant and the VII is diminished: both hold the raised 7th of the scale.',
        ch: ['minor-dim'],
      },
    ],
  },
  {
    title: 'Other sounds',
    studies: [
      {
        id: 'fourths-vamp',
        title: 'A modal vamp in fourths',
        prog: 'modal',
        layer: 'quartal',
        style: 'jump',
        pattern: 'charleston',
        tempo: 96,
        play: 'One flat finger, moved up a fret and back.',
        watch: 'The loop holds the root: the same grip sounds like a new chord over each root.',
        ch: ['fourths'],
      },
      {
        id: 'triads-pop',
        title: 'I – V – VI – IV in triads',
        prog: 'triads-pop',
        layer: 'triad',
        style: 'closed',
        pattern: 'broken',
        tempo: 84,
        play: 'One note at a time, low to high, in time.',
        watch: 'The hand stays; the triads turn (inversions) to stay close.',
        ch: ['triads'],
      },
      {
        id: 'line-cliche',
        title: 'One minor chord, one moving line',
        prog: 'line-cliche',
        layer: 'shell',
        pattern: 'roll',
        tempo: 60,
        play: 'Hold the root and the ♭3; let one finger walk down.',
        watch: 'Root, 7, ♭7, 6: a half step at a time.',
        ch: ['inside-a-chord'],
      },
    ],
  },
  {
    title: 'Tunes',
    studies: [
      {
        id: 'jazz-blues',
        title: 'Jazz blues, rootless',
        prog: 'jazz-blues',
        layer: 'rootless',
        pattern: 'charleston',
        tempo: 100,
        play: 'Three choruses without stopping; if you get lost, find bar 1.',
        watch: 'Bar 4 and bars 9–10 are II–Vs you already know; bars 11–12 are the turnaround.',
        ch: ['rootless', 'workbook'],
      },
      {
        id: 'minor-blues',
        title: 'Minor blues in shells',
        prog: 'minor-blues',
        layer: 'shell',
        pattern: 'charleston',
        tempo: 96,
        play: 'Shells all the way, Charleston rhythm.',
        watch: 'Bars 9 and 10: a dominant a half step above the V, then the V.',
        ch: ['minor-dim', 'workbook'],
      },
    ],
  },
]

export const STUDIES: Study[] = STEPS.flatMap((s) => s.studies)
export const studyById = (id: string) => STUDIES.find((s) => s.id === id)
