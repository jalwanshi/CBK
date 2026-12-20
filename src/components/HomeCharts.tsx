import { useEffect, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { usePreferences } from '../context/PreferencesContext';
import { formatINR } from '../lib/format';
import type { HomeSummary } from '../lib/homeSummary';
import { hasAnimatedOnce, markAnimatedOnce } from '../lib/motionOnce';
import { getChartThemePalette } from '../lib/themeTokens';

interface HomeChartsProps {
  summary: HomeSummary;
}

export function HomeCharts({ summary }: HomeChartsProps) {
  const { t, theme } = usePreferences();
  const palette = getChartThemePalette(theme);
  const [animateCharts] = useState(() => !hasAnimatedOnce('home:charts'));

  useEffect(() => {
    markAnimatedOnce('home:charts');
  }, []);

  const hasMonthlyData = summary.monthlyIncomeSeries.some((m) => m.income > 0);
  const hasCarIncomeData = summary.incomePerCarSeries.some((c) => c.income > 0);
  const hasSplitData =
    summary.totalReceived > 0 || summary.totalPendingBalance > 0;

  const receivedVsPendingData = [
    {
      name: t.home.receivedLabel,
      value: summary.totalReceived,
      color: palette.chart3,
    },
    {
      name: t.home.pendingBalanceLabel,
      value: summary.totalPendingBalance,
      color: palette.chart2,
    },
  ];

  const tooltipStyle = {
    backgroundColor: palette.tooltipBg,
    borderColor: palette.tooltipBorder,
    borderRadius: '12px',
    color: palette.tooltipText,
    fontSize: '12px',
  };

  const peakMonth = summary.monthlyIncomeSeries.reduce(
    (best, cur) => (cur.income > best.income ? cur : best),
    summary.monthlyIncomeSeries[0] ?? { label: '—', income: 0 },
  );
  const topCar = summary.incomePerCarSeries[0] ?? null;

  return (
    <section className="grid gap-4 lg:grid-cols-3">
      {/* 1. Monthly Income (Smooth Area Chart) */}
      <div
        className="min-w-0 rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)] p-4"
        style={{ boxShadow: 'var(--shadow-sm)' }}
      >
        <h2 className="mb-3 text-sm font-bold text-[var(--text)]">
          {t.home.charts.monthlyIncomeTitle}
        </h2>
        {!hasMonthlyData ? (
          <p className="py-12 text-center text-xs text-[var(--text-muted)]">
            {t.home.charts.noChartData}
          </p>
        ) : (
          <>
            <div className="h-52 w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={summary.monthlyIncomeSeries}>
                  <CartesianGrid strokeDasharray="3 3" stroke={palette.grid} />
                  <XAxis dataKey="label" stroke={palette.axis} fontSize={11} />
                  <YAxis stroke={palette.axis} fontSize={11} width={45} />
                  <Tooltip
                    contentStyle={tooltipStyle}
                    formatter={(val) => formatINR(Number(val ?? 0))}
                  />
                  <Area
                    type="monotone"
                    dataKey="income"
                    stroke={palette.chart1}
                    fill={palette.chart2}
                    fillOpacity={0.25}
                    strokeWidth={2.2}
                    isAnimationActive={animateCharts}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
            <p className="mt-2 text-xs text-[var(--text-muted)] tabular-nums">
              Peak: {peakMonth.label} ({formatINR(peakMonth.income)})
            </p>
          </>
        )}
      </div>

      {/* 2. Received vs Pending (Donut) */}
      <div
        className="min-w-0 rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)] p-4"
        style={{ boxShadow: 'var(--shadow-sm)' }}
      >
        <h2 className="mb-3 text-sm font-bold text-[var(--text)]">
          {t.home.charts.receivedVsPendingTitle}
        </h2>
        {!hasSplitData ? (
          <p className="py-12 text-center text-xs text-[var(--text-muted)]">
            {t.home.charts.noChartData}
          </p>
        ) : (
          <div className="flex flex-col items-center">
            <div className="h-44 w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={receivedVsPendingData}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={45}
                    outerRadius={68}
                    paddingAngle={3}
                    isAnimationActive={animateCharts}
                  >
                    {receivedVsPendingData.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={tooltipStyle}
                    formatter={(val) => formatINR(Number(val ?? 0))}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="flex flex-wrap justify-center gap-4 text-xs font-semibold tabular-nums">
              {receivedVsPendingData.map((item) => (
                <span
                  key={item.name}
                  className="inline-flex items-center gap-1.5 text-[var(--text)]"
                >
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: item.color }}
                  />
                  <span>
                    {item.name}: {formatINR(item.value)}
                  </span>
                </span>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* 3. Income per Car */}
      <div
        className="min-w-0 rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)] p-4"
        style={{ boxShadow: 'var(--shadow-sm)' }}
      >
        <h2 className="mb-3 text-sm font-bold text-[var(--text)]">
          {t.home.charts.incomePerCarTitle}
        </h2>
        {!hasCarIncomeData ? (
          <p className="py-12 text-center text-xs text-[var(--text-muted)]">
            {t.home.charts.noChartData}
          </p>
        ) : (
          <>
            <div className="h-52 w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={summary.incomePerCarSeries}>
                  <CartesianGrid strokeDasharray="3 3" stroke={palette.grid} />
                  <XAxis dataKey="name" stroke={palette.axis} fontSize={11} />
                  <YAxis stroke={palette.axis} fontSize={11} width={45} />
                  <Tooltip
                    contentStyle={tooltipStyle}
                    formatter={(val) => formatINR(Number(val ?? 0))}
                  />
                  <Bar
                    dataKey="income"
                    radius={[6, 6, 0, 0]}
                    isAnimationActive={animateCharts}
                  >
                    {summary.incomePerCarSeries.map((car) => (
                      <Cell key={car.vehicleId} fill={car.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
            {topCar ? (
              <p className="mt-2 text-xs text-[var(--text-muted)] tabular-nums">
                Top: {topCar.name} ({formatINR(topCar.income)})
              </p>
            ) : null}
          </>
        )}
      </div>
    </section>
  );
}

