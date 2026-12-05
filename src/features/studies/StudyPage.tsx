import { useEffect, useMemo, useState } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router'
import { useHandSize } from '../../state/prefs'
import { KEYS as STORE, store } from '../../state/storage'
import { Button, Notebook, PageTitle, Section, Segmented, Select, UnitLabel, cx, type OptionGroup } from '../../ui'
import { NotebookHeader } from '../shell/NotebookHeader'
import { Along } from '../chords/Along'
import { CHAPTERS } from '../chords/chapters'
import { ChapterRef, CText } from '../chords/CText'
import { LAYERS, voiceLead } from '../chords/finder'
import { useFingers } from '../chords/fingers'
import { keyLabel, progById, progIn } from '../chords/progressions'
import { info, shapeBar } from '../chords/render'
import { PenKey, ShapeCard } from '../chords/Shapes'
import { useClip } from '../chords/sound'
import { TuningNote } from '../chords/TuningNote'
import { STEPS, STUDIES, studyById, type Study } from './studies'
import { STUDIES_PATH, studyPath } from './paths'
import { useStudyKeys } from './progress'
import c from '../chords/Chords.module.css'
import s from './Studies.module.css'

/** The twelve keys, each a fourth above the last: the order to practise them in. */
const CYCLE = ['C', 'F', 'B♭', 'E♭', 'A♭', 'D♭', 'F♯', 'B', 'E', 'A', 'D', 'G']
const PLACES = [
  { value: '5', label: 'low' },
  { value: '9', label: 'middle' },
  { value: '14', label: 'high' },
]

/** /studies/:id — one study. */
export function StudyPage() {
  const { id = '' } = useParams()
  const S = studyById(id)
  useEffect(() => {
    if (S) store(STORE.studiesCurrent, S.id)
  }, [S])
  if (!S) return <Navigate to={STUDIES_PATH} replace />
  return <StudyView key={S.id} S={S} />
}

function StudyView({ S }: { S: Study }) {
  const navigate = useNavigate()
  const [hand] = useHandSize()
  const F = useFingers()
  const P = useClip<number>()
  const K = useStudyKeys()
  const [key, setKey] = useState('C')
  const [around, setAround] = useState(String(S.around ?? 9))
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [])
  const n = STUDIES.indexOf(S) + 1
  const prev = STUDIES[n - 2]
  const next = STUDIES[n]
  const p = progById(S.prog)!
  const played = K.keysOf(S.id)
  const out = useMemo(() => {
    const bars = progIn(p, key)
    const V = voiceLead(bars.flat(), S.layer, 'auto', +around, S.style ?? 'near', hand)
    let k = 0
    const text = bars.map((b) => b.map(() => V[k++]).map((v) => `${v.sym}:${v.shape}`).join(' ')).join(' | ')
    // one card per chord as it comes in the progression; a chord repeated in the next bar is the same card
    const cards = V.filter((v, i) => i === 0 || v.sym !== V[i - 1].sym || v.shape !== V[i - 1].shape)
    return { text, cards: cards.map((v) => info(v.sym, v.shape)) }
  }, [p, key, S, around, hand])
  const fings = F.seq(out.cards)
  const hear = (i: number) => (P.playing && P.cue === i ? P.stop() : P.once([shapeBar(out.cards[i], 'roll', 3, i, true)], 72))
  const step = (d: number) => setKey(CYCLE[(CYCLE.indexOf(key) + d + 12) % 12])
  const layer = LAYERS.find((l) => l.value === S.layer)!
  const groups: OptionGroup[] = STEPS.map((st, si) => ({
    label: `${si + 1}. ${st.title}`,
    options: st.studies.map((x) => ({ value: x.id, label: `${STUDIES.indexOf(x) + 1}. ${x.title}` })),
  }))
  const unit = STEPS.findIndex((st) => st.studies.includes(S))
  return (
    <Notebook>
      <NotebookHeader section="Studies">
        <Button icon size="sm" title="Previous study" disabled={!prev} onClick={() => prev && navigate(studyPath(prev.id))}>
          ◀
        </Button>
        <Select className={c.picker} aria-label="Study" value={S.id} groups={groups} onChange={(v) => navigate(studyPath(v))} />
        <Button icon size="sm" title="Next study" disabled={!next} onClick={() => next && navigate(studyPath(next.id))}>
          ▶
        </Button>
      </NotebookHeader>
      <main>
        <Section>
          <UnitLabel>
            {unit + 1}. {STEPS[unit].title} · {layer.label.toLowerCase()}
          </UnitLabel>
          <PageTitle number={`${n}.`}>{S.title}</PageTitle>
          <dl className={s.brief}>
            <dt>Play</dt>
            <dd>
              <CText text={S.play} />
            </dd>
            <dt>Watch</dt>
            <dd>
              <CText text={S.watch} />
            </dd>
            <dt>Read</dt>
            <dd>
              {S.ch.map((id) => (
                <ChapterRef key={id} n={CHAPTERS.findIndex((x) => x.id === id) + 1} />
              ))}{' '}
              <span className={s.pencil}>if the idea is not clear</span>
            </dd>
          </dl>
          <TuningNote />
        </Section>

        <Section>
          <div className={s.keyBar}>
            <Button size="sm" variant="pencil" onClick={() => step(-1)} aria-label="Previous key (a fourth down)">
              ◀
            </Button>
            <Select aria-label="Key" value={key} options={CYCLE.map((k) => ({ value: k, label: `${keyLabel(p, k)}${played.includes(k) ? ' ✓' : ''}` }))} onChange={setKey} />
            <Button size="sm" variant="pencil" onClick={() => step(1)} aria-label="Next key (a fourth up)">
              ▶
            </Button>
            <Segmented label="Where on the neck" value={around} options={PLACES} onChange={setAround} />
            <Button size="sm" variant={played.includes(key) ? 'ink' : 'default'} onClick={() => K.toggle(S.id, key)}>
              {played.includes(key) ? `✓ played in ${keyLabel(p, key)}` : `mark ${keyLabel(p, key)} as played`}
            </Button>
          </div>
          <div className={s.keyDots} aria-label={`${played.length} of 12 keys played`}>
            {CYCLE.map((k) => (
              <button key={k} type="button" className={cx(s.keyDot, k === key && s.keyDotOn, played.includes(k) && s.keyDotDone)} onClick={() => setKey(k)} title={keyLabel(p, k)}>
                {keyLabel(p, k, true)}
              </button>
            ))}
          </div>
        </Section>

        <Section>
          <p className={s.chart}>
            {progIn(p, key).map((b, i) => (
              <span key={i} className={s.bar}>
                {b.join('  ')}
              </span>
            ))}
          </p>
          <PenKey />
          <div className={c.cards}>
            {out.cards.map((I, i) => (
              <ShapeCard key={`${key}${i}${I.shape}`} I={I} compact sf={fings[i]} on={P.cue === i} active={P.cue === i} onPlay={() => hear(i)} />
            ))}
          </div>
        </Section>

        <Section>
          <Along key={out.text} title={`${S.title} in ${keyLabel(p, key)}`} bars={out.text} pattern={S.pattern ?? 'split'} tempo={S.tempo} noProg />
        </Section>

        <Section>
          <div className={s.nav}>
            {next ? (
              <Button variant="ink" onClick={() => navigate(studyPath(next.id))}>
                Study {n + 1}: {next.title} →
              </Button>
            ) : (
              <Link to={STUDIES_PATH}>Back to the list</Link>
            )}
          </div>
        </Section>
      </main>
    </Notebook>
  )
}

