/** localStorage helpers that never throw (private mode, blocked storage …). */

export function load<T>(key: string, fallback: T): T {
  try {
    const v = JSON.parse(localStorage.getItem(key) || 'null')
    return v == null ? fallback : (v as T)
  } catch {
    return fallback
  }
}

export function store(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    /* storage unavailable: progress lives for this session only */
  }
}

/** Keys kept compatible with the original single-file app. */
export const KEYS = {
  settings: 'bm2.settings',
  progress: 'bm2.progress',
  current: 'bm2.current',
  metroCompact: 'bm2.metroCompact',
  metroPos: 'bm2.metroPos',
  /** Idea Builder: sound options, and the last idea's URL query. */
  ideasPlay: 'bs.ideas.play',
  ideasLast: 'bs.ideas.last',
  /** Pentatonics class: per-lesson progress, and the last lesson opened. */
  pentProgress: 'bs.pent.progress',
  pentCurrent: 'bs.pent.current',
  /** Jazz harmony course: per-lesson progress, and the last lesson opened. */
  harmonyProgress: 'bs.harmony.progress',
  harmonyCurrent: 'bs.harmony.current',
  /** Chord method: per-chapter progress, the last chapter opened, the left-handed view. */
  chordsProgress: 'bs.chords.progress',
  chordsCurrent: 'bs.chords.current',
  /** Chord method: the keys already played for each chapter's practice progressions. */
  chordsPractice: 'bs.chords.practice',
  /** Chord exercise book: per-exercise progress (keys played, done), and the last exercise opened. */
  bookProgress: 'bs.chordbook.progress',
  bookCurrent: 'bs.chordbook.current',
  /** Progression studies: the keys played per study, and the last study opened. */
  studies: 'bs.studies',
  studiesCurrent: 'bs.studies.current',
  /** Widgets: whether the metronome is open and on which tab; the interval ruler's state and place. */
  metroOpen: 'bm2.metroOpen',
  metroTab: 'bm2.metroTab',
  intervals: 'bs.intervals',
  intervalsPos: 'bs.intervals.pos',
  /** The "Name a chord" widget: open, collapsed, the notes on its neck and how the dots are labelled; and where it was left. */
  namer: 'bs.namer',
  namerPos: 'bs.namer.pos',
  /** The left-handed view of every neck, for the whole notebook. */
  lefty: 'bs.lefty',
  /** The lowest string on top of every neck (as the player looks down at the bass), instead of the highest (as in tab). */
  lowTop: 'bs.lowTop',
  /** Fingering on chord diagrams: shown or not, and the hand size the fingering engine assumes. */
  fingers: 'bs.fingers',
  hand: 'bs.hand',
  /** The bass: type (4, 5 with low B, 5 with high C, 6 strings) and how each string is tuned. */
  instrument: 'bs.instrument',
  /** How a chord shape is written inside text: 'a' five cells (default), 'b' one line, 'c' a tiny neck and the frets. */
  shapeStyle: 'bs.shapeStyle',
  /** Chord fitter: the chord typed, the hand window, the voicing settings. */
  fit: 'bs.fit',
  /** Composer: the piece being written, and how the arranger voices it. */
  compose: 'bs.compose',
  composeOpts: 'bs.compose.opts',
  /** Composer: every piece saved in this browser, and which one is open. */
  composeLib: 'bs.compose.lib',
  /** Backing track for practice: band feel and whether the written line is played. */
  backing: 'bs.backing',
} as const
