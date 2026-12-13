# Calibre

A private body-size comparison tool with two modes: **penis** and **breasts**. Enter two tape
measurements, pick a published study (or type in any size to compare against), and see two to-scale
3D models next to each other, with the differences worked out and your percentile on a bell curve.

Everything runs on the device. The fonts are bundled, nothing about you is sent anywhere, and the
only thing stored is your own numbers in that browser's or app's local storage.

## What it does

- **Two modes**, switched at the top. Penis: length and girth, erect, flaccid or stretched,
  circumcised or not. Breasts: under-bust and bust, or pick a bra size and it fills them in.
  Measurements are typed, not dragged: there is nothing under a thumb scrolling past to catch.
- **Your own shape.** Penis: curve up, down or sideways, thicker at the base or the tip, and,
  when uncircumcised, how far the foreskin is drawn back. Breasts: one side larger than the
  other, set closer together or wider apart.
- **Compare against** a study's average, a **custom size** (with buttons that jump it to the
  study's 5th, 25th, 75th, 95th or 99th percentile), or a set you saved earlier.
- **Up to six comparisons at once.** Beside the main comparison, five more can be added, each a
  study's average, a saved set or a size typed in. They stand in a row in their own colours in
  the views that have room for them (penis: side by side, stacked, cross-section; breasts: side
  by side, profile, from above). The views that are about a pair (penis: tip to tip, overlay,
  inside; breasts: face to face, overlay) show one of them, picked from a list at the top of the
  models, and it keeps its own colour and skin tone there. A table sets every one of them
  against your own numbers. The percentiles and the other sections stay with the main comparison.
- **Circumcised or not, model by model** (penis). Yours and each thing you compare against are
  set separately, so an uncircumcised model can stand beside a circumcised one. It changes how a
  model is drawn and no number.
- **Measuring, step by step.** A short guide for each mode, with a drawing for every step, that
  takes each number as you go.
- **Measuring from a photo** (penis). Hold a bank card beside it, take the picture from the side,
  and mark the ends of the card and of what you are measuring: the card gives the scale. The photo
  is held in memory only and is not kept.
- **Comparison views.** Penis: side by side, stacked, tip to tip, overlay, cross-section,
  flaccid to erect, which plays one model changing between the two states, and an inside view (see
  below). Breasts: side by side, profile, face to face, overlay, from above.
- **Inside view.** A see-through drawing of the erect model inside a vagina of average depth, with
  the entrance, the cervix and the deepest point marked, and a plain statement of how the length
  compares. It is there because worry about length is common and the measured depths are reassuring.
  Girth gets the same treatment as a width, on a strip against the widths measured at rest and filled.
- **Your own view.** The same model twice: as its owner sees it looking down, and as anyone else
  sees it from the side. Looking down hides part of the length (most of it when soft), which is
  one reason a man's own can look smaller to him than other people's.
- **Real size.** Match a bank card to the screen once and the models can be shown at their true
  physical size.
- **One section at a time.** Everything under the models is on tabs (You, Compare, Difference,
  Percentile and so on), so there is no long page to scroll through. Each mode remembers the tab
  it was left on.
- **Room to read, and room to look.** On a phone the models shrink to a strip while a section
  is scrolled down and come back when it is scrolled up, the strip is touched or another tab is
  chosen. A button gives the models the whole screen.
- **Objects for scale.** Any of thirty-odd everyday things can stand beside the models:
  batteries, balls, a bank card, banknotes, drinks cans, a disc, a pencil, bottles.
- **Closest everyday objects.** A tab that names the object nearest to your numbers: as long
  as, and as thick as, for the penis; holding as much as one breast. It gives the next one
  down and up as well, and a button stands the object beside the models. For the penis there is
  also the toilet roll test: whether it would go into the cardboard tube.
- **A line-up of 100.** Under each bell curve, a hundred bars in order of size with yours
  standing where it belongs: those smaller than you tinted, a dot on your own.
