import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { TooltipContentProps } from 'recharts'
import type { NameType, ValueType } from 'recharts/types/component/DefaultTooltipContent'
import { useNavigate } from 'react-router-dom'
import { formatDateTime, formatShortDate, formatTime, shortId } from '../../lib/format'
import { useTheme } from '../../lib/theme'
import type { Scan } from '../../types/api'

// Recharts writes colors into SVG attributes, where CSS variables are unreliable, so resolve per theme.
const COLORS = {
  light: { bar: '#2a78d6', grid: '#ececee', axis: '#71717a', cursor: '#f4f4f5' },
  dark: { bar: '#3987e5', grid: '#232326', axis: '#85858e', cursor: '#1e1e21' },
}

interface Datum {
  id: string
  label: string
  findings: number
  createdAt: string | null
}

function ScanTooltip({ active, payload }: TooltipContentProps<ValueType, NameType>) {
  const datum = payload?.[0]?.payload as Datum | undefined
  if (!active || !datum) return null
  return (
    <div className="chart-tooltip">
      <div className="chart-tooltip__label">
        Scan {shortId(datum.id)} · {formatDateTime(datum.createdAt)}
      </div>
      <div>
        <span className="chart-tooltip__value">{datum.findings}</span> findings
      </div>
    </div>
  )
}

/** Findings per scan, oldest to newest. Single series, so no legend: the card title names it. */
export function FindingsPerScan({ scans }: { scans: Scan[] }) {
  const { theme } = useTheme()
  const navigate = useNavigate()
  const colors = COLORS[theme]
  // Dates repeat when scans share a day; fall back to times so each tick says something.
  const sameDay = new Set(scans.map((scan) => formatShortDate(scan.created_at))).size < scans.length
  const data: Datum[] = [...scans].reverse().map((scan) => ({
    id: scan.id,
    label: sameDay ? formatTime(scan.created_at) : formatShortDate(scan.created_at),
    findings: scan.summary.finding_count ?? 0,
    createdAt: scan.created_at,
  }))

  return (
    <div className="chart" role="img" aria-label={`Findings for the last ${data.length} scans`}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 4, bottom: 0, left: -20 }} barCategoryGap="30%">
          <CartesianGrid vertical={false} stroke={colors.grid} />
          <XAxis dataKey="label" tickLine={false} axisLine={{ stroke: colors.grid }} tick={{ fill: colors.axis, fontSize: 11 }} interval="preserveStartEnd" minTickGap={16} />
          <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fill: colors.axis, fontSize: 11 }} width={44} />
          <Tooltip content={ScanTooltip} cursor={{ fill: colors.cursor }} isAnimationActive={false} />
          <Bar
            dataKey="findings"
            fill={colors.bar}
            maxBarSize={24}
            radius={[4, 4, 0, 0]}
            isAnimationActive={false}
            cursor="pointer"
            onClick={(entry) => {
              const id = (entry as unknown as { payload?: Datum }).payload?.id
              if (id) navigate(`/scans/${id}`)
            }}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}
