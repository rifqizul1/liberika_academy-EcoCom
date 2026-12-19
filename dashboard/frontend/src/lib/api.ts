import type {
  Actuator, AutomationSettings, DeviceStatus, History, LogCategory, LogEntry, LogLevel, Mode, Page, Profile, RangeKey, Reading,
} from './types'

export class ApiError extends Error {}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response
  try {
    res = await fetch(path, { headers: { 'Content-Type': 'application/json' }, ...init })
  } catch {
    throw new ApiError('Cannot reach the EcoCom backend')
  }
  if (!res.ok) {
    const body = await res.json().catch(() => null)
    const detail = body?.detail
    const message = typeof detail === 'string' ? detail
      : Array.isArray(detail) ? detail.map((d) => d.msg).join(', ')
      : `Request failed (${res.status})`
    throw new ApiError(message)
  }
  return res.json() as Promise<T>
}

export function query(params: Record<string, string | number | null | undefined>): string {
  const q = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== '') q.set(k, String(v))
  const s = q.toString()
  return s ? `?${s}` : ''
}

export interface LogFilter {
  start?: number | null
  end?: number | null
  category?: LogCategory | null
  level?: LogLevel | null
  q?: string | null
}

export const api = {
  history: (range: RangeKey) => request<History>(`/api/sensors/history${query({ range })}`),
  readings: (p: { start?: number | null; end?: number | null; limit: number; offset: number }) =>
    request<Page<Reading>>(`/api/sensors/readings${query(p)}`),
  readingsExportUrl: (p: { start?: number | null; end?: number | null }) => `/api/sensors/export${query(p)}`,
  command: (actuator: Actuator, body: { action?: 'on' | 'off'; mode?: Mode; duration_s?: number; profile?: Profile }) =>
    request<DeviceStatus>(`/api/device/${actuator}`, { method: 'POST', body: JSON.stringify(body) }),
  saveSettings: (s: AutomationSettings) =>
    request<AutomationSettings>('/api/automation/settings', { method: 'PUT', body: JSON.stringify(s) }),
  logs: (f: LogFilter & { limit: number; offset: number }) => request<Page<LogEntry>>(`/api/logs${query({ ...f })}`),
  logsExportUrl: (f: LogFilter) => `/api/logs/export${query({ ...f })}`,
}
