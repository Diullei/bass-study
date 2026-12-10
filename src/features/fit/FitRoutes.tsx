import { Navigate, Route, Routes } from 'react-router'
import { FitPage } from './FitPage'
import { FIT_PATH } from './state'

/** Everything under /fit. */
export function FitRoutes() {
  return (
    <Routes>
      <Route index element={<FitPage />} />
      <Route path="*" element={<Navigate to={FIT_PATH} replace />} />
    </Routes>
  )
}
