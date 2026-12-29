import { usePieHover } from "@/components/ui/ChartTooltip";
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

const PIE_COLORS = ["#115E59", "#B45309", "#B91C1C", "#3F7A73", "#78716C", "#D6D3D1"];

const axisTick = { fontSize: 11, fill: "#78716C" } as const;

const axisLine = { stroke: "#E5E5E0" } as const;

const gridProps = { strokeDasharray: "2 4", stroke: "#E5E5E0", vertical: false } as const;

const tooltipStyle = {
  borderRadius: 4,
  border: "1px solid #E5E5E0",
  borderColor: "#E5E5E0",
  fontSize: 12,
  color: "#1C1917",
  boxShadow: "0 18px 40px -32px rgba(28,25,34,0.55)",
} as const;

const tooltipLabelStyle = { fontSize: 11, color: "#78716C" } as const;

const legendStyle = { fontSize: 11, paddingTop: 8, color: "#57534E" } as const;

export function ReportChartView({ chart }: { chart: ReportChartSpec }) {
  const hover = usePieHover(chart.kind === "pie" ? chart.data.map((row, i) => ({
    label: String(row[chart.xKey]), value: Number(row[chart.series[0]?.key ?? "value"]),
    color: PIE_COLORS[i % PIE_COLORS.length]!,
  })) : [], chart.series[0]?.label === "Certificates" ? "certificate" : "asset");
  if (chart.data.length === 0) {
    return (
      <div className="grid h-[280px] place-items-center text-sm text-stone-500">
        No data available for this chart yet.
      </div>
    );
  }

  if (chart.kind === "pie") {
    return (
      <>
        {hover.tooltip}
        <ResponsiveContainer width="100%" height="100%" minWidth={0}>
          <PieChart>
            <Pie {...hover.events} isAnimationActive={false}
              data={chart.data}
              dataKey={chart.series[0]?.key ?? "value"}
              nameKey={chart.xKey}
              cx="50%"
              cy="50%"
              innerRadius={62}
              outerRadius={102}
              paddingAngle={1}
              stroke="#FAFAF8"
              strokeWidth={2}
            >
              {chart.data.map((entry, index) => (
                <Cell style={hover.style(index)} key={`${String(entry[chart.xKey])}-${index}`} fill={PIE_COLORS[index % PIE_COLORS.length]} />
              ))}
            </Pie>
            <Legend wrapperStyle={legendStyle} />
          </PieChart>
        </ResponsiveContainer>
      </>
    );
  }

  if (chart.kind === "line" || chart.kind === "area") {
    const ChartComponent = chart.kind === "line" ? LineChart : AreaChart;
    return (
      <ResponsiveContainer width="100%" height="100%" minWidth={0}>
        <ChartComponent data={chart.data} margin={{ top: 8, right: 16, left: -8, bottom: 0 }}>
          <CartesianGrid {...gridProps} />
          <XAxis dataKey={chart.xKey} tick={axisTick} tickLine={false} axisLine={axisLine} dy={4} />
          <YAxis tick={axisTick} tickLine={false} axisLine={false} width={40} />
          <Tooltip contentStyle={tooltipStyle} labelStyle={tooltipLabelStyle} />
          <Legend wrapperStyle={legendStyle} />
          {chart.series.map((series) =>
            chart.kind === "line" ? (
              <Line
                key={series.key}
                type="monotone"
                dataKey={series.key}
                name={series.label}
                stroke={series.color}
                strokeWidth={1.5}
                dot={{ r: 2.5, fill: "#FAFAF8", stroke: series.color, strokeWidth: 1.5 }}
                activeDot={{ r: 4, fill: "#FAFAF8", stroke: series.color, strokeWidth: 1.5 }}
              />
            ) : (
              <Area
                key={series.key}
                type="monotone"
                dataKey={series.key}
                name={series.label}
                stroke={series.color}
                fill={series.color}
                fillOpacity={0.1}
                strokeWidth={1.5}
              />
            ),
          )}
        </ChartComponent>
      </ResponsiveContainer>
    );
  }

  const stacked = chart.kind === "stackedBar";
  return (
    <ResponsiveContainer width="100%" height="100%" minWidth={0}>
      <BarChart data={chart.data} barCategoryGap="18%" margin={{ top: 16, right: 20, left: 0, bottom: 6 }}>
        <CartesianGrid {...gridProps} />
        <XAxis dataKey={chart.xKey} tick={axisTick} tickLine={false} axisLine={axisLine} dy={4} />
        <YAxis tick={axisTick} tickLine={false} axisLine={false} allowDecimals={false} width={40} />
        <Tooltip
          contentStyle={tooltipStyle}
          labelStyle={tooltipLabelStyle}
          cursor={{ fill: "rgba(120,113,108,0.07)" }}
        />
        <Legend wrapperStyle={legendStyle} />
        {chart.series.map((series) => (
          <Bar
            key={series.key}
            dataKey={series.key}
            name={series.label}
            fill={series.color}
            stackId={stacked ? "stack" : undefined}
            maxBarSize={72}
          />
        ))}
      </BarChart>
    </ResponsiveContainer>
  );
}
