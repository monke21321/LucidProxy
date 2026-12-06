'use client';

import { useRouter } from 'next/navigation';
import { clsx } from 'clsx';
import {
  AlertTriangle,
  ClipboardCopy,
  ClipboardPaste,
  Download,
  Monitor,
  Moon,
  RotateCcw,
  Sparkles,
  Sun,
  Trash2,
  Upload,
  Volume2,
} from 'lucide-react';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { CATEGORIES } from '@/lib/game/tiers';
import { CATEGORY_IDS, type CategoryId } from '@/lib/game/types';
import { useStore, type Settings } from '@/lib/store';
import { exportSchema, STORE_VERSION, type ExportFile } from '@/lib/store/schema';
import { onStorageFailure, storageFailed } from '@/lib/store/storage';
import { useHydrated } from '@/lib/hooks';
import { canVibrate, playCue, vibrate } from '@/lib/feedback';
import { canSaveFiles, copyText, saveTextFile } from '@/lib/platform';
import { Button } from '@/components/ui/Button';
import { Segmented, Switch } from '@/components/ui/Controls';
import { Modal } from '@/components/ui/Modal';
import { useToast } from '@/components/ui/Toast';
import { PageHeader, PageLoading, PageShell } from '@/components/layout/Page';

const MAX_IMPORT_BYTES = 5 * 1024 * 1024;

function Section({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="rounded-2xl border-2 border-line bg-card p-5 shadow-hard sm:p-6">
      <h2 id={id} className="font-display text-xl font-extrabold">
        {title}
      </h2>
      {description && <p className="mt-0.5 text-sm text-muted">{description}</p>}
      <div className="mt-5 space-y-6">{children}</div>
    </section>
  );
}

function Row({ label, description, children }: { label: string; description?: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
      <div className="min-w-0">
        <p className="font-semibold">{label}</p>
        {description && <p className="mt-0.5 text-sm text-muted">{description}</p>}
      </div>
      {children}
    </div>
  );
}

function backupName() {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `oddball-backup-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}.json`;
}

