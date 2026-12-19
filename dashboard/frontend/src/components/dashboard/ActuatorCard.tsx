import { Droplets, Fan } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { useNow } from '@/hooks/useNow'
import { ACTUATOR_META, actuatorDetail } from '@/lib/actuator'
import type { Actuator, ActuatorStatus } from '@/lib/types'
import { cn } from '@/lib/utils'

export function ActuatorIcon({ actuator, on, className }: { actuator: Actuator; on: boolean; className?: string }) {
  const Icon = actuator === 'motor' ? Fan : Droplets
  return <Icon className={cn(className, on && actuator === 'motor' && 'animate-spin [animation-duration:1.6s]', on && actuator === 'pump' && 'animate-bounce')} />
}

export function ActuatorCard({ actuator, status, online }: { actuator: Actuator; status: ActuatorStatus | null; online: boolean }) {
  const now = useNow()
  const on = online && !!status?.on
  return (
    <Card className="gap-3 p-4 sm:p-5">
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className={cn('flex size-9 shrink-0 items-center justify-center rounded-xl', on ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground')}>
            <ActuatorIcon actuator={actuator} on={on} className="size-[18px]" />
          </div>
          <span className="truncate text-sm font-medium text-muted-foreground">{ACTUATOR_META[actuator].name}</span>
        </div>
        {status && (
          <span className="hidden rounded-full bg-muted px-2 py-0.5 text-[11px] font-semibold text-muted-foreground uppercase sm:inline">
            {status.mode}
          </span>
        )}
      </div>
      <div className="flex items-center gap-2">
        <span className={cn('text-3xl font-semibold tracking-tight sm:text-4xl', !on && 'text-muted-foreground')}>{on ? 'ON' : 'OFF'}</span>
        {on && <span className="size-2 rounded-full bg-primary animate-pulse" />}
      </div>
      <div className="text-xs text-muted-foreground">
        {status ? actuatorDetail(status, online, now) : 'Waiting for device…'}
        <span className="sm:hidden"> · {status?.mode}</span>
      </div>
    </Card>
  )
}
