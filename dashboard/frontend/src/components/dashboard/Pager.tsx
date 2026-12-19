import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Button } from '@/components/ui/button'

export function Pager({ offset, limit, total, onChange }: { offset: number; limit: number; total: number; onChange: (o: number) => void }) {
  if (total <= limit) return total ? <div className="pt-3 text-xs text-muted-foreground">{total} entries</div> : null
  return (
    <div className="flex items-center justify-between gap-2 pt-3 text-xs text-muted-foreground">
      <span className="tabular">
        {offset + 1}–{Math.min(offset + limit, total)} of {total.toLocaleString()}
      </span>
      <div className="flex gap-1.5">
        <Button variant="outline" size="icon-lg" aria-label="Previous page" disabled={offset === 0} onClick={() => onChange(Math.max(0, offset - limit))}>
          <ChevronLeft />
        </Button>
        <Button variant="outline" size="icon-lg" aria-label="Next page" disabled={offset + limit >= total} onClick={() => onChange(offset + limit)}>
          <ChevronRight />
        </Button>
      </div>
    </div>
  )
}