export function SettingsView() {
  const hydrated = useHydrated();
  const settings = useStore((s) => s.settings);
  const update = useStore((s) => s.updateSettings);
  const historyCount = useStore((s) => s.history.length);
  const exportData = useStore((s) => s.exportData);
  const importData = useStore((s) => s.importData);
  const resetAll = useStore((s) => s.resetAll);
  const setOnboarded = useStore((s) => s.setOnboarded);
  const toast = useToast();
  const router = useRouter();

  const fileInput = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<ExportFile | null>(null);
  const [reading, setReading] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [vibrateSupported, setVibrateSupported] = useState(true);
  const [storageBroken, setStorageBroken] = useState(false);
  const [canSave, setCanSave] = useState(true);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasted, setPasted] = useState('');
  const [pasteError, setPasteError] = useState<string | null>(null);

  useEffect(() => {
    // Feature checks run after mount so server and client markup agree.
    const t = window.setTimeout(() => {
      setVibrateSupported(canVibrate());
      setStorageBroken(storageFailed());
    }, 0);
    const off = onStorageFailure(setStorageBroken);
    let live = true;
    void canSaveFiles().then((ok) => live && setCanSave(ok));
    return () => {
      live = false;
      window.clearTimeout(t);
      off();
    };
  }, []);

  if (!hydrated) return <PageLoading label="Loading settings…" />;

  function set<K extends keyof Settings>(key: K, value: Settings[K]) {
    update({ [key]: value } as Partial<Settings>);
  }

  function backupJson() {
    return JSON.stringify(exportData(), null, 2);
  }

  async function handleExport() {
    if (await saveTextFile(backupName(), backupJson())) toast.show('Backup saved.', 'success');
    else toast.show('Couldn’t save the file here — use Copy instead and keep the text somewhere safe.', 'error');
  }

  async function handleCopy() {
    if (await copyText(backupJson())) toast.show('Backup copied. Paste it into a note or file to keep it.', 'success');
    else toast.show('Couldn’t copy to the clipboard in this browser.', 'error');
  }

  /** Checks backup text; returns an error message, or null after staging it for confirmation. */
  function stageBackup(text: string): string | null {
    let raw: unknown;
    try {
      raw = JSON.parse(text);
    } catch {
      return 'That isn’t valid JSON.';
    }
    const parsed = exportSchema.safeParse(raw);
    if (!parsed.success) return 'That isn’t an Oddball backup, or it is damaged.';
    if (parsed.data.version > STORE_VERSION) return 'That backup comes from a newer version of Oddball.';
    setPending(parsed.data);
    return null;
  }

  async function handleFile(file: File | undefined) {
    if (!file) return;
    if (file.size > MAX_IMPORT_BYTES) {
      toast.show('That file is too large to be an Oddball backup.', 'error');
      return;
    }
    setReading(true);
    try {
      const error = stageBackup(await file.text());
      if (error) toast.show(error, 'error');
    } catch {
      toast.show('Couldn’t read that file.', 'error');
    } finally {
      setReading(false);
      if (fileInput.current) fileInput.current.value = '';
    }
  }

  function handlePaste() {
    const text = pasted.trim();
    if (!text) {
      setPasteError('Paste the backup text first.');
      return;
    }
    if (text.length > MAX_IMPORT_BYTES) {
      setPasteError('That is too long to be an Oddball backup.');
      return;
    }
    const error = stageBackup(text);
    setPasteError(error);
    if (!error) {
      setPasteOpen(false);
      setPasted('');
    }
  }

  function confirmImport() {
    if (!pending) return;
    const result = importData(pending);
    setPending(null);
    if (result.ok) toast.show(`Backup restored — ${result.games} ${result.games === 1 ? 'game' : 'games'} loaded.`, 'success');
    else toast.show(result.error, 'error');
  }

  const pendingFound = pending ? Object.values(pending.data.collection).reduce((n, l) => n + l.length, 0) : 0;

  return (
    <PageShell className="max-w-3xl">
      <PageHeader eyebrow="Settings" title="Make it yours" lede="Changes save instantly on this device." />

      {storageBroken && (
        <div role="alert" className="mt-6 flex gap-3 rounded-2xl border-2 border-line bg-[#ffe08a] p-4 text-[#17150f]">
          <AlertTriangle className="mt-0.5 size-5 shrink-0" aria-hidden />
          <p className="text-sm">
            <strong>This browser is blocking storage.</strong> Settings and progress will be lost when you close the tab.
            Back them up below to keep them.
          </p>
        </div>
      )}

      <div className="mt-8 space-y-6">
        <Section title="Appearance">
          <Row label="Theme" description="Match your device, or pick one.">
            <Segmented
              label="Theme"
              value={settings.theme}
              onChange={(v) => set('theme', v)}
              options={[
                { value: 'system', label: <><Monitor className="size-3.5" aria-hidden />System</> },
                { value: 'light', label: <><Sun className="size-3.5" aria-hidden />Light</> },
                { value: 'dark', label: <><Moon className="size-3.5" aria-hidden />Dark</> },
              ]}
            />
          </Row>
          <Row label="Motion" description="Reduced turns off bounces, confetti and slides.">
            <Segmented
              label="Motion"
              value={settings.motion}
              onChange={(v) => set('motion', v)}
              options={[
                { value: 'system', label: 'System' },
                { value: 'reduce', label: 'Reduced' },
                { value: 'full', label: 'Full' },
              ]}
            />
          </Row>
        </Section>

        <Section title="Sound & haptics">
          <Switch
            checked={settings.sound}
            onChange={(v) => {
              set('sound', v);
              if (v) playCue('tap', { force: true });
            }}
            label="Sound effects"
            description="Chimes for each tier, buzzes for misses and a tick as time runs out."
          />
          <div className={clsx('space-y-3', !settings.sound && 'opacity-50')}>
            <div className="flex items-center justify-between gap-4">
              <label htmlFor="volume" className="font-semibold">
                Volume
              </label>
              <span className="font-mono text-sm text-muted tabular">{Math.round(settings.volume * 100)}%</span>
            </div>
            <div className="flex items-center gap-3">
              <Volume2 className="size-4 shrink-0 text-muted" aria-hidden />
              <input
                id="volume"
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={settings.volume}
                disabled={!settings.sound}
                onChange={(e) => set('volume', Number(e.target.value))}
                onPointerUp={(e) => playCue('obscure', { volume: Number((e.target as HTMLInputElement).value) })}
                onKeyUp={(e) => playCue('tap', { volume: Number((e.target as HTMLInputElement).value) })}
                className="h-2 flex-1 cursor-pointer disabled:cursor-not-allowed"
                aria-valuetext={`${Math.round(settings.volume * 100)} percent`}
              />
              <Button
                size="sm"
                variant="secondary"
                disabled={!settings.sound || settings.volume === 0}
                icon={<Sparkles className="size-3.5" />}
                onClick={() => playCue('oddball')}
              >
                Test
              </Button>
            </div>
          </div>
          <Switch
            checked={settings.haptics && vibrateSupported}
            disabled={!vibrateSupported}
            onChange={(v) => {
              set('haptics', v);
              if (v) window.setTimeout(() => vibrate('oddball'), 0);
            }}
            label="Vibration"
            description={
              vibrateSupported ? 'Little buzzes on phones that support it.' : 'This device or browser doesn’t support vibration.'
            }
          />
        </Section>

        <Section title="Gameplay">
          <Switch
            checked={settings.showBoard}
            onChange={(v) => set('showBoard', v)}
            label="Open the answer board after each prompt"
            description="You can always open or close it from the reveal screen."
          />
          <Switch
            checked={settings.hardMode}
            onChange={(v) => set('hardMode', v)}
            label="Hard mode for daily sets"
            description="20 seconds and one guess per prompt. Applies to the next set you start."
          />
        </Section>

        <Section title="Free play defaults" description="Used when you start a free play game or practise a prompt.">
          <Row label="Clock">
            <Segmented
              label="Seconds per prompt"
              value={settings.freeTimer}
              onChange={(v) => set('freeTimer', v)}
              options={[
                { value: 0 as const, label: 'Off' },
                { value: 20 as const, label: '20s' },
                { value: 30 as const, label: '30s' },
                { value: 45 as const, label: '45s' },
              ]}
            />
          </Row>
          <Row label="Guesses per prompt">
            <Segmented
              label="Guesses per prompt"
              value={settings.freeStrikes}
              onChange={(v) => set('freeStrikes', v)}
              options={[
                { value: 1 as const, label: '1' },
                { value: 3 as const, label: '3' },
                { value: 99 as const, label: 'Unlimited' },
              ]}
            />
          </Row>
          <Row label="Prompts per game">
            <Segmented
              label="Prompts per game"
              value={settings.freeLength}
              onChange={(v) => set('freeLength', v)}
              options={[5, 10, 15].map((n) => ({ value: n as 5 | 10 | 15, label: String(n) }))}
            />
          </Row>
          <Row label="Category">
            <select
              value={settings.freeCategory}
              onChange={(e) => set('freeCategory', e.target.value as CategoryId | 'mixed')}
              aria-label="Free play category"
              className="h-10 rounded-xl border-2 border-line bg-paper px-3 font-semibold focus:shadow-[0_0_0_4px_var(--coral)] focus:outline-none"
            >
              <option value="mixed">Everything</option>
              {CATEGORY_IDS.map((c) => (
                <option key={c} value={c}>
                  {CATEGORIES[c].name}
                </option>
              ))}
            </select>
          </Row>
        </Section>

        <Section
          title="Your data"
          description="Oddball has no accounts. Everything lives in this browser — back it up to move it to another device."
        >
          <Row
            label="Back up"
            description={`${historyCount} ${historyCount === 1 ? 'game' : 'games'}, your collection and settings, as JSON.`}
          >
            <div className="flex flex-wrap gap-2">
              {canSave && (
                <Button variant="secondary" icon={<Download className="size-4" />} onClick={() => void handleExport()}>
                  Download
                </Button>
              )}
              <Button variant="secondary" icon={<ClipboardCopy className="size-4" />} onClick={() => void handleCopy()}>
                Copy
              </Button>
            </div>
          </Row>
          <Row label="Restore a backup" description="Replaces everything on this device with the backup’s contents.">
            <>
              <input
                ref={fileInput}
                type="file"
                accept="application/json,.json"
                className="sr-only"
                tabIndex={-1}
                aria-hidden
                onChange={(e) => void handleFile(e.target.files?.[0])}
              />
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="secondary"
                  loading={reading}
                  icon={<Upload className="size-4" />}
                  onClick={() => fileInput.current?.click()}
                >
                  Choose file
                </Button>
                <Button
                  variant="secondary"
                  icon={<ClipboardPaste className="size-4" />}
                  onClick={() => {
                    setPasteError(null);
                    setPasteOpen(true);
                  }}
                >
                  Paste
                </Button>
              </div>
            </>
          </Row>
          <Row label="Show the welcome again" description="Replays the quick intro on the home page.">
            <Button
              variant="secondary"
              icon={<RotateCcw className="size-4" />}
              onClick={() => {
                setOnboarded(false);
                router.push('/');
              }}
            >
              Replay intro
            </Button>
          </Row>
          <div className="rounded-xl border-2 border-dashed border-danger/60 p-4">
            <Row label="Erase everything" description="Deletes games, streaks, collection, parties and settings. This can’t be undone.">
              <Button variant="danger" icon={<Trash2 className="size-4" />} onClick={() => setConfirmReset(true)}>
                Erase
              </Button>
            </Row>
          </div>
        </Section>
      </div>

      <Modal
        open={pending !== null}
        onClose={() => setPending(null)}
        title="Restore this backup?"
        description="Everything currently on this device will be replaced."
        size="sm"
      >
        {pending && (
          <dl className="grid grid-cols-2 gap-3 rounded-xl border-2 border-line bg-paper-2 p-4 text-sm">
            <dt className="text-muted">Saved</dt>
            <dd className="text-right font-semibold">
              {new Date(pending.exportedAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}
            </dd>
            <dt className="text-muted">Games</dt>
            <dd className="text-right font-semibold tabular">{pending.data.history.length}</dd>
            <dt className="text-muted">Answers found</dt>
            <dd className="text-right font-semibold tabular">{pendingFound}</dd>
            <dt className="text-muted">Parties</dt>
            <dd className="text-right font-semibold tabular">{pending.data.partyHistory.length}</dd>
          </dl>
        )}
        <div className="mt-5 flex flex-wrap gap-3">
          <Button data-autofocus onClick={confirmImport}>
            Restore
          </Button>
          <Button variant="secondary" onClick={() => setPending(null)}>
            Cancel
          </Button>
        </div>
      </Modal>

      <Modal
        open={pasteOpen}
        onClose={() => setPasteOpen(false)}
        title="Paste a backup"
        description="Paste the text you copied from “Back up”. You’ll see what it contains before anything changes."
      >
        <label htmlFor="paste-backup" className="sr-only">
          Backup text
        </label>
        <textarea
          id="paste-backup"
          data-autofocus
          value={pasted}
          onChange={(e) => {
            setPasted(e.target.value);
            setPasteError(null);
          }}
          rows={8}
          spellCheck={false}
          aria-invalid={!!pasteError || undefined}
          aria-describedby={pasteError ? 'paste-error' : undefined}
          placeholder='{"app":"oddball", …}'
          className={clsx(
            'w-full rounded-xl border-2 bg-paper p-3 font-mono text-sm focus:shadow-[0_0_0_4px_var(--coral)] focus:outline-none',
            pasteError ? 'border-danger' : 'border-line',
          )}
        />
        {pasteError && (
          <p id="paste-error" role="alert" className="mt-2 text-sm font-semibold text-danger">
            {pasteError}
          </p>
        )}
        <div className="mt-4 flex flex-wrap gap-3">
          <Button onClick={handlePaste}>Check backup</Button>
          <Button variant="secondary" onClick={() => setPasteOpen(false)}>
            Cancel
          </Button>
        </div>
      </Modal>

      <Modal
        open={confirmReset}
        onClose={() => setConfirmReset(false)}
        title="Erase everything?"
        description="Your games, streaks, collection, party results and settings will be deleted from this device."
        size="sm"
      >
        <div className="flex flex-wrap gap-3">
          <Button
            variant="danger"
            icon={<Trash2 className="size-4" />}
            onClick={() => {
              resetAll();
              setConfirmReset(false);
              toast.show('Everything has been erased.', 'success');
            }}
          >
            Erase everything
          </Button>
          <Button variant="secondary" data-autofocus onClick={() => setConfirmReset(false)}>
            Keep my data
          </Button>
        </div>
      </Modal>
    </PageShell>
  );
}
