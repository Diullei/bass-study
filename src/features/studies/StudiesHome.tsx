import { Link, useNavigate } from 'react-router'
import { KEYS, load } from '../../state/storage'
import { Button, IndexEntry, IndexList, Lead, Notebook, PageTitle, Section, SectionTitle, StickyNote, UnitLabel } from '../../ui'
import { NotebookHeader } from '../shell/NotebookHeader'
import { CHAPTERS } from '../chords/chapters'
import { CText } from '../chords/CText'
import { LAYERS } from '../chords/finder'
import { TuningNote } from '../chords/TuningNote'
import { STEPS, STUDIES, studyById } from './studies'
import { studyPath } from './paths'
import { useStudyKeys } from './progress'
import s from './Studies.module.css'

/** /studies — the list of studies. */
export function StudiesHome() {
  const K = useStudyKeys()
  const navigate = useNavigate()
  const cur = studyById(load<string>(KEYS.studiesCurrent, '')) ?? STUDIES[0]
  return (
    <Notebook>
      <NotebookHeader section="Studies" />
      <main>
        <Section>
          <UnitLabel>Section VII · practice for the chord method</UnitLabel>
          <PageTitle>Progression Studies</PageTitle>
          <Lead>
            <CText text={`${STUDIES.length} real progressions, each with one voicing. Every chord has its own diagram, there is a play-along, and one click moves it to the next key. Each study says what to play, what to watch, and which chapter of the chord method explains it.`} />
          </Lead>
          <StickyNote title={K.keysOf(cur.id).length ? 'Continue' : 'Start here'} action={<Button variant="ink" onClick={() => navigate(studyPath(cur.id))}>Open study {STUDIES.indexOf(cur) + 1} →</Button>}>
            {cur.title}
          </StickyNote>
          <p className={s.how}>
            <b>How:</b> play the study in C until it runs without a stop, mark the key, press ▶ for the next key (a fourth up). Twelve keys is the goal; three a day is plenty.
          </p>
          <TuningNote />
        </Section>
        {STEPS.map((st, si) => (
          <Section key={st.title}>
            <SectionTitle>
              {si + 1}. {st.title}
            </SectionTitle>
            <IndexList>
              {st.studies.map((x) => {
                const keys = K.keysOf(x.id).length
                const ch = x.ch.map((id) => CHAPTERS.findIndex((c) => c.id === id) + 1).join(', ')
                return (
                  <IndexEntry
                    key={x.id}
                    number={`${STUDIES.indexOf(x) + 1}.`}
                    title={<Link to={studyPath(x.id)}>{x.title}</Link>}
                    meta={keys ? `${keys}/12 keys` : `${LAYERS.find((l) => l.value === x.layer)!.label.toLowerCase()} · Ch ${ch}`}
                  />
                )
              })}
            </IndexList>
          </Section>
        ))}
      </main>
    </Notebook>
  )
}
