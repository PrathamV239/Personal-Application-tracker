"use client";

import { useState, useTransition } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Bell, Briefcase, CalendarCheck, Target, TrendingUp } from "lucide-react";
import { getInsightsData, type BreakdownRow, type InsightsData } from "@/actions/insights";
import { MIN_SAMPLE_FOR_RATE } from "@/lib/constants";
import { formatISTDate } from "@/lib/date";
import { cn } from "@/lib/utils";
import { shortDate } from "@/components/applications/StatusBadge";

const RANGE_OPTIONS = [
  { value: 7, label: "7 days" },
  { value: 30, label: "30 days" },
  { value: 90, label: "90 days" },
  { value: 0, label: "All time" },
];

function percent(part: number, whole: number): number {
  return whole > 0 ? Math.round((part / whole) * 100) : 0;
}

function RateCell({ part, whole }: { part: number; whole: number }) {
  if (whole < MIN_SAMPLE_FOR_RATE) {
    return (
      <span className="text-muted-foreground" title={`Needs at least ${MIN_SAMPLE_FOR_RATE} applications for a reliable rate`}>
        {part} of {whole}
      </span>
    );
  }
  const pct = percent(part, whole);
  return (
    <div className="flex items-center gap-2 justify-end">
      <div className="hidden sm:block h-1.5 w-16 rounded-full bg-secondary overflow-hidden">
        <div className="h-full rounded-full bg-primary" style={{ width: `${Math.min(100, pct)}%` }} />
      </div>
      <span className="font-bold text-foreground w-9 text-right">{pct}%</span>
    </div>
  );
}

