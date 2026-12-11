# Calibre

A private size comparison tool. Enter a length and girth, pick a published study, and see two
to-scale 3D models next to each other, with the differences worked out and your percentile on a
bell curve.

Everything runs in the browser. Nothing is sent anywhere, the fonts are bundled, and the only thing
stored is your own numbers in that browser's local storage.

## What it does

- **Measurements** in cm or inches, for erect, flaccid and stretched states.
- **Seven reference sources**, each labelled with who was measured and how (see below).
- **Five comparison views**: side by side, stacked, tip to tip, overlay (the reference as an outline
  over your model) and cross-section (a mid-shaft slice with the anatomy drawn on the cut face).
- **Differences** in length, girth and volume, absolute and as a percentage.
- **Percentiles** for length and girth with a bell curve you can scrub.
- **Touchable models**: drag one to bend it and let go to watch it spring back, tap to knock it, drag
  the background to orbit, pinch or scroll to zoom, double-tap to reset. The two models collide.

The camera has no perspective on purpose, so a model nearer the viewer never looks bigger than it is.

## Run it

```sh
npm install
npm run dev      # local dev server
npm test         # unit tests for the maths and the reference data
npm run build    # static site in dist/, relative paths, host it anywhere
```

## Android app

The same web app wrapped with Capacitor (`android/`). You install the APK once; after that the app
updates itself.

- **Getting it:** every push to `main` runs `.github/workflows/android.yml`, which builds the APK and
  attaches it to a GitHub release. Download the `.apk` from the newest release and open it on the
  phone (Android asks once to allow installs from your browser).
- **Updates:** the same release carries the web bundle as a zip. When the app opens it asks GitHub
  for the newest release, downloads the bundle if it is newer than the one running, and switches to
  it the next time the app is opened or brought back from the background. `src/update.ts` has the
  logic; the download and swap are done by `@capgo/capacitor-updater` in manual mode, with its own
  update service and statistics switched off.
- **Versions** are `<shell>.<build>.0`. `<build>` is the commit count, so it only goes up.
  `<shell>` is `android/shell-version`: raise it by hand when the native project changes (a new
  plugin, a Capacitor upgrade, a manifest change). Installed copies then say a new APK is needed
  instead of taking a web bundle that their shell cannot run.
- **Signing:** builds are signed with `android/app/debug.keystore`, a debug key kept in the repo so
  that a new APK installs over the old one. It is public by design. That is fine for sideloading
  your own app; use a private key before publishing to a store.
- **Privacy:** cloud backup of app data is off, and the only network request the app makes is the
  update check.

Building locally needs Node 24, JDK 21 and the Android SDK:

```sh
npm run android:sync
cd android && ./gradlew assembleRelease
```

## Reference data

All figures are in `src/data/studies.ts`, in centimetres, taken from the published abstracts.

| Source | Who | How |
| --- | --- | --- |
| Veale et al. 2015, *BJU Int* | 17 studies, up to 15,521 men | Clinician-measured |
| Herbenick et al. 2014, *J Sex Med* | 1,661 men, United States | Self-measured |
| Habous et al. 2015, *J Sex Med* | 778 men, Saudi Arabia | Clinician-measured |
| Promodu et al. 2007, *Int J Impot Res* | 301 men, India | Clinician-measured |
| Chen et al. 2014, *Int J Impot Res* | 5,196 men, China | Clinician-measured |
| Belladelli et al. 2023, *World J Mens Health* | 75 studies, 55,761 men | Pooled means, length only |
| Mostafaei et al. 2025, *Urol Res Pract* | 33 studies, 36,883 men | Pooled means |

Things worth knowing about the numbers:

- **Percentiles assume a normal distribution** around each study's mean and standard deviation, the
  same approach the Veale nomograms take.
- **The two meta-analyses report no spread between individual men**, only pooled means. For those,
  the percentile uses Veale 2015's standard deviation and is marked as an estimate.
- **Belladelli 2023 reports no girth**, so Veale 2015's girth stands in, with a note on screen.
- **Girth is not measured stretched**, so the flaccid girth is used for that state.
- **Promodu 2007**: means are from the abstract; the standard deviations are as tabulated in the
  Veale 2015 review.
- **Volume** treats each as a cylinder: length × girth² ÷ 4π.
- Per-country "league tables" found online are mostly self-reported or of unclear origin, so they
  are left out.

## How the models work

- `src/scene/body.ts` builds each model as a surface of revolution with the asymmetries that make it
  read as anatomy. Axial length and mid-shaft circumference are exact; the rest is proportion.
- `src/scene/chain.ts` is the physics: a chain of points solved with position-based dynamics, held
  to its rest line by springs. The surface is re-wrapped around the chain's curve every frame.
- `src/scene/layouts.ts` defines each comparison view; `src/scene/guides.ts` draws the rulers and
  dimension lines.
- `src/lib/stats.ts` has the normal CDF, percentiles and volume.

This is for information, not diagnosis.