- **Differences**, absolute and as a percentage, including volume, and **percentiles** for both
  measurements with a bell curve you can scrub.
- **Fit results.** A condom size from erect girth; for bras, the nearest size, sister sizes, a
  check of the size you wear against what you measure, and the same size as France, Italy,
  Australia and Japan write it.
- **Your own shape, for breasts.** How they sit, higher or lower than usual for the size; and each
  side measured for itself, from which the app works out how unlike the two are.
- **A depth of your own** in the inside view, in place of the average.
- **Grower or shower**, by the one published cut-off (a gain of 4 cm or more from soft to erect).
- **What if** (breasts). Add or take away a volume from each side and see the measurements, bra
  size and shape that would give, beside your own. An estimate from the model: it adds the volume
  as natural breast, which is not how an implant sits, and it says so.
- **Saved sets and history.** Keep named sets of measurements; the same name on different days
  draws as a line over time.
- **Share and back up, with no server.** A saved set can be shown as a QR code and a line of text,
  and read by the app on another phone (scan it, or paste it). A backup code holds the whole app,
  except the PIN, for moving to a new phone.
- **Privacy.** A PIN (and fingerprint, in the Android app) that opens the app and locks it again
  when you leave it, and a switch that blurs every figure on screen. In the Android app it also
  stays out of screenshots and the list of recent apps, and can go under a plain name and icon.
- **Save a picture** of the comparison to keep or send, or a **summary page**: one printable page
  with the picture, the numbers and where they fall.
- **Export** saved sets as a spreadsheet file, and (in the Android app) a **reminder** to measure
  again every month or three.
- **Light or dark**, or whichever the phone is set to, and a short page on **what the numbers
  mean**.
- **Five languages**: English, Spanish, French, German and Portuguese. The app starts in the
  phone's language when it has it, and the choice can be changed under Models.
- **Touchable models**: drag to bend or move them and let go to watch them spring back, tap to knock
  them, drag the background to orbit, pinch or scroll to zoom, double-tap to reset.
- **They move with the phone.** Tilt it and they lean and hang to that side; shake it and they
  are shaken. A tap on a model gives a short buzz. It can be switched off under Models, and is
  off for anyone who has asked their phone for less motion.
- **A skin tone for each model.** Six to choose from: yours on the You tab, the comparison's on
  the Compare tab, and one on each further comparison. A model that has not been given one
  takes yours.
- **cm or inches**, light and dark.

The camera has no perspective on purpose, so a model nearer the viewer never looks bigger than it
is. That is also what makes real size exact.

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
  update service and statistics switched off. The plugin refuses a download that comes without the
  file's SHA-256, so the app reads it from the release (GitHub publishes one per file, and the
  workflow also writes it into the release notes).
- **Versions** are `<shell>.<build>.0`. `<build>` is the commit count, so it only goes up.
  `<shell>` is `android/shell-version`: raise it by hand when the native project changes (a new
  plugin, a Capacitor upgrade, a manifest change). Installed copies then say a new APK is needed
  instead of taking a web bundle that their shell cannot run. A change that only adds something
  the page can do without need not raise it. The buzz when a model is tapped is one: it needs
  the `VIBRATE` permission, which was added to the manifest without raising the number, so a
  copy installed before then keeps updating as usual and simply does not buzz until a newer APK
  is installed over it.
