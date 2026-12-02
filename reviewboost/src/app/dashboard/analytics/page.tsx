import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { BarChart3, Download, Lock, Monitor, Smartphone, Tablet, HelpCircle } from "lucide-react";
import { getAccount, getBreakdown, getBusinesses, getDailyStats, getStatsByBusiness } from "@/lib/dal";
import { formatNumber, cn } from "@/lib/utils";
import { EmptyState, PageHeader, PageSkeleton } from "@/components/dashboard/page-header";
import { Delta, StatTile } from "@/components/dashboard/stat-tile";
import { DailyChart } from "@/components/dashboard/daily-chart";
import { BusinessSwitcher } from "@/components/dashboard/business-switcher";
import { WeekdayChart, HourChart } from "@/components/dashboard/breakdown-charts";
import { SERIES_COLORS } from "@/components/dashboard/bar-chart";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Alert } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";
import type { Breakdown } from "@/lib/types";

export const metadata: Metadata = { title: "Analytics" };

const RANGES = [7, 30, 90] as const;
const WEEKDAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

export default function AnalyticsPage({ searchParams }: PageProps<"/dashboard/analytics">) {
  return (
    <Suspense fallback={<PageSkeleton cards={3} />}>
      <Analytics searchParams={searchParams} />
    </Suspense>
  );
}

