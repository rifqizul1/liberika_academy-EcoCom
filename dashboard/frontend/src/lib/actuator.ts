import { fmtDuration } from './format'
import type { Actuator, ActuatorStatus, Profile } from './types'

export const ACTUATOR_META: Record<Actuator, { name: string; verb: string }> = {
  motor: { name: 'Motor', verb: 'stirring' },
  pump: { name: 'Water Pump', verb: 'watering' },
}

export const PROFILE_META: Record<Profile, { label: string; verb: string }> = {
  stir: { label: 'Stir', verb: 'stirring' },
  chop: { label: 'Chop', verb: 'chopping' },
}

/** One-line human description of what an actuator is doing / will do next. */
export function actuatorDetail(a: ActuatorStatus, online: boolean, now: number): string {
  if (!online) return 'Device offline'
  if (a.on && a.ends_at) {
    const what = a.profile ? PROFILE_META[a.profile].verb : 'run'
    return `${a.trigger === 'auto' ? 'Auto' : 'Manual'} ${what} · ${fmtDuration(a.ends_at - now)} left`
  }
  if (a.mode === 'manual') return 'Manual control'
  if (a.next_auto_at && a.next_auto_at > now) return `Next auto run in ${fmtDuration(a.next_auto_at - now)}`
  return 'Watching moisture level'
}
