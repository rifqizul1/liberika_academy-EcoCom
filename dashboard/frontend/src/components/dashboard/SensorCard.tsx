import type { LucideIcon } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { LEVEL_STYLE } from '@/lib/status'
import type { DisplayLevel } from '@/lib/types'
import { cn } from '@/lib/utils'
import { LevelBadge } from './LevelBadge'

interface Props {
  label: string
  icon: LucideIcon
  value: number | null
  unit: string
  level: DisplayLevel
  scale: [number, number]
  band: readonly [number, number]
  accent: string // CSS colour for the icon tile
}

/** Big-number sensor card with a scale bar showing where the value sits relative to the optimal band. */
export function SensorCard({ label, icon: Icon, value, unit, level, scale, band, accent }: Props) {
  const [lo, hi] = scale
  const pct = (v: number) => `${Math.min(100, Math.max(0, ((v - lo) / (hi - lo)) * 100))}%`
  const offline = level === 'offline'
  return (
    <Card className="gap-3 p-4 sm:p-5">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-xl" style={{ background: `color-mix(in srgb, ${accent} 12%, white)`, color: accent }}>
            <Icon className="size-[18px]" />
          </div>
          <span className="truncate text-sm font-medium text-muted-foreground">{label}</span>
        </div>
        <LevelBadge level={level} className="hidden sm:inline-flex" />
      </div>
      <div className={cn('flex items-baseline gap-1', offline && 'text-muted-foreground')}>
        <span className="tabular text-3xl font-semibold tracking-tight sm:text-4xl">{value === null ? '--' : value.toFixed(1)}</span>
        <span className="text-base font-medium text-muted-foreground">{unit}</span>
      </div>
      <LevelBadge level={level} className="w-fit sm:hidden" />
      <div className="space-y-1.5">
        <div className="relative h-1.5 rounded-full bg-muted" aria-hidden>
          <div className="absolute inset-y-0 rounded-full bg-primary/20" style={{ left: pct(band[0]), right: `calc(100% - ${pct(band[1])})` }} />
          {value !== null && (
            <div
              className={cn('absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-card', LEVEL_STYLE[level].dot)}
              style={{ left: pct(value) }}
            />
          )}
        </div>
        <div className="text-[11px] text-muted-foreground">
          Optimal {band[0]}–{band[1]} {unit}
        </div>
      </div>
    </Card>
  )
}