- **Signing:** by default builds are signed with `android/app/debug.keystore`, a debug key kept
  in the repo so that a new APK installs over the old one. It is public by design, which means
  anyone could build an APK that Android would accept as an update to this app. That is a small
  risk for an app you sideload yourself, and it is removed by using a private key: see
  [Signing with your own key](#signing-with-your-own-key).
- **Privacy:** cloud backup of app data is off, and the only network request the app makes is the
  update check.
- **Photos:** measuring from a photo reads the picture into memory and drops it when the sheet
  closes. When a page asks for a photo, the Android shell has the camera write it into the app's
  own pictures folder and leaves it there; the app deletes those files as soon as one is read, and
  again at every start (`purgeCaptures` in `src/native.ts`). The app does not ask for the camera
  permission: the phone's own camera app takes the picture. Some camera apps also keep their own
  copy, which the app cannot see or remove.
- **Native extras:** fingerprint unlock (`@capgo/capacitor-native-biometric`), the share sheet
  for pictures and files (`@capacitor/share`, `@capacitor/filesystem`) and reminders
  (`@capacitor/local-notifications`). `src/native.ts` wraps them so the web version falls back to
  the PIN and to showing the picture, and hides what it cannot do.
- **Out of sight:** the app's own small plugin (`PrivacyPlugin.java`) does two things. It sets
  `FLAG_SECURE`, from the first frame, so the app cannot be screenshotted and shows as a blank
  card in the list of recent apps; a switch under Privacy turns that off. And it swaps the app's
  face on the home screen: the manifest declares two launcher aliases of the one activity, the
  app's own and a plain one called Notes with a neutral icon, and only one is enabled at a time.
  With the plain one on, the lock screen says only "Locked" and reminders do not name the app.
  Some launchers take a few seconds to show the change, and may drop a shortcut placed by hand.
- **Permissions:** internet (for the update check only), fingerprint, and, from the reminders
  plugin, notifications (asked for when a reminder is first set), starting at boot (to put a
  reminder back after a restart), wake lock and exact alarms. No camera, storage, contacts or
  location permission is asked for.

Building locally needs Node 24, JDK 21 and the Android SDK:

```sh
npm run android:sync
cd android && ./gradlew assembleRelease
```

### Languages

The English text in the source is the key. `t('Save')` or ``t`looks ${n}` `` (in `src/i18n.ts`)
looks the sentence up in the table for the language in use, and falls back to the English. Text
written straight into markup (`index.html`, and the cards each mode builds) is translated in place
when it is put on the page, by looking each run of text up as it stands. Numbers take a decimal
comma and ordinals their local form outside English.

The language is settled once, when the page loads; choosing another saves the choice and reloads.

- Tables are `src/i18n/<language>.json`, mapping each English string to its translation.
  Placeholders are written `{0}`, `{1}` so a translation can reorder them.
- `node scripts/i18n.mjs missing` lists what each table lacks, and `node scripts/i18n-check.mjs de`
  checks one table. The unit tests fail if any table is missing a string, has one the app no longer
  uses, or has lost a placeholder or a tag.
- After changing text in markup, re-collect it: build, serve with `npx vite preview --port 4173`,
  then `node scripts/i18n-dom.mjs` (it needs Playwright, which is not a dependency of the project).
- To add a language: add it to `LANGS` and `TABLES` in `src/i18n.ts`, to `LANGS` in
  `scripts/i18n.mjs`, give it an ordinal form in `src/lib/stats.ts`, and add its table.

The four translations were written by an AI model and have not been reviewed by native speakers.
Paper titles and citations are left in their original language.

### Signing with your own key

The workflow signs with a private key when these four repository secrets exist
(Settings → Secrets and variables → Actions → New repository secret):

| Secret | What goes in it |
| --- | --- |
| `ANDROID_KEYSTORE_BASE64` | The keystore file, base64-encoded |
| `ANDROID_KEYSTORE_PASSWORD` | The keystore's password |
| `ANDROID_KEY_ALIAS` | The key's alias (`calibre` below) |
| `ANDROID_KEY_PASSWORD` | The key's password (leave it out if it is the same as the keystore's) |

To make the key, on any computer with Java:

```sh
keytool -genkeypair -v -keystore calibre.keystore -alias calibre \
  -keyalg RSA -keysize 2048 -validity 10000
base64 -w0 calibre.keystore   # macOS: base64 -i calibre.keystore
```

Paste the output of the second command into `ANDROID_KEYSTORE_BASE64`. Keep `calibre.keystore` and
its password somewhere safe and out of the repository: if they are lost, no later build can update
the app on a phone.

