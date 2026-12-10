import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { ReportChartSpec } from "@/pages/reports/reportDefinitions";

const PIE_COLORS = ["#0f766e", "#f59e0b", "#e11d48", "#0284c7", "#7c3aed", "#64748b"];

const axisProps = {
  tick: { fontSize: 11, fill: "#475569" },
  stroke: "#cbd5e1",
} as const;

const gridProps = { strokeDasharray: "3 3", stroke: "#e2e8f0" } as const;

export function ReportChartView({ chart }: { chart: ReportChartSpec }) {
  if (chart.data.length === 0) {
    return (
      <div className="grid h-[280px] place-items-center text-sm text-slate-500">
        No data available for this chart yet.
      </div>
    );
  }

  if (chart.kind === "pie") {
    return (
      <ResponsiveContainer width="100%" height={300}>
        <PieChart>
          <Pie
            data={chart.data}
            dataKey={chart.series[0]?.key ?? "value"}
            nameKey={chart.xKey}
            cx="50%"
            cy="50%"
            innerRadius={58}
            outerRadius={104}
            paddingAngle={2}
          >
            {chart.data.map((entry, index) => (
              <Cell key={`${String(entry[chart.xKey])}-${index}`} fill={PIE_COLORS[index % PIE_COLORS.length]} />
            ))}
          </Pie>
          <Tooltip
            contentStyle={{ borderRadius: 10, borderColor: "#e2e8f0", fontSize: 12 }}
            formatter={(value) => [String(value), "Count"]}
          />
          <Legend wrapperStyle={{ fontSize: 12 }} />
        </PieChart>
      </ResponsiveContainer>
    );
  }

  if (chart.kind === "line" || chart.kind === "area") {
    const ChartComponent = chart.kind === "line" ? LineChart : AreaChart;
    return (
      <ResponsiveContainer width="100%" height={300}>
        <ChartComponent data={chart.data} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
          <CartesianGrid {...gridProps} />
          <XAxis dataKey={chart.xKey} {...axisProps} />
          <YAxis {...axisProps} />
          <Tooltip contentStyle={{ borderRadius: 10, borderColor: "#e2e8f0", fontSize: 12 }} />
          <Legend wrapperStyle={{ fontSize: 12 }} />
          {chart.series.map((series) =>
            chart.kind === "line" ? (
              <Line
                key={series.key}
                type="monotone"
                dataKey={series.key}
                name={series.label}
                stroke={series.color}
                strokeWidth={2}
                dot={{ r: 2.5 }}
              />
            ) : (
              <Area
                key={series.key}
                type="monotone"
                dataKey={series.key}
                name={series.label}
                stroke={series.color}
                fill={series.color}
                fillOpacity={0.14}
                strokeWidth={2}
              />
            ),
          )}
        </ChartComponent>
      </ResponsiveContainer>
    );
  }

  const stacked = chart.kind === "stackedBar";
  return (
    <ResponsiveContainer width="100%" height={300}>
      <BarChart data={chart.data} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
        <CartesianGrid {...gridProps} />
        <XAxis dataKey={chart.xKey} {...axisProps} />
        <YAxis {...axisProps} allowDecimals={false} />
        <Tooltip contentStyle={{ borderRadius: 10, borderColor: "#e2e8f0", fontSize: 12 }} />
        <Legend wrapperStyle={{ fontSize: 12 }} />
        {chart.series.map((series) => (
          <Bar
            key={series.key}
            dataKey={series.key}
            name={series.label}
            fill={series.color}
            stackId={stacked ? "stack" : undefined}
            radius={stacked ? [0, 0, 0, 0] : [4, 4, 0, 0]}
            maxBarSize={54}
          />
        ))}
      </BarChart>
    </ResponsiveContainer>
  );
}
