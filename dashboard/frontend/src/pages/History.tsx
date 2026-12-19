import { useEffect, useState } from 'react'
import { Download, Search } from 'lucide-react'
import { ActivityList, CATEGORY, LOG_LEVEL_STYLE, LogIcon } from '@/components/dashboard/ActivityList'
import { Pager } from '@/components/dashboard/Pager'
import { Section } from '@/components/dashboard/Section'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useLive } from '@/hooks/live-context'
import { api, type LogFilter } from '@/lib/api'
import { fmtValue, fmtDateTime } from '@/lib/format'
import type { LogCategory, LogEntry, LogLevel, Page, Reading } from '@/lib/types'
import { cn } from '@/lib/utils'

const PAGE = 25

/** yyyy-mm-dd (local) -> epoch seconds at start / end of that day */
const dayStart = (d: string) => (d ? new Date(`${d}T00:00:00`).getTime() / 1000 : null)
const dayEnd = (d: string) => (d ? new Date(`${d}T23:59:59.999`).getTime() / 1000 : null)

function useDebounced<T>(value: T, ms = 300): T {
  const [v, setV] = useState(value)
  useEffect(() => {
    const id = setTimeout(() => setV(value), ms)
    return () => clearTimeout(id)
  }, [value, ms])
  return v
}

function DateRange({ from, to, onFrom, onTo }: { from: string; to: string; onFrom: (v: string) => void; onTo: (v: string) => void }) {
  return (
    <>
      <div className="space-y-1.5">
        <Label htmlFor="from" className="text-xs text-muted-foreground">From</Label>
        <Input id="from" type="date" value={from} max={to || undefined} onChange={(e) => onFrom(e.target.value)} className="h-10" />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="to" className="text-xs text-muted-foreground">To</Label>
        <Input id="to" type="date" value={to} min={from || undefined} onChange={(e) => onTo(e.target.value)} className="h-10" />
      </div>
    </>
  )
}

function ExportButton({ href }: { href: string }) {
  return (
    <Button variant="outline" asChild>
      <a href={href} download>
        <Download /> Export CSV
      </a>
    </Button>
  )
}

function LogsTab() {
  const { logs: liveLogs } = useLive()
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [category, setCategory] = useState<LogCategory | 'all'>('all')
  const [level, setLevel] = useState<LogLevel | 'all'>('all')
  const [search, setSearch] = useState('')
  const q = useDebounced(search.trim())
  const [offset, setOffset] = useState(0)
  const [page, setPage] = useState<Page<LogEntry> | null>(null)
  const [error, setError] = useState<string | null>(null)

  const filter: LogFilter = {
    start: dayStart(from), end: dayEnd(to),
    category: category === 'all' ? null : category, level: level === 'all' ? null : level, q,
  }
  const key = JSON.stringify(filter)
  // Page 1 refreshes when new live log entries arrive.
  const liveTrigger = offset === 0 ? liveLogs[0]?.id : 0

  useEffect(() => setOffset(0), [key])
  useEffect(() => {
    api.logs({ ...JSON.parse(key), limit: PAGE, offset }).then((p) => { setPage(p); setError(null) }).catch((e: Error) => setError(e.message))
  }, [key, offset, liveTrigger])

  return (
    <Section title="Activity logs" description="Sensor events, actuator activity, configuration changes, connection status and errors" action={<ExportButton href={api.logsExportUrl(filter)} />}>
      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-5">
        <div className="col-span-2 space-y-1.5 md:col-span-1">
          <Label htmlFor="q" className="text-xs text-muted-foreground">Search</Label>
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input id="q" placeholder="Search logs…" value={search} onChange={(e) => setSearch(e.target.value)} className="h-10 pl-9" />
          </div>
        </div>
        <div className="space-y-1.5">
          <Label className="text-xs text-muted-foreground">Activity</Label>
          <Select value={category} onValueChange={(v) => setCategory(v as LogCategory | 'all')}>
            <SelectTrigger className="h-10 w-full" aria-label="Activity type"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All activity</SelectItem>
              {Object.entries(CATEGORY).map(([k, c]) => <SelectItem key={k} value={k}>{c.label}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label className="text-xs text-muted-foreground">Severity</Label>
          <Select value={level} onValueChange={(v) => setLevel(v as LogLevel | 'all')}>
            <SelectTrigger className="h-10 w-full" aria-label="Severity"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All levels</SelectItem>
              {Object.entries(LOG_LEVEL_STYLE).map(([k, l]) => <SelectItem key={k} value={k}>{l.label}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <DateRange from={from} to={to} onFrom={setFrom} onTo={setTo} />
      </div>

      {error && <p className="mb-3 text-sm text-red-600">{error}</p>}

      {/* Mobile: compact list */}
      <div className="md:hidden">{page && <ActivityList logs={page.items} limit={PAGE} fullDate />}</div>

      {/* Desktop: table */}
      <div className="hidden md:block">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-48">Time</TableHead>
              <TableHead className="w-36">Activity</TableHead>
              <TableHead className="w-28">Level</TableHead>
              <TableHead>Message</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {page?.items.map((l) => (
              <TableRow key={l.id}>
                <TableCell className="tabular text-muted-foreground">{fmtDateTime(l.ts)}</TableCell>
                <TableCell>
                  <span className="flex items-center gap-2"><LogIcon entry={l} />{CATEGORY[l.category].label}</span>
                </TableCell>
                <TableCell className={cn('font-medium', LOG_LEVEL_STYLE[l.level].text)}>{LOG_LEVEL_STYLE[l.level].label}</TableCell>
                <TableCell className="whitespace-normal">{l.message}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      {page && !page.total && <div className="py-8 text-center text-sm text-muted-foreground">No logs match these filters</div>}
      {page && <Pager offset={offset} limit={PAGE} total={page.total} onChange={setOffset} />}
    </Section>
  )
}

function ReadingsTab() {
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [offset, setOffset] = useState(0)
  const [page, setPage] = useState<Page<Reading> | null>(null)
  const range = { start: dayStart(from), end: dayEnd(to) }

  useEffect(() => setOffset(0), [from, to])
  useEffect(() => {
    api.readings({ start: dayStart(from), end: dayEnd(to), limit: PAGE, offset }).then(setPage).catch(() => setPage(null))
  }, [from, to, offset])

  return (
    <Section title="Sensor readings" description="Stored temperature and moisture readings" action={<ExportButton href={api.readingsExportUrl(range)} />}>
      <div className="mb-4 grid grid-cols-2 gap-3 md:max-w-md">
        <DateRange from={from} to={to} onFrom={setFrom} onTo={setTo} />
      </div>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Timestamp</TableHead>
            <TableHead className="text-right">Temp.</TableHead>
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
      {page && <Pager offset={offset} limit={PAGE} total={page.total} onChange={setOffset} />}
    </Section>
  )
}

export default function History() {
  return (
    <Tabs defaultValue="logs" className="gap-4">
      <TabsList>
        <TabsTrigger value="logs">Activity logs</TabsTrigger>
        <TabsTrigger value="readings">Sensor readings</TabsTrigger>
      </TabsList>
      <TabsContent value="logs"><LogsTab /></TabsContent>
      <TabsContent value="readings"><ReadingsTab /></TabsContent>
    </Tabs>
  )
}
