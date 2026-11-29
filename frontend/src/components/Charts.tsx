import { Area, AreaChart, CartesianGrid, PolarAngleAxis, PolarGrid, PolarRadiusAxis, Radar, RadarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { MatchData } from '../types';

export function FormChart({ timeline }: { timeline: MatchData['analytics']['timeline'] }) {
  const rows = timeline.map((row, index) => ({ ...row, match: index + 1 }));
  return <div className="chart" role="img" aria-label="Biểu đồ bàn ghi và bàn thua theo số thứ tự trận"><ResponsiveContainer width="100%" height="100%">
    <AreaChart data={rows} margin={{ top: 12, right: 10, bottom: 0, left: -16 }}>
      <CartesianGrid stroke="var(--border)" vertical={false} strokeDasharray="4 4" /><XAxis dataKey="match" tick={{ fill: 'var(--muted)', fontSize: 12 }} />
      <YAxis allowDecimals={false} tick={{ fill: 'var(--muted)', fontSize: 12 }} width={42} />
      <Tooltip contentStyle={{ backgroundColor: 'var(--panel)', borderColor: 'var(--border)', color: 'var(--text)' }}
        labelFormatter={(label) => `Trận ${label}`} />
      <Area type="monotone" dataKey="goals_for" name="Bàn ghi" stroke="var(--accent-chart)" fill="var(--accent-soft)" fillOpacity={0.65} strokeWidth={2} />
      <Area type="monotone" dataKey="goals_against" name="Bàn thua" stroke="var(--blue-chart)" fill="transparent" strokeWidth={2} />
    </AreaChart>
  </ResponsiveContainer></div>;
}

export function SkillRadar({ data, series }: { data: Record<string, string | number | null>[]; series: { key: string; name: string; color: string }[] }) {
  return <div className="chart chart--radar" role="img" aria-label="Radar các nhóm chỉ số cầu thủ"><ResponsiveContainer width="100%" height="100%">
    <RadarChart data={data} outerRadius="72%"><PolarGrid stroke="var(--border-strong)" />
      <PolarAngleAxis dataKey="axis" tick={{ fill: 'var(--text)', fontSize: 12 }} /><PolarRadiusAxis domain={[0, 140]} tick={false} axisLine={false} />
      <Tooltip contentStyle={{ backgroundColor: 'var(--panel)', borderColor: 'var(--border)', color: 'var(--text)' }} />
      {series.map((item) => <Radar key={item.key} name={item.name} dataKey={item.key} stroke={item.color} fill={item.color} fillOpacity={0.13} strokeWidth={2} />)}
    </RadarChart></ResponsiveContainer></div>;
}
