import Link from "next/link";
import { LogoMark } from "@/components/logo";
import { buttonVariants } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-4 text-center">
      <LogoMark className="size-10" />
      <p className="mt-8 font-mono text-sm text-navy-400">404</p>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight text-navy-950">We couldn&apos;t find that page</h1>
      <p className="mt-2 max-w-sm text-navy-500">The page may have moved, or the link may be incorrect.</p>
      <div className="mt-8 flex gap-3">
        <Link href="/" className={buttonVariants({ variant: "secondary" })}>
          Home
        </Link>
        <Link href="/dashboard" className={buttonVariants()}>
          Go to dashboard
        </Link>
      </div>
    </main>
  );
}
