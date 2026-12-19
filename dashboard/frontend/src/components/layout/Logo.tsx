import { Leaf } from 'lucide-react'
import { cn } from '@/lib/utils'

export function Logo({ className, compact = false }: { className?: string; compact?: boolean }) {
  return (
    <div className={cn('flex items-center gap-2.5', className)}>
      <div className="flex size-9 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm">
        <Leaf className="size-5" strokeWidth={2.25} />
      </div>
      <div className="leading-tight">
        <div className="text-[17px] font-semibold tracking-tight">EcoCom</div>
        {!compact && <div className="text-[11px] text-muted-foreground">Smart Composter</div>}
      </div>
    </div>
  )
}
