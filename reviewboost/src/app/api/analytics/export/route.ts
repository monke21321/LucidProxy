import { NextResponse, type NextRequest } from "next/server";
import { getAccount, getBusinesses } from "@/lib/dal";
import { createClient } from "@/lib/supabase/server";

/** Quote a CSV cell and neutralise spreadsheet formula injection. */
function cell(value: string | number | null) {
  if (value === null) return "";
  let text = String(value);
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** CSV export of daily scans and clicks per business (Pro and Business plans). */
export async function GET(request: NextRequest) {
  const [account, businesses] = await Promise.all([getAccount(), getBusinesses()]);
  if (!account.plan?.advancedAnalytics) {
    return NextResponse.json({ error: "CSV export is available on the Pro and Business plans." }, { status: 403 });
  }

  const requested = Number(request.nextUrl.searchParams.get("range"));
  const days = [7, 30, 90].includes(requested) ? Math.min(requested, account.plan.analyticsDays) : 30;
  const tz = account.profile.timezone;

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("analytics_export", { p_days: days, p_tz: tz });
  if (error) {
    console.error("[export]", error);
    return NextResponse.json({ error: "Could not export analytics. Please try again." }, { status: 500 });
  }

  const names = new Map(businesses.map((b) => [b.id, b]));
  const rows = (data ?? []) as { day: string; business_id: string; qr_scans: number; link_clicks: number }[];
  const lines = [
    ["date", "business", "location", "qr_scans", "link_clicks", "total_visits"].join(","),
    ...rows.map((r) => {
      const b = names.get(r.business_id);
      const scans = Number(r.qr_scans);
      const clicks = Number(r.link_clicks);
      return [String(r.day).slice(0, 10), cell(b?.name ?? "Deleted business"), cell(b?.location ?? null), scans, clicks, scans + clicks].join(",");
    }),
  ];

  const today = new Date().toISOString().slice(0, 10);
  return new NextResponse(lines.join("\n") + "\n", {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="reviewboost-analytics-${days}d-${today}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
