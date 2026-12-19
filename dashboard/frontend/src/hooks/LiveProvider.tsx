import { useEffect, useMemo, useReducer, type ReactNode } from 'react'
import { api } from '@/lib/api'
import type { AutomationSettings, DeviceStatus, LiveMessage, LogEntry } from '@/lib/types'
import { LiveContext, type LiveState } from './live-context'

const LIVE_WINDOW_S = 60 * 60
const MAX_LOGS = 50

type Action =
  | LiveMessage
  | { type: 'connected'; value: boolean }
  | { type: 'logs'; data: LogEntry[] }

const initial: LiveState = {
  connected: false, reading: null, assessment: null, status: null, settings: null, liveReadings: [], logs: [],
}

function reducer(state: LiveState, action: Action): LiveState {
  switch (action.type) {
    case 'connected':
      return { ...state, connected: action.value }
    case 'snapshot':
      return { ...state, ...action.data }
    case 'reading': {
      const { reading, assessment } = action.data
      const cutoff = reading.ts - LIVE_WINDOW_S
      const liveReadings = [...state.liveReadings.filter((r) => r.ts >= cutoff), reading]
      return { ...state, reading, assessment, liveReadings }
    }
    case 'status':
      return { ...state, status: action.data }
    case 'settings':
      return { ...state, settings: action.data }
    case 'log':
      if (state.logs.some((l) => l.id === action.data.id)) return state
      return { ...state, logs: [action.data, ...state.logs].slice(0, MAX_LOGS) }
    case 'logs':
      return { ...state, logs: action.data }
  }
}

export function LiveProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, initial)

  useEffect(() => {
    let ws: WebSocket | null = null
    let retry: ReturnType<typeof setTimeout> | undefined
    let delay = 1000
    let disposed = false

    const connect = () => {
      const proto = location.protocol === 'https:' ? 'wss' : 'ws'
      ws = new WebSocket(`${proto}://${location.host}/ws`)
      ws.onopen = () => {
        delay = 1000
        dispatch({ type: 'connected', value: true })
        api.logs({ limit: MAX_LOGS, offset: 0 }).then((p) => dispatch({ type: 'logs', data: p.items })).catch(() => {})
      }
      ws.onmessage = (e) => dispatch(JSON.parse(e.data) as LiveMessage)
      ws.onclose = () => {
        dispatch({ type: 'connected', value: false })
        if (!disposed) {
          retry = setTimeout(connect, delay)
          delay = Math.min(delay * 2, 10000)
        }
      }
    }
    connect()
    return () => {
      disposed = true
      clearTimeout(retry)
      ws?.close()
    }
  }, [])

  const value = useMemo(
    () => ({
      ...state,
      setStatus: (data: DeviceStatus) => dispatch({ type: 'status', data }),
      setSettings: (data: AutomationSettings) => dispatch({ type: 'settings', data }),
    }),
    [state],
  )
  return <LiveContext.Provider value={value}>{children}</LiveContext.Provider>
}
