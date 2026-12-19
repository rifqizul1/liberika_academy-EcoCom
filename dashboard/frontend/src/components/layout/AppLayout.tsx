import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { cn } from '@/lib/utils'
import { useLive } from '@/hooks/live-context'
import { Logo } from './Logo'
import { NAV } from './nav'
import { DeviceStatusPill, LinkStatusPill, LiveDot, MockBadge } from './StatusIndicators'

function Sidebar() {
  const { status } = useLive()
  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r bg-sidebar lg:flex">
      <div className="px-6 py-6">
        <Logo />
      </div>
      <nav className="flex-1 space-y-1 px-3" aria-label="Main">
        {NAV.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            className={({ isActive }) =>
              cn(
                'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors',
                isActive ? 'bg-sidebar-accent text-sidebar-accent-foreground' : 'text-muted-foreground hover:bg-muted hover:text-foreground',
              )
            }
          >
            <Icon className="size-[18px]" />
            {label}
          </NavLink>
        ))}
      </nav>
      <div className="m-3 rounded-xl bg-muted/70 p-4 text-xs text-muted-foreground">
        <div className="mb-1 font-medium text-foreground">EcoCom Unit 1</div>
        ESP32 · DS18B20 · Soil moisture
        <div className="mt-2">Source: {status?.source === 'mqtt' ? 'MQTT (live device)' : 'Simulator'}</div>
      </div>
    </aside>
  )
}

function TopBar() {
  const { pathname } = useLocation()
  const { status, connected } = useLive()
  const title = NAV.find((n) => (n.to === '/' ? pathname === '/' : pathname.startsWith(n.to)))?.label ?? 'EcoCom'
  return (
    <header className="sticky top-0 z-20 border-b bg-background/85 backdrop-blur supports-[backdrop-filter]:bg-background/70">
      {/* Desktop */}
      <div className="hidden h-16 items-center justify-between gap-4 px-8 lg:flex">
        <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
        <div className="flex items-center gap-2">
          <MockBadge />
          <LinkStatusPill />
          <DeviceStatusPill />
        </div>
      </div>
      {/* Mobile */}
      <div className="flex h-14 items-center justify-between gap-2 px-4 lg:hidden">
        <Logo compact />
        <div className="flex min-w-0 items-center gap-2">
          <MockBadge className="px-2" />
          <span
            className="inline-flex items-center gap-1.5 rounded-full bg-card px-2.5 py-1 text-xs font-medium ring-1 ring-border"
            aria-label={`ESP32 ${connected && status?.online ? 'online' : 'offline'}`}
          >
            <LiveDot on={connected && !!status?.online} />
            {connected && status?.online ? 'Online' : 'Offline'}
          </span>
        </div>
      </div>
    </header>
  )
}

function BottomNav() {
  return (
    <nav
      className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t bg-card/95 backdrop-blur lg:hidden"
      aria-label="Main"
    >
      <div className="mx-auto grid max-w-lg grid-cols-5">
        {NAV.map(({ to, short, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            className={({ isActive }) =>
              cn(
                'flex flex-col items-center gap-1 py-2.5 text-[11px] font-medium transition-colors',
                isActive ? 'text-primary' : 'text-muted-foreground',
              )
            }
          >
            {({ isActive }) => (
              <>
                <span className={cn('flex h-7 w-12 items-center justify-center rounded-full transition-colors', isActive && 'bg-secondary')}>
                  <Icon className="size-5" />
                </span>
                {short}
              </>
            )}
          </NavLink>
        ))}
      </div>
    </nav>
  )
}

export function AppLayout() {
  const { pathname } = useLocation()
  const title = NAV.find((n) => (n.to === '/' ? pathname === '/' : pathname.startsWith(n.to)))?.label
  return (
    <div className="min-h-dvh overflow-x-clip">
      <Sidebar />
      <div className="lg:pl-64">
        <TopBar />
        <main className="mx-auto max-w-7xl px-4 pt-4 pb-28 sm:px-6 lg:px-8 lg:pt-6 lg:pb-10">
          {title && pathname !== '/' && <h1 className="mb-4 text-lg font-semibold tracking-tight lg:hidden">{title}</h1>}
          <Outlet />
        </main>
      </div>
      <BottomNav />
    </div>
  )
}
