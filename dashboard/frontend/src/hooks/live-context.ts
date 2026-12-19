import { createContext, useContext } from 'react'
import type { Assessment, AutomationSettings, DeviceStatus, LogEntry, Reading } from '@/lib/types'

export interface LiveState {
  /** WebSocket to the backend is open */
  connected: boolean
  reading: Reading | null
  assessment: Assessment | null
  status: DeviceStatus | null
  settings: AutomationSettings | null
  /** Live readings received since the page loaded (rolling window) */
  liveReadings: Reading[]
  /** Most recent activity, newest first */
  logs: LogEntry[]
}

export interface LiveContextValue extends LiveState {
  /** Apply a status returned by a REST call immediately (WS will confirm). */
  setStatus: (s: DeviceStatus) => void
  setSettings: (s: AutomationSettings) => void
}

export const LiveContext = createContext<LiveContextValue | null>(null)

export function useLive(): LiveContextValue {
  const ctx = useContext(LiveContext)
  if (!ctx) throw new Error('useLive must be used inside <LiveProvider>')
  return ctx
}
