/**
 * Differences between the Next.js site and the single-page artifact build
 * (see artifact/). The artifact runs in a sandboxed frame: Web Share and
 * <a download> are refused there, and files are offered through the host's
 * `downloads` capability instead.
 */
export const IS_ARTIFACT = process.env.NEXT_PUBLIC_ODDBALL_ARTIFACT === '1';

interface DownloadsApi {
  save: (file: { filename: string; data: string | Blob }) => Promise<unknown>;
}

interface ClaudeHost {
  use: (name: string) => Promise<unknown>;
}

let downloadsPromise: Promise<DownloadsApi | null> | null = null;

/** The artifact host's downloads capability, or null when it isn't available. */
function hostDownloads(): Promise<DownloadsApi | null> {
  if (!downloadsPromise) {
    const host = (window as unknown as { claude?: ClaudeHost }).claude;
    downloadsPromise =
      typeof host?.use === 'function'
        ? host.use('downloads').then(
            (api) => (api && typeof (api as DownloadsApi).save === 'function' ? (api as DownloadsApi) : null),
            () => null,
          )
        : Promise.resolve(null);
  }
  return downloadsPromise;
}

/** Whether this build can save a file for the player. */
export async function canSaveFiles(): Promise<boolean> {
  if (!IS_ARTIFACT) return true;
  return (await hostDownloads()) !== null;
}

/** Saves a text file. Resolves false if the browser or host refused it. */
export async function saveTextFile(filename: string, text: string, type = 'application/json'): Promise<boolean> {
  if (IS_ARTIFACT) {
    const downloads = await hostDownloads();
    if (!downloads) return false;
    try {
      await downloads.save({ filename, data: new Blob([text], { type }) });
      return true;
    } catch {
      return false;
    }
  }
  try {
    const url = URL.createObjectURL(new Blob([text], { type }));
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    return true;
  } catch {
    return false;
  }
}

/** Copies text to the clipboard. Call from a click handler. */
export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* fall back below */
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}
