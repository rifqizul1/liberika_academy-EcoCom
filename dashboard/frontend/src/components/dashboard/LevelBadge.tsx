import { LEVEL_STYLE } from '@/lib/status'
import type { DisplayLevel } from '@/lib/types'
import { cn } from '@/lib/utils'

export function LevelBadge({ level, className }: { level: DisplayLevel; className?: string }) {
  const s = LEVEL_STYLE[level]
  const Icon = s.icon
  return (
    <span className={cn('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold', s.bg, s.text, className)}>
      <Icon className="size-3.5" />
      {s.label}
    </span>
  )
}
