import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import {
  ArrowRight,
  ExternalLink,
  MapPin,
  MousePointerClick,
  Pencil,
  Plus,
  QrCode,
  ScanLine,
  Sparkles,
  Store,
} from "lucide-react";
import { getAccount, getBusinesses, getDailyStats, getTotals, isBusinessLive } from "@/lib/dal";
import { logoPublicUrl } from "@/lib/env";
import { qrTargetUrl, reviewLinkUrl } from "@/lib/links";
import { formatDate, formatNumber } from "@/lib/utils";
import { DEFAULT_QR_BG, DEFAULT_QR_FG } from "@/lib/validation";
import { EmptyState, PageHeader, PageSkeleton } from "@/components/dashboard/page-header";
import { Delta, StatTile } from "@/components/dashboard/stat-tile";
import { DailyChart } from "@/components/dashboard/daily-chart";
import { QrDownloadCard } from "@/components/dashboard/qr-code";
import { CopyButton } from "@/components/dashboard/copy-button";
import { BusinessSwitcher } from "@/components/dashboard/business-switcher";
import { PlanPicker } from "@/components/dashboard/plan-picker";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";

export const metadata: Metadata = { title: "Overview" };

export default function OverviewPage({ searchParams }: PageProps<"/dashboard">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Overview searchParams={searchParams} />
    </Suspense>
  );
}

