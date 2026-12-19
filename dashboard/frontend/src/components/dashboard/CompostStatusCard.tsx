import { Sprout } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { useNow } from '@/hooks/useNow'
import { fmtAgo } from '@/lib/format'
import { LEVEL_STYLE } from '@/lib/status'
import type { Assessment, DisplayLevel } from '@/lib/types'
import { cn } from '@/lib/utils'

const HEADLINE: Record<DisplayLevel, string> = {
  normal: 'Compost is healthy',
  warning: 'Compost needs attention',
  critical: 'Critical compost condition',
  unavailable: 'Waiting for sensor data',
  offline: 'Device disconnected',
}

export function CompostStatusCard({ assessment, level, lastSeen }: { assessment: Assessment | null; level: DisplayLevel; lastSeen: number | null }) {
  const now = useNow(5000)
  const s = LEVEL_STYLE[level]
  const Icon = s.icon
  const detail = level === 'offline'
    ? lastSeen ? `No data from the ESP32 since ${fmtAgo(lastSeen, now)}. Showing last known values.` : 'Waiting for the first reading from the ESP32.'
    : assessment?.summary ?? 'Waiting for data…'
  return (
    <Card className={cn('flex-row items-center gap-4 p-4 sm:p-5 ring-1', s.ring)}>
      <div className={cn('flex size-12 shrink-0 items-center justify-center rounded-2xl sm:size-14', s.bg, s.text)}>
        {level === 'normal' ? <Sprout className="size-6 sm:size-7" /> : <Icon className="size-6 sm:size-7" />}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="text-xs font-medium tracking-wide text-muted-foreground uppercase">Overall compost status</span>
          <span className={cn('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold', s.bg, s.text)}>
            <span className={cn('size-1.5 rounded-full', s.dot)} />
            {s.label}
          </span>
        </div>
        <div className="mt-0.5 text-lg font-semibold tracking-tight sm:text-xl">{HEADLINE[level]}</div>
        <div className="text-sm text-muted-foreground">{detail}</div>
      </div>
      {lastSeen && level !== 'offline' && (
        <div className="hidden shrink-0 text-right text-xs text-muted-foreground md:block">
          Last reading
          <div className="tabular text-sm font-medium text-foreground">{fmtAgo(lastSeen, now)}</div>
        </div>
      )}
    </Card>
  )
}
