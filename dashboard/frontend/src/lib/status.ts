import { AlertTriangle, CheckCircle2, CircleSlash, OctagonAlert, Unplug, type LucideIcon } from 'lucide-react'
import type { DisplayLevel } from './types'

interface LevelStyle {
  label: string
  icon: LucideIcon
  text: string // foreground for icon/label accents
  bg: string // soft tinted background
  dot: string // solid indicator
  ring: string
}

// Status colours always ship with an icon + label, never colour alone.
export const LEVEL_STYLE: Record<DisplayLevel, LevelStyle> = {
  normal: { label: 'Normal', icon: CheckCircle2, text: 'text-primary', bg: 'bg-primary/10', dot: 'bg-primary', ring: 'ring-primary/25' },
  warning: { label: 'Attention', icon: AlertTriangle, text: 'text-amber-700', bg: 'bg-warning/15', dot: 'bg-warning', ring: 'ring-warning/40' },
  critical: { label: 'Critical', icon: OctagonAlert, text: 'text-red-600', bg: 'bg-destructive/10', dot: 'bg-destructive', ring: 'ring-destructive/30' },
  unavailable: { label: 'No sensor', icon: Unplug, text: 'text-muted-foreground', bg: 'bg-muted', dot: 'bg-offline', ring: 'ring-border' },
  offline: { label: 'Offline', icon: CircleSlash, text: 'text-muted-foreground', bg: 'bg-muted', dot: 'bg-offline', ring: 'ring-border' },
}

// Keep in sync with backend/app/assessment.py (used for chart reference bands).
export const NORMAL_BAND = { temperature: [40, 65], moisture: [40, 65] } as const