function BreakdownTable({
  title,
  hint,
  rows,
  firstColumn,
}: {
  title: string;
  hint?: string;
  rows: (BreakdownRow & { note?: string })[];
  firstColumn: string;
}) {
  return (
    <section className="rounded-xl border border-border bg-card shadow-sm overflow-hidden">
      <div className="px-4 pt-4 pb-3">
        <h2 className="text-sm font-bold text-foreground">{title}</h2>
        {hint && <p className="text-xs text-muted-foreground mt-0.5">{hint}</p>}
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[420px] text-left text-xs">
          <thead>
            <tr className="bg-secondary/40 text-[11px] font-semibold text-muted-foreground">
              <th className="py-2 pl-4 pr-2">{firstColumn}</th>
              <th className="py-2 px-2 text-right">Applied</th>
              <th className="py-2 px-2 text-right">Replies</th>
              <th className="py-2 px-2 text-right">Interviews</th>
              <th className="py-2 px-2 text-right">Offers</th>
              <th className="py-2 pl-2 pr-4 text-right">Reply rate</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-8 text-center text-muted-foreground">
                  Nothing to show for this period yet.
                </td>
              </tr>
            ) : (
              rows.map((row) => (
                <tr key={row.label} className="border-t border-border/60">
                  <td className="py-2 pl-4 pr-2 font-semibold text-foreground">
                    {row.label}
                    {row.note && <span className="ml-2 font-normal text-muted-foreground">{row.note}</span>}
                  </td>
                  <td className="py-2 px-2 text-right text-foreground">{row.applied}</td>
                  <td className="py-2 px-2 text-right text-foreground">{row.responded}</td>
                  <td className="py-2 px-2 text-right text-foreground">{row.interviews}</td>
                  <td className="py-2 px-2 text-right text-foreground">{row.offers}</td>
                  <td className="py-2 pl-2 pr-4 text-right">
                    <RateCell part={row.responded} whole={row.applied} />
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function StatTile({
  icon,
  label,
  value,
  sub,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  sub?: string;
}) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-border bg-card p-3 sm:p-4 shadow-sm">
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-secondary">{icon}</div>
      <div className="min-w-0">
        <div className="text-xs font-medium text-muted-foreground">{label}</div>
        <div className="text-lg font-bold text-foreground leading-tight">{value}</div>
        {sub && <div className="text-[11px] text-muted-foreground truncate">{sub}</div>}
      </div>
    </div>
  );
}

export function InsightsPageClient({ initialData }: { initialData: InsightsData }) {
  const [data, setData] = useState<InsightsData>(initialData);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function changeRange(range: number) {
    if (range === data.range) return;
    setError(null);
    startTransition(async () => {
      try {
        setData(await getInsightsData(range));
      } catch (e) {
        setError(e instanceof Error ? e.message : "Could not load insights.");
      }
    });
  }

  const { totals, funnel, followupEffect } = data;
  const funnelSteps = [
    { label: "Applied", value: funnel.applied },
    { label: "Got a response", value: funnel.responded },
    { label: "Interview", value: funnel.interviews },
    { label: "Offer", value: funnel.offers },
  ];

  const channelRows = data.byChannel.map((c) => ({
    ...c,
    note: c.countsAsApplication ? undefined : "not counted in totals",
  }));

  const chartData = data.daily.map((d) => ({
    ...d,
    label: shortDate(d.date),
  }));

  const withRate = percent(followupEffect.withFollowup.responded, followupEffect.withFollowup.total);
  const withoutRate = percent(followupEffect.withoutFollowup.responded, followupEffect.withoutFollowup.total);
  const hasFollowupData =
    followupEffect.withFollowup.total >= MIN_SAMPLE_FOR_RATE && followupEffect.withoutFollowup.total >= MIN_SAMPLE_FOR_RATE;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-border/80 gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground">Insights</h1>
          <p className="text-xs sm:text-sm text-muted-foreground">
            Which channels, resumes and sources are getting replies.
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-lg border border-border bg-card p-1 self-start sm:self-auto" role="group" aria-label="Time range">
          {RANGE_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              onClick={() => changeRange(opt.value)}
              disabled={isPending}
              aria-pressed={data.range === opt.value}
              className={cn(
                "rounded-md px-3 py-1.5 text-xs font-semibold transition cursor-pointer disabled:cursor-wait",
                data.range === opt.value
                  ? "bg-primary text-primary-foreground shadow"
                  : "text-muted-foreground hover:text-foreground hover:bg-secondary"
              )}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-destructive/40 bg-destructive/10 p-2.5 text-xs font-medium text-destructive-foreground">
          {error}
        </div>
      )}

      <div className={cn("space-y-6 transition-opacity", isPending && "opacity-60")}>
        {/* Tiles */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <StatTile
            icon={<Briefcase className="h-4 w-4 text-primary" />}
            label="Applications"
            value={String(totals.applied)}
            sub={`${totals.avgPerDay} per day on average`}
          />
          <StatTile
            icon={<Bell className="h-4 w-4 text-amber-500" />}
            label="Follow-ups taken"
            value={String(totals.followupsTaken)}
          />
          <StatTile
            icon={<Target className="h-4 w-4 text-emerald-500" />}
            label={`Days at ${data.dailyTarget}+`}
            value={String(totals.daysAtTarget)}
            sub={data.range === 0 ? "in the last 90 days" : `of ${data.range} days`}
          />
          <StatTile
            icon={<TrendingUp className="h-4 w-4 text-blue-400" />}
            label="Best day"
            value={totals.bestDay ? String(totals.bestDay.count) : "—"}
            sub={totals.bestDay ? formatISTDate(totals.bestDay.date) : "No applications yet"}
          />
        </div>

        {/* Daily chart */}
        <section className="rounded-xl border border-border bg-card p-4 shadow-sm">
          <div className="mb-3">
            <h2 className="text-sm font-bold text-foreground">Daily activity</h2>
            <p className="text-xs text-muted-foreground">
              Applications and follow-ups per day, with your daily target as the dashed line
              {data.range === 0 ? " (last 90 days)" : ""}.
            </p>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }}
                  tickLine={false}
                  axisLine={false}
                  interval="preserveStartEnd"
                  minTickGap={24}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }}
                  tickLine={false}
                  axisLine={false}
                />
                <Tooltip
                  cursor={{ fill: "hsl(var(--secondary))" }}
                  contentStyle={{
                    background: "hsl(var(--card))",
                    border: "1px solid hsl(var(--border))",
                    borderRadius: 8,
                    fontSize: 12,
                    color: "hsl(var(--foreground))",
                  }}
                  labelStyle={{ color: "hsl(var(--foreground))", fontWeight: 700 }}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <ReferenceLine y={data.dailyTarget} stroke="hsl(var(--muted-foreground))" strokeDasharray="4 4" />
                <Bar dataKey="applied" name="Applied" fill="hsl(var(--primary))" radius={[3, 3, 0, 0]} />
                <Bar dataKey="followups" name="Follow-ups" fill="#f59e0b" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* Funnel + follow-up effect */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <section className="rounded-xl border border-border bg-card p-4 shadow-sm">
            <h2 className="text-sm font-bold text-foreground">Funnel</h2>
            <p className="text-xs text-muted-foreground mb-4">
              How far applications get. A response means a reply, interview, offer or rejection.
            </p>
            {funnel.applied === 0 ? (
              <div className="py-8 text-center text-xs text-muted-foreground">
                No applications in this period yet.
              </div>
            ) : (
              <div className="space-y-3">
                {funnelSteps.map((step) => (
                  <div key={step.label}>
                    <div className="flex items-baseline justify-between text-xs mb-1">
                      <span className="font-semibold text-foreground">{step.label}</span>
                      <span className="text-muted-foreground">
                        <span className="font-bold text-foreground">{step.value}</span>
                        {funnel.applied > 0 && step.label !== "Applied" && ` (${percent(step.value, funnel.applied)}% of applied)`}
                      </span>
                    </div>
                    <div className="h-2.5 w-full rounded-full bg-secondary overflow-hidden">
                      <div
                        className="h-full rounded-full bg-primary transition-all duration-500"
                        style={{ width: `${Math.max(step.value > 0 ? 2 : 0, percent(step.value, funnel.applied))}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-xl border border-border bg-card p-4 shadow-sm">
            <h2 className="text-sm font-bold text-foreground">Do follow-ups help?</h2>
            <p className="text-xs text-muted-foreground mb-4">
              Cold emails, DMs and other entries with reminders, split by whether you followed up.
            </p>
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-lg bg-secondary/40 p-3">
                <div className="text-xs text-muted-foreground">Followed up</div>
                <div className="text-2xl font-bold text-foreground leading-tight">
                  {followupEffect.withFollowup.total >= MIN_SAMPLE_FOR_RATE ? `${withRate}%` : "—"}
                </div>
                <div className="text-[11px] text-muted-foreground">
                  {followupEffect.withFollowup.responded} of {followupEffect.withFollowup.total} replied
                </div>
              </div>
              <div className="rounded-lg bg-secondary/40 p-3">
                <div className="text-xs text-muted-foreground">No follow-up</div>
                <div className="text-2xl font-bold text-foreground leading-tight">
                  {followupEffect.withoutFollowup.total >= MIN_SAMPLE_FOR_RATE ? `${withoutRate}%` : "—"}
                </div>
                <div className="text-[11px] text-muted-foreground">
                  {followupEffect.withoutFollowup.responded} of {followupEffect.withoutFollowup.total} replied
                </div>
              </div>
            </div>
            <p className="mt-3 text-[11px] text-muted-foreground">
              {hasFollowupData
                ? "Treat this as a hint, not proof: people who reply early never reach a follow-up."
                : `Percentages appear once each group has ${MIN_SAMPLE_FOR_RATE} or more entries.`}
            </p>
          </section>
        </div>

        {/* Breakdowns */}
        <BreakdownTable
          title="By channel"
          hint="Where your replies come from."
          rows={channelRows}
          firstColumn="Channel"
        />
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <BreakdownTable title="By resume" hint="Which version gets answered." rows={data.byResume} firstColumn="Resume" />
          <BreakdownTable
            title="By where you found the job"
            hint="Telegram, WhatsApp, searches and so on."
            rows={data.byFoundVia}
            firstColumn="Source"
          />
        </div>

        {/* Checklist */}
        <section className="rounded-xl border border-border bg-card p-4 shadow-sm">
          <div className="flex items-center gap-2 mb-1">
            <CalendarCheck className="h-4 w-4 text-primary" />
            <h2 className="text-sm font-bold text-foreground">Nightly routine, last 14 days</h2>
          </div>
          <p className="text-xs text-muted-foreground mb-3">A filled square means you ticked it that day.</p>
          {data.checklist.items.length === 0 ? (
            <div className="py-6 text-center text-xs text-muted-foreground">
              No routines yet. Add some in Settings.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[460px] text-xs">
                <thead>
                  <tr>
                    <th className="pb-2 pr-3 text-left font-semibold text-muted-foreground">Routine</th>
                    {data.checklist.dates.map((d) => (
                      <th
                        key={d}
                        className={cn(
                          "pb-2 px-0.5 text-center font-medium text-[10px]",
                          d === data.today ? "text-primary" : "text-muted-foreground"
                        )}
                      >
                        {Number(d.slice(8, 10))}
                      </th>
                    ))}
                    <th className="pb-2 pl-3 text-right font-semibold text-muted-foreground">Done</th>
                  </tr>
                </thead>
                <tbody>
                  {data.checklist.items.map((item) => (
                    <tr key={item.id} className="border-t border-border/60">
                      <td className="py-2 pr-3 font-medium text-foreground">{item.name}</td>
                      {item.days.map((done, i) => (
                        <td key={data.checklist.dates[i]} className="px-0.5 py-2 text-center">
                          <span
                            title={`${shortDate(data.checklist.dates[i])}: ${done ? "done" : "not done"}`}
                            className={cn(
                              "inline-block h-3.5 w-3.5 rounded-[3px]",
                              done ? "bg-emerald-500" : "bg-secondary"
                            )}
                          />
                        </td>
                      ))}
                      <td className="py-2 pl-3 text-right font-semibold text-foreground">{item.doneCount}/14</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