Two things to know before switching:

- **The app has to be reinstalled once.** Android will not install an APK over one signed with a
  different key. Uninstalling removes the app's data, so first make a backup code (Privacy →
  Backup code), then uninstall, install the new APK, and restore from the code.
- Each release's notes say which key signed it.

## Reference data

All figures are in `src/data/studies.ts`, in centimetres, taken from the published abstracts, or
from the full text where a paper is open access.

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
- **By region.** The two meta-analyses also pool their studies by where the men lived, and the
  picker lists those under each review: six continents from Belladelli 2023 (Table 2: flaccid,
  stretched and erect length; Oceania erect only) and the six WHO regions from Mostafaei 2025
  (flaccid and stretched length, flaccid girth; no erect figures by region). These are averages of
  study averages, some resting on very few studies, so the app shows the review's 95% interval for
  each one (Mostafaei's is worked out from its standard errors) and marks the percentiles as
  estimates. Two oddities are stated on screen: Mostafaei's summary and results disagree for the
  Americas (the results are used), and its South-East Asia figures match Promodu 2007 to the decimal.
- **Girth is the distance round the shaft** (a tape measure), never the width across. Where the
  app shows a width, in the inside view and when measuring from a photo, it is girth ÷ π.
  So an inch more girth is under a third of an inch more width: 4 in round is 1.27 in across
  and 5 in round is 1.59 in. The models are exact in this: the mesh is 10.160 cm round at
  mid-shaft for a 4 in girth and 12.700 cm for 5 in, and at real size the two are drawn 3.3 cm
  and 4.1 cm wide. The difference card says the two widths in words.
- **The scrotum is drawn in proportion to the penis above it**: life size under one of average
  size, bigger and smaller in step with it (mostly with girth, a little with length), so that a
  model looks all of a piece. That is for the look of the models. In life the size of the testes
  is not tied to the size of the penis. At the average it is two testes side by side in a pouch
  about 5.5 cm wide, each sized from ultrasound of 408 men seen for infertility (Sakamoto 2008:
  3.9 cm long, 2.6 cm wide, 1.8 cm deep on average, a group that runs a little small) with an
  allowance for what lies round it; the allowance is the model's own. It hangs from the
  underside at the very base, drawn up under an erection and about a centimetre lower when soft.
  The shaft and the scrotum are one piece: the skin of the scrotum runs up into a root that
  wraps the base of the shaft, so there is no edge between them, only a shallow fold where the
  shaft leaves the root.
- **Girth is not measured stretched**, so the flaccid girth is used for that state.
- **Length is to the tip of the head, not the foreskin.** An uncircumcised model's foreskin
  covers the head and ends in a gathered tip that reaches a little past it, longer when soft
  than when erect. That tip lies beyond the measured length, as it does on a ruler, and the
  scales and labels stop at the head. The Foreskin slider draws it back as far as behind the
  head; it covers the head unless moved. The inside view always shows it drawn back, which is
  what happens. How long the tip is, and the veins, creases and other detail on the models, are
  the model's own proportions and not measurements.
- **Promodu 2007**: means are from the abstract; the standard deviations are as tabulated in the
  Veale 2015 review.
- **Volume** treats each as a cylinder: length × girth² ÷ 4π.
- Per-country "league tables" found online are mostly self-reported or of unclear origin, so they
  are left out.
- The sliders run to 14 inches, far past anything in the studies, so the models can show any size.
- Models of named real people are deliberately not included. The custom size takes any numbers.

### Inside view

Figures are in `src/data/vagina.ts`, from the published abstracts.

| Source | Who and how | What it gives |
| --- | --- | --- |
| Luo et al. 2016, *Int Urogynecol J* | 80 women aged 28 to 70, MRI lying still | Front wall 6.3 ± 0.9 cm, back wall 9.8 ± 1.8 cm |
| Barnhart et al. 2006, *Hum Reprod* | 28 women, 77 MRI scans | Entrance to cervix 6.3 cm; 2.6 to 3.3 cm across at rest |
| Pendergrass et al. 1996, *Gynecol Obstet Invest* | 39 women, casts and rods | Depth 6.9 to 14.8 cm; 4.8 to 6.3 cm across when filled |
| Schultz et al. 1999, *BMJ* | MRI during arousal and intercourse | The front wall lengthens and the uterus rises with arousal |
| Hilliges et al. 1995, *Acta Anat* | Biopsies of the vaginal wall | More nerve fibres near the entrance than deeper in |

- **The canal is drawn at its resting depth**: 9.8 cm to the deepest point (the back wall, which runs
  on behind the cervix), with the cervix marked 6.3 cm in. Resting is the smallest it is, so the
  comparison is the cautious one. A model longer than that is shown with the rest left outside.
- **The shares ("covers the whole resting depth of about 83 in 100 women") assume a normal spread**
  around Luo 2016's averages.
- **It is a drawing, not a scan.** The canal is straight, fits round whatever is in it, and shows
  its empty part as a narrow passage. The cervix is a dome on the front wall. Widths are not to any
  study's scale: at rest the walls lie together.
- The view is erect only: choosing it switches to the erect numbers, and leaving them leaves it.
- No figure for depth when aroused is given, because the classic source for one could not be checked.
- **Width compares side-to-side measurements only**, because that is what was measured: a girth
  is turned into a width by dividing by π, and set against 2.6 to 3.3 cm at rest (Barnhart 2006)
  and 4.8 to 6.3 cm filled (Pendergrass 1996). The vagina is wider than it is deep front to back,
  so this is not a like-for-like comparison of circumference.

### Your own view

Geometry, with no study behind it. `src/lib/sight.ts` holds the assumptions: eyes 70 cm above the
base of the penis and 10 cm in front of it (a man of average height looking down), a soft penis
hanging 15° forward of straight down, and an erection at whatever angle the slider says (20° above
level to start with). What shows is the part of the length that lies across the line of sight, so a
14 cm erection at 20° looks about 12.9 cm, and a 9.6 cm soft penis about 3.5 cm. A belly or a pad
of fat over the pubic bone hides more, and is not modelled. Both copies are drawn straight.

### Grower or shower

One line under "Flaccid to erect". The cut-off is from Yafi et al. 2018 (*Int J Impot Res*
30(6):287–291): among 274 men having a penile ultrasound for erection problems, the middle gain in
length from flaccid to erect was 4.0 cm, and the authors called a gain of 4.0 cm or more a
"grower" (26% of the men) and less a "shower". It is one clinic's sample and one arbitrary line,
and the app says so.

### Everyday objects

The sizes behind "closest everyday objects" and the objects for scale are in `src/scene/props.ts`.
Where a size is fixed by a standard or by the rules of a game, that is the size used:

- **Batteries**: IEC 60086, the largest each may be. AAA 10.5 × 44.5 mm, AA 14.5 × 50.5 mm,
  C 26.2 × 50 mm, D 34.2 × 61.5 mm.
- **Balls**: table tennis 40 mm (ITTF); golf no less than 42.67 mm (R&A and USGA); pool 57.15 mm
  (WPA); tennis 65.4 to 68.6 mm (ITF); baseball 22.9 to 23.5 cm round (MLB); softball 30.5 cm round.
- **Bank card**: ISO/IEC 7810 ID-1, 85.60 × 53.98 mm.
- **Banknotes**: euro notes from the European Central Bank's specification (€5 120 × 62 mm, €10
  127 × 67, €20 133 × 72, €50 140 × 77); sterling from the Bank of England's pages for its polymer
  notes (£5 125 × 65 mm, £10 132 × 69, £20 139 × 73, £50 146 × 77); the US bill is 6.14 × 2.61 in.
