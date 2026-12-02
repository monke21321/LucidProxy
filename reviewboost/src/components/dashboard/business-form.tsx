"use client";

import Link from "next/link";
import { useActionState, useId, useMemo, useRef, useState } from "react";
import { CheckCircle2, ExternalLink, ImagePlus, Lock, RotateCcw, Trash2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { LOGO_BUCKET, logoPublicUrl } from "@/lib/env";
import {
  BUSINESS_TYPES,
  DEFAULT_QR_BG,
  DEFAULT_QR_FG,
  normalizeReviewUrl,
  qrColorProblem,
} from "@/lib/validation";
import type { Business, FormState } from "@/lib/types";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Field, FieldError, inputClass, Label } from "@/components/ui/input";
import { Alert } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { QrPreview } from "@/components/dashboard/qr-code";
import { cn } from "@/lib/utils";

const MAX_LOGO_BYTES = 2 * 1024 * 1024;
const LOGO_TYPES: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" };

type Props = {
  mode: "create" | "edit";
  action: (state: FormState, formData: FormData) => Promise<FormState>;
  userId: string;
  business?: Business;
  canCustomize: boolean;
  /** URL encoded in the QR preview. */
  previewUrl: string;
};

export function BusinessForm({ mode, action, userId, business, canCustomize, previewUrl }: Props) {
  const [state, formAction, pending] = useActionState(action, null);

  const [name, setName] = useState(business?.name ?? "");
  const [businessType, setBusinessType] = useState(business?.business_type ?? "");
  const [location, setLocation] = useState(business?.location ?? "");
  const [reviewUrl, setReviewUrl] = useState(business?.google_review_url ?? "");
  const [reviewTouched, setReviewTouched] = useState(false);
  const [logoPath, setLogoPath] = useState(business?.logo_path ?? "");
  const [fg, setFg] = useState(business?.qr_fg_color ?? DEFAULT_QR_FG);
  const [bg, setBg] = useState(business?.qr_bg_color ?? DEFAULT_QR_BG);
  const [includeLogo, setIncludeLogo] = useState(business?.qr_include_logo ?? false);

  // Server field errors are cleared as soon as the user edits that field.
  const [edited, setEdited] = useState<Set<string>>(() => new Set());
  const [lastState, setLastState] = useState(state);
  if (state !== lastState) {
    setLastState(state);
    setEdited(new Set());
  }
  const touch = (field: string) => {
    if (!edited.has(field)) setEdited((prev) => new Set(prev).add(field));
  };
  const errors = Object.fromEntries(
    Object.entries(state?.fieldErrors ?? {}).filter(([field]) => !edited.has(field)),
  ) as Record<string, string[] | undefined>;
  const hasOpenErrors = Object.keys(errors).length > 0;
  const review = useMemo(() => (reviewUrl.trim() ? normalizeReviewUrl(reviewUrl) : null), [reviewUrl]);
  const colorProblem = canCustomize ? qrColorProblem(fg, bg) : null;
  const logoUrl = logoPublicUrl(logoPath || null);
  const typeListId = useId();

  return (
    <form action={formAction} className="grid gap-6 lg:grid-cols-[1fr_320px]" noValidate>
      <div className="min-w-0 space-y-6">
        {state?.error && (!state.fieldErrors || hasOpenErrors) && <Alert tone="error">{state.error}</Alert>}
        {state?.success && edited.size === 0 && <Alert tone="success">{state.success}</Alert>}

        <Card>
          <CardHeader title="Business profile" description="Shown on your printed table card." />
          <CardBody className="grid gap-5 sm:grid-cols-2">
            <Field
              className="sm:col-span-2"
              label="Business name"
              name="name"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                touch("name");
              }}
              placeholder="e.g. Blue Door Coffee"
              maxLength={100}
              required
              autoFocus={mode === "create"}
              errors={errors.name}
            />
            <div>
              <Field
                label="Business type"
                name="businessType"
                value={businessType}
                onChange={(e) => {
                  setBusinessType(e.target.value);
                  touch("businessType");
                }}
                placeholder="e.g. Cafe"
                list={typeListId}
                maxLength={60}
                required
                errors={errors.businessType}
              />
              <datalist id={typeListId}>
                {BUSINESS_TYPES.map((type) => (
                  <option key={type} value={type} />
                ))}
              </datalist>
            </div>
            <Field
              label="Location"
              name="location"
              value={location}
              onChange={(e) => {
                setLocation(e.target.value);
                touch("location");
              }}
              placeholder="e.g. Downtown"
              maxLength={100}
              hint="Helps tell multiple locations apart."
              errors={errors.location}
              trailing={<span className="text-xs text-navy-400">Optional</span>}
            />
            <div className="sm:col-span-2">
              <LogoUploader
                userId={userId}
                logoPath={logoPath}
                onChange={(path) => {
                  setLogoPath(path);
                  touch("logoPath");
                }}
              />
              <input type="hidden" name="logoPath" value={logoPath} />
              <FieldError errors={errors.logoPath} />
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title="Google review link"
            description="Where customers land when they scan your code or open your link."
          />
          <CardBody className="space-y-4">
            <Field
              label="Google review URL or Place ID"
              name="googleReviewUrl"
              value={reviewUrl}
              onChange={(e) => {
                setReviewUrl(e.target.value);
                touch("googleReviewUrl");
              }}
              onBlur={() => setReviewTouched(true)}
              placeholder="https://g.page/r/…/review"
              inputMode="url"
              autoComplete="off"
              spellCheck={false}
              required
              errors={errors.googleReviewUrl ?? (reviewTouched && review && "error" in review ? review.error : undefined)}
            />
            {review && "url" in review && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-emerald-50 px-3 py-2 text-[13px] text-emerald-800">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="size-4" aria-hidden="true" /> Looks like a valid Google review link
                </span>
                <a
                  href={review.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-medium underline-offset-2 hover:underline"
                >
                  Test it <ExternalLink className="size-3.5" aria-hidden="true" />
                </a>
              </div>
            )}
            <details className="group rounded-lg border border-navy-100 bg-navy-50/50 px-4 py-3 text-sm">
              <summary className="cursor-pointer font-medium text-navy-800">How do I find my Google review link?</summary>
              <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-navy-600">
                <li>
                  Open{" "}
                  <a
                    href="https://business.google.com/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-medium text-navy-950 underline"
                  >
                    Google Business Profile
                  </a>{" "}
                  (or search your business name on Google while signed in).
                </li>
                <li>
                  Choose <strong>Ask for reviews</strong> (sometimes called <strong>Get more reviews</strong>).
                </li>
                <li>
                  Copy the link. It usually looks like <code className="text-[13px]">https://g.page/r/…/review</code>.
                </li>
              </ol>
              <p className="mt-2 text-navy-500">You can also paste your Google Place ID and we&apos;ll build the link.</p>
            </details>
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title="QR code style"
            description="Brand colors and a center logo make your code instantly recognizable."
          />
          <CardBody>
            {canCustomize ? (
              <div className="space-y-5">
                <div className="grid gap-5 sm:grid-cols-2">
                  <ColorField
                    label="Code color"
                    name="qrFgColor"
                    value={fg}
                    onChange={(v) => {
                      setFg(v);
                      touch("qrColors");
                    }}
                  />
                  <ColorField
                    label="Background"
                    name="qrBgColor"
                    value={bg}
                    onChange={(v) => {
                      setBg(v);
                      touch("qrColors");
                    }}
                  />
                </div>
                <label
                  className={cn(
                    "flex items-start gap-3 rounded-lg border border-navy-100 p-3",
                    !logoPath && "opacity-60",
                  )}
                >
                  <input
                    type="checkbox"
                    name="qrIncludeLogo"
                    checked={includeLogo && Boolean(logoPath)}
                    disabled={!logoPath}
                    onChange={(e) => setIncludeLogo(e.target.checked)}
                    className="mt-0.5 size-4 rounded accent-navy-950"
                  />
                  <span className="text-sm">
                    <span className="font-medium text-navy-950">Show my logo in the center</span>
                    <span className="block text-navy-500">
                      {logoPath ? "Uses extra error correction so the code still scans." : "Upload a logo above first."}
                    </span>
                  </span>
                </label>
                {(colorProblem || errors.qrColors) && (
                  <Alert tone="warning">{colorProblem ?? errors.qrColors?.[0]}</Alert>
                )}
                {(fg !== DEFAULT_QR_FG || bg !== DEFAULT_QR_BG) && (
                  <button
                    type="button"
                    onClick={() => {
                      setFg(DEFAULT_QR_FG);
                      setBg(DEFAULT_QR_BG);
                    }}
                    className="inline-flex items-center gap-1.5 text-[13px] font-medium text-navy-600 hover:text-navy-950"
                  >
                    <RotateCcw className="size-3.5" aria-hidden="true" /> Reset to default colors
                  </button>
                )}
              </div>
            ) : (
              <div className="flex flex-col items-start gap-3 rounded-lg border border-dashed border-navy-200 p-4 sm:flex-row sm:items-center">
                <Lock className="size-5 shrink-0 text-navy-400" aria-hidden="true" />
                <p className="flex-1 text-sm text-navy-600">
                  Custom colors and a center logo are included with the <strong>Pro</strong> and{" "}
                  <strong>Business</strong> plans.
                </p>
                <Link href="/dashboard/billing" className={buttonVariants({ variant: "secondary", size: "sm" })}>
                  Upgrade
                </Link>
              </div>
            )}
          </CardBody>
        </Card>
      </div>

      {/* Live preview */}
      <div className="lg:sticky lg:top-8 lg:self-start">
        <Card>
          <CardHeader title="Preview" description={mode === "create" ? "Goes live when you save." : "Updates as you edit."} />
          <CardBody>
            <div className="rounded-xl border border-navy-100 p-5 text-center">
              {logoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={logoUrl} alt="" className="mx-auto mb-3 size-12 rounded-lg object-contain" />
              ) : (
                <div className="mx-auto mb-3 flex size-12 items-center justify-center rounded-lg bg-navy-950 text-sm font-semibold text-white">
                  {(name.trim()[0] ?? "R").toUpperCase()}
                </div>
              )}
              <p className="truncate font-semibold text-navy-950">{name.trim() || "Your business"}</p>
              <p className="mt-0.5 text-[13px] text-navy-500">Scan to leave us a Google review</p>
              <QrPreview
                className="mx-auto mt-4 max-w-[200px]"
                text={previewUrl}
                fg={canCustomize ? fg : DEFAULT_QR_FG}
                bg={canCustomize ? bg : DEFAULT_QR_BG}
                logoUrl={logoUrl}
                includeLogo={canCustomize && includeLogo && Boolean(logoPath)}
                label="QR code preview"
              />
            </div>
            <Button type="submit" size="lg" className="mt-5 w-full" loading={pending} disabled={Boolean(colorProblem)}>
              {pending ? "Saving…" : mode === "create" ? "Create QR code" : "Save changes"}
            </Button>
            <Link
              href={mode === "create" ? "/dashboard" : `/dashboard?b=${business?.id}`}
              className={buttonVariants({ variant: "ghost", className: "mt-2 w-full" })}
            >
              Cancel
            </Link>
          </CardBody>
        </Card>
      </div>
    </form>
  );
}

