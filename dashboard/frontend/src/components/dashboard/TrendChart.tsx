import { useId } from 'react'
import { Area, AreaChart, CartesianGrid, ReferenceArea, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Skeleton } from '@/components/ui/skeleton'
import { fmtDateTime, fmtDay, fmtTime } from '@/lib/format'
import type { Reading } from '@/lib/types'

export const METRIC = {
  temperature: { label: 'Temperature', unit: '°C', color: '#2E7D32' },
  moisture: { label: 'Moisture', unit: '%', color: '#1971C2' },
} as const
export type Metric = keyof typeof METRIC

interface Props {
  points: Reading[]
  metric: Metric
  band?: readonly [number, number]
  height?: number
  loading?: boolean
}

interface TipProps {
  active?: boolean
  payload?: { payload: Reading }[]
  metric: Metric
}

function ChartTooltip({ active, payload, metric }: TipProps) {
  if (!active || !payload?.length) return null
  const p = payload[0].payload
  const m = METRIC[metric]
  return (
    <div className="rounded-lg border bg-card px-3 py-2 text-xs shadow-md">
      <div className="text-muted-foreground">{fmtDateTime(p.ts)}</div>
      <div className="mt-0.5 flex items-center gap-1.5 font-semibold text-foreground">
        <span className="size-2 rounded-full" style={{ background: m.color }} />
        {p[metric]?.toFixed(1)} {m.unit}
      </div>
    </div>
  )
}

export function TrendChart({ points: all, metric, band, height = 220, loading }: Props) {
  const id = useId().replace(/:/g, '')
  const points = all.filter((p) => p[metric] !== null)
  const m = METRIC[metric]
  if (loading) return <Skeleton style={{ height }} className="w-full rounded-xl" />
  if (points.length < 2)
    return (
      <div style={{ height }} className="flex items-center justify-center rounded-xl bg-muted/50 text-sm text-muted-foreground">
        No {m.label.toLowerCase()} readings in this period
      </div>
    )

  const values = points.map((p) => p[metric] as number)
  // "Nice" axis: ~4 evenly spaced ticks on a 1/2/5/10 step.
  const vMin = Math.min(...values) - 1
  const vMax = Math.max(...values) + 1
  const step = [1, 2, 5, 10, 20].find((s) => (vMax - vMin) / s <= 5) ?? 25
  const lo = Math.floor(vMin / step) * step
  const hi = Math.ceil(vMax / step) * step
  const ticks = Array.from({ length: Math.round((hi - lo) / step) + 1 }, (_, i) => lo + i * step)
  const span = points[points.length - 1].ts - points[0].ts
  const tick = span > 36 * 3600 ? fmtDay : fmtTime

  return (
    <div style={{ height }} className="w-full min-w-0">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={points} margin={{ top: 8, right: 18, left: -8, bottom: 0 }}>
          <defs>
            <linearGradient id={`fill-${id}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={m.color} stopOpacity={0.16} />
              <stop offset="100%" stopColor={m.color} stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke="#E7ECE8" />
          {band && <ReferenceArea y1={Math.max(band[0], lo)} y2={Math.min(band[1], hi)} fill="#2E7D32" fillOpacity={0.05} ifOverflow="hidden" />}
          <XAxis
            dataKey="ts"
            type="number"
            domain={['dataMin', 'dataMax']}
            tickFormatter={tick}
            minTickGap={48}
            tickLine={false}
            axisLine={{ stroke: '#C9D1CB' }}
            tick={{ fontSize: 11, fill: '#718078' }}
          />
          <YAxis
            domain={[lo, hi]}
            ticks={ticks}
            interval={0}
            width={40}
            tickLine={false}
            axisLine={false}
            tick={{ fontSize: 11, fill: '#718078' }}
            tickFormatter={(v: number) => `${v}`}
          />
          <Tooltip content={<ChartTooltip metric={metric} />} cursor={{ stroke: '#9AA5A0', strokeDasharray: '3 3' }} />
          <Area
            type="monotone"
            dataKey={metric}
            stroke={m.color}
            strokeWidth={2}
            fill={`url(#fill-${id})`}
            isAnimationActive={false}
            dot={false}
            activeDot={{ r: 4, stroke: '#fff', strokeWidth: 2, fill: m.color }}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  )
}
