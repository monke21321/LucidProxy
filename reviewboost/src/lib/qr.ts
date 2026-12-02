import QRCode from "qrcode";

const HEX_RE = /^#[0-9A-Fa-f]{6}$/;
const DATA_URL_RE = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;

export type QrOptions = {
  text: string;
  fg: string;
  bg: string;
  /** Optional logo as a data: URL. Enables high error correction. */
  logoDataUrl?: string | null;
  /** Quiet zone in modules. Scanners need at least 4. */
  margin?: number;
};

/**
 * Build a QR code as an SVG string. Dark modules are merged into horizontal
 * runs to keep the markup small. When a logo is included, the center modules
 * are cleared and error correction is raised to H (~30% recoverable) so the
 * code still scans reliably.
 */
export function buildQrSvg({ text, fg, bg, logoDataUrl, margin = 4 }: QrOptions): string {
  const safeFg = HEX_RE.test(fg) ? fg : "#0B1530";
  const safeBg = HEX_RE.test(bg) ? bg : "#FFFFFF";
  const logo = logoDataUrl && DATA_URL_RE.test(logoDataUrl) ? logoDataUrl : null;

  const qr = QRCode.create(text, { errorCorrectionLevel: logo ? "H" : "M" });
  const size = qr.modules.size;
  const total = size + margin * 2;

  // Logo box (in modules), centered, kept under ~9% of the code's area.
  const box = logo ? Math.floor(size * 0.24) | 1 : 0;
  const boxStart = Math.floor((size - box) / 2);
  const boxEnd = boxStart + box;
  const inLogo = (r: number, c: number) => logo !== null && r >= boxStart && r < boxEnd && c >= boxStart && c < boxEnd;

  let path = "";
  for (let r = 0; r < size; r++) {
    let c = 0;
    while (c < size) {
      if (qr.modules.get(r, c) && !inLogo(r, c)) {
        let run = 1;
        while (c + run < size && qr.modules.get(r, c + run) && !inLogo(r, c + run)) run++;
        path += `M${c + margin} ${r + margin}h${run}v1h-${run}z`;
        c += run;
      } else {
        c++;
      }
    }
  }

  let logoMarkup = "";
  if (logo) {
    const x = boxStart + margin;
    const pad = 0.6;
    logoMarkup =
      `<rect x="${x + pad}" y="${x + pad}" width="${box - pad * 2}" height="${box - pad * 2}" rx="1.2" fill="${safeBg}"/>` +
      `<image href="${logo}" x="${x + pad * 2}" y="${x + pad * 2}" width="${box - pad * 4}" height="${box - pad * 4}" preserveAspectRatio="xMidYMid meet"/>`;
  }

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" shape-rendering="crispEdges">` +
    `<rect width="${total}" height="${total}" fill="${safeBg}"/>` +
    `<path d="${path}" fill="${safeFg}"/>` +
    logoMarkup +
    `</svg>`
  );
}

/** Rasterise an SVG string to a PNG blob (browser only). */
export async function svgToPngBlob(svg: string, pixels = 1200): Promise<Blob> {
  const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
  try {
    const img = new Image();
    img.decoding = "async";
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error("Could not render the QR code image."));
      img.src = url;
    });
    const canvas = document.createElement("canvas");
    canvas.width = pixels;
    canvas.height = pixels;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Your browser couldn't create the image.");
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(img, 0, 0, pixels, pixels);
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("Could not create PNG."))), "image/png"),
    );
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function fileSafeName(name: string) {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "reviewboost"
  );
}

const logoCache = new Map<string, Promise<string | null>>();

/** Fetch an image URL and return it as a data: URL so it can be embedded in SVG/PNG exports. */
export function fetchAsDataUrl(url: string): Promise<string | null> {
  const cached = logoCache.get(url);
  if (cached) return cached;
  const promise = fetch(url, { mode: "cors" })
    .then((res) => (res.ok ? res.blob() : null))
    .then(
      (blob) =>
        new Promise<string | null>((resolve) => {
          if (!blob) return resolve(null);
          const reader = new FileReader();
          reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : null);
          reader.onerror = () => resolve(null);
          reader.readAsDataURL(blob);
        }),
    )
    .catch(() => null);
  logoCache.set(url, promise);
  return promise;
}
