import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

export default function AdminOverviewChart({ data = [] }) {
  return (
    <div className="h-[260px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data}>
          <defs>
            <linearGradient id="esnexAttemptsGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#08B7B0" stopOpacity={0.25} />
              <stop offset="95%" stopColor="#08B7B0" stopOpacity={0} />
            </linearGradient>
            <linearGradient id="esnexSignupsGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#082B59" stopOpacity={0.2} />
              <stop offset="95%" stopColor="#082B59" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
          <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: "#64748B" }} />
          <YAxis axisLine={false} tickLine={false} allowDecimals={false} tick={{ fontSize: 12, fill: "#64748B" }} />
          <Tooltip
            contentStyle={{
              borderRadius: "12px",
              border: "1px solid #E2E8F0",
              boxShadow: "0 10px 25px rgba(8,43,89,0.08)",
              fontSize: "12px",
            }}
          />
          <Area
            type="monotone"
            dataKey="attempts"
            name="Assessment Attempts"
            stroke="#08B7B0"
            strokeWidth={2.5}
            fill="url(#esnexAttemptsGrad)"
          />
          <Area
            type="monotone"
            dataKey="signups"
            name="New Registrations"
            stroke="#082B59"
            strokeWidth={2}
            fill="url(#esnexSignupsGrad)"
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