- **CD or DVD**: 120 mm across.

The rest are typical sizes and the app says so beside each: drinks cans, a wine cork, a wine
bottle, water bottles, a pencil, a phone. Cans and bottles are matched to a breast by what they
hold, which is exact, and balls by their own volume. Water bottles are drawn at a typical size
and are not offered as a match for a length.

**The toilet roll test** has no standard behind it. Makers and sellers quote a tube's inside
width anywhere from about 3.8 to 5 cm. The app takes 4 to 4.5 cm as the usual range, which is
12.6 to 14.1 cm round; that range is a judgement from those figures, not a measured one. The app answers in three steps: thinner than the narrowest, it would go in; between the
two, it depends on the roll; thicker than the widest, it would not. It calls it a party trick.

### The line-up of 100

The hundred are not a hundred measured people. They are the middle of each hundredth of the same
bell curve the percentile comes from, so the row and the percentile always agree, and the figure
says so underneath. Each bar's height is that person's size measured from zero, which is why the
row rises gently: the largest of a hundred is under twice the smallest.

### Breast mode

Figures are in `src/data/bust.ts`.

| Source | Who | Under-bust | Bust |
| --- | --- | --- | --- |
| Coltman et al. 2022, *Front Sports Act Living* | 97 women in the Australian Army | 76.9 ± 5.6 cm | 89.7 ± 8.6 cm |
| AWAS (Edwards et al. 2014), as tabulated in Coltman 2022 | Women in the Australian Army | 76.5 ± 5.9 cm | 90.7 ± 7.5 cm |
| ANSUR II, 2012 (US Army Natick TR-15/007) | 1,986 women in the US Army | not measured | 94.7 ± 8.3 cm |