async function Overview({ searchParams }: { searchParams: PageProps<"/dashboard">["searchParams"] }) {
  const params = await searchParams;
  const [account, businesses] = await Promise.all([getAccount(), getBusinesses()]);
  const firstName = account.profile.full_name?.split(" ")[0];

  const flash =
    params.updated === "password" ? (
      <Alert tone="success" className="mb-6">
        Your password has been updated.
      </Alert>
    ) : params.welcome ? (
      <Alert tone="success" className="mb-6" title="You're all set!">
        Your {account.plan?.name ?? ""} plan is active. {businesses.length ? "" : "Set up your business to get your QR code."}
      </Alert>
    ) : params.created ? (
      <Alert tone="success" className="mb-6" title="Your QR code is live">
        Download it below, print a table card, or copy your review link to share.
      </Alert>
    ) : null;

  // ---------------------------------------------------------------- no plan
  if (!account.plan) {
    const lapsed = Boolean(account.subscription);
    return (
      <>
        <PageHeader
          title={firstName ? `Welcome, ${firstName}` : "Welcome to ReviewBoost"}
          description={
            lapsed
              ? "Your subscription is inactive. Choose a plan to reactivate your QR codes."
              : "Choose a plan to create your personalized QR code and review link."
          }
        />
        {flash}
        {lapsed && businesses.length > 0 && (
          <Alert tone="warning" className="mb-6" title="Your QR codes are paused">
            Customers who scan them see a short notice instead of your review page. Reactivate a plan and the same printed
            codes will work again immediately.
          </Alert>
        )}
        <PlanPicker account={account} businessCount={businesses.length} />
        <p className="mt-6 text-center text-sm text-navy-500">
          Secure checkout by Stripe. Cancel anytime from the Billing page.
        </p>
      </>
    );
  }

  // ---------------------------------------------------------------- no business
  if (!businesses.length) {
    return (
      <>
        <PageHeader title={firstName ? `Welcome, ${firstName}` : "Welcome"} description="Let's get your first QR code ready." />
        {flash}
        <EmptyState
          icon={<Store className="size-5" />}
          title="Set up your business"
          description="Add your business name, logo and Google review link. We'll generate your personalized QR code and review link instantly."
          action={
            <Link href="/dashboard/businesses/new" className={buttonVariants({ size: "lg" })}>
              <Plus className="size-4" aria-hidden="true" /> Add your business
            </Link>
          }
        />
      </>
    );
  }

  // ---------------------------------------------------------------- dashboard
  const business = businesses.find((b) => b.id === params.b) ?? businesses[0];
  const live = isBusinessLive(businesses, business.id, account.plan);
  const tz = account.profile.timezone;
  const [totals, daily] = await Promise.all([getTotals(business.id), getDailyStats(60, tz, business.id)]);

  const last30 = daily.slice(-30);
  const prev30 = daily.slice(0, -30);
  const sum = (rows: typeof daily) => rows.reduce((acc, d) => acc + d.qr_scans + d.link_clicks, 0);
  const scans30 = last30.reduce((acc, d) => acc + d.qr_scans, 0);
  const clicks30 = last30.reduce((acc, d) => acc + d.link_clicks, 0);

  const qrUrl = qrTargetUrl(business.slug);
  const linkUrl = reviewLinkUrl(business.slug);
  const logoUrl = logoPublicUrl(business.logo_path);
  const custom = account.plan.customQr;
  const canAdd = businesses.length < account.plan.businessLimit;

  return (
    <>
      <PageHeader
        title={firstName ? `Welcome back, ${firstName}` : "Overview"}
        description="How customers are finding your review page."
        actions={
          <>
            {businesses.length > 1 && (
              <BusinessSwitcher
                businesses={businesses.map((b) => ({ id: b.id, name: b.name, location: b.location }))}
                value={business.id}
              />
            )}
            {canAdd && (
              <Link href="/dashboard/businesses/new" className={buttonVariants({ variant: "secondary" })}>
                <Plus className="size-4" aria-hidden="true" /> Add business
              </Link>
            )}
          </>
        }
      />
      {flash}
      {!live && (
        <Alert tone="warning" className="mb-6" title="This business's QR code is paused">
          Your plan includes {account.plan.businessLimit} business{account.plan.businessLimit === 1 ? "" : "es"}.{" "}
          <Link href="/dashboard/billing" className="font-medium underline">
            Upgrade
          </Link>{" "}
          or remove another business to reactivate it.
        </Alert>
      )}

      <div className="grid gap-4 sm:grid-cols-3">
        <StatTile
          label="Total QR code scans"
          value={totals.qrScans}
          icon={<ScanLine className="size-4" aria-hidden="true" />}
          footer={`${formatNumber(scans30)} in the last 30 days`}
        />
        <StatTile
          label="Total review link clicks"
          value={totals.linkClicks}
          icon={<MousePointerClick className="size-4" aria-hidden="true" />}
          footer={`${formatNumber(clicks30)} in the last 30 days`}
        />
        <StatTile
          label="Visits, last 30 days"
          value={sum(last30)}
          icon={<Sparkles className="size-4" aria-hidden="true" />}
          footer={<Delta current={sum(last30)} previous={sum(prev30)} period="previous 30 days" />}
        />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <Card>
            <CardHeader
              title="Review performance"
              description="Daily visits to your Google review page, last 30 days"
              action={
                <Link
                  href={`/dashboard/analytics?b=${business.id}`}
                  className="inline-flex items-center gap-1 text-[13px] font-medium text-navy-600 hover:text-navy-950"
                >
                  Full analytics <ArrowRight className="size-3.5" aria-hidden="true" />
                </Link>
              }
            />
            <CardBody>
              <DailyChart data={last30} />
            </CardBody>
          </Card>

          <Card>
            <CardHeader
              title="Your review link"
              description="Share it by text, email, on receipts or in your social bios."
            />
            <CardBody>
              <div className="flex flex-col gap-2 sm:flex-row">
                <label htmlFor="review-link" className="sr-only">
                  Review link
                </label>
                <input
                  id="review-link"
                  readOnly
                  value={linkUrl}
                  className="h-10 w-full min-w-0 rounded-lg border border-navy-200 bg-navy-50/60 sm:flex-1 px-3 font-mono text-[13px] text-navy-800 outline-none focus:border-navy-500"
                />
                <CopyButton text={linkUrl} label="Copy review link" />
                <a
                  href={`${linkUrl}?preview=1`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={buttonVariants({ variant: "secondary" })}
                  title="Test your link. Your own test visits aren't counted."
                >
                  <ExternalLink className="size-4" aria-hidden="true" /> Open
                </a>
              </div>
              <p className="mt-3 text-[13px] text-navy-500">
                Clicks on this link are counted separately from QR scans so you can see which channel works best.
              </p>
            </CardBody>
          </Card>
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader
              title="Your QR code"
              description="Unique to this business"
              action={<Badge tone={live ? "success" : "warning"} dot>{live ? "Live" : "Paused"}</Badge>}
            />
            <CardBody>
              <QrDownloadCard
                businessId={business.id}
                businessName={business.name}
                text={qrUrl}
                fg={custom ? business.qr_fg_color : DEFAULT_QR_FG}
                bg={custom ? business.qr_bg_color : DEFAULT_QR_BG}
                logoUrl={logoUrl}
                includeLogo={custom && business.qr_include_logo}
              />
            </CardBody>
          </Card>

          <Card>
            <CardHeader
              title="Business profile"
              action={
                <Link
                  href={`/dashboard/businesses/${business.id}`}
                  className={buttonVariants({ variant: "ghost", size: "sm" })}
                >
                  <Pencil className="size-3.5" aria-hidden="true" /> Edit
                </Link>
              }
            />
            <CardBody>
              <div className="flex items-center gap-3">
                {logoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={logoUrl} alt="" className="size-12 rounded-lg border border-navy-100 object-contain p-0.5" />
                ) : (
                  <div className="flex size-12 items-center justify-center rounded-lg bg-navy-950 text-white">
                    <QrCode className="size-5" aria-hidden="true" />
                  </div>
                )}
                <div className="min-w-0">
                  <p className="truncate font-semibold text-navy-950">{business.name}</p>
                  <p className="truncate text-sm text-navy-500">{business.business_type}</p>
                </div>
              </div>
              <dl className="mt-4 space-y-3 text-sm">
                {business.location && (
                  <div className="flex items-center gap-2 text-navy-600">
                    <MapPin className="size-4 text-navy-400" aria-hidden="true" />
                    <dt className="sr-only">Location</dt>
                    <dd>{business.location}</dd>
                  </div>
                )}
                <div>
                  <dt className="text-xs font-medium text-navy-400">Google review page</dt>
                  <dd className="mt-0.5">
                    <a
                      href={business.google_review_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex max-w-full items-center gap-1 text-navy-700 hover:text-navy-950"
                    >
                      <span className="truncate">{business.google_review_url.replace(/^https:\/\//, "")}</span>
                      <ExternalLink className="size-3.5 shrink-0" aria-hidden="true" />
                    </a>
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-medium text-navy-400">Created</dt>
                  <dd className="mt-0.5 text-navy-700">{formatDate(business.created_at)}</dd>
                </div>
              </dl>
            </CardBody>
          </Card>
        </div>
      </div>
    </>
  );
}
