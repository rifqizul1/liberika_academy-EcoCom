import { useEffect, useMemo, useState } from 'react'
import { api } from '@/lib/api'
import type { History, RangeKey, Reading } from '@/lib/types'
import { useLive } from './live-context'

/** Stored history for a range, extended with live readings that arrived after it was fetched. */
export function useHistory(range: RangeKey, refreshMs = 60_000) {
  const { liveReadings } = useLive()
  const [history, setHistory] = useState<History | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    const load = () =>
      api.history(range)
        .then((h) => { if (!cancelled) { setHistory(h); setError(null) } })
        .catch((e: Error) => { if (!cancelled) setError(e.message) })
    load()
    const id = setInterval(load, refreshMs)
    return () => { cancelled = true; clearInterval(id) }
  }, [range, refreshMs])

  const points = useMemo<Reading[]>(() => {
    if (!history) return []
    const tail = liveReadings.filter((r) => r.ts > history.end)
    const cutoff = (tail.at(-1)?.ts ?? history.end) - (history.end - history.start)
    return [...history.points.filter((p) => p.ts >= cutoff), ...tail]
  }, [history, liveReadings])

  return { history, points, error, loading: !history && !error }
}
