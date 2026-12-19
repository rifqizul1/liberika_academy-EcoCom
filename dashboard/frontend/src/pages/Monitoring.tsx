import { useEffect, useState } from 'react'
import { Droplet, Thermometer } from 'lucide-react'
import { LevelBadge } from '@/components/dashboard/LevelBadge'
import { Pager } from '@/components/dashboard/Pager'
import { RangeTabs } from '@/components/dashboard/RangeTabs'
import { Section } from '@/components/dashboard/Section'
import { METRIC, TrendChart, type Metric } from '@/components/dashboard/TrendChart'
import { Card } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useDeviceView } from '@/hooks/useDeviceView'
import { useHistory } from '@/hooks/useHistory'
import { api } from '@/lib/api'
import { fmtValue, fmtDateTime, fmtTimeSec } from '@/lib/format'
import { NORMAL_BAND } from '@/lib/status'
import type { History, Page, RangeKey, Reading, Stat } from '@/lib/types'

const PAGE = 20

function LiveTile({ metric, icon: Icon }: { metric: Metric; icon: typeof Thermometer }) {
  const { reading, levels } = useDeviceView()
  const m = METRIC[metric]
  return (
    <Card className="gap-1 p-4 sm:p-5">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
          <Icon className="size-4" style={{ color: m.color }} /> {m.label} · live
        </span>
        <LevelBadge level={levels[metric]} />
      </div>
      <div className="tabular text-3xl font-semibold tracking-tight">
        {reading?.[metric]?.toFixed(1) ?? '--'} <span className="text-base font-medium text-muted-foreground">{m.unit}</span>
      </div>
      <div className="tabular text-xs text-muted-foreground">{reading ? `Read at ${fmtTimeSec(reading.ts)}` : 'No reading yet'}</div>
    </Card>
  )
}

function Stats({ stat, unit }: { stat: Stat | null | undefined; unit: string }) {
  const items = [['Min', stat?.min], ['Avg', stat?.avg], ['Max', stat?.max]] as const
  return (
    <dl className="grid grid-cols-3 gap-2">
      {items.map(([k, v]) => (
        <div key={k} className="rounded-xl bg-muted/60 px-3 py-2">
          <dt className="text-[11px] font-medium text-muted-foreground uppercase">{k}</dt>
          <dd className="tabular text-base font-semibold">{v === undefined || v === null ? '--' : `${v.toFixed(1)} ${unit}`}</dd>
        </div>
      ))}
    </dl>
  )
}

function MetricPanel({ metric, history, points, loading }: { metric: Metric; history: History | null; points: Reading[]; loading: boolean }) {
  const m = METRIC[metric]
  return (
    <Section title={`${m.label} history`} description={history ? `${history.stats.count.toLocaleString()} stored readings in range` : undefined}>
      <div className="space-y-4">
        <Stats stat={history?.stats[metric]} unit={m.unit} />
        <TrendChart points={points} metric={metric} band={NORMAL_BAND[metric]} height={280} loading={loading} />
      </div>
    </Section>
  )
}

function ReadingsTable({ range, history }: { range: RangeKey; history: History | null }) {
  const [offset, setOffset] = useState(0)
  const [page, setPage] = useState<Page<Reading> | null>(null)
  const start = history?.start

  useEffect(() => setOffset(0), [range])
  useEffect(() => {
    if (start === undefined) return
    api.readings({ start, limit: PAGE, offset }).then(setPage).catch(() => setPage(null))
  }, [start, offset])

  return (
    <Section title="Sensor readings" description="Every stored reading with its timestamp (newest first)">
      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Timestamp</TableHead>
              <TableHead className="text-right">Temperature</TableHead>
              <TableHead className="text-right">Moisture</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {page?.items.map((r) => (
              <TableRow key={r.ts}>
                <TableCell className="tabular text-muted-foreground">{fmtDateTime(r.ts)}</TableCell>
                <TableCell className="tabular text-right">{fmtValue(r.temperature, '°C')}</TableCell>
                <TableCell className="tabular text-right">{fmtValue(r.moisture, '%')}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      {page && <Pager offset={offset} limit={PAGE} total={page.total} onChange={setOffset} />}
    </Section>
  )
}

export default function Monitoring() {
  const [range, setRange] = useState<RangeKey>('1h')
  const { history, points, loading, error } = useHistory(range, 30_000)

  return (
    <div className="space-y-4 lg:space-y-6">
      <div className="grid gap-3 sm:grid-cols-2 lg:gap-4">
        <LiveTile metric="temperature" icon={Thermometer} />
        <LiveTile metric="moisture" icon={Droplet} />
      </div>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <RangeTabs value={range} onChange={setRange} />
        {error && <span className="text-sm text-red-600">{error}</span>}
      </div>
      <div className="grid gap-4 xl:grid-cols-2 lg:gap-6">
        <MetricPanel metric="temperature" history={history} points={points} loading={loading} />
        <MetricPanel metric="moisture" history={history} points={points} loading={loading} />
      </div>
      <ReadingsTable range={range} history={history} />
    </div>
  )
}
