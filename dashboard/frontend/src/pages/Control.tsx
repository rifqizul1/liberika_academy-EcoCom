import { useState } from 'react'
import { Bot, Hand, Info, Power, PowerOff, WifiOff } from 'lucide-react'
import { toast } from 'sonner'
import { ActuatorIcon } from '@/components/dashboard/ActuatorCard'
import { ConfirmDialog } from '@/components/dashboard/ConfirmDialog'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useDeviceView } from '@/hooks/useDeviceView'
import { useNow } from '@/hooks/useNow'
import { ACTUATOR_META, PROFILE_META, actuatorDetail } from '@/lib/actuator'
import { api } from '@/lib/api'
import { fmtDuration } from '@/lib/format'
import { MAX_RUN_S, type Actuator, type Mode, type Profile } from '@/lib/types'
import { cn } from '@/lib/utils'

const PRESETS: Record<Actuator, number[]> = { motor: [30, 60, 120, 300], pump: [5, 10, 20, 30] }

type Pending = { kind: 'on' } | { kind: 'mode'; mode: Mode } | null

function ActuatorControl({ actuator }: { actuator: Actuator }) {
  const { status: device, settings, online, setStatus } = useDeviceView()
  const now = useNow()
  const meta = ACTUATOR_META[actuator]
  const status = device?.[actuator]
  const defaultRun = settings?.[actuator].run_s ?? PRESETS[actuator][1]
  const [duration, setDuration] = useState<string>('')
  const [busy, setBusy] = useState(false)
  const [profile, setProfile] = useState<Profile>('stir')
  const [confirm, setConfirm] = useState<Pending>(null)

  const seconds = duration === '' ? defaultRun : Number(duration)
  const durationValid = Number.isInteger(seconds) && seconds >= 1 && seconds <= MAX_RUN_S[actuator]
  const on = online && !!status?.on
  const isAuto = status?.mode === 'auto'
  const isMotor = actuator === 'motor'
  const speed = settings ? (profile === 'chop' ? settings.motor.chop_speed : settings.motor.stir_speed) : null

  async function send(body: Parameters<typeof api.command>[1], success: string) {
    setBusy(true)
    try {
      setStatus(await api.command(actuator, body))
      toast.success(success)
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const switchMode = (mode: Mode) => {
    if (!status || status.mode === mode) return
    if (status.on) setConfirm({ kind: 'mode', mode })
    else send({ mode }, `${meta.name}: ${mode === 'auto' ? 'automatic' : 'manual'} mode`)
  }

  const progress = on && status?.started_at && status.ends_at
    ? Math.min(100, ((now - status.started_at) / (status.ends_at - status.started_at)) * 100)
    : 0

  return (
    <Card className="gap-5 p-4 sm:p-6">
      {/* Header + live state */}
      <div className="flex items-center gap-3">
        <div className={cn('flex size-12 shrink-0 items-center justify-center rounded-2xl', on ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground')}>
          <ActuatorIcon actuator={actuator} on={on} className="size-6" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="font-semibold">{meta.name}</div>
          <div className="truncate text-xs text-muted-foreground">{status ? actuatorDetail(status, online, now) : 'Waiting for device…'}</div>
        </div>
        <span className={cn('rounded-full px-3 py-1 text-sm font-semibold', on ? 'bg-primary/10 text-primary' : 'bg-muted text-muted-foreground')}>
          {on ? 'ON' : 'OFF'}
        </span>
      </div>
      {on && (
        <div className="h-1.5 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={Math.round(progress)} aria-label={`${meta.name} run progress`}>
          <div className="h-full rounded-full bg-primary transition-[width] duration-1000 ease-linear" style={{ width: `${progress}%` }} />
        </div>
      )}

      {/* Mode */}
      <div className="space-y-2">
        <Label className="text-xs text-muted-foreground">Operating mode</Label>
        <div className="grid grid-cols-2 gap-1 rounded-xl bg-muted p-1" role="radiogroup" aria-label={`${meta.name} mode`}>
          {(['auto', 'manual'] as const).map((m) => (
            <button
              key={m}
              role="radio"
              aria-checked={status?.mode === m}
              disabled={busy || !status}
              onClick={() => switchMode(m)}
              className={cn(
                'flex items-center justify-center gap-2 rounded-lg py-2.5 text-sm font-medium transition-colors disabled:opacity-60',
                status?.mode === m ? 'bg-card font-semibold text-primary shadow-sm ring-1 ring-primary/25' : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {m === 'auto' ? <Bot className="size-4" /> : <Hand className="size-4" />}
              {m === 'auto' ? 'Automatic' : 'Manual'}
            </button>
          ))}
        </div>
      </div>

      {isAuto ? (
        <div className="flex gap-2.5 rounded-xl bg-secondary/70 p-3 text-sm text-secondary-foreground">
          <Info className="mt-0.5 size-4 shrink-0" />
          <span>
            Controlled by automation ({meta.verb} rules in Automation Settings). Switch to <b>Manual</b> to run it yourself. You can always stop a run.
          </span>
        </div>
      ) : (
        <>
        {isMotor && (
          <div className="space-y-2">
            <Label className="text-xs text-muted-foreground">Work mode (fit the matching blade first)</Label>
            <div className="grid grid-cols-2 gap-1 rounded-xl bg-muted p-1" role="radiogroup" aria-label="Motor work mode">
              {(['stir', 'chop'] as const).map((p) => (
                <button
                  key={p}
                  role="radio"
                  aria-checked={profile === p}
                  disabled={busy || on}
                  onClick={() => setProfile(p)}
                  className={cn(
                    'rounded-lg py-2.5 text-sm font-medium transition-colors disabled:opacity-60',
                    profile === p ? 'bg-card font-semibold text-primary shadow-sm ring-1 ring-primary/25' : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  {PROFILE_META[p].label}
                  {settings && <span className="ml-1.5 text-xs font-normal text-muted-foreground">speed {p === 'chop' ? settings.motor.chop_speed : settings.motor.stir_speed}</span>}
                </button>
              ))}
            </div>
          </div>
        )}
        <div className="space-y-2">
          <Label htmlFor={`${actuator}-dur`} className="text-xs text-muted-foreground">
            Run duration (seconds, max {MAX_RUN_S[actuator]})
          </Label>
          <div className="flex flex-wrap gap-2">
            {PRESETS[actuator].map((p) => (
              <button
                key={p}
                onClick={() => setDuration(String(p))}
                className={cn(
                  'rounded-lg px-3 py-2 text-sm font-medium ring-1 transition-colors',
                  seconds === p ? 'bg-secondary text-secondary-foreground ring-primary/30' : 'ring-border hover:bg-muted',
                )}
              >
                {fmtDuration(p)}
              </button>
            ))}
            <Input
              id={`${actuator}-dur`}
              type="number"
              inputMode="numeric"
              min={1}
              max={MAX_RUN_S[actuator]}
              placeholder={String(defaultRun)}
              value={duration}
              onChange={(e) => setDuration(e.target.value)}
              aria-invalid={!durationValid}
              className="h-9 w-24"
            />
          </div>
          {!durationValid && <p className="text-xs text-red-600">Enter 1–{MAX_RUN_S[actuator]} seconds.</p>}
        </div>
        </>
      )}

      {!online && (
        <div className="flex items-center gap-2 rounded-xl bg-muted p-3 text-sm text-muted-foreground">
          <WifiOff className="size-4" /> ESP32 is offline — controls are disabled.
        </div>
      )}

      {/* Thumb-friendly actions */}
      <div className="grid grid-cols-2 gap-3">
        <Button
          size="lg"
          className="h-14 rounded-xl text-base"
          disabled={!online || isAuto || on || busy || !durationValid}
          onClick={() => setConfirm({ kind: 'on' })}
        >
          <Power className="size-5" /> Turn ON
        </Button>
        <Button
          size="lg"
          variant="outline"
          className="h-14 rounded-xl text-base"
          disabled={!on || busy}
          onClick={() => send({ action: 'off' }, `${meta.name} stopped`)}
        >
          <PowerOff className="size-5" /> Turn OFF
        </Button>
      </div>

      <ConfirmDialog
        open={confirm !== null}
        onOpenChange={(o) => !o && setConfirm(null)}
        title={confirm?.kind === 'mode' ? `Switch ${meta.name} to ${confirm.mode === 'auto' ? 'automatic' : 'manual'}?` : isMotor ? `Start ${PROFILE_META[profile].verb}?` : `Turn on ${meta.name}?`}
        description={
          confirm?.kind === 'mode'
            ? 'The current run will be stopped before the mode changes.'
            : isMotor
              ? `Make sure the ${PROFILE_META[profile].verb} blade is fitted. The motor will run${speed !== null ? ` at speed ${speed}` : ''} for ${fmtDuration(seconds)} and then switch off automatically.`
              : `The ${meta.name.toLowerCase()} will run for ${fmtDuration(seconds)} and then switch off automatically.`
        }
        confirmLabel={confirm?.kind === 'mode' ? 'Switch mode' : 'Turn ON'}
        onConfirm={() => {
          if (confirm?.kind === 'mode') send({ mode: confirm.mode }, `${meta.name}: ${confirm.mode} mode`)
          else if (isMotor) send({ action: 'on', duration_s: seconds, profile }, `Motor ${PROFILE_META[profile].verb} for ${fmtDuration(seconds)}`)
          else send({ action: 'on', duration_s: seconds }, `${meta.name} started for ${fmtDuration(seconds)}`)
          setConfirm(null)
        }}
      />
    </Card>
  )
}

export default function Control() {
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Manual runs are always time-limited and enforced by the backend and the ESP32. Manual ON is only possible in manual mode, so manual and automatic control never conflict.
      </p>
      <div className="grid gap-4 lg:grid-cols-2 lg:gap-6">
        <ActuatorControl actuator="motor" />
        <ActuatorControl actuator="pump" />
      </div>
    </div>
  )
}
