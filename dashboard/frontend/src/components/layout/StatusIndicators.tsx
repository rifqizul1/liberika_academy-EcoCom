import { Cpu, FlaskConical, Wifi, WifiOff } from 'lucide-react'
import { useLive } from '@/hooks/live-context'
import { useNow } from '@/hooks/useNow'
import { fmtAgo } from '@/lib/format'
import { cn } from '@/lib/utils'

function Pill({ ok, children, title }: { ok: boolean | null; children: React.ReactNode; title?: string }) {
  return (
    <span
      title={title}
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ring-1 whitespace-nowrap',
        ok === null ? 'bg-muted text-muted-foreground ring-border'
          : ok ? 'bg-primary/10 text-primary ring-primary/20' : 'bg-muted text-muted-foreground ring-border',
      )}
    >
      {children}
    </span>
  )
}

export function LiveDot({ on, className }: { on: boolean; className?: string }) {
  return (
    <span className={cn('relative flex size-2', className)}>
      {on && <span className="absolute inline-flex size-full animate-ping rounded-full bg-primary opacity-60" />}
      <span className={cn('relative inline-flex size-2 rounded-full', on ? 'bg-primary' : 'bg-offline')} />
    </span>
  )
}

/** ESP32 online/offline */
export function DeviceStatusPill() {
  const { status, connected } = useLive()
  const now = useNow(5000)
  const online = connected && !!status?.online
  const title = status?.last_seen ? `Last data ${fmtAgo(status.last_seen, now)}` : 'No data received yet'
  return (
    <Pill ok={online} title={title}>
      <LiveDot on={online} />
      <Cpu className="size-3.5" />
      ESP32 {online ? 'Online' : 'Offline'}
    </Pill>
  )
}

/** Dashboard ↔ backend live link (WebSocket) and the backend's IoT transport. */
export function LinkStatusPill() {
  const { connected, status } = useLive()
  const transport = status?.source === 'mqtt' ? 'MQTT' : 'Simulator'
  return (
    <Pill ok={connected} title={connected ? `Live updates via WebSocket · source: ${transport}` : 'Reconnecting to backend…'}>
      {connected ? <Wifi className="size-3.5" /> : <WifiOff className="size-3.5" />}
      {connected ? `Live · ${transport}` : 'Reconnecting…'}
    </Pill>
  )
}

export function MockBadge({ className }: { className?: string }) {
  const { status } = useLive()
  if (status?.source !== 'mock') return null
  return (
    <span
      title="Data is simulated. Set ECOCOM_DATA_SOURCE=mqtt to use the real ESP32."
      className={cn(
        'inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-semibold tracking-wide text-amber-800 ring-1 ring-amber-200 whitespace-nowrap',
        className,
      )}
    >
      <FlaskConical className="size-3.5" />
      MOCK MODE
    </span>
  )
}
