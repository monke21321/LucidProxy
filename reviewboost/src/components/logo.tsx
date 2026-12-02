import Link from "next/link";
import { cn } from "@/lib/utils";

export function LogoMark({ className, inverted = false }: { className?: string; inverted?: boolean }) {
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true" className={cn("size-7 shrink-0", className)}>
      <rect width="64" height="64" rx="14" fill={inverted ? "#ffffff" : "#0b1530"} />
      <path
        d="M32 13.5l5.6 11.4 12.6 1.8-9.1 8.9 2.1 12.5L32 42.2l-11.2 5.9 2.1-12.5-9.1-8.9 12.6-1.8z"
        fill={inverted ? "#0b1530" : "#ffffff"}
      />
      <circle cx="47" cy="47" r="6" fill="#f5b301" />
    </svg>
  );
}

export function Logo({
  href = "/",
  inverted = false,
  className,
}: {
  href?: string;
  inverted?: boolean;
  className?: string;
}) {
  return (
    <Link
      href={href}
      className={cn(
        "inline-flex items-center gap-2.5 text-[17px] font-semibold tracking-tight",
        inverted ? "text-white" : "text-navy-950",
        className,
      )}
      aria-label="ReviewBoost home"
    >
      <LogoMark inverted={inverted} />
      ReviewBoost
    </Link>
  );
}
