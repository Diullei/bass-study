import type { Case } from './types'

/**
 * Functional jazz harmony: cadences, secondary dominants, substitutions, borrowing, diminished chords, blues, rhythm
 * changes, common turnarounds and the changes (only the chords) of well-known standards.
 *
 * Conventions of the numerals used here:
 *  - A tonicization inside the home key (no key change heard) is written with "/x": V7/IIm, IIm7/IV, subV7/V.
 *  - A real change of key (the cases with `keys`) is written in the numerals of the LOCAL key: IIm7 V7 Imaj7 in each key.
 *  - In a minor key the dominant on the subtonic is written ♭VII7 (a diatonic chord of natural minor), not V7/♭III.
 *  - A dominant chain (III7 VI7 II7 V7) is V7/VI V7/II V7/V V7: the target of each is the next dominant's degree.
 *  - The ii of a diatonic dominant chain stays its own degree (Em7 in C is IIIm7, not IIm7/…) when it is a diatonic chord.
 */
const W = (p: string) => `https://en.wikipedia.org/wiki/${p}`
const LEVINE = 'Mark Levine, The Jazz Theory Book, '
const BERKLEE = 'Berklee Book of Jazz Harmony (Mulholland & Hojnacki), '
const NETTLES = 'Nettles & Graf, The Chord Scale Theory & Jazz Harmony, '

const mk = (id: string, name: string, concept: string, key: string, chords: string[], source: string, note: string, o: Partial<Case> = {}): Case => ({ id, name, concept, key, chords, source, note, ...o })

