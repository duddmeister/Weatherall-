import { Capacitor, registerPlugin } from '@capacitor/core';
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

// ── The app's own privacy plugin (android/…/PrivacyPlugin.java) and reminders ──

interface PrivacyPlugin {
  setSecure(o: { on: boolean }): Promise<void>;
  setPlain(o: { on: boolean }): Promise<void>;
  getPlain(): Promise<{ on: boolean }>;
}
const Privacy = registerPlugin<PrivacyPlugin>('Privacy');

/** Keep the app out of screenshots and blank in the list of recent apps, or stop doing so. */
export async function setSecure(on: boolean): Promise<boolean> {
  if (!inApp()) return false;
  try {
    await Privacy.setSecure({ on });
    return true;
  } catch {
    return false;
  }
}

/** Put the app under its neutral name and icon on the home screen, or back under its own. */
export async function setPlain(on: boolean): Promise<boolean> {
  if (!inApp()) return false;
  try {
    await Privacy.setPlain({ on });
    return true;
  } catch {
    return false;
  }
}

/** Whether the neutral name and icon are in use, as the phone has it. */
export async function isPlain(): Promise<boolean> {
  if (!inApp()) return false;
  try {
    return (await Privacy.getPlain()).on;
  } catch {
    return false;
  }
}

const REMINDER_ID = 4001;

/**
 * Set a reminder that repeats every so many months, or clear it with 0. The phone asks once for
 * leave to show notifications. Resolves false if it was refused or could not be set.
 */
export async function setReminder(months: 0 | 1 | 3, title: string, body: string): Promise<boolean> {
  if (!inApp()) return false;
  try {
    const { LocalNotifications } = await import('@capacitor/local-notifications');
    await LocalNotifications.cancel({ notifications: [{ id: REMINDER_ID }] });
    if (months === 0) return true;
    const leave = await LocalNotifications.requestPermissions();
    if (leave.display !== 'granted') return false;
    await LocalNotifications.schedule({
      notifications: [{ id: REMINDER_ID, title, body, schedule: { every: 'month', count: months, allowWhileIdle: false } }],
    });
    return true;
  } catch {
    return false;
  }
}

/** Whether this build of the Android shell has the app's own privacy plugin, and whether it can set reminders. */
export const privacyAvailable = (): boolean => inApp() && Capacitor.isPluginAvailable('Privacy');
export const remindersAvailable = (): boolean => inApp() && Capacitor.isPluginAvailable('LocalNotifications');

/** Hand a text file to the phone's share sheet. Resolves false if that could not be done. */
export async function shareFile(name: string, text: string): Promise<boolean> {
  if (!inApp()) return false;
  try {
    const [{ Filesystem, Directory, Encoding }, { Share }] = await Promise.all([
      import('@capacitor/filesystem'),
      import('@capacitor/share'),
    ]);
    const file = await Filesystem.writeFile({ path: name, data: text, directory: Directory.Cache, encoding: Encoding.UTF8 });
    await Share.share({ title: 'Calibre', files: [file.uri] });
    return true;
  } catch {
    return false;
  }
}