async function Analytics({ searchParams }: { searchParams: PageProps<"/dashboard/analytics">["searchParams"] }) {
  const params = await searchParams;
  const [account, businesses] = await Promise.all([getAccount(), getBusinesses()]);
  const plan = account.plan;

  if (!businesses.length) {
    return (
      <>
        <PageHeader title="Analytics" />
        <EmptyState
          icon={<BarChart3 className="size-5" />}
          title="No data yet"
          description="Analytics appear here once you've set up a business and customers start scanning your QR code."
          action={
            <Link href={plan ? "/dashboard/businesses/new" : "/dashboard/billing"} className={buttonVariants({ size: "lg" })}>
              {plan ? "Add your business" : "Choose a plan"}
            </Link>
          }
        />
      </>
    );
  }

  const maxDays = plan?.analyticsDays ?? 30;
  const requested = Number(params.range);
  const range = (RANGES as readonly number[]).includes(requested) ? requested : 30;
  const locked = range > maxDays;
  const days = locked ? 30 : range;

  const business = typeof params.b === "string" ? businesses.find((b) => b.id === params.b) : undefined;
  const businessId = business?.id ?? null;
  const tz = account.profile.timezone;
  const advanced = Boolean(plan?.advancedAnalytics);

  const [daily, breakdown, byBusiness] = await Promise.all([
    getDailyStats(days * 2, tz, businessId),
    advanced ? getBreakdown(days, tz, businessId) : Promise.resolve(null),
    businesses.length > 1 && !businessId ? getStatsByBusiness(days, tz) : Promise.resolve(null),
  ]);

  const current = daily.slice(-days);
  const previous = daily.slice(0, -days);
  const total = (rows: typeof daily, key?: "qr_scans" | "link_clicks") =>
    rows.reduce((acc, d) => acc + (key ? d[key] : d.qr_scans + d.link_clicks), 0);
  const period = `previous ${days} days`;

  const hrefFor = (r: number, b: string | null = businessId) => {
    const sp = new URLSearchParams();
    sp.set("range", String(r));
    if (b) sp.set("b", b);
    return `/dashboard/analytics?${sp.toString()}`;
  };
  const exportHref = `/api/analytics/export?range=${days}`;

  return (
    <>
      <PageHeader
        title="Analytics"
        description={`Visits to your Google review page${business ? ` for ${business.name}` : ""}. Times shown in ${tz.replace(/_/g, " ")}.`}
      />

      {/* Filters: one row above everything they scope */}
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <nav className="inline-flex rounded-lg border border-navy-200 bg-white p-0.5 shadow-[0_1px_1px_rgb(11_21_48/0.03)]" aria-label="Date range">
          {RANGES.map((r) => {
            const isLocked = r > maxDays;
            const active = r === days && !locked;
            return (
              <Link
                key={r}
                href={isLocked ? "/dashboard/billing" : hrefFor(r)}
                aria-current={active ? "true" : undefined}
                title={isLocked ? "Available on Pro and Business" : undefined}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-[13px] font-medium transition-colors",
                  active ? "bg-navy-950 text-white" : "text-navy-600 hover:text-navy-950",
                )}
              >
                {isLocked && <Lock className="size-3" aria-hidden="true" />}
                Last {r} days
              </Link>
            );
          })}
        </nav>
        {businesses.length > 1 && (
          <BusinessSwitcher
            allowAll
            businesses={businesses.map((b) => ({ id: b.id, name: b.name, location: b.location }))}
            value={businessId ?? "all"}
          />
        )}
        <div className="sm:ml-auto">
          {advanced ? (
            <a href={exportHref} className={buttonVariants({ variant: "secondary" })} download>
              <Download className="size-4" aria-hidden="true" /> Export CSV
            </a>
          ) : (
            <Link href="/dashboard/billing" className={buttonVariants({ variant: "secondary" })} title="Available on Pro and Business">
              <Lock className="size-3.5" aria-hidden="true" /> Export CSV
            </Link>
          )}
        </div>
      </div>

      {locked && (
        <Alert tone="info" className="mb-6">
          90-day history is available on the Pro and Business plans. Showing the last 30 days.{" "}
          <Link href="/dashboard/billing" className="font-medium underline">
            Upgrade
          </Link>
        </Alert>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatTile
          label="QR code scans"
          value={total(current, "qr_scans")}
          footer={<Delta current={total(current, "qr_scans")} previous={total(previous, "qr_scans")} period={period} />}
        />
        <StatTile
          label="Review link clicks"
          value={total(current, "link_clicks")}
          footer={<Delta current={total(current, "link_clicks")} previous={total(previous, "link_clicks")} period={period} />}
        />
        <StatTile
          label="Total visits"
          value={total(current)}
          footer={<Delta current={total(current)} previous={total(previous)} period={period} />}
        />
        <StatTile
          label="Daily average"
          value={Math.round((total(current) / days) * 10) / 10}
          footer={`Across the last ${days} days`}
        />
      </div>

      <Card className="mt-4">
        <CardHeader title="Daily visits" description={`QR scans and review link clicks, last ${days} days`} />
        <CardBody>
          <DailyChart data={current} height={280} />
        </CardBody>
      </Card>

      {advanced && breakdown ? (
        <div className="mt-4 grid gap-4 lg:grid-cols-3">
          <Card>
            <CardHeader title="Devices" description="What customers scan with" />
            <CardBody>
              <DeviceBars devices={breakdown.devices} />
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Busiest days" description={busiestText(breakdown, "weekday")} />
            <CardBody>
              <WeekdayChart weekdays={breakdown.weekdays} />
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Time of day" description={busiestText(breakdown, "hour")} />
            <CardBody>
              <HourChart hours={breakdown.hours} />
            </CardBody>
          </Card>
        </div>
      ) : (
        <Card className="mt-4">
          <CardBody className="flex flex-col items-start gap-4 sm:flex-row sm:items-center">
            <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-navy-950 text-white">
              <Lock className="size-5" aria-hidden="true" />
            </div>
            <div className="flex-1">
              <h2 className="font-semibold text-navy-950">Unlock advanced analytics</h2>
              <p className="mt-1 text-sm text-navy-500">
                See which devices customers use, your busiest days and hours, 90 days of history and CSV export with Pro.
              </p>
            </div>
            <Link href="/dashboard/billing" className={buttonVariants()}>
              Upgrade to Pro
            </Link>
          </CardBody>
        </Card>
      )}

      {byBusiness && (
        <Card className="mt-4 overflow-hidden">
          <CardHeader title="By business" description={`Compare locations over the last ${days} days`} />
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-sm">
              <thead className="bg-navy-50/70 text-left text-xs text-navy-500">
                <tr>
                  <th scope="col" className="px-5 py-2.5 font-medium">Business</th>
                  <th scope="col" className="px-5 py-2.5 text-right font-medium">QR scans</th>
                  <th scope="col" className="px-5 py-2.5 text-right font-medium">Link clicks</th>
                  <th scope="col" className="px-5 py-2.5 text-right font-medium">Visits</th>
                  <th scope="col" className="px-5 py-2.5 text-right font-medium">All-time visits</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-navy-100 tabular-nums">
                {businesses.map((b) => {
                  const s = byBusiness.find((row) => row.business_id === b.id);
                  return (
                    <tr key={b.id} className="transition-colors hover:bg-navy-50/50">
                      <td className="px-5 py-3">
                        <Link href={hrefFor(days, b.id)} className="font-medium text-navy-950 hover:underline">
                          {b.name}
                        </Link>
                        {b.location && <span className="ml-1.5 text-navy-500">· {b.location}</span>}
                      </td>
                      <td className="px-5 py-3 text-right">{formatNumber(s?.qr_scans_period ?? 0)}</td>
                      <td className="px-5 py-3 text-right">{formatNumber(s?.link_clicks_period ?? 0)}</td>
                      <td className="px-5 py-3 text-right font-medium text-navy-950">
                        {formatNumber((s?.qr_scans_period ?? 0) + (s?.link_clicks_period ?? 0))}
                      </td>
                      <td className="px-5 py-3 text-right text-navy-600">
                        {formatNumber((s?.qr_scans_total ?? 0) + (s?.link_clicks_total ?? 0))}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <p className="mt-6 text-[13px] leading-relaxed text-navy-500">
        Visits are counted when someone opens your QR code or review link. Link-preview bots and repeat visits from the
        same device within 30 minutes are excluded. Google doesn&apos;t share who leaves a review, so these numbers show
        visits to your review page, not reviews posted.
      </p>
    </>
  );
}

function busiestText(breakdown: Breakdown, kind: "weekday" | "hour") {
  if (kind === "weekday") {
    let best = -1;
    let max = 0;
    for (let i = 1; i <= 7; i++) {
      const v = Number(breakdown.weekdays[String(i)] ?? 0);
      if (v > max) [best, max] = [i, v];
    }
    return best === -1 ? "Visits by day of the week" : `Most visits on ${WEEKDAY_NAMES[best - 1]}s`;
  }
  let best = -1;
  let max = 0;
  for (let h = 0; h < 24; h++) {
    const v = Number(breakdown.hours[String(h)] ?? 0);
    if (v > max) [best, max] = [h, v];
  }
  if (best === -1) return "Visits by hour of the day";
  const fmt = (h: number) => `${h % 12 === 0 ? 12 : h % 12}${h < 12 ? "am" : "pm"}`;
  return `Busiest between ${fmt(best)} and ${fmt((best + 1) % 24)}`;
}

function DeviceBars({ devices }: { devices: Breakdown["devices"] }) {
  const rows = [
    { key: "mobile", label: "Mobile", Icon: Smartphone },
    { key: "tablet", label: "Tablet", Icon: Tablet },
    { key: "desktop", label: "Desktop", Icon: Monitor },
    { key: "unknown", label: "Other", Icon: HelpCircle },
  ] as const;
  const values = rows.map((r) => Number(devices[r.key] ?? 0));
  const sum = values.reduce((a, b) => a + b, 0);
  const max = Math.max(1, ...values);

  if (!sum) return <p className="py-16 text-center text-sm text-navy-500">No visits yet</p>;

  return (
    <ul className="space-y-4 py-2">
      {rows.map((row, i) => {
        const value = values[i];
        if (row.key === "unknown" && value === 0) return null;
        const pct = Math.round((value / sum) * 100);
        return (
          <li key={row.key}>
            <div className="mb-1.5 flex items-center justify-between text-sm">
              <span className="flex items-center gap-2 text-navy-700">
                <row.Icon className="size-4 text-navy-400" aria-hidden="true" /> {row.label}
              </span>
              <span className="tabular-nums text-navy-950">
                <span className="font-semibold">{formatNumber(value)}</span>
                <span className="ml-1.5 text-navy-500">{pct}%</span>
              </span>
            </div>
            <div className="h-2 w-full" aria-hidden="true">
              <div
                className="h-2 rounded-r-[4px] transition-[width] duration-700"
                style={{ width: `${Math.max(value ? 2 : 0, (value / max) * 100)}%`, background: SERIES_COLORS.qr }}
              />
            </div>
          </li>
        );
      })}
    </ul>
  );
}
