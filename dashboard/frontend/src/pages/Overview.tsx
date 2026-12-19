import { ArrowRight, Droplet, Thermometer } from 'lucide-react'
import { Link } from 'react-router-dom'
import { ActivityList } from '@/components/dashboard/ActivityList'
import { ActuatorCard } from '@/components/dashboard/ActuatorCard'
import { CompostStatusCard } from '@/components/dashboard/CompostStatusCard'
import { Section } from '@/components/dashboard/Section'
import { SensorCard } from '@/components/dashboard/SensorCard'
import { METRIC, TrendChart } from '@/components/dashboard/TrendChart'
import { useDeviceView } from '@/hooks/useDeviceView'
import { useHistory } from '@/hooks/useHistory'
import { NORMAL_BAND } from '@/lib/status'

function ViewAll({ to, children }: { to: string; children: string }) {
  return (
    <Link to={to} className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
      {children} <ArrowRight className="size-3.5" />
    </Link>
  )
}

export default function Overview() {
  const { reading, assessment, status, online, levels, logs } = useDeviceView()
  const { points, loading } = useHistory('6h')

  return (
    <div className="space-y-4 lg:space-y-6">
      <CompostStatusCard assessment={assessment} level={levels.overall} lastSeen={status?.last_seen ?? null} />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        <SensorCard
          label="Temperature" icon={Thermometer} unit="°C" value={reading?.temperature ?? null}
          level={levels.temperature} scale={[0, 80]} band={NORMAL_BAND.temperature} accent={METRIC.temperature.color}
        />
        <SensorCard
          label="Moisture" icon={Droplet} unit="%" value={reading?.moisture ?? null}
          level={levels.moisture} scale={[0, 100]} band={NORMAL_BAND.moisture} accent={METRIC.moisture.color}
        />
        <ActuatorCard actuator="motor" status={status?.motor ?? null} online={online} />
        <ActuatorCard actuator="pump" status={status?.pump ?? null} online={online} />
      </div>

      <div className="grid gap-4 lg:grid-cols-3 lg:gap-6">
        <div className="space-y-4 lg:col-span-2 lg:space-y-6">
          <Section title="Compost temperature" description="Last 6 hours · shaded band = optimal range" action={<ViewAll to="/monitoring">Details</ViewAll>}>
            <TrendChart points={points} metric="temperature" band={NORMAL_BAND.temperature} loading={loading} />
          </Section>
          <Section title="Compost moisture" description="Last 6 hours · shaded band = optimal range" action={<ViewAll to="/monitoring">Details</ViewAll>}>
            <TrendChart points={points} metric="moisture" band={NORMAL_BAND.moisture} loading={loading} />
          </Section>
        </div>
        <Section title="Recent activity" description="Live system log" action={<ViewAll to="/history">All logs</ViewAll>} className="lg:self-start">
          <ActivityList logs={logs} limit={10} />
        </Section>
      </div>
    </div>
  )
}
