import { Capacitor } from '@capacitor/core';
import { t } from './i18n';

/**
 * The few things that need the phone itself rather than the web page:
 * the fingerprint reader and the share sheet. Each is loaded only inside the
 * Android app, and each fails quietly to "not available" so the page can
 * fall back to the PIN or to showing the picture.
 */

const inApp = (): boolean => Capacitor.isNativePlatform();

/** Whether this phone has a fingerprint or face unlock that the app can ask for. */
export async function fingerprintAvailable(): Promise<boolean> {
  if (!inApp()) return false;
  try {
    const { NativeBiometric } = await import('@capgo/capacitor-native-biometric');
    return (await NativeBiometric.isAvailable()).isAvailable;
  } catch {
    return false;
  }
}

/** Ask for a fingerprint. Resolves true only when the phone confirms it. */
export async function askFingerprint(): Promise<boolean> {
  if (!inApp()) return false;
  try {
    const { NativeBiometric } = await import('@capgo/capacitor-native-biometric');
    await NativeBiometric.verifyIdentity({
      title: t('Unlock Calibre'),
      reason: t('Unlock Calibre'),
      negativeButtonText: t('Use PIN'),
    });
    return true;
  } catch {
    // Cancelled, not recognised, or not set up: the PIN is still there.
    return false;
  }
}

/** Whether a picture can be handed to the phone's share sheet. */
export const canShare = inApp;

/**
 * Hand a PNG to the phone's share sheet, from where it can be saved or sent.
 * Resolves false if that could not be done.
 */
export async function sharePicture(dataUrl: string, name: string): Promise<boolean> {
  if (!inApp()) return false;
  try {
    const [{ Filesystem, Directory }, { Share }] = await Promise.all([
      import('@capacitor/filesystem'),
      import('@capacitor/share'),
    ]);
    // The share sheet takes a file, not bytes: write it to the app's cache first.
    const file = await Filesystem.writeFile({
      path: name,
      data: dataUrl.slice(dataUrl.indexOf(',') + 1),
      directory: Directory.Cache,
    });
    await Share.share({ title: 'Calibre', files: [file.uri] });
    return true;
  } catch {
    return false;
  }
}

/**
 * Delete the photographs the phone's camera handed to the app. When a page asks for a
 * photo, the Android shell has the camera write it into the app's own pictures folder
 * and leaves it there. Nothing in this app wants a photo kept, so they are removed as
 * soon as one has been read into memory, and once more when the app starts.
 * Resolves with how many were removed.
 */
export async function purgeCaptures(): Promise<number> {
  if (!inApp()) return 0;
  try {
    const { Filesystem, Directory } = await import('@capacitor/filesystem');
    const { files } = await Filesystem.readdir({ path: 'Pictures', directory: Directory.External });
    let gone = 0;
    for (const f of files) {
      if (f.type !== 'file' || !/^JPEG_.*\.jpg$/i.test(f.name)) continue;
      try {
        await Filesystem.deleteFile({ path: `Pictures/${f.name}`, directory: Directory.External });
        gone++;
      } catch {
        // One that will not go does not stop the rest.
      }
    }
    return gone;
  } catch {
    // No such folder yet: nothing has been taken.
    return 0;
  }
}

/** Hand a line of text to the phone's share sheet. Resolves false if that could not be done. */
export async function shareText(text: string): Promise<boolean> {
  if (!inApp()) return false;
  try {
    const { Share } = await import('@capacitor/share');
    await Share.share({ title: 'Calibre', text });
    return true;
  } catch {
    return false;
  }
}