- **This data is thinner than the other mode's.** Sources that measure both figures in everyday
  women, and report the spread, are scarce: most "average bra size" numbers come from retailers'
  sales. All three sources here are army samples, who are younger and leaner than the population at
  large, and the app says so on screen.
- **Coltman 2022 is two samples in one table**: its own 97 soldiers, and the Australian Army's
  earlier survey (AWAS) quoted beside them. They are listed separately. The paper does not give the
  number of women in the survey.
- **ANSUR II did not measure under-bust**, so the Coltman figure stands in, with a note.
- **Coltman 2022 also scanned each breast in 3D** (in a fitted sports bra): 365 ± 168 mL, from 104
  to 886 mL, standing 4.35 cm out from the chest wall. That is the only sample here with the tape
  measurements and measured volumes of the same women, so it does two jobs. The volume percentile
  compares the model's estimate with it, using a log-normal curve because volumes are skewed. And
  the chest model is calibrated on it (below).
- **Bra sizes** follow the European standard (EN 13402), which defines them from the two tape
  measurements; UK and US labels are the usual chart equivalents. Brands cut differently.
- **Other countries' sizes** are chart equivalents of the same size: France and Spain add 15 to
  the European band, Italy counts bands from 1 at 65 cm, Australia uses its dress sizes (22 under
  the UK band) with UK cups. Japan sizes the cup for itself, a letter for every 2.5 cm of bust
  over under-bust with A at 10 cm, and writes it first. These are from the usual conversion
  charts and the app's own arithmetic, not from a checked copy of each national standard.
- **How they sit** scales the model's own hang for the size, from a tenth of it to nearly double;
  held high they are also rounder above, as in a firm bra. It changes the shape and not the tape
  measurements, which the model still gives back exactly.
- **The shape of a breast** is a rounded cap standing on a patch of the chest, not a bump pushed
  straight out of it (which draws out into a cone as it grows). A small one is a shallow cap that
  runs into the chest without an edge everywhere but underneath. As it fills, the cap passes a
  half-ball and becomes a bulb that overhangs the crease beneath it, the patch it stands on
  spreads toward the middle of the chest and round its side, and the whole of it hangs lower:
  its bulk comes down nearly as one, keeping a round end, while the skin above it stretches flat.
  The nipple sits at the front of a breast that stands up and lower, pointing down, on one that
  hangs. These are the model's proportions, tuned by eye and against the one scan study below,
  not measurements of anyone. The body is a torso from the waist to the neck, and reaches lower
  when the breasts do.
