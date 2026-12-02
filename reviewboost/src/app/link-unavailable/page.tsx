import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { LinkIcon } from "lucide-react";
import { LogoMark } from "@/components/logo";

export const metadata: Metadata = { title: "Link unavailable", robots: { index: false } };

const COPY = {
  not_found: {
    title: "This review link doesn't exist",
    body: "The code may have been mistyped, or the business may have removed it.",
  },
  inactive: {
    title: "This review link is paused",
    body: "The business's review link isn't active right now. You can still find them on Google Maps to leave a review.",
  },
  error: {
    title: "Something went wrong",
    body: "We couldn't open this review link. Please try scanning or tapping it again in a moment.",
  },
} as const;

export default function LinkUnavailablePage({ searchParams }: PageProps<"/link-unavailable">) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center bg-navy-50/60 px-4 py-16 text-center">
      <div className="w-full max-w-md animate-fade-up rounded-2xl border border-navy-100 bg-white p-8 shadow-card">
        <div className="mx-auto flex size-12 items-center justify-center rounded-xl bg-navy-950 text-white">
          <LinkIcon className="size-5" aria-hidden="true" />
        </div>
        <Suspense fallback={<div className="skeleton mx-auto mt-5 h-6 w-56 rounded" />}>
          <Message searchParams={searchParams} />
        </Suspense>
      </div>
      <Link href="/" className="mt-8 inline-flex items-center gap-2 text-sm text-navy-500 hover:text-navy-950">
        <LogoMark className="size-5" /> Powered by ReviewBoost
      </Link>
    </main>
  );
}

async function Message({ searchParams }: { searchParams: PageProps<"/link-unavailable">["searchParams"] }) {
  const params = await searchParams;
  const reason = params.reason === "inactive" || params.reason === "error" ? params.reason : "not_found";
  const name = typeof params.name === "string" ? params.name.slice(0, 100) : null;
  const copy = COPY[reason];
  const mapsUrl = name ? `https://www.google.com/maps/search/${encodeURIComponent(name)}` : null;

  return (
    <>
      <h1 className="mt-5 text-xl font-semibold text-navy-950">{copy.title}</h1>
      <p className="mt-2 text-[15px] leading-relaxed text-navy-500">{copy.body}</p>
      {reason === "inactive" && mapsUrl && (
        <a
          href={mapsUrl}
          rel="noopener noreferrer"
          className="mt-6 inline-flex h-11 items-center justify-center rounded-lg bg-navy-950 px-5 text-sm font-medium text-white hover:bg-navy-800"
        >
          Find {name} on Google Maps
        </a>
      )}
    </>
  );
}
