import type { DisplayLevel } from '@/lib/types'
import { useLive } from './live-context'

/** Device online state and sensor levels, greyed to `offline` when the ESP32 or the backend link is down. */
export function useDeviceView() {
  const live = useLive()
  const online = live.connected && !!live.status?.online
  const lvl = (l: DisplayLevel | null | undefined): DisplayLevel => (!online ? 'offline' : l ?? 'unavailable')
  return {
    ...live,
    online,
    levels: {
      temperature: lvl(live.assessment?.temperature),
      moisture: lvl(live.assessment?.moisture),
      overall: online ? (live.assessment?.overall ?? 'unavailable') : ('offline' as DisplayLevel),
    },
  }
}
