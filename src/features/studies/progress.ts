import { useCallback, useEffect, useState } from 'react'
import { KEYS, load, store } from '../../state/storage'

const read = () => load<Record<string, string[]>>(KEYS.studies, {})

/** The keys played in each study, saved in this browser. */
export function useStudyKeys() {
  const [all, setAll] = useState(read)
  useEffect(() => {
    const on = (e: StorageEvent) => e.key === KEYS.studies && setAll(read())
    window.addEventListener('storage', on)
    return () => window.removeEventListener('storage', on)
  }, [])
  const toggle = useCallback((id: string, key: string) => {
    setAll((prev) => {
      const have = prev[id] ?? []
      const next = { ...prev, [id]: have.includes(key) ? have.filter((k) => k !== key) : [...have, key] }
      store(KEYS.studies, next)
      return next
    })
  }, [])
  return { all, toggle, keysOf: (id: string) => all[id] ?? [] }
}
