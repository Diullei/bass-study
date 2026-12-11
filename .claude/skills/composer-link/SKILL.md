---
name: composer-link
description: Read, explain, change or create a piece of the Bass Study composer through its link (http://…/fit?mode=compose&song=…&a=…). The whole piece (title, key, meter, tempo, notes, ties, rests, repeat signs, chord symbols) and its arrangement settings live in the address as base64. Use when the user pastes a composer link and asks what is in it, asks to add chords, voicings, an arrangement, a bass line or any change to it, or asks for a new link; and before changing the link format in code.
---

# The composer link

The composer (section VIII, "Chord Fitter", mode "Compose a bass part") keeps the piece in the address.
Open the link and the piece is on the page; every change on the page rewrites the address (after 0.5 s).
So the link **is** the state: to give the user a changed piece, **always hand back a new full link**.
The user cannot see a change you only describe.

```
http://127.0.0.1:5191/fit?mode=compose&song=<base64url>&a=<arrangement>
```

- The dev server address is whatever runs (`npx vite`, port 5191 in this repo's sessions). The deployed site has the same path under its GitHub Pages base.
- Opening a link puts the piece **on the desk, not saved** ("● not saved" next to the title). It goes on the user's shelf (♫ Pieces, localStorage) only when they click **Save** (Ctrl+S). If the same piece is already on the shelf, it opens as that piece, "✓ saved".
- `p=<id>` in the address names the shelf piece the desk belongs to (the page adds it). Leave it out of links you make: on another browser the id means nothing, and a link without it is matched to the shelf by its content.
- The user can also paste a link, the `song=` code alone, the text inside the code (the `~` fields) or the JSON of `decode` into **Load…** on the page. If the desk has unsaved changes the page asks before replacing them.

## The tool: `scripts/song-url.mjs`

Do not decode or encode by hand. Use the script in this skill (plain Node, no build):

```sh
S=.claude/skills/composer-link/scripts/song-url.mjs
node $S text   '<link>'            # one bar a line, in note names: read it fast
node $S decode '<link>' > p.json   # the piece as JSON, to edit
node $S encode p.json              # the new link (stdin with "-"; --base <origin+path> for another host)
```

`text` reads like this (`@beat:`, `+` = notes struck together, `~` = tied to the next note, `[..]` = chord symbol, `|:` `:|` = repeats, `[1.` `[2.` = the bar is in the 1st / 2nd ending):

```
bar  2  @1:[Am7] A2+E3+G3+C4~h.  @4:C4~e  @4.5:[D9sus4] A2~+D3~+G3~+C4~e
```

Work in the scratchpad, not in the repo. After `encode`, decode the new link once with `text` and read it back.

## The format (src/features/fit/compose/song.ts: `encodeSong`, `decodeSong`, `cleanSong`)

`song=` is base64url (`+`→`-`, `/`→`_`, no `=`) of UTF-8 text: nine fields joined by `~`.

| # | Field | Example | Notes |
|---|---|---|---|
| 1 | title | `Autumn Leaves` | no `~`; at most 80 chars |
| 2 | meter | `4/4` | top 2,3,4,5,6,7,9,12 · bottom 4 or 8 |
| 3 | tempo | `96` | quarter notes a minute, 30–300 |
| 4 | bars | `8` | 1–64 |
| 5 | key signature | `G`, `Em`, `Bb` | one of C G D A E B F# F Bb Eb Ab Db Gb Am Em Bm F#m C#m Dm Gm Cm Fm Bbm Ebm |
| 6 | notes | `12.12.2.0.3_48.48.0.0.4.1` | `_`-joined; each `t.d.letter.acc.octave[.1]` |
| 7 | chords | `48.Am7_90.D9sus4` | `_`-joined; each `t.symbol` (symbol: no `_` or `~`, max 24 chars) |
| 8 | rests | `0.12` | `_`-joined; each `t.d` |
| 9 | repeats | `1!3!3!4` | four `!`-joined lists of bars (from 0, `.`-joined): `|:` at the start · `:|` at the end · 1st ending · 2nd ending. `!!!` = none. Older links have only the first two |

Older links have only the first 7 or 8 fields: missing fields mean "none".

**Time** is in ticks: **12 to the quarter note**. 16th 3 · triplet 8th 4 · 8th 6 · dotted 8th 9 · triplet quarter 8 · quarter 12 · dotted quarter 18 · half 24 · dotted half 36 · whole 48. A bar is `ts[0] * 48 / ts[1]` ticks (4/4 = 48, 3/4 = 36, 6/8 = 36). `t` counts from the start of the piece: bar b (from 0), beat k (from 0) of 4/4 is `48*b + 12*k`.

**A note**: `letter` 0–6 = C D E F G A B · `acc` −2..2 (−1 flat, 1 sharp) · `octave` scientific (C4 = middle C, MIDI = 12·(octave+1) + natural + acc). The JSON of the script writes it as `"note": "F#3"`. Spelling is kept as written: F♯ and G♭ are different notes on the page. Accidentals are absolute, not relative to the key: in G, an F♯ is written `F#3`, never `F3`.

**Pitches are as they sound** (no octave transposition). Open strings: B0 E1 A1 D2 G2 C3 (MIDI 23 28 33 38 43 48); the neck has 24 frets. The bass-clef staff has G2 on its bottom line. A melody for chord-melody playing sits around E2–C4.

**Chords of notes**: notes with the same `t` are struck together. Give them the same `d`.

**Ties** (`.1` at the end of a note): a curve to the note(s) that start exactly where it ends (`t+d`). The same pitch there = a tie (one longer sound, also over a barline); another pitch = a slur (drawn only). To hold a note over a barline or over a chord change, split it into tied pieces. Each tied voice needs its own `.1`.

**Rests** are only the silences the composer wrote on purpose (drawn in ink). Every gap with no note and no written rest is drawn as a pencil rest anyway, so leave gaps if you like. A written rest that overlaps a note is dropped when the piece is read.

**Repeats**: `|:` at the start of bar a, `:|` at the end of bar b. Playback plays each repeat once more; a `:|` with no `|:` before it goes back to the start.

**Endings** (volta brackets): bars in the 1st-ending list are played only the first time, bars in the 2nd-ending list only the second time. Put the `:|` on the last bar of the 1st ending, and the 2nd ending on the bars right after it. A bar is in one list at most. Example, 6 bars `|: A B [1. C :| [2. D E`: open `1`, close `3`, ending1 `3`, ending2 `4` plays bars 0 1 2 3 1 2 4 5.

## Rules the page enforces (`cleanSong`), so the link must obey them

- A note must start inside the piece (`0 ≤ t < bars × barTicks`); a note running past the end is cut. **Do not let a note run over a barline**: the editor never writes one; use tied notes instead.
- Use only the tick lengths of the table above (the editor and the score only know those).
- Unknown key names fall back to C; a bad meter falls back to 4/4. Check fields 2 and 5.
- Ids are not in the link: the page numbers everything again.

## The arrangement settings: `a=`

`a=fill.every.style.notes.open.top.band`, for example `a=0.0.f.4.1.1.none`:

| Part | Meaning |
|---|---|
| fill | `1` = the arranger adds chord tones under the written notes where a chord starts; `0` = only the written notes sound |
| every | `1` = complete the chord under every written note (chord-melody) |
| style | `f` full · `s` shell (root, 3rd, 7th) · `r` rootless (3rd, 7th, colours) |
| notes | most notes at once, 2–6 |
| open | `1` = open strings allowed |
| top | `1` = the written line stays the top voice |
| band | `none` · `swing` · `bossa` (comping rhythm and drums in playback) |

When you write the voicings yourself, send `a=0.0.f.4.1.1.none` so the page plays exactly your notes.
Not in the link (the user's own notebook settings): bass type, tuning, hand size, left-handed. The page fits the notes to them.

## Writing for this composer

- **Chord symbols** are read by `src/theory/chordParse.ts` (`parseChord`): `Am7`, `D9sus4`, `Ab7#11`, `F#m7b5`, `Bb/D`, `Em6/9`, `EmMaj7`, `C7alt`, `G13b9`. A symbol it cannot read shows red with a wavy underline. If unsure, check with the parser (bundle a small test with `npx rolldown file.ts -o out.mjs --format esm` and run it with node).
- **Playable**: the arranger (`src/features/fit/compose/arrange.ts`, `arrange(song, opts)`) puts every note on a string and fret; `where.get(noteId)` is empty for a note it cannot place (the score shows a `?` in the tab). For a voicing you wrote, check that no note is lost, and that one shape stays inside one hand span (about 4–5 frets, or a barre).
- **Keep the user's melody**: when you add harmony under a melody, the top voice at every moment must still be the melody, with the same rhythm. When a chord changes under a held melody note, split that note into tied pieces. Check by reading the top note of each `t` back with `text`.
- **Copyright**: do not write the melody of a published song into a piece yourself. Chord changes, voicings and arrangements under a melody that the user entered are fine.

## Checking a link in the app

Open it in the Cadence browser when the session has one (`cadence browser run - --port "$CADENCE_PORT" --session fit`), wait ~2 s, then count `svg[aria-label*="bars in"] ellipse` (note heads) and `text[class*=tabLost]` (notes with no place on the neck, should be 0), and take a screenshot of `section[class*='sheet']`.

## The other modes of /fit (same page, other parameters)

- Fit a chord: `/fit?c=<chord>&w=<from>-<to>` (the hand window in frets), optional `v` voicing, `r` root, `n` density, `m` max notes, `o` open strings 1/0, `k` clarity 1/0, `x` strings kept out. See `src/features/fit/state.ts` (`toQuery`, `fromQuery`).
- Name the notes: `/fit?mode=name&s=<fret per string, low to high, "-"-joined, x = not played>`, e.g. `s=x-3-5-4-x`.

## When the format changes

The script mirrors `encodeSong`/`decodeSong`. If you add a field there, add it at the end (older links must still open), add it to the script and to the table above, and check a round trip: `decode` then `encode` must give the same link.
