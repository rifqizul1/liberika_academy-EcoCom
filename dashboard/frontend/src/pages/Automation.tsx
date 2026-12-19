import { useEffect, useState, type ReactNode } from 'react'
import { Droplets, Fan, RotateCcw, Save } from 'lucide-react'
import { toast } from 'sonner'
import { Section } from '@/components/dashboard/Section'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { useLive } from '@/hooks/live-context'
import { api } from '@/lib/api'
import { fmtDuration } from '@/lib/format'
import { MAX_RUN_S, type AutomationSettings } from '@/lib/types'

// Limits mirror backend/app/schemas.py; the backend validates again.
const LIMITS = {
  'pump.moisture_threshold': [5, 95],
  'pump.run_s': [1, MAX_RUN_S.pump],
  'pump.wait_min': [1, 240],
  'motor.interval_min': [5, 1440],
  'motor.run_s': [5, MAX_RUN_S.motor],
  'motor.stir_speed': [10, 255],
  'motor.chop_speed': [10, 255],
} as const
type NumField = keyof typeof LIMITS

function NumberField({ id, label, unit, hint, value, onChange, field }: {
  id: string; label: string; unit: string; hint?: ReactNode; value: number; field: NumField; onChange: (v: number) => void
}) {
  const [min, max] = LIMITS[field]
  const invalid = !Number.isFinite(value) || value < min || value > max
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <div className="relative">
        <Input
          id={id}
          type="number"
          inputMode="decimal"
          min={min}
          max={max}
          value={Number.isFinite(value) ? value : ''}
          onChange={(e) => onChange(e.target.value === '' ? NaN : Number(e.target.value))}
          aria-invalid={invalid}
          className="h-11 pr-14 text-base"
        />
        <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-muted-foreground">{unit}</span>
      </div>
      <p className={invalid ? 'text-xs text-red-600' : 'text-xs text-muted-foreground'}>{invalid ? `Allowed: ${min}–${max} ${unit}` : hint}</p>
    </div>
  )
}

function ToggleRow({ id, label, description, checked, onChange }: { id: string; label: string; description: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="flex items-center justify-between gap-4 rounded-xl bg-muted/60 p-3.5">
      <div>
        <Label htmlFor={id} className="text-sm font-medium">{label}</Label>
        <p className="text-xs text-muted-foreground">{description}</p>
      </div>
      <Switch id={id} checked={checked} onCheckedChange={onChange} />
    </div>
  )
}

const isValid = (s: AutomationSettings) =>
  (Object.keys(LIMITS) as NumField[]).every((k) => {
    const [g, f] = k.split('.') as ['pump' | 'motor', string]
    const v = (s[g] as Record<string, number | boolean>)[f] as number
    return Number.isFinite(v) && v >= LIMITS[k][0] && v <= LIMITS[k][1] && (f === 'moisture_threshold' || Number.isInteger(v))
  })

