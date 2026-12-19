// Mirrors backend/app/schemas.py
export type Actuator = 'motor' | 'pump'
export type Mode = 'auto' | 'manual'
/** Motor work profile; the blade is swapped by hand to match. */
export type Profile = 'stir' | 'chop'
export type Level = 'normal' | 'warning' | 'critical'
/** Display level: sensor level, `unavailable` when that sensor sends no value, `offline` when the device is disconnected. */
export type DisplayLevel = Level | 'unavailable' | 'offline'
export type LogCategory = 'sensor' | 'motor' | 'pump' | 'config' | 'connection' | 'system'
export type LogLevel = 'info' | 'warning' | 'error'
export type RangeKey = '1h' | '6h' | '12h' | '24h' | '7d'

export interface Reading {
  ts: number
  /** null = sensor not fitted / not reporting */
  temperature: number | null
  moisture: number | null
}

export interface Assessment {
  temperature: Level | null
  moisture: Level | null
  overall: Level
  summary: string
}

export interface ActuatorStatus {
  on: boolean
  mode: Mode
  trigger: Mode | null
  started_at: number | null
  ends_at: number | null
  next_auto_at: number | null
  /** Motor work profile of the current run; null when not running. */
  profile: Profile | null
}

export interface DeviceStatus {
  online: boolean
  source: 'mock' | 'mqtt'
  last_seen: number | null
  motor: ActuatorStatus
  pump: ActuatorStatus
}

export interface AutomationSettings {
  pump: { auto: boolean; moisture_threshold: number; run_s: number; wait_min: number }
  motor: { auto: boolean; interval_min: number; run_s: number; stir_speed: number; chop_speed: number }
}

export interface LogEntry {
  id: number
  ts: number
  category: LogCategory
  level: LogLevel
  message: string
}

export interface Stat {
  min: number
  max: number
  avg: number
}

export interface History {
  range: RangeKey
  start: number
  end: number
  bucket_s: number
  points: Reading[]
  stats: { count: number; temperature: Stat | null; moisture: Stat | null }
}

export interface Page<T> {
  total: number
  items: T[]
}

export interface Snapshot {
  reading: Reading | null
  assessment: Assessment | null
  status: DeviceStatus
  settings: AutomationSettings
}

export type LiveMessage =
  | { type: 'snapshot'; data: Snapshot }
  | { type: 'reading'; data: { reading: Reading; assessment: Assessment } }
  | { type: 'status'; data: DeviceStatus }
  | { type: 'settings'; data: AutomationSettings }
  | { type: 'log'; data: LogEntry }

/** Safety limits; keep in sync with backend/app/config.py. */
export const MAX_RUN_S: Record<Actuator, number> = { motor: 600, pump: 60 }
