import { Capacitor } from '@capacitor/core';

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
  | { kind: 'failed'; reason: string };

/** Read the fields we need out of GitHub's "latest release" response. */
export function parseRelease(json: unknown): Release | null {
  if (!json || typeof json !== 'object') return null;
  const r = json as { tag_name?: unknown; html_url?: unknown; assets?: unknown };
  const m = typeof r.tag_name === 'string' ? /^v(\d+)\.(\d+)\.(\d+)$/.exec(r.tag_name) : null;
  if (!m) return null;
  const assets = Array.isArray(r.assets) ? (r.assets as { name?: unknown; browser_download_url?: unknown }[]) : [];
  const url = (test: (name: string) => boolean): string | null => {
    const a = assets.find((x) => typeof x.name === 'string' && test(x.name));
    return a && typeof a.browser_download_url === 'string' && a.browser_download_url.startsWith('https://')
      ? a.browser_download_url
      : null;
  };
  return {
    shell: Number(m[1]),
    build: Number(m[2]),
    version: `${m[1]}.${m[2]}.${m[3]}`,
    bundleUrl: url((n) => n.startsWith('calibre-web-') && n.endsWith('.zip')),
    apkUrl: url((n) => n.endsWith('.apk')),
    pageUrl: typeof r.html_url === 'string' ? r.html_url : `https://github.com/${REPO}/releases/latest`,
  };
}

/** What to do about a release, given the build that is running and the installed shell. */
export function nextStep(release: Release, build: number, shell: number): Step {
  if (release.build <= build) return 'current';
  if (release.shell > shell || !release.bundleUrl) return 'apk';
  return 'web';
}

/** The shell level is the first number of the native version name. */
export function shellOf(nativeVersion: string): number {
  const m = /^\s*(\d+)/.exec(nativeVersion);
  return m ? Number(m[1]) : 1;
}

export const isApp = (): boolean => Capacitor.isNativePlatform();

let busy = false;

/**
 * Tell the native side this bundle started (or it rolls back after ten seconds), then look for
 * a newer one. Safe to call again later; overlapping calls are ignored.
 */
export async function checkForUpdate(report: (state: UpdateState) => void): Promise<void> {
  if (!isApp() || busy) return;
  busy = true;
  try {
    const { CapacitorUpdater } = await import('@capgo/capacitor-updater');
    // First, before any network request: this is what marks the running bundle as good.
    await CapacitorUpdater.notifyAppReady();

    report({ kind: 'checking' });
    const res = await fetch(LATEST, { headers: { Accept: 'application/vnd.github+json' }, cache: 'no-store' });
    if (!res.ok) throw new Error(`GitHub answered ${res.status}`);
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

    // Reuse a copy that is already on the device; never retry one that failed to start.
    const { bundles } = await CapacitorUpdater.list();
    let bundle = bundles.find((b) => b.version === release.version);
    if (bundle?.status === 'error') throw new Error(`build ${release.build} did not start on this device`);
    if (!bundle || bundle.status !== 'success') {
      report({ kind: 'downloading', build: release.build });
      bundle = await CapacitorUpdater.download({ url: release.bundleUrl!, version: release.version });
    }
    await CapacitorUpdater.next({ id: bundle.id });
    report({ kind: 'ready', build: release.build, restart: () => void CapacitorUpdater.reload() });
  } catch (e) {
    report({ kind: 'failed', reason: e instanceof Error ? e.message : String(e) });
  } finally {
    busy = false;
  }
}
