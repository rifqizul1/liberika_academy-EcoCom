import { Activity, LayoutDashboard, ScrollText, SlidersHorizontal, Workflow, type LucideIcon } from 'lucide-react'

export interface NavItem {
  to: string
  label: string
  short: string // bottom-nav label
  icon: LucideIcon
}

export const NAV: NavItem[] = [
  { to: '/', label: 'Overview', short: 'Overview', icon: LayoutDashboard },
  { to: '/monitoring', label: 'Monitoring', short: 'Monitor', icon: Activity },
  { to: '/control', label: 'Device Control', short: 'Control', icon: SlidersHorizontal },
  { to: '/automation', label: 'Automation Settings', short: 'Automate', icon: Workflow },
  { to: '/history', label: 'History & Logs', short: 'History', icon: ScrollText },
]
