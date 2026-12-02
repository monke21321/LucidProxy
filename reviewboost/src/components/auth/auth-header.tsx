import type { ReactNode } from "react";

export function AuthHeader({ title, description }: { title: string; description?: ReactNode }) {
  return (
    <div className="mb-8">
      <h1 className="text-2xl font-semibold tracking-tight text-navy-950">{title}</h1>
      {description && <p className="mt-2 text-[15px] text-navy-500">{description}</p>}
    </div>
  );
}

export function AuthFormSkeleton({ fields = 2 }: { fields?: number }) {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Loading">
      {Array.from({ length: fields }).map((_, i) => (
        <div key={i} className="space-y-2">
          <div className="skeleton h-4 w-20 rounded" />
          <div className="skeleton h-10 w-full rounded-lg" />
        </div>
      ))}
      <div className="skeleton h-10 w-full rounded-lg" />
    </div>
  );
}
