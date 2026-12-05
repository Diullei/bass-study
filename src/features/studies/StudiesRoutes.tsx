import { Navigate, Route, Routes } from 'react-router'
import { StudiesHome } from './StudiesHome'
import { StudyPage } from './StudyPage'
import { STUDIES_PATH } from './paths'

/** Everything under /studies. */
export function StudiesRoutes() {
  return (
    <Routes>
      <Route index element={<StudiesHome />} />
      <Route path=":id" element={<StudyPage />} />
      <Route path="*" element={<Navigate to={STUDIES_PATH} replace />} />
    </Routes>
  )
}
