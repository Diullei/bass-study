import { Link } from 'react-router'
import { KEYS, load } from '../../state/storage'
import { STUDIES, studyById } from './studies'
import { studyPath } from './paths'
import { useStudyKeys } from './progress'
import s from '../method/MethodSummary.module.css'

/** The line on the contents page: keys played across all studies, and where to continue. */
export function StudiesSummary() {
  const K = useStudyKeys()
  const total = STUDIES.length * 12
  const done = STUDIES.reduce((n, x) => n + K.keysOf(x.id).length, 0)
  const cur = studyById(load<string>(KEYS.studiesCurrent, '')) ?? STUDIES[0]
  return (
    <div className={s.summary}>
      <div className={s.progress} role="img" aria-label={`${done} of ${total} keys played`}>
        <span className={s.fill} style={{ width: `${Math.round((done / total) * 100)}%` }} />
      </div>
      <span className={s.count}>
        {done} of {total} keys
      </span>
      <Link className={s.go} to={studyPath(cur.id)}>
        {done ? 'Continue' : 'Start'}: {STUDIES.indexOf(cur) + 1}. {cur.title} →
      </Link>
    </div>
  )
}
