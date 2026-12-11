import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'io.github.duddmeister.calibre',
  appName: 'Calibre',
  webDir: 'dist',
  android: {
    // Saved measurements stay on the device: no cloud backup (see AndroidManifest.xml).
    allowMixedContent: false,
  },
  plugins: {
    // Web updates are fetched by the app itself from this repo's GitHub releases (src/update.ts),
    // so the plugin's own update service and statistics are switched off.
    CapacitorUpdater: {
      autoUpdate: false,
      statsUrl: '',
      channelUrl: '',
      updateUrl: '',
      resetWhenUpdate: true,
    },
    SystemBars: {
      insetsHandling: 'native',
    },
  },
};

export default config;