export default function Automation() {
  const { settings, setSettings } = useLive()
  const [draft, setDraft] = useState<AutomationSettings | null>(settings)
  const [saving, setSaving] = useState(false)
  const dirty = !!draft && !!settings && JSON.stringify(draft) !== JSON.stringify(settings)

  // Follow server changes (e.g. mode switched on the Control page) unless the user is editing.
  useEffect(() => {
    if (settings && !dirty) setDraft(settings)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings])

  if (!draft) return <Skeleton className="h-96 w-full rounded-2xl" />

  const set = <G extends keyof AutomationSettings>(g: G, patch: Partial<AutomationSettings[G]>) =>
    setDraft({ ...draft, [g]: { ...draft[g], ...patch } })

  async function save() {
    if (!draft) return
    setSaving(true)
    try {
      const saved = await api.saveSettings(draft)
      setSettings(saved)
      setDraft(saved)
      toast.success('Automation settings saved')
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setSaving(false)
    }
  }

  const { pump, motor } = draft
  return (
    <div className="space-y-4 lg:space-y-6">
      <div className="grid gap-4 lg:grid-cols-2 lg:gap-6">
        <Section title={<span className="flex items-center gap-2"><Droplets className="size-4 text-[#1971C2]" /> Moisture automation</span>} description="Water pump control based on compost moisture">
          <div className="space-y-4">
            <ToggleRow id="pump-auto" label="Automatic watering" description="Pump runs in automatic mode" checked={pump.auto} onChange={(auto) => set('pump', { auto })} />
            <div className="grid gap-4 sm:grid-cols-3">
              <NumberField id="thr" field="pump.moisture_threshold" label="Moisture threshold" unit="%" value={pump.moisture_threshold} onChange={(v) => set('pump', { moisture_threshold: v })} hint="Water below this" />
              <NumberField id="prun" field="pump.run_s" label="Pump duration" unit="s" value={pump.run_s} onChange={(v) => set('pump', { run_s: v })} hint="Per watering" />
              <NumberField id="wait" field="pump.wait_min" label="Wait before re-check" unit="min" value={pump.wait_min} onChange={(v) => set('pump', { wait_min: v })} hint="Let water soak in" />
            </div>
            <p className="rounded-xl bg-secondary/60 p-3 text-sm text-secondary-foreground">
              When moisture is below <b>{pump.moisture_threshold}%</b>, the pump runs for <b>{fmtDuration(pump.run_s || 0)}</b>, then waits{' '}
              <b>{pump.wait_min} min</b> before checking again. This repeats until moisture reaches {pump.moisture_threshold}%.
            </p>
          </div>
        </Section>

        <Section title={<span className="flex items-center gap-2"><Fan className="size-4 text-primary" /> Motor automation</span>} description="Periodic stirring to aerate the compost, and the speed of each work mode">
          <div className="space-y-4">
            <ToggleRow id="motor-auto" label="Automatic stirring" description="Motor runs in automatic mode" checked={motor.auto} onChange={(auto) => set('motor', { auto })} />
            <div className="grid gap-4 sm:grid-cols-2">
              <NumberField id="int" field="motor.interval_min" label="Stirring interval" unit="min" value={motor.interval_min} onChange={(v) => set('motor', { interval_min: v })} hint="Time between runs" />
              <NumberField id="mrun" field="motor.run_s" label="Stirring duration" unit="s" value={motor.run_s} onChange={(v) => set('motor', { run_s: v })} hint="Per run" />
              <NumberField id="sspd" field="motor.stir_speed" label="Stir speed" unit="PWM" value={motor.stir_speed} onChange={(v) => set('motor', { stir_speed: v })} hint="0–255; applies to the next run" />
              <NumberField id="cspd" field="motor.chop_speed" label="Chop speed" unit="PWM" value={motor.chop_speed} onChange={(v) => set('motor', { chop_speed: v })} hint="0–255; manual runs only" />
            </div>
            <p className="rounded-xl bg-secondary/60 p-3 text-sm text-secondary-foreground">
              The motor stirs at speed <b>{motor.stir_speed}</b> for <b>{fmtDuration(motor.run_s || 0)}</b> every <b>{fmtDuration((motor.interval_min || 0) * 60)}</b>.
              Chopping (speed <b>{motor.chop_speed}</b>) is only started manually from the Control page.
            </p>
          </div>
        </Section>
      </div>

      {/* Sticky on mobile so Save is always within thumb reach */}
      <div className="sticky bottom-20 z-10 flex justify-end gap-2 rounded-2xl border bg-card/95 p-3 shadow-sm backdrop-blur lg:static lg:border-0 lg:bg-transparent lg:p-0 lg:shadow-none">
        <span className="mr-auto self-center text-xs text-muted-foreground">{dirty ? 'Unsaved changes' : 'All changes saved'}</span>
        <Button variant="outline" size="lg" disabled={!dirty || saving} onClick={() => settings && setDraft(settings)}>
          <RotateCcw /> Reset
        </Button>
        <Button size="lg" disabled={!dirty || saving || !isValid(draft)} onClick={save}>
          <Save /> Save
        </Button>
      </div>
    </div>
  )
}
