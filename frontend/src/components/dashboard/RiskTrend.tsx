import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'

const data = [
  { scan: 'S-01', risk: 68, unresolved: 18 },
  { scan: 'S-02', risk: 61, unresolved: 16 },
  { scan: 'S-03', risk: 54, unresolved: 13 },
  { scan: 'S-04', risk: 49, unresolved: 11 },
  { scan: 'S-05', risk: 42, unresolved: 9 },
]

export function RiskTrend() {
  return (
    <div className="chart-wrap" aria-label="Risk posture trend across local scan snapshots">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 6, left: -26, bottom: 0 }}>
          <defs>
            <linearGradient id="riskGradient" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#22d3ee" stopOpacity={0.32} />
              <stop offset="100%" stopColor="#22d3ee" stopOpacity={0} />
            </linearGradient>
          </defs>
          <XAxis dataKey="scan" axisLine={false} tickLine={false} tick={{ fill: '#718096', fontSize: 11 }} />
          <YAxis axisLine={false} tickLine={false} tick={{ fill: '#718096', fontSize: 11 }} domain={[0, 80]} />
          <Tooltip contentStyle={{ background: '#101a25', border: '1px solid #25374a', borderRadius: 8, color: '#e5edf5' }} />
          <Area type="monotone" dataKey="risk" stroke="#22d3ee" strokeWidth={2} fill="url(#riskGradient)" />
          <Area type="monotone" dataKey="unresolved" stroke="#f4b860" strokeWidth={1.5} fill="transparent" strokeDasharray="4 4" />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  )
}
