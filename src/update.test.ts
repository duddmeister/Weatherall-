import { describe, expect, it } from 'vitest';
import { nextStep, parseRelease, shellOf } from './update';

const SHA = '64baf5d06f31235f8139d020fa0cc206e936e60e359762c4fa4b3ecfcc7139d8';

const release = (tag: string, names: string[] = ['calibre-web-1.9.0.zip', 'calibre-1.9.0.apk'], digest = true) => ({
  tag_name: tag,
  html_url: `https://github.com/duddmeister/Weatherall-/releases/tag/${tag}`,
  body: 'Install the APK once.',
  assets: names.map((name) => ({
    name,
    browser_download_url: `https://github.com/duddmeister/Weatherall-/releases/download/${tag}/${name}`,
    ...(digest ? { digest: `sha256:${SHA}` } : {}),
  })),
});

describe('parseRelease', () => {
  it('reads shell, build and both downloads from a release', () => {
    const r = parseRelease(release('v1.9.0'))!;
    expect(r.shell).toBe(1);
    expect(r.build).toBe(9);
    expect(r.version).toBe('1.9.0');
    expect(r.bundleUrl).toMatch(/calibre-web-1\.9\.0\.zip$/);
    expect(r.apkUrl).toMatch(/calibre-1\.9\.0\.apk$/);
  });

  it('reads the bundle checksum that GitHub publishes for the file', () => {
    expect(parseRelease(release('v1.9.0'))!.bundleSha).toBe(SHA);
  });

  it('falls back to the checksum written in the release notes', () => {
    const r = release('v1.9.0', undefined, false);
    expect(parseRelease(r)!.bundleSha).toBeNull();
    expect(parseRelease({ ...r, body: `Notes.\n\nweb-sha256: ${SHA.toUpperCase()}\n` })!.bundleSha).toBe(SHA);
  });

  it('rejects anything that is not one of our tags', () => {
    expect(parseRelease(release('nightly'))).toBeNull();
    expect(parseRelease(release('v1.9'))).toBeNull();
    expect(parseRelease(null)).toBeNull();
    expect(parseRelease('v1.9.0')).toBeNull();
  });

  it('ignores downloads that are missing or not https', () => {
    const r = parseRelease({
      tag_name: 'v1.9.0',
      assets: [{ name: 'calibre-web-1.9.0.zip', browser_download_url: 'http://example.com/x.zip' }],
    })!;
    expect(r.bundleUrl).toBeNull();
    expect(r.apkUrl).toBeNull();
    expect(r.pageUrl).toMatch(/releases\/latest$/);
  });
});

describe('nextStep', () => {
  const r = parseRelease(release('v1.9.0'))!;

  it('does nothing when the running build is the same or newer', () => {
    expect(nextStep(r, 9, 1)).toBe('current');
    expect(nextStep(r, 12, 1)).toBe('current');
  });

  it('takes the web bundle when only the build moved on', () => {
    expect(nextStep(r, 8, 1)).toBe('web');
    expect(nextStep(r, 0, 1)).toBe('web');
  });

  it('asks for a new APK when the release needs a newer shell', () => {
    expect(nextStep(parseRelease(release('v2.9.0'))!, 8, 1)).toBe('apk');
  });

  it('falls back to the APK when a release has no web bundle', () => {
    expect(nextStep(parseRelease(release('v1.9.0', ['calibre-1.9.0.apk']))!, 8, 1)).toBe('apk');
  });

  it('falls back to the APK when the bundle has no checksum, since it could not be downloaded', () => {
    expect(nextStep(parseRelease(release('v1.9.0', undefined, false))!, 8, 1)).toBe('apk');
  });
});

describe('shellOf', () => {
  it('is the first number of the native version name', () => {
    expect(shellOf('1.42.0')).toBe(1);
    expect(shellOf(' 3.7.0')).toBe(3);
    expect(shellOf('unknown')).toBe(1);
  });
});
