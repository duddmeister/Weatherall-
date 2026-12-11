import { Capacitor } from '@capacitor/core';
import { t } from './i18n';

/**
 * Self-update for the Android app.
 *
 * Every push to main publishes a GitHub release tagged v<shell>.<build>.0 with the web bundle as a
 * zip. The app asks GitHub for the newest release when it opens; if that build is newer than the
 * one running, it downloads the zip and switches to it the next time the app is opened or brought
 * back from the background. Only when the release needs a newer native shell than the installed
 * one does the person have to install a new APK.
 *
 * None of this runs in a browser: there the page is always the version that was served.
 */

const REPO = 'duddmeister/Weatherall-';
const LATEST = `https://api.github.com/repos/${REPO}/releases/latest`;

/** The build number baked into this bundle by the workflow; 0 for a local build. */
export const BUILD = Number(import.meta.env.VITE_BUILD) || 0;

export interface Release {
  shell: number;
  build: number;
  /** "<shell>.<build>.0", the same string the native app carries as its version name. */
  version: string;
  bundleUrl: string | null;
  /** SHA-256 of the web bundle, in hex. The updater refuses a download that comes without one. */
  bundleSha: string | null;
  apkUrl: string | null;
  pageUrl: string;
}

export type Step = 'current' | 'web' | 'apk';

export type UpdateState =
  | { kind: 'checking' }
  | { kind: 'current'; build: number }
  | { kind: 'downloading'; build: number }
  | { kind: 'ready'; build: number; restart: () => void }
  | { kind: 'apk'; build: number; url: string }
  /** `build` and `url` are set when a newer build was found but could not be fetched. */
  | { kind: 'failed'; reason: string; build?: number; url?: string };

/** Read the fields we need out of GitHub's "latest release" response. */
export function parseRelease(json: unknown): Release | null {
  if (!json || typeof json !== 'object') return null;
  const r = json as { tag_name?: unknown; html_url?: unknown; body?: unknown; assets?: unknown };
  const m = typeof r.tag_name === 'string' ? /^v(\d+)\.(\d+)\.(\d+)$/.exec(r.tag_name) : null;
  if (!m) return null;
  type Asset = { name?: unknown; browser_download_url?: unknown; digest?: unknown };
  const assets = Array.isArray(r.assets) ? (r.assets as Asset[]) : [];
  const find = (test: (name: string) => boolean) => assets.find((x) => typeof x.name === 'string' && test(x.name));
  const url = (a: Asset | undefined): string | null =>
    a && typeof a.browser_download_url === 'string' && a.browser_download_url.startsWith('https://')
      ? a.browser_download_url
      : null;
  const zip = find((n) => n.startsWith('calibre-web-') && n.endsWith('.zip'));
  // GitHub publishes each file's SHA-256 as "sha256:<hex>"; the workflow also writes it into the notes.
  const fromAsset = typeof zip?.digest === 'string' ? /^sha256:([0-9a-f]{64})$/i.exec(zip.digest) : null;
  const fromNotes = typeof r.body === 'string' ? /web-sha256:\s*([0-9a-f]{64})\b/i.exec(r.body) : null;
  return {
    shell: Number(m[1]),
    build: Number(m[2]),
    version: `${m[1]}.${m[2]}.${m[3]}`,
    bundleUrl: url(zip),
    bundleSha: (fromAsset ?? fromNotes)?.[1].toLowerCase() ?? null,
    apkUrl: url(find((n) => n.endsWith('.apk'))),
    pageUrl: typeof r.html_url === 'string' ? r.html_url : `https://github.com/${REPO}/releases/latest`,
  };
}

/** What to do about a release, given the build that is running and the installed shell. */
export function nextStep(release: Release, build: number, shell: number): Step {
  if (release.build <= build) return 'current';
  if (release.shell > shell || !release.bundleUrl || !release.bundleSha) return 'apk';
  return 'web';
}

/** The shell level is the first number of the native version name. */
export function shellOf(nativeVersion: string): number {
  const m = /^\s*(\d+)/.exec(nativeVersion);
  return m ? Number(m[1]) : 1;
}

export const isApp = (): boolean => Capacitor.isNativePlatform();

let busy = false;

/** The one build that failed to start on this device, so it is not fetched again and again. */
const BAD = 'calibre:bad-build';
const badBuild = (): string | null => {
  try {
    return localStorage.getItem(BAD);
  } catch {
    return null;
  }
};
const rememberBad = (version: string): void => {
  try {
    localStorage.setItem(BAD, version);
  } catch {
    // Without storage the worst case is one more attempt at the same build.
  }
};

/**
 * Tell the native side this bundle started (or it rolls back after ten seconds), then look for
 * a newer one. Safe to call again later; overlapping calls are ignored.
 */
export async function checkForUpdate(report: (state: UpdateState) => void): Promise<void> {
  if (!isApp() || busy) return;
  busy = true;
  let found: Release | null = null;
  try {
    const { CapacitorUpdater } = await import('@capgo/capacitor-updater');
    // First, before any network request: this is what marks the running bundle as good.
    await CapacitorUpdater.notifyAppReady();
    // If the last update did not start and was rolled back, the plugin says so exactly once.
    const rolledBack = await CapacitorUpdater.getFailedUpdate().catch(() => null);
    if (rolledBack?.bundle?.version) rememberBad(rolledBack.bundle.version);

    report({ kind: 'checking' });
    const res = await fetch(LATEST, { headers: { Accept: 'application/vnd.github+json' }, cache: 'no-store' });
    if (!res.ok) throw new Error(t`GitHub answered ${res.status}`);
    const release = parseRelease(await res.json());
    if (!release) throw new Error('the newest release is not one of ours');

    const native = await CapacitorUpdater.getBuiltinVersion();
    const step = nextStep(release, BUILD, shellOf(native.version));
    if (step === 'current') {
      report({ kind: 'current', build: BUILD });
      return;
    }
    if (step === 'apk') {
      report({ kind: 'apk', build: release.build, url: release.apkUrl ?? release.pageUrl });
      return;
    }
    found = release;
    if (badBuild() === release.version) throw new Error('it did not start on this device last time');

    // Reuse a copy that is already on the device, whether or not it has been used yet.
    const { bundles } = await CapacitorUpdater.list();
    let bundle = bundles.find((b) => b.version === release.version && (b.status === 'success' || b.status === 'pending'));
    if (!bundle) {
      report({ kind: 'downloading', build: release.build });
      // The checksum is not optional: the plugin rejects a manual download without one.
      bundle = await CapacitorUpdater.download({
        url: release.bundleUrl!,
        version: release.version,
        checksum: release.bundleSha!,
      });
    }
    await CapacitorUpdater.next({ id: bundle.id });
    report({ kind: 'ready', build: release.build, restart: () => void CapacitorUpdater.reload() });
  } catch (e) {
    const reason = e instanceof Error ? e.message : String(e);
    report(
      found
        ? { kind: 'failed', reason, build: found.build, url: found.apkUrl ?? found.pageUrl }
        : { kind: 'failed', reason },
    );
  } finally {
    busy = false;
  }
}