- **A bust more than 70 cm bigger than the under-bust** is not accepted: no body is being
  described past that, and the model has nothing sensible to draw.
- **Each side for itself:** a side is measured from the middle of the chest, over the fullest
  part, to the middle of the back. The app finds the difference in size between the two breasts
  at which the model's own two sides measure the same. Up to 60% difference; beyond that it gives
  the most it can.
- **Volume is the model's estimate, not a measurement.** The chest model is built so that a tape
  around it gives back exactly the two numbers entered (the tape bridges the gap between the breasts,
  as a real one does); the volume is what that shape holds. Its proportions are set against
  Coltman 2022: at that study's average tape measurements (76.9 and 89.7 cm) the model stands
  4.3 cm out, is 15.0 cm tall and holds about 335 mL a breast, against 4.35 cm, 15.2 cm and 365 mL
  measured. It gives roughly 340, 550 and 800 mL at A, C and E on a 75 band, a little above the
  range usually quoted for those cups (about 240 mL at A to about 700 mL at E). The model's breasts are
  a little narrower than the study's (14.7 cm round the chest against 15.8 cm).
  For scale, 385 Turkish students averaged 407 mL a breast (Avşar 2010), and across 356 Australian
  women volumes ran from 48 to 3,100 mL (Coltman 2017).

## How it is put together

- `src/scene/stage.ts` is the 3D view: lights, the camera, touch, and whichever exhibit is on show.
- `src/scene/pair.ts` is the penis exhibit. `body.ts` builds each model ring by ring around its
  axis, with the asymmetries that make it read as anatomy: the rim and the cleft under the head,
  veins, creases in slack skin, and the foreskin when uncircumcised. Length along the axis to the
  tip of the head and the circumference at mid-shaft are exact; the girth is measured round the
  finished mesh. `chain.ts` is its physics, a chain of points
  solved with position-based dynamics. `sac.ts` is the scrotum and the root it shares with the
  shaft, as one skin: two testes, a neck and a sleeve about the base of the shaft, run together
  into a single surface in the shaft's own colour where they meet it. The root stays with the
  shaft; the testes swing as a pendulum and the neck bends between the two.
- `src/scene/bust.ts` is the breast exhibit. `torso-shape.ts` holds the geometry and the solver that
  fits the shape to the two tape measurements, including how far each breast hangs under its own
  weight; it measures the finished surface itself, by cutting it level for the tape and summing
  under its facets for the volume, so the numbers hold whatever shape a breast takes. `torso.ts`
  turns it into a mesh, with the rows drawn closest where a breast is. Each breast moves on a
  damped spring whose pace depends on its size. The grain of the body's skin is laid by position
  in the shader, so it does not stretch over a breast.
- Either exhibit holds the person's own model and one for each comparison, making more as they
  are asked for; a breast model past the second is drawn with fewer points. The seven colours
  (`--you`, `--ref` to `--ref6` in `styles.css`) are a fixed order checked for colour-blind
  separation between neighbours, in light and dark.
- `src/scene/props.ts` builds the objects for scale. Real size and pictures live in `stage.ts`.
- `src/modes/` has the panel for each mode; `src/ui/kit.ts` the pieces they share, `src/ui/history.ts`
  the chart of saved sets over time, and `src/lib/fit.ts` the fit rules.
- The PIN is kept only as a salted hash and guards the screen, not the storage. Saved sets live in
  the same local storage as everything else.
- `src/lib/stats.ts` has the normal CDF, percentiles and volume.
- `src/lib/code.ts` is the share and backup code format, `src/lib/photo.ts` the scale-from-a-card
  maths, and `src/lib/sight.ts` the view from the owner's eyes. `src/ui/codes.ts`, `guide.ts` and
  `photo.ts` are the sheets that use them.

This is for information, not diagnosis.