export const FUNCTIONAL: Case[] = [
  // ───────────── diatonic functions and cadences ─────────────
  mk('ii-v-i-major-c', 'ii–V–I in C', 'ii–V–I major', 'C', ['Dm7', 'G7', 'Cmaj7'], W('ii–V–I_progression'), 'The basic jazz cadence: subdominant-function ii, dominant V7, tonic I.', {
    romans: ['IIm7', 'V7', 'Imaj7'], marks: ['iiV:0-1', 'resolve:1-2'],
  }),
  mk('ii-v-i-major-bb', 'ii–V–I in B♭', 'ii–V–I major', 'Bb', ['Cm7', 'F7', 'Bbmaj7'], W('ii–V–I_progression'), 'Same cadence in a flat key.', {
    romans: ['IIm7', 'V7', 'Imaj7'], marks: ['iiV:0-1', 'resolve:1-2'],
  }),
  mk('ii-v-i-half-bars-eb', 'ii–V–I, half a bar each, in E♭', 'ii–V–I major', 'Eb', ['Fm7', 'Bb7', 'Ebmaj7'], W('ii–V–I_progression'), 'The ii and the V share one bar; the tonic takes the next.', {
    beats: [0, 2, 4], romans: ['IIm7', 'V7', 'Imaj7'], marks: ['iiV:0-1', 'resolve:1-2'],
  }),
  mk('ii-v-i-extended-g', 'ii–V–I with extensions in G', 'ii–V–I major', 'G', ['Am9', 'D13', 'Gmaj9'], LEVINE + 'chapter on the ii–V–I progression', 'Extensions change the symbol, not the function.', {
    romans: ['IIm9', 'V13', 'Imaj9'], marks: ['iiV:0-1', 'resolve:1-2'],
  }),
  mk('ii-v-i-minor-am', 'ii–V–i in A minor', 'ii–V–i minor', 'Am', ['Bm7b5', 'E7b9', 'Am6'], LEVINE + 'chapter on the ii–V–I progression (minor)', 'The minor cadence: half-diminished ii, altered V7, minor tonic.', {
    romans: ['IIm7♭5', 'V7♭9', 'Im6'], marks: ['iiV:0-1', 'resolve:1-2'],
  }),
  mk('ii-v-i-minor-dm', 'ii–V–i in D minor', 'ii–V–i minor', 'Dm', ['Em7b5', 'A7b9', 'Dm7'], LEVINE + 'chapter on the ii–V–I progression (minor)', 'Minor ii–V–i with a minor seventh tonic.', {
    romans: ['IIm7♭5', 'V7♭9', 'Im7'], marks: ['iiV:0-1', 'resolve:1-2'],
  }),
  mk('ii-v-i-minor-fm', 'ii–V–i in F minor', 'ii–V–i minor', 'Fm', ['Gm7b5', 'C7b9', 'Fm6'], LEVINE + 'chapter on the ii–V–I progression (minor)', 'Minor ii–V–i in a flat minor key.', {
    romans: ['IIm7♭5', 'V7♭9', 'Im6'], marks: ['iiV:0-1', 'resolve:1-2'],
  }),
  mk('i-vi-ii-v-secondary-c', 'I–VI7–ii–V in C', 'turnaround', 'C', ['Cmaj7', 'A7', 'Dm7', 'G7'], W('Turnaround_(music)'), 'The VI7 is the secondary dominant of ii: the classic I–VI7–II–V turnaround.', {
    romans: ['Imaj7', 'V7/IIm', 'IIm7', 'V7'], marks: ['resolve:1-2', 'iiV:2-3'],
  }),
  mk('i-vi-ii-v-diatonic-bb', 'I–vi–ii–V in B♭ (diatonic)', 'turnaround', 'Bb', ['Bbmaj7', 'Gm7', 'Cm7', 'F7'], W('Turnaround_(music)'), 'With the vi minor the turnaround is entirely diatonic; the vi substitutes for the tonic.', {
    romans: ['Imaj7', 'VIm7', 'IIm7', 'V7'], marks: ['iiV:2-3'], noMarks: ['cycle:0-3'],
  }),
  mk('iii-vi-ii-v-i-c', 'iii–VI7–ii–V–I in C', 'turnaround', 'C', ['Em7', 'A7', 'Dm7', 'G7', 'Cmaj7'], W('Turnaround_(music)'), 'Starting from iii, every root falls a fifth: iii, VI7 (V7/ii), ii, V7, I.', {
    romans: ['IIIm7', 'V7/IIm', 'IIm7', 'V7', 'Imaj7'], marks: ['resolve:1-2', 'iiV:2-3', 'resolve:3-4', 'cycle:0-4'],
  }),
  mk('iv-v-i-c', 'IV–V–I in C', 'cadence', 'C', ['Fmaj7', 'G7', 'Cmaj7'], BERKLEE + 'chapter on diatonic harmony and cadences', 'Subdominant IV to dominant V7 to tonic: the authentic cadence with a IV for the predominant.', {
    romans: ['IVmaj7', 'V7', 'Imaj7'], marks: ['resolve:1-2'],
  }),
  mk('turnaround-g', 'I–VI7–ii–V–I in G', 'turnaround', 'G', ['Gmaj7', 'E7', 'Am7', 'D7', 'Gmaj7'], W('Turnaround_(music)'), 'The two-bar turnaround and the bar it returns to.', {
    romans: ['Imaj7', 'V7/IIm', 'IIm7', 'V7', 'Imaj7'], marks: ['resolve:1-2', 'iiV:2-3', 'resolve:3-4'],
  }),
  mk('diatonic-cycle-c', 'The diatonic cycle of fifths in C', 'back-cycling', 'C', ['Fmaj7', 'Bm7b5', 'Em7', 'Am7', 'Dm7', 'G7', 'Cmaj7'], 'https://www.openmusictheory.com/ (circle progression); ' + LEVINE + 'chapter on ii–V–I', 'Every root falls a fifth (the one diminished fifth F–B stays in the key): IV, VIIø, iii, vi, ii, V, I.', {
    romans: ['IVmaj7', 'VIIm7♭5', 'IIIm7', 'VIm7', 'IIm7', 'V7', 'Imaj7'], marks: ['cycle:0-6', 'iiV:4-5', 'resolve:5-6'],
  }),

  // ───────────── secondary dominants ─────────────
  mk('v7-ii-with-ii-c', 'V7/ii with its related ii', 'secondary dominant', 'C', ['Cmaj7', 'Em7b5', 'A7', 'Dm7', 'G7', 'Cmaj7'], W('Secondary_chord') + '; ' + LEVINE + 'chapter on secondary dominants', 'Em7♭5–A7 is a ii–V that points at Dm7, which is itself the ii of G7.', {
    romans: ['Imaj7', 'IIm7♭5/IIm', 'V7/IIm', 'IIm7', 'V7', 'Imaj7'], marks: ['iiV:1-2', 'resolve:2-3', 'iiV:3-4', 'resolve:4-5', 'cycle:1-5'],
  }),
  mk('v7-iii-c', 'V7/iii then back to the cycle', 'secondary dominant', 'C', ['Cmaj7', 'B7', 'Em7', 'A7', 'Dm7', 'G7', 'Cmaj7'], W('Secondary_chord'), 'B7 is V7/iii, A7 is V7/ii: each dominant resolves down a fifth to a diatonic minor chord.', {
    romans: ['Imaj7', 'V7/IIIm', 'IIIm7', 'V7/IIm', 'IIm7', 'V7', 'Imaj7'], marks: ['resolve:1-2', 'resolve:3-4', 'resolve:5-6', 'cycle:1-6'],
  }),
  mk('v7-iii-with-ii-c', 'ii–V to iii and the whole cycle', 'secondary dominant', 'C', ['Cmaj7', 'F#m7b5', 'B7b9', 'Em7', 'Am7', 'Dm7', 'G7', 'Cmaj7'], LEVINE + 'chapter on secondary dominants', 'F♯m7♭5–B7 is the ii–V of iii; from there the cycle runs all the way home.', {
    romans: ['Imaj7', 'IIm7♭5/IIIm', 'V7/IIIm', 'IIIm7', 'VIm7', 'IIm7', 'V7', 'Imaj7'], marks: ['iiV:1-2', 'resolve:2-3', 'cycle:1-7'],
  }),
  mk('v7-iv-c', 'V7/IV in C', 'secondary dominant', 'C', ['Cmaj7', 'C7', 'Fmaj7', 'Dm7', 'G7', 'Cmaj7'], W('Secondary_chord'), 'The I turns to a dominant seventh to lead to IV (the blues I7 in a major key).', {
    romans: ['Imaj7', 'V7/IV', 'IVmaj7', 'IIm7', 'V7', 'Imaj7'], marks: ['resolve:1-2', 'iiV:3-4', 'resolve:4-5'],
  }),
  mk('v7-iv-with-ii-c', 'ii–V7/IV in C', 'secondary dominant', 'C', ['Cmaj7', 'Gm7', 'C7', 'Fmaj7', 'Dm7', 'G7', 'Cmaj7'], LEVINE + 'chapter on secondary dominants', 'Gm7–C7–Fmaj7 is a ii–V–I in F inside a piece in C.', {
    romans: ['Imaj7', 'IIm7/IV', 'V7/IV', 'IVmaj7', 'IIm7', 'V7', 'Imaj7'], marks: ['iiV:1-2', 'resolve:2-3', 'iiV:4-5', 'resolve:5-6'],
  }),
  mk('v7-v-c', 'V7/V (II7) in C', 'secondary dominant', 'C', ['Cmaj7', 'Am7', 'D7', 'G7', 'Cmaj7'], W('Secondary_chord'), 'D7 is the V of G: V7/V resolves to the V7, which resolves home.', {
    romans: ['Imaj7', 'VIm7', 'V7/V', 'V7', 'Imaj7'], marks: ['resolve:2-3', 'resolve:3-4', 'cycle:1-4'],
  }),
  mk('v7-vi-c', 'V7/vi in C', 'secondary dominant', 'C', ['Cmaj7', 'E7b9', 'Am7', 'Dm7', 'G7', 'Cmaj7'], LEVINE + 'chapter on secondary dominants', 'E7♭9 leads to Am7 (V7/vi); then ii–V–I.', {
    romans: ['Imaj7', 'V7/VIm', 'VIm7', 'IIm7', 'V7', 'Imaj7'], marks: ['resolve:1-2', 'cycle:1-5'],
  }),
  mk('v7-vi-with-ii-c', 'ii–V7/vi in C', 'secondary dominant', 'C', ['Cmaj7', 'Bm7b5', 'E7b9', 'Am7', 'Dm7', 'G7', 'Cmaj7'], LEVINE + 'chapter on secondary dominants', 'Bm7♭5–E7♭9 is the ii–V of vi.', {
    romans: ['Imaj7', 'IIm7♭5/VIm', 'V7/VIm', 'VIm7', 'IIm7', 'V7', 'Imaj7'], marks: ['iiV:1-2', 'resolve:2-3', 'cycle:1-6'],
  }),
  mk('v7-minor-iv-cm', 'V7/iv in C minor', 'secondary dominant', 'Cm', ['Cm7', 'C7', 'Fm7', 'G7b9', 'Cm7'], BERKLEE + 'chapter on harmony in minor keys', 'The tonic turns to a dominant seventh to lead to iv.', {
    romans: ['Im7', 'V7/IVm', 'IVm7', 'V7♭9', 'Im7'], marks: ['resolve:1-2', 'resolve:3-4'],
  }),
  mk('v7-minor-v-cm', 'V7/V in C minor', 'secondary dominant', 'Cm', ['Cm7', 'D7', 'G7b9', 'Cm7'], BERKLEE + 'chapter on harmony in minor keys', 'D7 is the dominant of the dominant (a major II7 in a minor key).', {
    romans: ['Im7', 'V7/V', 'V7♭9', 'Im7'], marks: ['resolve:1-2', 'resolve:2-3'],
  }),
  mk('v7-minor-bIII-cm', 'ii–V to ♭III in C minor', 'minor to relative major', 'Cm', ['Cm7', 'Fm7', 'Bb7', 'Ebmaj7'], LEVINE + 'chapter on minor ii–V–I', 'iv7 and ♭VII7 are a ii–V in the relative major; ♭VII7 is the diatonic dominant of ♭III.', {
    romans: ['Im7', 'IVm7 | IIm7', '♭VII7 | V7', '♭IIImaj7 | Imaj7'], marks: ['iiV:1-2', 'resolve:2-3'],
  }),
  mk('extended-dominants-c', 'Extended dominants III7–VI7–II7–V7–I in C', 'extended dominants', 'C', ['Cmaj7', 'E7', 'A7', 'D7', 'G7', 'Cmaj7'], W('Secondary_chord') + ' ; ' + LEVINE + 'chapter on substitutions (extended dominants)', 'Each dominant is the V7 of the next, all the way home: the chain of dominants around the cycle.', {
    romans: ['Imaj7', 'V7/VI', 'V7/II', 'V7/V', 'V7', 'Imaj7'], marks: ['resolve:1-2', 'resolve:2-3', 'resolve:3-4', 'resolve:4-5', 'cycle:1-5'],
  }),
  mk('extended-dominants-g', 'Extended dominants in G', 'extended dominants', 'G', ['Gmaj7', 'B7', 'E7', 'A7', 'D7', 'Gmaj7'], LEVINE + 'chapter on substitutions (extended dominants)', 'The same chain a fifth higher.', {
    romans: ['Imaj7', 'V7/VI', 'V7/II', 'V7/V', 'V7', 'Imaj7'], marks: ['resolve:1-2', 'resolve:2-3', 'resolve:3-4', 'resolve:4-5', 'cycle:1-5'],
  }),
  mk('back-cycling-sevenths-bb', 'Back-cycling: ii–V pairs, fifth by fifth, in B♭', 'back-cycling', 'Bb', ['Bbmaj7', 'Em7b5', 'A7b9', 'Dm7', 'G7', 'Cm7', 'F7', 'Bbmaj7'], LEVINE + 'chapter on substitutions (back-cycling)', 'Each ii–V leads to the next chord, which is the ii of the next pair: the chain is built backwards from the tonic.', {
    romans: ['Imaj7', 'IIm7♭5/IIIm', 'V7/IIIm', 'IIIm7', 'V7/IIm', 'IIm7', 'V7', 'Imaj7'], marks: ['iiV:1-2', 'resolve:2-3', 'cycle:1-7'],
  }),

  // ───────────── tritone substitutes ─────────────
  mk('subv-basic-c', 'ii–♭II7–I in C', 'tritone substitution', 'C', ['Dm7', 'Db7', 'Cmaj7'], W('Tritone_substitution'), 'D♭7 replaces G7: they share the tritone B–F (F–C♭), and the bass slides down a half step.', {
    romans: ['IIm7', 'subV7', 'Imaj7'], marks: ['iiSub:0-1', 'sub:1-2'],
  }),
  mk('subv-chain-c', 'Chromatic ii–subV chain in C', 'tritone substitution', 'C', ['Em7', 'Eb7', 'Dm7', 'Db7', 'Cmaj7'], LEVINE + 'chapter on substitutions (tritone)', 'The roots descend by half steps; E♭7 is the substitute of A7 (V7/ii), D♭7 of G7.', {
    romans: ['IIIm7', 'subV7/IIm', 'IIm7', 'subV7', 'Imaj7'], marks: ['iiSub:0-1', 'sub:1-2', 'iiSub:2-3', 'sub:3-4'],
  }),
  mk('subv-turnaround-c', 'I–subV/ii–ii–subV turnaround', 'tritone substitution', 'C', ['Cmaj7', 'Eb7', 'Dm7', 'Db7', 'Cmaj7'], W('Turnaround_(music)') + ' (tritone turnaround)', 'I, ♭III7 (the substitute of VI7), ii, ♭II7 (the substitute of V7), I: the bass walks down C–E♭–D–D♭–C.', {
    beats: [0, 2, 4, 6, 8], romans: ['Imaj7', 'subV7/IIm', 'IIm7', 'subV7', 'Imaj7'], marks: ['sub:1-2', 'sub:3-4'],
  }),
  mk('subv-v-c', 'subV7/V in C', 'tritone substitution', 'C', ['Cmaj7', 'Ab7', 'G7', 'Cmaj7'], LEVINE + 'chapter on substitutions (tritone)', 'A♭7 is the tritone substitute of D7 (V7/V) and falls a half step onto G7.', {
    romans: ['Imaj7', 'subV7/V', 'V7', 'Imaj7'], marks: ['sub:1-2', 'resolve:2-3'],
  }),
  mk('subv-iv-c', 'subV7/IV in C', 'tritone substitution', 'C', ['Cmaj7', 'Gb7', 'Fmaj7', 'Dm7', 'G7', 'Cmaj7'], LEVINE + 'chapter on substitutions (tritone)', 'G♭7 replaces C7 (V7/IV) and falls to F.', {
    romans: ['Imaj7', 'subV7/IV', 'IVmaj7', 'IIm7', 'V7', 'Imaj7'], marks: ['sub:1-2', 'iiV:3-4', 'resolve:4-5'],
  }),
  mk('subv-vi-chromatic-c', 'Chromatic descent with tritone subs in C', 'tritone substitution', 'C', ['Cmaj7', 'Bb7', 'Am7', 'Ab7', 'G7', 'Cmaj7'], LEVINE + 'chapter on substitutions (tritone)', 'B♭7 is the substitute of E7 (V7/vi) and A♭7 of D7 (V7/V): the bass descends C–B♭–A–A♭–G.', {
    romans: ['Imaj7', 'subV7/VIm', 'VIm7', 'subV7/V', 'V7', 'Imaj7'], marks: ['sub:1-2', 'sub:3-4', 'resolve:4-5'],
  }),
  mk('subv-minor-dm', 'ii–subV–i in D minor', 'tritone substitution', 'Dm', ['Em7b5', 'Eb7', 'Dm7'], LEVINE + 'chapter on substitutions (tritone) and minor ii–V–I', 'In minor the substitute is ♭II7, a half step above the tonic.', {
    romans: ['IIm7♭5', 'subV7', 'Im7'], marks: ['iiSub:0-1', 'sub:1-2'],
  }),
  mk('subv-minor-am', 'ii–subV–i in A minor', 'tritone substitution', 'Am', ['Bm7b5', 'Bb7', 'Am7'], LEVINE + 'chapter on substitutions (tritone) and minor ii–V–i', 'B♭7 replaces E7 before the minor tonic.', {
    romans: ['IIm7♭5', 'subV7', 'Im7'], marks: ['iiSub:0-1', 'sub:1-2'],
  }),
  mk('handoff-v-subv-c', 'V7 handing over to its tritone sub (G7 D♭7 C)', 'tritone substitution', 'C', ['Dm7', 'G7', 'Db7', 'Cmaj7'], LEVINE + 'chapter on substitutions (tritone)', 'The dominant is played and then replaced by its substitute: V7 then subV7 before the tonic.', {
    romans: ['IIm7', 'V7', 'subV7', 'Imaj7'], marks: ['iiV:0-1', 'sub:2-3'],
  }),
  mk('handoff-v-subv-cm', 'G7 D♭7 before C minor', 'tritone substitution', 'Cm', ['Dm7b5', 'G7', 'Db7', 'Cm7'], LEVINE + 'chapter on substitutions (tritone)', 'The same hand-over in minor.', {
    romans: ['IIm7♭5', 'V7', 'subV7', 'Im7'], marks: ['iiV:0-1', 'sub:2-3'],
  }),

  // ───────────── deceptive resolutions ─────────────
  mk('deceptive-v-vi-c', 'V7 to vi (deceptive cadence)', 'deceptive cadence', 'C', ['Cmaj7', 'Dm7', 'G7', 'Am7', 'Dm7', 'G7', 'Cmaj7'], W('Deceptive_cadence'), 'The first V7 goes up a step to vi instead of home; the second ii–V–I closes.', {
    romans: ['Imaj7', 'IIm7', 'V7', 'VIm7', 'IIm7', 'V7', 'Imaj7'], marks: ['iiV:1-2', 'deceptive:2-3', 'iiV:4-5', 'resolve:5-6'],
  }),
  mk('deceptive-v-bvi-major-c', 'V7 to ♭VI in a major key', 'deceptive cadence', 'C', ['Cmaj7', 'Dm7', 'G7', 'Abmaj7', 'Dm7', 'G7', 'Cmaj7'], W('Deceptive_cadence') + ' ; ' + W('Borrowed_chord'), 'V7 resolves up a half step to ♭VI, a chord borrowed from the parallel minor.', {
    romans: ['Imaj7', 'IIm7', 'V7', '♭VImaj7', 'IIm7', 'V7', 'Imaj7'], marks: ['iiV:1-2', 'deceptive:2-3'], borrowed: [3],
  }),
  mk('deceptive-v-bvi-minor-cm', 'V7 to ♭VI in a minor key', 'deceptive cadence', 'Cm', ['Dm7b5', 'G7b9', 'Abmaj7', 'Dm7b5', 'G7b9', 'Cm7'], W('Deceptive_cadence'), 'In minor the ♭VI is a diatonic chord, so the deceptive cadence is not a borrowing.', {
    romans: ['IIm7♭5', 'V7♭9', '♭VImaj7', 'IIm7♭5', 'V7♭9', 'Im7'], marks: ['iiV:0-1', 'deceptive:1-2', 'iiV:3-4', 'resolve:4-5'], borrowed: [],
  }),
  mk('deceptive-v-iii-bb', 'V7 to iii, then on (the rhythm-changes move)', 'deceptive cadence', 'Bb', ['Cm7', 'F7', 'Dm7', 'G7', 'Cm7', 'F7', 'Bbmaj7'], W('Rhythm_changes'), 'F7 goes to Dm7 (iii) instead of B♭: it is the V7 of the key resolving to iii, as in the rhythm-changes A section.', {
    romans: ['IIm7', 'V7', 'IIIm7', 'V7/IIm', 'IIm7', 'V7', 'Imaj7'], marks: ['iiV:0-1', 'iiV:2-3', 'resolve:3-4', 'iiV:4-5', 'resolve:5-6'],
  }),
  mk('ii7-unresolved-bossa-c', 'Bossa II7 that does not resolve as a V', 'non-resolving dominant', 'C', ['Cmaj7', 'D7', 'Dm7', 'Db7', 'Cmaj7'], LEVINE + 'chapter on bossa nova harmony / II7', 'D7 is a II7 colour that slides into Dm7 (same root): it does not act as V7/V. Home is reached by the tritone sub.', {
    romans: ['Imaj7', 'V7/V | II7', 'IIm7', 'subV7', 'Imaj7'], marks: ['sub:3-4'], noMarks: ['resolve:1-2'],
  }),
  mk('vi7-unresolved-c', 'A VI7 that goes to IV', 'non-resolving dominant', 'C', ['Cmaj7', 'A7', 'Fmaj7', 'G7', 'Cmaj7'], LEVINE + 'chapter on secondary dominants', 'A7 does not fall to Dm: it is a VI7 colour that leads to IV, not a V7/ii.', {
    romans: ['Imaj7', null, 'IVmaj7', 'V7', 'Imaj7'], marks: ['resolve:3-4'], noMarks: ['resolve:1-2'],
  }),

  // ───────────── backdoor, plagal, modal interchange ─────────────
  mk('backdoor-c', 'Backdoor ii–V in C', 'backdoor', 'C', ['Fm7', 'Bb7', 'Cmaj7'], W('Backdoor_progression'), 'iv7–♭VII7–I: both chords come from C minor/Mixolydian; the tonic is reached from a step below.', {
    romans: ['IVm7', '♭VII7', 'Imaj7'], marks: ['backdoor:1-2'], borrowed: [0, 1],
  }),
  mk('backdoor-eb', 'Backdoor in E♭', 'backdoor', 'Eb', ['Ebmaj7', 'Abm7', 'Db7', 'Ebmaj7'], W('Backdoor_progression'), 'Same, in a flat key, in a four-bar phrase.', {
    romans: ['Imaj7', 'IVm7', '♭VII7', 'Imaj7'], marks: ['backdoor:2-3'], borrowed: [1, 2],
  }),
  mk('backdoor-bvi-bvii-c', '♭VI–♭VII–I in C', 'backdoor', 'C', ['Abmaj7', 'Bb7', 'Cmaj7'], W('Backdoor_progression') + ' (the backdoor IV–V form)', 'The ♭VI major seventh and ♭VII7 both come from minor and Mixolydian; ♭VII7 enters the tonic.', {
    romans: ['♭VImaj7', '♭VII7', 'Imaj7'], marks: ['backdoor:1-2'], borrowed: [0, 1],
  }),
  mk('plagal-minor-c', 'IV to iv to I (minor plagal)', 'minor plagal', 'C', ['Cmaj7', 'Fmaj7', 'Fm6', 'Cmaj7'], LEVINE + 'chapter on modal interchange / minor subdominant', 'The major IV turns minor on the way home; the iv resolves plagally to I.', {
    romans: ['Imaj7', 'IVmaj7', 'IVm6', 'Imaj7'], marks: ['plagal:2-3'], borrowed: [2],
  }),
  mk('ii-iv-i-c', 'ii–iv–I in C', 'minor plagal', 'C', ['Dm7', 'Fm6', 'Cmaj7'], LEVINE + 'chapter on modal interchange / minor subdominant', 'The subdominant iv replaces the dominant: a plagal minor cadence.', {
    romans: ['IIm7', 'IVm6', 'Imaj7'], marks: ['plagal:1-2'], borrowed: [1],
  }),
  mk('mi-major-triads-c', 'I–♭III–♭VI–♭VII–I in C', 'modal interchange', 'C', ['C', 'Eb', 'Ab', 'Bb', 'C'], W('Borrowed_chord') + ' ; ' + W('Modal_interchange'), 'Three major chords borrowed from the parallel minor (C Aeolian) around the major tonic.', {
    romans: ['I', '♭III', '♭VI', '♭VII', 'I'], borrowed: [1, 2, 3],
  }),
  mk('mi-iiø-v-i-c', 'Minor ii–V–I into a major tonic', 'modal interchange', 'C', ['Cmaj7', 'Dm7b5', 'G7b9', 'Cmaj7'], W('Borrowed_chord'), 'The ii half-diminished and the ♭9 on V come from C minor; the cadence lands on the major I.', {
    romans: ['Imaj7', 'IIm7♭5', 'V7♭9', 'Imaj7'], marks: ['iiV:1-2', 'resolve:2-3'], borrowed: [1],
  }),
  mk('mi-bii-major-c', 'ii–♭IImaj7–I in C (Neapolitan colour)', 'modal interchange', 'C', ['Dm7', 'Dbmaj7', 'Cmaj7'], NETTLES + 'chapter on modal interchange (Phrygian)', 'The ♭IImaj7 replaces V7 and leads down a half step to I (Phrygian/Lydian ♭II colour).', {
    romans: ['IIm7', '♭IImaj7', 'Imaj7'], borrowed: [1],
  }),
  mk('mi-iv7-minor-cm', 'IV7 in a minor key (Dorian)', 'modal interchange', 'Cm', ['Cm7', 'F7', 'Cm7', 'G7b9', 'Cm7'], NETTLES + 'chapter on the Dorian mode', 'F7 is the IV7 of C Dorian, borrowed into minor; it does not act as a dominant.', {
    romans: ['Im7', 'IV7', 'Im7', 'V7♭9', 'Im7'], borrowed: [1], noMarks: ['resolve:1-2'],
  }),
  mk('mi-iim7-minor-am', 'IIm7 in a minor key (Dorian vamp)', 'modal interchange', 'Am', ['Am7', 'Bm7', 'Cmaj7', 'Bm7', 'Am7'], NETTLES + 'chapter on the Dorian mode', 'Bm7 is the II of A Dorian: a minor chord that is not in the natural minor key.', {
    romans: ['Im7', 'IIm7', '♭IIImaj7', 'IIm7', 'Im7'], borrowed: [1, 3],
  }),
  mk('mi-bii-minor-dm', '♭IImaj7 in minor (Neapolitan)', 'modal interchange', 'Dm', ['Dm7', 'Ebmaj7', 'A7', 'Dm7'], W('Neapolitan_chord'), 'The Neapolitan ♭II (Phrygian) leads through V7 to the tonic.', {
    romans: ['Im7', '♭IImaj7', 'V7', 'Im7'], marks: ['resolve:2-3'], borrowed: [1],
  }),
  mk('picardy-cm', 'Picardy third in C minor', 'Picardy third', 'Cm', ['Cm', 'Fm', 'G7', 'C'], W('Picardy_third'), 'A minor-key phrase that ends on the major tonic: the final I is borrowed from the parallel major.', {
    romans: ['Im', 'IVm', 'V7', 'I'], marks: ['resolve:2-3'], borrowed: [3],
  }),
  mk('minor-turnaround-cm', 'Minor turnaround i–♭VI–iiø–V', 'turnaround', 'Cm', ['Cm7', 'Abmaj7', 'Dm7b5', 'G7b9'], LEVINE + 'chapter on minor ii–V–I and turnarounds', 'i, ♭VI, iiø, V7♭9: the minor-key turnaround.', {
    romans: ['Im7', '♭VImaj7', 'IIm7♭5', 'V7♭9'], marks: ['iiV:2-3'], borrowed: [],
  }),
  mk('minor-descending-cm', 'i–♭VII7–♭VI–V7 in C minor', 'minor cadence', 'Cm', ['Cm7', 'Bb7', 'Abmaj7', 'G7b9'], LEVINE + 'chapter on minor key harmony', 'The descending bass of the minor key, from the tonic through ♭VII and ♭VI to the dominant.', {
    romans: ['Im7', '♭VII7', '♭VImaj7', 'V7♭9'],
  }),
  mk('minor-i-iv-v-cm', 'i–iv–V7–i in C minor', 'minor cadence', 'Cm', ['Cm7', 'Fm7', 'G7b9', 'Cm7'], BERKLEE + 'chapter on harmony in minor keys', 'Tonic, subdominant, dominant, tonic.', {
    romans: ['Im7', 'IVm7', 'V7♭9', 'Im7'], marks: ['resolve:2-3'],
  }),

  // ───────────── diminished chords ─────────────
  mk('dim-sharp1-c', '♯I°7 between I and ii', 'passing diminished', 'C', ['Cmaj7', 'C#dim7', 'Dm7', 'G7', 'Cmaj7'], W('Diminished_seventh_chord') + ' (passing)', 'The diminished seventh a half step above I leads up to ii: a passing chord that is not a dominant.', {
    romans: ['Imaj7', '♯I°7', 'IIm7', 'V7', 'Imaj7'], marks: ['dim:1-2', 'iiV:2-3', 'resolve:3-4'],
  }),
  mk('dim-sharp2-c', '♯II°7 between ii and iii', 'passing diminished', 'C', ['Cmaj7', 'Dm7', 'D#dim7', 'Em7', 'A7', 'Dm7', 'G7', 'Cmaj7'], LEVINE + 'chapter on diminished chords', 'The diminished chord a half step above II connects ii to iii.', {
    romans: ['Imaj7', 'IIm7', '♯II°7', 'IIIm7', 'V7/IIm', 'IIm7', 'V7', 'Imaj7'], marks: ['dim:2-3', 'resolve:4-5', 'iiV:5-6', 'resolve:6-7'],
  }),
  mk('dim-flat3-c', '♭III°7 between iii and ii', 'passing diminished', 'C', ['Em7', 'Ebdim7', 'Dm7', 'G7', 'Cmaj7'], LEVINE + 'chapter on diminished chords', 'Going down, the diminished chord a half step above II links iii to ii.', {
    romans: ['IIIm7', '♭III°7', 'IIm7', 'V7', 'Imaj7'], marks: ['dim:1-2', 'iiV:2-3', 'resolve:3-4'],
  }),
  mk('dim-sharp4-c', '♯IV°7 between IV and V', 'passing diminished', 'C', ['Cmaj7', 'Fmaj7', 'F#dim7', 'G7', 'Cmaj7'], LEVINE + 'chapter on diminished chords', 'The diminished chord on the raised fourth leads IV to V.', {
    romans: ['Imaj7', 'IVmaj7', '♯IV°7', 'V7', 'Imaj7'], marks: ['dim:2-3', 'resolve:3-4'],
  }),
  mk('dim-sharp5-c', '♯V°7 between V and vi', 'passing diminished', 'C', ['Cmaj7', 'G#dim7', 'Am7', 'Dm7', 'G7', 'Cmaj7'], LEVINE + 'chapter on diminished chords', 'The diminished chord a half step above the fifth leads into vi.', {
    romans: ['Imaj7', '♯V°7', 'VIm7', 'IIm7', 'V7', 'Imaj7'], marks: ['dim:1-2', 'iiV:3-4', 'resolve:4-5'],
  }),
  mk('dim-chromatic-chain-c', 'Chromatic passing diminished chords up the scale', 'passing diminished', 'C', ['Cmaj7', 'C#dim7', 'Dm7', 'D#dim7', 'Em7', 'Fmaj7', 'F#dim7', 'G7'], LEVINE + 'chapter on diminished chords', 'A diminished seventh between each rising step of the bass: ♯I°, ♯II°, ♯IV°.', {
    romans: ['Imaj7', '♯I°7', 'IIm7', '♯II°7', 'IIIm7', 'IVmaj7', '♯IV°7', 'V7'], marks: ['dim:1-2', 'dim:3-4', 'dim:6-7'],
  }),
  mk('dim-common-tone-c', 'Common-tone diminished I–I°7–I', 'auxiliary diminished', 'C', ['C', 'Cdim7', 'C', 'Dm7', 'G7', 'C'], W('Diminished_seventh_chord') + ' (common-tone)', 'The diminished chord on the same root decorates the tonic and returns to it: the root is the common tone.', {
    romans: ['I', 'I°7', 'I', 'IIm7', 'V7', 'I'], future: true,
  }),
  mk('dim-vii-minor-am', 'VII°7 in A minor', 'leading-tone diminished', 'Am', ['Am7', 'Dm7', 'G#dim7', 'Am7'], LEVINE + 'chapter on diminished chords', 'The leading-tone diminished seventh of the harmonic minor leads to the tonic.', {
    romans: ['Im7', 'IVm7', 'VII°7', 'Im7'], marks: ['dim:2-3'],
  }),
  mk('dim-vii-major-c', 'VII°7 to I in a major key', 'leading-tone diminished', 'C', ['Dm7', 'Bdim7', 'Cmaj7'], W('Diminished_seventh_chord'), 'The leading-tone diminished chord is a rootless V7♭9 and resolves up a half step to I.', {
    romans: ['IIm7', 'VII°7', 'Imaj7'], marks: ['dim:1-2'],
  }),

  // ───────────── blues ─────────────
  mk('blues-basic-bb', 'Twelve-bar blues in B♭', 'blues', 'Bb', ['Bb7', 'Eb7', 'Bb7', 'Bb7', 'Eb7', 'Eb7', 'Bb7', 'Bb7', 'F7', 'Eb7', 'Bb7', 'F7'], W('Twelve-bar_blues'), 'I7 I7 I7 I7 | IV7 IV7 I7 I7 | V7 IV7 I7 V7: all dominant sevenths, none acting as a secondary dominant.', {
    romans: ['I7', 'IV7', 'I7', 'I7', 'IV7', 'IV7', 'I7', 'I7', 'V7', 'IV7', 'I7', 'V7'],
    beats: [0, 4, 8, 12, 16, 20, 24, 28, 32, 36, 40, 44],
  }),
  mk('jazz-blues-1-8-f', 'Jazz blues in F, bars 1–8', 'jazz blues', 'F', ['F7', 'Bb7', 'F7', 'Cm7', 'F7', 'Bb7', 'Bdim7', 'F7'], LEVINE + 'chapter on the blues', 'ii–V (Cm7–F7) leads into the IV in bar 5, and a ♯IV°7 passes in bar 6 back to the tonic.', {
    beats: [0, 4, 8, 12, 14, 16, 20, 24], romans: ['I7', 'IV7', 'I7', 'IIm7/IV', 'V7/IV', 'IV7', '♯IV°7', 'I7'], marks: ['iiV:3-4', 'resolve:4-5'],
  }),
  mk('jazz-blues-7-12-f', 'Jazz blues in F, bars 7–12', 'jazz blues', 'F', ['F7', 'Am7b5', 'D7b9', 'Gm7', 'C7', 'F7', 'D7', 'Gm7', 'C7'], LEVINE + 'chapter on the blues', 'The last bars are a chain of ii–Vs: iii–VI7 (to ii), ii–V, and the turnaround VI7–ii–V.', {
    beats: [0, 4, 6, 8, 12, 16, 18, 20, 22], romans: ['I7', 'IIm7♭5/IIm', 'V7/IIm', 'IIm7', 'V7', 'I7', 'V7/IIm', 'IIm7', 'V7'],
    marks: ['iiV:1-2', 'resolve:2-3', 'iiV:3-4', 'resolve:4-5', 'cycle:1-5', 'resolve:6-7', 'iiV:7-8'],
  }),
  mk('minor-blues-cm', 'Minor blues in C minor', 'minor blues', 'Cm', ['Cm7', 'Fm7', 'Cm7', 'Cm7', 'Fm7', 'Fm7', 'Cm7', 'Cm7', 'Ab7', 'G7', 'Cm7', 'G7'], LEVINE + 'chapter on the blues (minor blues)', 'i and iv, then ♭VI7 and V7 back to the tonic; ♭VI7 is the tritone substitute of II7.', {
    beats: [0, 4, 8, 12, 16, 20, 24, 28, 32, 36, 40, 44], romans: ['Im7', 'IVm7', 'Im7', 'Im7', 'IVm7', 'IVm7', 'Im7', 'Im7', null, 'V7', 'Im7', 'V7'], marks: ['sub:8-9'],
  }),
  mk('bird-blues-1-4-f', 'Bird blues in F, bars 1–4', 'jazz blues', 'F', ['Fmaj7', 'Em7b5', 'A7b9', 'Dm7', 'G7', 'Cm7', 'F7'], LEVINE + 'chapter on the blues (Parker blues)', 'Instead of F7, the first bars run a chain of ii–Vs down the cycle: iii°–VI7, ii–V7/V, v–I7 to the IV.', {
    beats: [0, 4, 6, 8, 10, 12, 14], romans: ['Imaj7', 'IIm7♭5/VIm', 'V7/VIm', 'VIm7', 'V7/Vm', 'IIm7/IV', 'V7/IV'], marks: ['iiV:1-2', 'resolve:2-3', 'iiV:3-4', 'resolve:4-5', 'iiV:5-6', 'cycle:1-6'],
  }),

  // ───────────── rhythm changes ─────────────
  mk('rhythm-a-1-4-bb', 'Rhythm changes A section, bars 1–4', 'rhythm changes', 'Bb', ['Bb6', 'G7', 'Cm7', 'F7', 'Dm7', 'G7', 'Cm7', 'F7'], W('Rhythm_changes'), 'I–vi–ii–V twice, the second time starting on iii (Dm7): two turnarounds in a row.', {
    beats: [0, 2, 4, 6, 8, 10, 12, 14], romans: ['I6', 'V7/IIm', 'IIm7', 'V7', 'IIIm7', 'V7/IIm', 'IIm7', 'V7'], marks: ['resolve:1-2', 'iiV:2-3', 'resolve:5-6', 'iiV:6-7'],
  }),
  mk('rhythm-a-5-8-bb', 'Rhythm changes A section, bars 5–8', 'rhythm changes', 'Bb', ['Bb7', 'Eb7', 'Ebm6', 'Bbmaj7'], W('Rhythm_changes'), 'I7 to IV7, then the minor iv and back to I: the IV–iv–I of the second half.', {
    romans: ['I7', 'IV7', 'IVm6', 'Imaj7'], marks: ['plagal:2-3'], borrowed: [2],
  }),
  mk('rhythm-bridge-bb', 'Rhythm changes bridge', 'rhythm changes', 'Bb', ['D7', 'G7', 'C7', 'F7', 'Bbmaj7'], W('Rhythm_changes'), 'III7–VI7–II7–V7: a chain of dominants, two bars each, each the V of the next, back to I.', {
    beats: [0, 8, 16, 24, 32], romans: ['V7/VI', 'V7/II', 'V7/V', 'V7', 'Imaj7'], marks: ['resolve:0-1', 'resolve:1-2', 'resolve:2-3', 'resolve:3-4', 'cycle:0-4'],
  }),

  // ───────────── standards, by their changes only ─────────────
  mk('autumn-leaves-bb', 'Autumn Leaves A section changes (G minor / B♭)', 'cycle in relative keys', 'Gm', ['Cm7', 'F7', 'Bbmaj7', 'Ebmaj7', 'Am7b5', 'D7b9', 'Gm6'], 'https://www.jazzstandards.com/compositions-0/autumnleaves.htm (chords only)', 'ii–V–I–IV in B♭, then the relative minor ii–V–i in G minor: seven roots each a fifth below the last.', {
    keys: ['B♭ major', 'B♭ major', 'B♭ major', 'B♭ major | G minor', 'G minor', 'G minor', 'G minor'], romans: ['IIm7', 'V7', 'Imaj7', 'IVmaj7 | ♭VImaj7', 'IIm7♭5', 'V7♭9', 'Im6'],
    marks: ['iiV:0-1', 'resolve:1-2', 'iiV:4-5', 'resolve:5-6', 'cycle:0-6'],
  }),
  mk('autumn-leaves-g', 'Autumn Leaves changes in E minor / G', 'cycle in relative keys', 'Em', ['Am7', 'D7', 'Gmaj7', 'Cmaj7', 'F#m7b5', 'B7b9', 'Em6'], 'https://www.jazzstandards.com/compositions-0/autumnleaves.htm (chords only)', 'The same cycle in the key most often used on guitar and bass.', {
    keys: ['G major', 'G major', 'G major', 'G major | E minor', 'E minor', 'E minor', 'E minor'], romans: ['IIm7', 'V7', 'Imaj7', 'IVmaj7 | ♭VImaj7', 'IIm7♭5', 'V7♭9', 'Im6'],
    marks: ['iiV:0-1', 'resolve:1-2', 'iiV:4-5', 'resolve:5-6', 'cycle:0-6'],
  }),
  mk('all-things-you-are', 'All the Things You Are, bars 1–7 (changes only)', 'modulation by cycle', 'Ab', ['Fm7', 'Bbm7', 'Eb7', 'Abmaj7', 'Dbmaj7', 'Dm7', 'G7', 'Cmaj7'], 'https://www.jazzstandards.com/compositions-0/allthethingsyouare.htm (chords only)', 'The cycle vi–ii–V–I–IV in A♭, then a ii–V–I in C, a major third away.', {
    beats: [0, 4, 8, 12, 16, 20, 22, 24], keys: ['A♭ major', 'A♭ major', 'A♭ major', 'A♭ major', 'A♭ major', 'C major', 'C major', 'C major'], romans: ['VIm7', 'IIm7', 'V7', 'Imaj7', 'IVmaj7', 'IIm7', 'V7', 'Imaj7'],
    marks: ['iiV:1-2', 'resolve:2-3', 'iiV:5-6', 'resolve:6-7', 'cycle:0-4'],
  }),
  mk('blue-bossa-changes', 'Blue Bossa changes', 'minor key with a ii–V–I to ♭II', 'Cm', ['Cm7', 'Fm7', 'Dm7b5', 'G7b9', 'Cm7', 'Ebm7', 'Ab7', 'Dbmaj7', 'Dm7b5', 'G7b9', 'Cm7'], 'https://www.jazzstandards.com/compositions-0/bluebossa.htm (chords only)', 'i, iv, a minor ii–V–i, then a ii–V–I in D♭ (a half step up) and back with another ii–V–i.', {
    beats: [0, 4, 8, 10, 12, 16, 18, 20, 24, 26, 28], keys: ['C minor', 'C minor', 'C minor', 'C minor', 'C minor', 'D♭ major', 'D♭ major', 'D♭ major', 'C minor', 'C minor', 'C minor'],
    romans: ['Im7', 'IVm7', 'IIm7♭5', 'V7♭9', 'Im7', 'IIm7', 'V7', 'Imaj7', 'IIm7♭5', 'V7♭9', 'Im7'], marks: ['iiV:2-3', 'resolve:3-4', 'iiV:5-6', 'resolve:6-7', 'iiV:8-9', 'resolve:9-10'],
  }),
  mk('satin-doll-5-8', 'Satin Doll style: ii–subV into I', 'tritone substitution', 'C', ['Am7', 'D7', 'Abm7', 'Db7', 'Cmaj7'], 'https://www.jazzstandards.com/compositions-0/satindoll.htm (chords only)', 'Am7–D7 is a II7 that does not resolve; then Abm7–Db7 is a ii–V of the tritone-sub kind before the tonic.', {
    romans: ['VIm7', 'V7/V | II7', '♭VIm7', 'subV7', 'Imaj7'], marks: ['iiV:2-3', 'sub:3-4'],
  }),
  mk('stella-like-opening-bb', 'Stella-like opening (first bars)', 'ii–V chain with a deflected resolution', 'Bb', ['Em7b5', 'A7b9', 'Cm7', 'F7b9', 'Fm7', 'Bb7'], 'https://www.jazzstandards.com/compositions-0/stellabystarlight.htm (chords only)', 'Em7♭5–A7 does not go to Dm but down a minor third to Cm7; F7 turns to Fm7, which starts a ii–V to E♭.', {
    romans: [null, null, 'IIm7', null, 'IIm7/IV', 'V7/IV | I7'], marks: ['iiV:0-1', 'iiV:2-3', 'iiV:4-5'], noMarks: ['resolve:1-2', 'resolve:3-4'],
  }),
  mk('giant-steps-b', 'Giant Steps changes, bars 1–16 start', 'Coltrane changes', 'B', ['Bmaj7', 'D7', 'Gmaj7', 'Bb7', 'Ebmaj7', 'Am7', 'D7', 'Gmaj7', 'Bb7', 'Ebmaj7', 'F#7', 'Bmaj7'], W('Coltrane_changes'), 'Three key centres a major third apart (B, G, E♭), each reached by its own V7; the second ii–V (Am7–D7) enters G.', {
    beats: [0, 2, 4, 6, 8, 12, 14, 16, 18, 20, 22, 24], keys: ['B major', 'G major', 'G major', 'E♭ major', 'E♭ major', 'G major', 'G major', 'G major', 'E♭ major', 'E♭ major', 'B major', 'B major'],
    romans: ['Imaj7', 'V7', 'Imaj7', 'V7', 'Imaj7', 'IIm7', 'V7', 'Imaj7', 'V7', 'Imaj7', 'V7', 'Imaj7'], marks: ['resolve:1-2', 'resolve:3-4', 'resolve:6-7', 'resolve:8-9', 'resolve:10-11', 'thirds:0-4'],
  }),
  mk('ladybird-turnaround', 'Lady Bird turnaround', 'turnaround', 'C', ['Cmaj7', 'Eb7', 'Ab7', 'Db7', 'Cmaj7'], W('Turnaround_(music)') + ' (Tadd Dameron / Lady Bird)', 'I, ♭III7, ♭VI7, ♭II7: each dominant leads to the next and the last is a tritone substitute of V7.', {
    beats: [0, 2, 4, 6, 8], romans: ['Imaj7', 'V7/♭VI', 'V7/♭II', 'subV7', 'Imaj7'], marks: ['resolve:1-2', 'resolve:2-3', 'sub:3-4', 'cycle:1-4'],
  }),
  mk('dameron-turnaround', 'Tadd Dameron turnaround (major sevenths)', 'turnaround', 'C', ['Cmaj7', 'Ebmaj7', 'Abmaj7', 'Db7', 'Cmaj7'], W('Turnaround_(music)') + ' (Tadd Dameron)', 'I, ♭III, ♭VI, ♭II7: the two middle chords are borrowed from C minor; ♭II7 is the tritone substitute of V7.', {
    beats: [0, 2, 4, 6, 8], romans: ['Imaj7', '♭IIImaj7', '♭VImaj7', 'subV7', 'Imaj7'], marks: ['sub:3-4'], borrowed: [1, 2],
  }),

  // ───────────── modulations ─────────────
  mk('mod-up-third', 'ii–V–I in C, then in E♭, then back', 'modulation up a minor third', 'C', ['Dm7', 'G7', 'Cmaj7', 'Fm7', 'Bb7', 'Ebmaj7', 'Dm7', 'G7', 'Cmaj7'], LEVINE + 'chapter on modulation / ii–V–I in different keys', 'Three ii–V–I cadences, the middle one in the key a minor third above.', {
    keys: ['C major', 'C major', 'C major', 'E♭ major', 'E♭ major', 'E♭ major', 'C major', 'C major', 'C major'], romans: ['IIm7', 'V7', 'Imaj7', 'IIm7', 'V7', 'Imaj7', 'IIm7', 'V7', 'Imaj7'],
    marks: ['iiV:0-1', 'resolve:1-2', 'iiV:3-4', 'resolve:4-5', 'iiV:6-7', 'resolve:7-8'],
  }),
  mk('mod-half-step-up', 'ii–V–I in C, then in D♭', 'modulation up a half step', 'C', ['Dm7', 'G7', 'Cmaj7', 'Ebm7', 'Ab7', 'Dbmaj7'], LEVINE + 'chapter on modulation', 'A cadence in the key a half step higher: a direct modulation.', {
    keys: ['C major', 'C major', 'C major', 'D♭ major', 'D♭ major', 'D♭ major'], romans: ['IIm7', 'V7', 'Imaj7', 'IIm7', 'V7', 'Imaj7'], marks: ['iiV:0-1', 'resolve:1-2', 'iiV:3-4', 'resolve:4-5'],
  }),
  mk('mod-pivot-c-g', 'Pivot-chord modulation from C to G', 'pivot modulation', 'C', ['Cmaj7', 'Em7', 'Am7', 'D7', 'Gmaj7'], BERKLEE + 'chapter on modulation (pivot chords)', 'Em7 is iii of C and vi of G: it belongs to both keys and pivots into the ii–V–I in G.', {
    keys: ['C major', null, 'G major', 'G major', 'G major'], romans: ['Imaj7', null, 'IIm7', 'V7', 'Imaj7'], marks: ['iiV:2-3', 'resolve:3-4'],
  }),
  mk('mod-to-relative-minor', 'ii–V–I in C then ii–V–i in A minor', 'relative minor', 'C', ['Dm7', 'G7', 'Cmaj7', 'Bm7b5', 'E7b9', 'Am7'], LEVINE + 'chapter on ii–V–I in major and minor', 'The tonic of C is followed by a minor ii–V–i to the relative minor.', {
    keys: ['C major', 'C major', 'C major', 'A minor', 'A minor', 'A minor'], romans: ['IIm7', 'V7', 'Imaj7', 'IIm7♭5', 'V7♭9', 'Im7'], marks: ['iiV:0-1', 'resolve:1-2', 'iiV:3-4', 'resolve:4-5'],
  }),
  mk('mod-to-relative-major', 'ii–V–i in A minor then ii–V–I in C', 'relative major', 'Am', ['Bm7b5', 'E7b9', 'Am7', 'Dm7', 'G7', 'Cmaj7'], LEVINE + 'chapter on ii–V–I in major and minor', 'A minor cadence, then Am7 turns into the vi of C and a major cadence follows.', {
    keys: ['A minor', 'A minor', null, 'C major', 'C major', 'C major'], romans: ['IIm7♭5', 'V7♭9', null, 'IIm7', 'V7', 'Imaj7'], marks: ['iiV:0-1', 'resolve:1-2', 'iiV:3-4', 'resolve:4-5'],
  }),

  // ───────────── line clichés and pedals ─────────────
  mk('cliche-minor-cm', 'Minor line cliché on C', 'line cliché', 'Cm', ['Cm', 'Cm(maj7)', 'Cm7', 'Cm6'], W('Line_cliché'), 'The root stays; one inner voice falls by half steps: C, B, B♭, A.', {
    romans: ['Im', 'Im(maj7)', 'Im7', 'Im6'], marks: ['cliche:0-3'],
  }),
  mk('cliche-minor-resolve-am', 'Line cliché on A minor and on to the cadence', 'line cliché', 'Am', ['Am', 'Am(maj7)', 'Am7', 'Am6', 'Dm7', 'E7', 'Am'], W('Line_cliché'), 'The same cliché, then iv–V7–i.', {
    romans: ['Im', 'Im(maj7)', 'Im7', 'Im6', 'IVm7', 'V7', 'Im'], marks: ['cliche:0-3', 'resolve:5-6'],
  }),
  mk('cliche-major-aug-c', 'Rising line cliché on a major chord', 'line cliché', 'C', ['C', 'C+', 'C6', 'C7', 'Fmaj7'], W('Line_cliché'), 'The fifth rises by half steps: G, G♯, A, B♭; the C7 then leads to IV.', {
    romans: ['I', 'I+', 'I6', 'V7/IV', 'IVmaj7'], marks: ['cliche:0-3', 'resolve:3-4'],
  }),
  mk('pedal-dominant-c', 'Dominant pedal', 'pedal point', 'C', ['C/G', 'Dm7/G', 'G7', 'Cmaj7'], W('Pedal_point'), 'The bass holds G while the upper chords change; it ends on the tonic.', {
    romans: [null, null, 'V7', 'Imaj7'], marks: ['pedal:0-2', 'resolve:2-3'],
  }),
  mk('pedal-tonic-c', 'Tonic pedal', 'pedal point', 'C', ['C', 'Dm7/C', 'Fmaj7/C', 'G7/C', 'C'], W('Pedal_point'), 'The bass holds C while the chords above it move away and back.', {
    romans: ['I', null, null, null, 'I'], marks: ['pedal:0-4'],
  }),

  // ───────────── suspended and altered dominants ─────────────
  mk('sus-dominant-c', 'V7sus4 then V7 in C', 'sus dominant', 'C', ['Dm7', 'G7sus4', 'G7', 'Cmaj7'], LEVINE + 'chapter on sus chords', 'The suspended dominant (a ii/V hybrid) resolves into the plain dominant, then home.', {
    beats: [0, 4, 6, 8], romans: ['IIm7', 'V7sus4', 'V7', 'Imaj7'], marks: ['iiV:0-1', 'resolve:2-3'],
  }),
  mk('sus-dominant-direct-c', 'V7sus4 straight to I', 'sus dominant', 'C', ['Dm7', 'G7sus4', 'Cmaj7'], LEVINE + 'chapter on sus chords', 'The sus dominant does the work of the V and resolves down a fifth.', {
    romans: ['IIm7', 'V7sus4', 'Imaj7'], marks: ['resolve:1-2'],
  }),
  mk('sus-dominant-minor-cm', 'V7sus4 – V7♭9 in C minor', 'sus dominant', 'Cm', ['Dm7b5', 'G7sus4', 'G7b9', 'Cm7'], LEVINE + 'chapter on sus chords', 'In minor the sus is followed by the altered dominant.', {
    beats: [0, 4, 6, 8], romans: ['IIm7♭5', 'V7sus4', 'V7♭9', 'Im7'], marks: ['resolve:2-3'],
  }),
  mk('alt-dominant-c', 'V7alt in a major ii–V–I', 'altered dominant', 'C', ['Dm7', 'G7alt', 'Cmaj7'], LEVINE + 'chapter on the altered scale', 'An altered dominant is still a V7: it resolves down a fifth.', {
    romans: ['IIm7', 'V7alt', 'Imaj7'], marks: ['iiV:0-1', 'resolve:1-2'],
  }),
  mk('alt-dominant-minor-cm', 'V7alt in a minor ii–V–i', 'altered dominant', 'Cm', ['Dm7b5', 'G7alt', 'Cm7'], LEVINE + 'chapter on the altered scale', 'The altered dominant in minor.', {
    romans: ['IIm7♭5', 'V7alt', 'Im7'], marks: ['iiV:0-1', 'resolve:1-2'],
  }),
]