function ColorField({
  label,
  name,
  value,
  onChange,
}: {
  label: string;
  name: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const id = useId();
  const [text, setText] = useState(value);
  // Keep the text box in sync when the swatch or reset changes the color.
  const [lastValue, setLastValue] = useState(value);
  if (value !== lastValue) {
    setLastValue(value);
    setText(value);
  }
  return (
    <div>
      <Label htmlFor={id} className="mb-1.5">
        {label}
      </Label>
      <div className="flex items-center gap-2">
        <input
          type="color"
          aria-label={`${label} picker`}
          value={/^#[0-9A-Fa-f]{6}$/.test(value) ? value : "#000000"}
          onChange={(e) => onChange(e.target.value.toUpperCase())}
          className="h-10 w-12 shrink-0 cursor-pointer rounded-lg border border-navy-200 bg-white p-1"
        />
        <input
          id={id}
          name={name}
          value={text}
          onChange={(e) => {
            const next = e.target.value.trim();
            setText(next);
            const normalized = next.startsWith("#") ? next : `#${next}`;
            if (/^#[0-9A-Fa-f]{6}$/.test(normalized)) onChange(normalized.toUpperCase());
          }}
          maxLength={7}
          spellCheck={false}
          className={cn(inputClass, "font-mono uppercase")}
        />
      </div>
    </div>
  );
}

function LogoUploader({
  userId,
  logoPath,
  onChange,
}: {
  userId: string;
  logoPath: string;
  onChange: (path: string) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const url = logoPublicUrl(logoPath || null);

  async function onFile(file: File | undefined) {
    if (!file) return;
    setError(null);
    const ext = LOGO_TYPES[file.type];
    if (!ext) return setError("Use a PNG, JPG or WebP image.");
    if (file.size > MAX_LOGO_BYTES) return setError("That image is larger than 2 MB. Try a smaller file.");

    setUploading(true);
    try {
      const path = `${userId}/${crypto.randomUUID()}.${ext}`;
      const { error: uploadError } = await createClient()
        .storage.from(LOGO_BUCKET)
        .upload(path, file, { contentType: file.type, cacheControl: "31536000", upsert: false });
      if (uploadError) throw uploadError;
      onChange(path);
    } catch (e) {
      console.error("[logo upload]", e);
      setError("Upload failed. Check your connection and try again.");
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  return (
    <div>
      <p className="mb-1.5 text-[13px] font-medium text-navy-900">Logo</p>
      <div className="flex items-center gap-4">
        <div className="flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-navy-100 bg-navy-50">
          {uploading ? (
            <Spinner className="size-5 text-navy-400" />
          ) : url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={url} alt="Business logo" className="size-full object-contain p-1" />
          ) : (
            <ImagePlus className="size-5 text-navy-300" aria-hidden="true" />
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={inputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="sr-only"
            id={`logo-${userId}`}
            onChange={(e) => onFile(e.target.files?.[0])}
            disabled={uploading}
          />
          <Button
            variant="secondary"
            size="sm"
            onClick={() => inputRef.current?.click()}
            disabled={uploading}
          >
            {uploading ? "Uploading…" : url ? "Replace logo" : "Upload logo"}
          </Button>
          {url && !uploading && (
            <Button variant="ghost" size="sm" onClick={() => onChange("")}>
              <Trash2 className="size-3.5" aria-hidden="true" /> Remove
            </Button>
          )}
          <p className="w-full text-[13px] text-navy-500">PNG, JPG or WebP, up to 2 MB. Square images look best.</p>
        </div>
      </div>
      {error && (
        <p className="mt-2 text-[13px] text-red-600" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
