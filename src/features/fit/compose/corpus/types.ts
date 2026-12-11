/**
 * The corpus of the harmonic analysis: short progressions with the analysis a teacher would write, to check
 * `harmony.ts` against (npm run check:analysis). Chord progressions only: no melodies, no lyrics.
 */
export interface Case {
  /** Unique, kebab-case. */
  id: string
  /** What it is, for a person: "ii–V–I in major", "Rhythm changes, bars 1–4". */
  name: string
  /** The one idea it tests: "secondary dominant", "modal interchange", "line cliché" … */
  concept: string
  /** The key signature, one of: C G D A E B F# F Bb Eb Ab Db Gb Am Em Bm F#m C#m Dm Gm Cm Fm Bbm Ebm. */
  key: string
  /** The chord symbols in order, written as the composer reads them: Dm7 G7 Cmaj7 F#m7b5 Bb7#11 C/G Cdim7 C+ Csus4 … */
  chords: string[]
  /** Where each chord starts, in quarter notes from the start (4/4). Left out: one chord a bar (0, 4, 8 …). */
  beats?: number[]
  /**
   * The numeral of each chord, in this notation (null = not checked):
   *   degree in upper case always, then the chord's own quality as in its symbol: Imaj7 IIm7 V7 VIm7 IIm7♭5 ♭VImaj7 Im6
   *   accidentals ♭ ♯ before the degree: ♭II ♭III ♯IV ♭VI ♭VII
   *   V7/x     a dominant resolving down a fifth to x, x = the target's degree, plus m when it is minor: V7/IIm V7/IV V7/VIm
   *   subV7/x  a dominant resolving down a half step: subV7 (to the tonic) subV7/IIm subV7/IV
   *   II…/x    the related ii of a secondary dominant, or a back-cycled ii: IIm7/IIm IIm7♭5/V
   *   ♯I°7 ♭III°7 VII°7   passing and leading-tone diminished chords
   * An expected numeral may list several accepted readings separated by " | " ("IVmaj7 | ♭VImaj7"): it passes when the
   * tool's value equals any of them. Diminished: dim7 = °7 and dim = ° when compared (Idim7 = I°7).
   * A slash chord numeral the notation cannot express: null.
   * No key prefix ("C: ") and no modal-interchange mark here: those are in `keys` and `borrowed`.
   */
  romans?: (string | null)[]
  /** The key each chord is heard in: "C major", "A minor" (flats and sharps as ♭ ♯: "B♭ major", "F♯ minor"). null = not checked.
   * Several accepted readings separated by " | " ("B♭ major | G minor"): passes when the tool's value equals any of them. */
  keys?: (string | null)[]
  /**
   * The marks expected, each "kind:first-last" with chord indexes from 0:
   *   resolve:1-2  dominant resolving down a fifth      sub:1-2     tritone substitute resolving down a half step
   *   iiV:0-1      a ii and its V                       iiSub:0-1   a ii and the tritone substitute of its V
   *   backdoor:1-2 ♭VII7 → I                            deceptive:1-2  V7 going up a step
   *   dim:1-2      passing diminished                   plagal:1-2  IVm → I
   *   cycle:0-4    chain of falling fifths (4 chords or more)
   *   pedal:0-3    chords over one bass note            cliche:0-3  line cliché
   *   thirds:0-4   key centres a third apart
   * In `noMarks` a bare kind ("resolve", "cycle") means no mark of that kind anywhere in the case; "kind:a-b" means that one.
   * Only the marks listed are checked to be there; `noMarks` lists marks that must NOT be there.
   */
  marks?: string[]
  noMarks?: string[]
  /** The indexes of the chords that are modal interchange (borrowed). Checked exactly when given. */
  borrowed?: number[]
  /** Indexes that may or may not be reported as borrowed: left out of the `borrowed` comparison. */
  borrowedMaybe?: number[]
  /** Where the analysis comes from: a URL, or a book with its chapter. */
  source: string
  /** The reason, in a sentence or two, as a teacher would say it. */
  note?: string
  /** True when the tool is not expected to get this yet (a concept it has no rule for): reported apart, does not fail the check. */
  future?: boolean
}
