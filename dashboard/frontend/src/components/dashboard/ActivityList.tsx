import { Cpu, Droplets, Fan, Info, Settings2, Thermometer, type LucideIcon } from 'lucide-react'
import { fmtTimeSec, fmtDateTime } from '@/lib/format'
import type { LogCategory, LogEntry, LogLevel } from '@/lib/types'
import { cn } from '@/lib/utils'

export const CATEGORY: Record<LogCategory, { label: string; icon: LucideIcon }> = {
  sensor: { label: 'Sensor', icon: Thermometer },
  motor: { label: 'Motor', icon: Fan },
  pump: { label: 'Pump', icon: Droplets },
  config: { label: 'Config', icon: Settings2 },
  connection: { label: 'Connection', icon: Cpu },
  system: { label: 'System', icon: Info },
}

export const LOG_LEVEL_STYLE: Record<LogLevel, { label: string; tile: string; text: string }> = {
  info: { label: 'Info', tile: 'bg-muted text-muted-foreground', text: 'text-muted-foreground' },
  warning: { label: 'Warning', tile: 'bg-warning/15 text-amber-700', text: 'text-amber-700' },
  error: { label: 'Error', tile: 'bg-destructive/10 text-red-600', text: 'text-red-600' },
}

export function LogIcon({ entry }: { entry: LogEntry }) {
  const Icon = CATEGORY[entry.category].icon
  return (
    <div className={cn('flex size-8 shrink-0 items-center justify-center rounded-lg', LOG_LEVEL_STYLE[entry.level].tile)}>
      <Icon className="size-4" />
    </div>
  )
}

export function ActivityList({ logs, limit = 8, fullDate = false }: { logs: LogEntry[]; limit?: number; fullDate?: boolean }) {
  if (!logs.length) return <div className="py-8 text-center text-sm text-muted-foreground">No activity yet</div>
  return (
    <ul className="divide-y">
      {logs.slice(0, limit).map((l) => (
        <li key={l.id} className="flex items-start gap-3 py-2.5">
          <LogIcon entry={l} />
          <div className="min-w-0 flex-1">
            <div className="text-sm leading-snug break-words">{l.message}</div>
            <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-muted-foreground">
              <span className="tabular">{fullDate ? fmtDateTime(l.ts) : fmtTimeSec(l.ts)}</span>
              <span>·</span>
              <span>{CATEGORY[l.category].label}</span>
              {l.level !== 'info' && (
                <span className={cn('font-semibold', LOG_LEVEL_STYLE[l.level].text)}>· {LOG_LEVEL_STYLE[l.level].label}</span>
              )}
            </div>
          </div>
        </li>
      ))}
    </ul>
  )
}
