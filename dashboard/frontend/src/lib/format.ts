const timeFmt = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit' })
const timeSecFmt = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit', second: '2-digit' })
const dayFmt = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' })
const dateTimeFmt = new Intl.DateTimeFormat(undefined, {
  day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', second: '2-digit',
})

const ms = (ts: number) => ts * 1000
export const fmtTime = (ts: number) => timeFmt.format(ms(ts))
export const fmtTimeSec = (ts: number) => timeSecFmt.format(ms(ts))
export const fmtDay = (ts: number) => dayFmt.format(ms(ts))
export const fmtDateTime = (ts: number) => dateTimeFmt.format(ms(ts))

/** "2 min", "1 h 5 min", "45 s" */
export function fmtDuration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds))
  if (s < 60) return `${s} s`
  const m = Math.floor(s / 60)
  if (m < 60) return `${m} min${s % 60 && m < 10 ? ` ${s % 60} s` : ''}`
  const h = Math.floor(m / 60)
  return `${h} h${m % 60 ? ` ${m % 60} min` : ''}`
}

export function fmtAgo(ts: number, now: number): string {
  const d = now - ts
  return d < 5 ? 'just now' : `${fmtDuration(d)} ago`
}

/** Sensor value with one decimal, or an em dash when the sensor sent nothing. */
export const fmtValue = (v: number | null | undefined, unit: string) => (v === null || v === undefined ? '—' : `${v.toFixed(1)} ${unit}`)
