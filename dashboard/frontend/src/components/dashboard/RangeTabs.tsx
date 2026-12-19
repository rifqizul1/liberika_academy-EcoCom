import type { RangeKey } from '@/lib/types'
import { cn } from '@/lib/utils'

export const RANGE_OPTIONS: { key: RangeKey; label: string }[] = [
  { key: '1h', label: '1 h' },
  { key: '6h', label: '6 h' },
  { key: '12h', label: '12 h' },
  { key: '24h', label: '24 h' },
  { key: '7d', label: '7 d' },
]

export function RangeTabs({ value, onChange }: { value: RangeKey; onChange: (r: RangeKey) => void }) {
  return (
    <div role="radiogroup" aria-label="Time range" className="inline-flex w-full rounded-xl bg-muted p-1 sm:w-auto">
      {RANGE_OPTIONS.map((r) => (
        <button
          key={r.key}
          role="radio"
          aria-checked={value === r.key}
          onClick={() => onChange(r.key)}
          className={cn(
            'flex-1 rounded-lg px-3.5 py-1.5 text-sm font-medium transition-colors sm:flex-none',
            value === r.key ? 'bg-card font-semibold text-primary shadow-sm ring-1 ring-primary/25' : 'text-muted-foreground hover:text-foreground',
          )}
        >
          {r.label}
        </button>
      ))}
    </div>
  )
}
