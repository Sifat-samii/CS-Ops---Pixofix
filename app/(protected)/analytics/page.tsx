import Link from "next/link";

import { PageHeader } from "../../components/page-header";
import { requireRole } from "../../../lib/auth/guards";
import { getPrismaClient } from "../../../lib/prisma";
import { getSupportMetrics } from "../../../lib/analytics/server/support-metrics";

const CATEGORY_LABELS = {
  NEW_ORDER: "New order",
  REVISION: "Revision",
  APPROVAL: "Approval",
  FEEDBACK: "Feedback",
  COMMUNICATION: "Communication",
  SYSTEM_NOTIFICATION: "System notification",
  OOO_BOUNCE: "OOO / bounce",
} as const;

export default async function AnalyticsPage({
  searchParams,
}: {
  searchParams: Promise<{ range?: string }>;
}) {
  await requireRole(["ADMIN"]);
  const query = await searchParams;
  const days = query.range === "7d" ? 7 : 30;
  const to = new Date();
  const from = new Date(to.getTime() - days * 24 * 60 * 60 * 1_000);
  const metrics = await getSupportMetrics(getPrismaClient(), { from, to });
  const ticketCount = metrics.byMailbox.client + metrics.byMailbox.portal;

  return (
    <main aria-labelledby="analytics-title">
      <PageHeader
        kicker="Operations"
        title="Support analytics"
        titleId="analytics-title"
        subtitle="Read-only service health, workload, and team performance for the selected window."
        actions={<RangePicker days={days} />}
      />

      {ticketCount === 0 ? (
        <section className="ui-panel-dashed" aria-label="No analytics data">
          <div>
            <h2 className="text-base font-semibold">No ticket activity</h2>
            <p className="mt-1 text-sm text-muted">
              There are no tickets in the last {days} days. Try a wider range.
            </p>
          </div>
        </section>
      ) : (
        <>
          <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5" aria-label="Support metrics">
            <MetricCard label="Open tickets" value={metrics.openCount.toLocaleString()} />
            <MetricCard label="Resolved tickets" value={metrics.resolvedCount.toLocaleString()} />
            <MetricCard label="SLA breaches" value={metrics.breachCount.toLocaleString()} tone="danger" />
            <MetricCard
              label="First-response compliance"
              value={formatPercent(metrics.slaComplianceFirstResponse)}
              tone="success"
            />
            <MetricCard label="Work vs noise" value={`${formatNumber(metrics.workVsNoiseRatio)}×`} />
          </section>

          <div className="mt-4 grid gap-4 xl:grid-cols-[0.8fr_1.2fr]">
            <section className="ui-panel p-4" aria-labelledby="ticket-mix-title">
              <h2 id="ticket-mix-title" className="text-base font-semibold">Ticket mix</h2>
              <p className="mt-1 text-sm text-muted">Volume by mailbox purpose and ticket category.</p>
              <dl className="mt-4 grid grid-cols-2 gap-3">
                <MixItem label="Client mail" value={metrics.byMailbox.client} />
                <MixItem label="Portal mail" value={metrics.byMailbox.portal} />
              </dl>
              <div className="mt-4 overflow-hidden rounded-lg border border-border">
                <table className="ui-table">
                  <thead><tr><th>Category</th><th className="text-right">Tickets</th></tr></thead>
                  <tbody>
                    {Object.entries(metrics.byCategory).map(([category, count]) => (
                      <tr key={category}>
                        <td>{CATEGORY_LABELS[category as keyof typeof CATEGORY_LABELS]}</td>
                        <td className="text-right tabular-nums">{count}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="ui-panel overflow-hidden" aria-labelledby="executive-performance-title">
              <div className="p-4">
                <h2 id="executive-performance-title" className="text-base font-semibold">Executive performance</h2>
                <p className="mt-1 text-sm text-muted">Currently assigned tickets created in this window.</p>
              </div>
              {metrics.byExecutive.length === 0 ? (
                <p className="border-t border-border p-6 text-center text-sm text-muted">No assigned ticket activity in this range.</p>
              ) : (
                <div className="overflow-x-auto border-t border-border">
                  <table className="ui-table">
                    <thead>
                      <tr><th>Executive</th><th>Assigned</th><th>Avg. first response</th><th>Breaches</th></tr>
                    </thead>
                    <tbody>
                      {metrics.byExecutive.map((row) => (
                        <tr key={row.userId}>
                          <td className="font-medium">{row.name}</td>
                          <td className="tabular-nums">{row.assigned}</td>
                          <td className="tabular-nums">{formatDuration(row.avgFirstResponseMs)}</td>
                          <td className="tabular-nums">{row.breaches}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
        </>
      )}
    </main>
  );
}

function RangePicker({ days }: { days: number }) {
  return (
    <nav className="inline-flex rounded-lg border border-border bg-card p-1" aria-label="Analytics range">
      <RangeLink active={days === 7} href="/analytics?range=7d">Last 7 days</RangeLink>
      <RangeLink active={days === 30} href="/analytics?range=30d">Last 30 days</RangeLink>
    </nav>
  );
}

function RangeLink({ active, children, href }: { active: boolean; children: string; href: string }) {
  return (
    <Link
      className={`rounded-md px-3 py-1.5 text-sm font-medium ${active ? "bg-accent text-white" : "text-muted hover:text-text-primary"}`}
      href={href}
      aria-current={active ? "page" : undefined}
    >
      {children}
    </Link>
  );
}

function MetricCard({ label, value, tone }: { label: string; value: string; tone?: "danger" | "success" }) {
  const color = tone === "danger" ? "text-danger" : tone === "success" ? "text-success" : "text-text-primary";
  return (
    <article className="ui-panel p-4">
      <p className="text-xs font-semibold uppercase tracking-[0.1em] text-muted">{label}</p>
      <p className={`mt-2 text-2xl font-semibold tabular-nums ${color}`}>{value}</p>
    </article>
  );
}

function MixItem({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-lg border border-border bg-surface p-3">
      <dt className="text-xs font-medium text-muted">{label}</dt>
      <dd className="mt-1 text-xl font-semibold tabular-nums">{value}</dd>
    </div>
  );
}

function formatPercent(value: number) {
  return new Intl.NumberFormat("en", { style: "percent", maximumFractionDigits: 1 }).format(value);
}

function formatNumber(value: number) {
  return new Intl.NumberFormat("en", { maximumFractionDigits: 1 }).format(value);
}

function formatDuration(value: number) {
  if (value <= 0) return "—";
  const minutes = Math.round(value / 60_000);
  if (minutes < 60) return `${minutes}m`;
  return `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}
