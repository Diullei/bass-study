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
   *   a hybrid chord (a triad or seventh over a bass that is not one of its tones: B♭/C, A♭/G, Gmaj7/A, E♭/C, D/C, G/F) is the chord of
   *            its bass, written as the degree of the bass plus the quality it is read as: B♭/C = V9sus4, A♭/G = V7sus♭9,
   *            Gmaj7/A = V13sus4, E♭/C = IIm7 (in B♭), D/C = V13♯11 (when it falls a fifth), G/F = Imaj13♯11 (see HYBRIDS in harmonyModern.ts)
   *   inside a mode (see `modes`) a chord is its plain degree of the mode's tonic: Dm7 G7 in D Dorian = Im7 IV7, Em7 Fmaj7 in E Phrygian = Im7 ♭IImaj7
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
   * Modern marks (group marks; may cover one chord or two):
   *   vamp:0-3     a loop of 1–4 chords played twice or more with no dominant resolving out of it
   *   modal:0-3    a mode (see `modes`); no iiV / resolve / cycle is drawn inside it
   *   parallel:0-3 three or more dominants moving by a constant step that resolves nothing
   *   hybrid:0-0   a triad or seventh over a bass that is not one of its tones (one mark, one chord)
   * In `noMarks` a bare kind ("resolve", "cycle") means no mark of that kind anywhere in the case; "kind:a-b" means that one.
   * Only the marks listed are checked to be there; `noMarks` lists marks that must NOT be there.
   */
  marks?: string[]
  noMarks?: string[]
  /**
   * The mode heard at each chord, "D Dorian", "G Mixolydian", "F Lydian", "E Phrygian", "A Aeolian" (flats as ♭ or b); null = not
   * checked. Several accepted readings separated by " | ". A chord outside a modal passage has none: write "(none)" to check that.
   */
  modes?: (string | null)[]
  /** The indexes of the chords the tool must flag as "no function found" (a "?" in the composer). Checked exactly when given. */
  unsure?: number[]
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
