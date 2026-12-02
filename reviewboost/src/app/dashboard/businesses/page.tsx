import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowUpRight, MapPin, Pencil, Plus, QrCode, Store } from "lucide-react";
import { getAccount, getBusinesses, getStatsByBusiness, isBusinessLive } from "@/lib/dal";
import { logoPublicUrl } from "@/lib/env";
import { formatNumber } from "@/lib/utils";
import { EmptyState, PageHeader, PageSkeleton } from "@/components/dashboard/page-header";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";

export const metadata: Metadata = { title: "Businesses" };

export default function BusinessesPage({ searchParams }: PageProps<"/dashboard/businesses">) {
  return (
    <Suspense fallback={<PageSkeleton cards={3} />}>
      <Businesses searchParams={searchParams} />
    </Suspense>
  );
}

async function Businesses({ searchParams }: { searchParams: PageProps<"/dashboard/businesses">["searchParams"] }) {
  const params = await searchParams;
  const [account, businesses] = await Promise.all([getAccount(), getBusinesses()]);
  const stats = businesses.length ? await getStatsByBusiness(30, account.profile.timezone) : [];
  const statsById = new Map(stats.map((s) => [s.business_id, s]));
  const plan = account.plan;
  const limit = plan?.businessLimit ?? 0;
  const canAdd = Boolean(plan) && businesses.length < limit;

  return (
    <>
      <PageHeader
        title="Businesses"
        description={
          plan
            ? `${businesses.length} of ${limit} business${limit === 1 ? "" : "es"} on your ${plan.name} plan`
            : "Choose a plan to add a business."
        }
        actions={
          canAdd ? (
            <Link href="/dashboard/businesses/new" className={buttonVariants()}>
              <Plus className="size-4" aria-hidden="true" /> Add business
            </Link>
          ) : (
            <Link href="/dashboard/billing" className={buttonVariants({ variant: "secondary" })}>
              {plan ? "Upgrade to add more" : "Choose a plan"}
            </Link>
          )
        }
      />

      {params.deleted && (
        <Alert tone="success" className="mb-6">
          Business deleted. Its QR code and review link no longer work.
        </Alert>
      )}

      {!businesses.length ? (
        <EmptyState
          icon={<Store className="size-5" />}
          title="No businesses yet"
          description="Add your first business to get a personalized QR code and review link."
          action={
            plan ? (
              <Link href="/dashboard/businesses/new" className={buttonVariants({ size: "lg" })}>
                <Plus className="size-4" aria-hidden="true" /> Add your business
              </Link>
            ) : (
              <Link href="/dashboard/billing" className={buttonVariants({ size: "lg" })}>
                Choose a plan
              </Link>
            )
          }
        />
      ) : (
        <ul className="grid gap-4 md:grid-cols-2">
          {businesses.map((business) => {
            const s = statsById.get(business.id);
            const live = isBusinessLive(businesses, business.id, plan);
            const logo = logoPublicUrl(business.logo_path);
            return (
              <li
                key={business.id}
                className="group rounded-xl border border-navy-100 bg-white p-5 shadow-card transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lift"
              >
                <div className="flex items-start gap-3">
                  {logo ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={logo} alt="" className="size-11 rounded-lg border border-navy-100 object-contain p-0.5" />
                  ) : (
                    <div className="flex size-11 items-center justify-center rounded-lg bg-navy-950 text-white">
                      <QrCode className="size-5" aria-hidden="true" />
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <h2 className="truncate font-semibold text-navy-950">{business.name}</h2>
                      <Badge tone={live ? "success" : "warning"} dot>
                        {live ? "Live" : "Paused"}
                      </Badge>
                    </div>
                    <p className="mt-0.5 flex items-center gap-1.5 truncate text-sm text-navy-500">
                      {business.business_type}
                      {business.location && (
                        <>
                          <span aria-hidden="true">·</span>
                          <MapPin className="size-3.5" aria-hidden="true" />
                          {business.location}
                        </>
                      )}
                    </p>
                  </div>
                </div>
                <dl className="mt-5 grid grid-cols-3 gap-3 border-t border-navy-100 pt-4 text-sm">
                  <div>
                    <dt className="text-xs text-navy-500">QR scans</dt>
                    <dd className="mt-0.5 font-semibold text-navy-950">{formatNumber(s?.qr_scans_total ?? 0)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-navy-500">Link clicks</dt>
                    <dd className="mt-0.5 font-semibold text-navy-950">{formatNumber(s?.link_clicks_total ?? 0)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-navy-500">Last 30 days</dt>
                    <dd className="mt-0.5 font-semibold text-navy-950">
                      {formatNumber((s?.qr_scans_period ?? 0) + (s?.link_clicks_period ?? 0))}
                    </dd>
                  </div>
                </dl>
                <div className="mt-4 flex gap-2">
                  <Link href={`/dashboard?b=${business.id}`} className={buttonVariants({ size: "sm" })}>
                    Open dashboard <ArrowUpRight className="size-3.5" aria-hidden="true" />
                  </Link>
                  <Link
                    href={`/dashboard/businesses/${business.id}`}
                    className={buttonVariants({ variant: "secondary", size: "sm" })}
                  >
                    <Pencil className="size-3.5" aria-hidden="true" /> Edit
                  </Link>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
