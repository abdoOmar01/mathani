<p align="center">
  <a href="https://quran-pearl-sigma.vercel.app"><img src="docs/images/banner.webp" alt="Mathani: the Quran in its mushaf pages, with the sciences of every ayah a tap away. Three phones show a mushaf page in the sepia, light and dark themes." width="100%"></a>
</p>

# مثاني (Mathani)

[![CI](https://github.com/abdoOmar01/mathani/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/abdoOmar01/mathani/actions/workflows/ci.yml)
[![Code license: MIT](https://img.shields.io/badge/code-MIT-0f6b4f)](LICENSE)
[![Node 24.2+](https://img.shields.io/badge/node-24.2%2B-0f6b4f)](#quick-start)

**[Open the app](https://quran-pearl-sigma.vercel.app)** · [Screenshots](#screenshots) · [Quick start](#quick-start) · [How it works](#how-it-works) · [Sources](#sources)

The name is from Quran 39:23 («كتابًا متشابهًا مثاني»).

A Quran web app (installable PWA) that shows the Uthmani text, and for each ayah its tafsir, the meanings of its unusual words (غريب القرآن), its asbab al-nuzul (أسباب النزول), the claims that it was abrogated with Ibn al-Jawzi's position on each (الناسخ والمنسوخ), the ten mutawatir qira'at word by word (القراءات), the ayahs that share its wording and what differs between them (المتشابه اللفظي), where one may stop in it and why (الوقف والابتداء), the mushaf in three other riwayat (Warsh, Qalun and al-Duri, each in its own printed layout), tajweed rules, waqf (pause) marks, metadata, and its recitation by four reciters. More sciences (i'rab) are planned on the same per-ayah, source-attributed data model.

## Screenshots

### The mushaf, as you like to read it

![Four phones, each showing a full mushaf page: the light theme; sepia, with a tapped word's meaning open; dark, with tajweed colours; and the riwaya of Warsh in its own printed layout.](docs/images/reading-modes.webp)

### The sciences of each ayah

![Four sections of the ayah page: the ten qira'at of a word, an ayah with similar wording and the word that differs, the meaning of an unusual word, and the pause marks explained.](docs/images/ayah-sciences.webp)

### Around the app

| Surahs and juz | An ayah's page |
| :---: | :---: |
| ![The home page: a filter over a grid of surahs, each with its number, ayah count and Meccan or Medinan.](docs/images/home.webp) | ![The page of ayah 2:37, with buttons to listen, copy, share and save, and links to each of its sciences.](docs/images/ayah.webp) |
| **Search** | **Khatma** |
| ![Search results for «الرحمن», with a link to the surah of that name and the matching ayahs below.](docs/images/search.webp) | ![The khatma planner: a choice of daily portions, from 7 to 60 days.](docs/images/khatma.webp) |

The tafsir is left out of these pictures: its text is not kept in git ([why](#quran-foundation-terms-what-this-project-does-to-comply)).

## Quick start

1. Create a project in the [Quran Foundation Developer Console](https://dev-console.quran.foundation/projects)
   (production content read access is granted immediately) and copy its credentials:
   ```bash
   cp .env.example .env.local   # then fill in QF_CLIENT_ID and QF_CLIENT_SECRET
   ```
2. Build and run:
   ```bash
   npm install
   npm run data     # Tanzil download → Content Sync → build data/quran.db → sanity checks
   npm run dev      # http://localhost:3000
   npm run build    # always syncs first (prebuild), then exports the static site (~0.25 GB) to out/
   npm start        # serves out/ locally
   npm test         # pipeline + src/lib tests (mock API, no credentials needed)
   ```

   No credentials? `npm run data:download && npm run data:fake-sync`, then
   `QF_ENV=synthetic node pipeline/build-db.ts` and `npx next build` build the whole site with placeholder
   tafsirs (what CI does). Never deploy such a build.

Requires Node 24.2+ (built-in `node:sqlite`, native TypeScript, `import.meta.main`).
`npm run data:qf-list` prints the Arabic tafsir ids your credentials can see.

## How it works

```
pipeline/download.ts  → data/raw/            Tanzil text + metadata, mushaf line layout, tajweed rules (cached)
pipeline/qf-sync.ts   → data/qf-sync/        3 tafsirs via Quran Foundation Content Sync (bootstrap, then deltas)
pipeline/asseraj.ts   → pipeline/sources/    غريب القرآن from «السراج» on Shamela, parsed once; the JSON is committed
pipeline/sahih-musnad.ts, nawasikh.ts         أسباب النزول and الناسخ والمنسوخ from two books on Shamela, the same way
pipeline/badur.ts                            القراءات العشر from «البدور الزاهرة» on Shamela, placed word by word, the same way
pipeline/riwayat.ts   → data/raw/riwayat/    seven other riwayat (KFGQPC via Quran.ws, Qunbul from another repo), aligned to Hafs's words
pipeline/recitations.ts                      when each ayah starts in the recordings (mp3quran.net, Quran.com), fetched once; the JSON is committed
pipeline/recitation-sound.ts, -words.ts     when each word is recited, for three recordings (Quran.com), fetched once; the JSON is committed
pipeline/build-db.ts  → data/quran.db        normalizes everything into SQLite; refuses a sync older than 7 days
pipeline/manar.ts     → pipeline/sources/    الوقف والابتداء from «منار الهدى» on Shamela, the same way
pipeline/checks.ts                           114 surahs, 6236 ayahs, tafsir coverage, waqf marks and stops, 15-line pages…
src/app/**                                   Next.js pages and /data/*.json files read the DB at build time (no runtime backend)
pipeline/ayah-redirects.ts                   postbuild: tiny redirects from the old /surah/S/A pages to /ayah/?s=S&a=A;
                                             sizes in the offline manifest; drops the copy Next.js makes of each mushaf page's payload
```

The 604 mushaf pages are static HTML. The 6,236 ayah pages are not: one `/ayah/` page fetches its ayah from
data files, so each tafsir is stored once, not once per ayah page.

- `/data/meta.json` (surah names, tafsir list and chunk ranges, tajweed rules) and `/data/surah/N.json` (that
  surah's ayahs: text, page, juz, waqf and tajweed marks).
- `/data/tafsir/<id>/<surah>-<chunk>.json`: a tafsir's passages, cut into chunks of about 120 KB; an ayah
  page loads only the chunk of the tafsir tab that is open.
- `/data/nuzul/<surah>.json`: the surah's أسباب النزول and الناسخ والمنسوخ entries (only for the 79 surahs
  that have any); an ayah in `/data/surah/N.json` carries `nuzul: [asbab, naskh]` counts, so the page loads
  the file only for an ayah that has entries.
- `/data/waqf/<surah>.json`: the surah's الوقف والابتداء paragraphs, each with its stops (ayah, words, grades);
  an ayah in `/data/surah/N.json` carries `stops`, how many it has.
- `/data/qiraat/<surah>.json`: the surah's qira'at items (each on its ayah and words) and the quarter lists
  (الممال, المدغم); an ayah in `/data/surah/N.json` carries `qiraat: [farsh, other]` counts.
- `/data/mutashabihat/<surah>.json`: the surah's similar places (each pair seen from its ayah here, with the
  other place's words and two words of context around them, and the words that differ on each side), the
  spans repeated word for word in three places or more, and al-Karmani's notes on the surah; an ayah in
  `/data/surah/N.json` carries `mutashabih: [places, notes]` counts.
- `/data/riwaya/<riwaya>/page/<n>.json`: a page of another riwaya's mushaf, as its own print lays it out
  (its lines, each word with its own ayah, whether and how it is read differently from Hafs, the Hafs ayah
  it falls in and the غريب entries on it); `nav.json` (where its surahs, juz and hizb parts start) and
  `index.json` (where each Hafs ayah is in it). `/data/riwaya/<riwaya>/<surah>.json`: the surah in that
  riwaya Hafs ayah by Hafs ayah, for the ayah page. All loaded only when that riwaya is chosen.
- `/data/audio/words/<recording>/<surah>.json`: when each word is recited (loaded as the surah is played).
- `/data/audio/<recording>.json`: when each ayah starts in a recording's files, one per surah (loaded
  when a listen button is used; the sound itself streams from its publisher).
- `/data/manifest.json`: every file and its size, for the offline download page.

`meta.json` and the `surah/N.json` files carry a version, `v` (`DATA_FORMAT` in `src/lib/ayah-data.ts`). **Raise it by one
when a science or a field is added to them.** Copies saved on readers' devices outlive the code: `load()` asks for a
new copy of an older one, and where there is none to be had the ayah page says its copy is old, and does not say that a
book has nothing on the ayah. It is also how readers who downloaded the mushaf are told that there is more.

Routes: `/` (surahs, juz, continue reading), `/page/[1-604]` (the reader: one mushaf page, as its 15 lines or
its ayahs one per row; ← → keys or a swipe turn pages), `/riwaya/?r=warsh&p=50` (the same reader for another
riwaya's mushaf, one page shell over the data files above), `/ayah/?s=2&a=255` (tafsir & sciences), `/search`,
`/bookmarks`, `/tajweed`, `/qiraat` (the ten readers and the book's terms), `/mutashabihat/?s=2` (a surah's
similar places, ayah by ayah, with a saved filter: those whose wording differs, or all), `/offline` (download for offline reading), `/about` (sources & licenses).
`/surah/[n]`, `/surah/[n]/[ayah]` and `/juz/[n]` only redirect old links to the right page.

### Reader features

- **One reader, two views** (`/page/N`): every surah, juz and saved position opens on its mushaf page,
  shown either as the printed page or as its ayahs one per row (with tafsir links). A toggle (`ViewToggle`)
  switches between them at the ayah being read, and the choice is remembered like the other reading
  settings. Links to a place use `/page/N#s2a255` (`#s2` for a surah's opening); `ScrollToHash` finds it in
  either view.
- **Mushaf pages** (page view): the Madinah mushaf of the King Fahd Complex, 1421H print, 604 pages of 15
  lines (8 on pages 1–2), each line as in print: same words, justified to the page width, surah names
  and basmalas on their own lines (a name can close a page with its basmala opening the next). The font
  size follows the page width (so on a phone in portrait the width sets it; side margins are kept to a
  minimum); lines a screen font draws wider than the calligraphy are shrunk to fit
  (`MushafFit`, before the page is painted; the factors are remembered per font so a reloaded page is
  drawn fitted from its first frame). On phones the page fills the screen and a swipe turns it.
- **Page turns** (`PageTurn`): ← → keys, swipes and the pagers turn mushaf pages and ayah pages
  (`/ayah/`), with the neighbours prefetched and a short slide in the direction an Arabic
  mushaf turns (a view transition; none with reduced motion). Prefetched pages are kept for a day
  (`staleTimes` in `next.config.ts`; Next's 5 minutes is less than two pages can take to read), and fetched
  again on returning to the app if that failed. A page still downloading after 0.4 s leaves the old one on
  screen, dimmed, and the reader free to turn again. A turn replaces the page before in the browser's history,
  so "back" leaves the mushaf for where it was opened from, not for the page before.
- **Surah banners** (`SurahBanner`): each surah title in a decorated frame (star medallions with the ayah
  count and Meccan/Medinan, lobed cartouche), in both views of the reader.
- **Search** (`src/lib/search.ts`, client-side over `/search-index.json`, works offline once loaded): ignores
  diacritics and hamza/ta-marbuta/alef-maqsura variants; references like `2:255`, `البقرة 255`, `الكهف`,
  `صفحة 50` jump directly; exact-phrase matches rank first; 1–2 letter words match whole words only.
- **Reading settings** (header; a panel in three tabs, a sheet at the bottom of the screen on phones): Quran font (the Madinah mushaf's own, KFGQPC Uthmanic Script HAFS, by
  default; Amiri Quran, Scheherazade New, Noto Naskh), text size, theme (system, light, sepia, dark; a
  picked theme also sets the browser bar's colour), tajweed colours, غريب words, similar places and keeping the screen on while
  reading (Screen Wake Lock, where supported), saved in localStorage and applied before first paint
  (`settingsBootScript` in `src/lib/prefs.ts`). The HAFS
  font encodes the ayah-end sign (digits only, no ۝), the small round zero (U+06E0, Tanzil: U+06DF) and
  iqlab (a single haraka before the small meem, as printed: أَلِيمُۢ, Tanzil: أَلِيمٌۢ) differently from
  Tanzil, so where they differ both forms are in the page and CSS shows the one for the chosen font
  (`hafsWord` in `src/lib/quran-text.ts`, `QuranWord` in `AyahText.tsx`, `.qf-std` / `.qf-hafs`); copied
  text stays Tanzil's. The same goes for the open tanween (U+0657, U+065E, U+0656 in this font; U+08F0–U+08F2,
  which it lacks, in the Complex's newer Hafs text that the riwayat are compared with and that «حفص:»
  shows beside a riwaya's word).
- **Choices**: lists to choose from (the riwaya, the reciter, a surah) are `Picker`, a popover list in place
  of the browser's `<select>`, with a second line, a badge and, for the surahs, a filter; rows of a few
  choices (theme, font, view) are `Segmented`, a radio group moved along with the arrows.
- **Navigation sidebar** (`NavDrawer`, the ☰ button in the header): go to a page number, or to any
  surah (filter by name or number), juz or hizb quarter, with the current one highlighted. Its data is
  `/nav-index.json` (~6 KB, fetched on first use), not repeated in every exported page.
- **Opening pages** (`OpeningFrame`): pages 1–2 are framed as in print (star-lattice border, corner
  medallions, a central panel with onion-dome ends), with their lines larger than on other pages.
- **Phones**: every page fits 320px screens without sideways scrolling; a tap on a pause mark (or
  Enter on it) opens a small box with its rule, al-Ashmuni's grade there and a link to his reason
  (`WaqfPopup`; a mouse over it shows the rule alone, `WaqfTooltip`). The page view is immersive (`ReaderChrome`, mounted by
  `src/app/page/layout.tsx` so it survives page turns): in portrait the whole mushaf page fills the screen
  with its lines spread over the height, and the bars (site header, page info, page buttons) are overlays
  shown or hidden by a tap on the page; the very first reader page opens with them shown and a tip.
- **Install as an app**: the site is a PWA (manifest, offline service worker, iOS home-screen meta and
  icon). The home page offers it (`InstallPrompt`): Android/desktop Chromium get an install button, iPhone
  and iPad the steps (Share → Add to Home Screen). Chrome allows the button only after a tap and about half a
  minute on the site: whichever page the reader is on by then keeps it for the home page (`src/lib/install.ts`),
  and until then Android gets the steps too. Installed, it opens full screen without browser bars.
- **Offline reading** (`/offline`, also in the settings menu): pages are cached as you read them (and a page turn is
  served from there when the network takes over a second to answer, and straight away for a while after that:
  `public/sw.js`); this page downloads the whole mushaf with every ayah page (~157 MB before compression: each
  mushaf page as HTML, to open it, and as what a turn to it loads), and each tafsir separately, and can remove them. A
  download or update that was cut short goes on from the files already stored (`src/lib/offline.ts`), and keeps
  running while other pages of the app are open. When a science is added (`DATA_FORMAT`), the home page tells those who
  downloaded the mushaf before it (`OfflineNews`), and what they download is the ayahs' data (~13 MB), not the mushaf
  pages again. The caches are named by `VERSION` in `public/sw.js`: changing it
  deletes readers' downloads. The build ID is the commit (`next.config.ts`), so that a rebuild of the same code
  goes on turning the pages saved from the last one.
- **Pages that cannot be loaded**: one neither saved nor to be had is answered with `/unavailable.html`, under its
  own address: a self-contained page in the reader's theme that opens the page asked for once it can be. A page that
  breaks as it is shown has `error.tsx` / `global-error.tsx`, and a wrong address `not-found.tsx`.
- **Continue reading**: the last ayah/page you read is remembered and offered on the home page.
- **Bookmarks & notes** (`src/lib/saved.ts`): «حفظ» on every ayah and on each mushaf page (top bar), a note
  per ayah on its page; listed on the home page and `/bookmarks`, and the
  ayahs saved have a ribbon behind their number in the reader (`SavedMarks`); with export/import of a JSON backup; removing one can be undone for a few seconds. Kept
  in localStorage, unless the reader turns on sync.
- **Tajweed** (`TajweedSection`, `/tajweed`): each ayah page lists its tajweed rules (Hafs), one row per rule
  with its words and a short explanation; the four very common ones (hamzat al-wasl, lam shamsiyya, madd
  tabi'i, silent letters) are folded. Hovering or tapping a rule colours its words in the ayah.
- **Search → mushaf**: every result also links to its place in the reader, where the ayah is highlighted
  for a moment (`flashAnchor`).
- **Copy / share** each ayah with its reference (one delegated handler: `AyahActionsHandler`, which also
  shows a short confirmation, read out by screen readers).
- **Ayah menu** (`AyahMenu`, page view): a tap on an ayah's end sign opens a small menu by it (tafsir,
  listen, save, copy, share, select several); the sign is still a link to the tafsir (a new tab, a middle
  click).
- **Selecting text** (`SelectionBar`, `src/lib/ayah-dom.ts`): on a phone's mushaf page a long press picks the
  whole ayah, and a tap on another the ayahs up to it, with a bar to copy, share, listen or open the tafsir;
  with a mouse, the same bar comes beside the words selected. The phone's own selection, by word, is kept in
  the ayahs view. Copied text is in whole words, in Tanzil's letters whatever the font shows, with the
  number of each ayah (drawn by CSS on the page), and with «نسخ» its reference and riwaya.
- **Recitation** (`AudioPlayer`, `src/lib/player.ts`, `src/lib/reciters.ts`): murattal, by al-Husary, Abdul
  Basit, al-Minshawi or al-Banna («القارئ» in the settings, or in the bar), surah after surah until stopped.
  The bar at the bottom of every reader page plays the page from its top («ابدأ التلاوة من سورة …» when the page
  opens with a surah); a button on each surah's title (`SurahPlayButton`) plays that surah and stops at its end,
  and is a pause button while the surah is being recited; and «استماع» on every ayah (its menu in the page view, its row in the ayahs view, the ayah
  page) plays from it, while «استماع» on the ayahs selected plays those alone and stops: the bar names them
  («سورة الأعراف · الآيات ٦ إلى ٨») and which of them it is at, as it does for ayahs repeated. While something plays or
  is paused, a button beside the options leaves it and plays the page on screen from its top. On phones, in the page view, the bar shows and hides with the reader's other bars.
  Paused, it goes on from the same ayah if that is on the page on screen, and otherwise plays that page.
  The ayah being recited is marked in the reader, which scrolls and turns its pages with it, unless the
  reader has gone elsewhere; within it the word being recited is marked too («تتبّع الكلمات», on by default)
  for al-Husary, Abdul Basit and al-Minshawi in Hafs, going back with the reciter when he repeats
  (`WordHighlight`: a CSS highlight over the text, timed from the audio's clock). The bar has the ayahs
  before and after, and the phone's lock screen the same (Media Session). To go on with the phone locked, the next surah follows in the same `<audio>` element at
  once, downloaded ahead when it is short (12 MB at most), and a file that fails or stalls is loaded again
  where it stopped, for about two minutes. In another riwaya's mushaf it recites that riwaya, by its own ayah
  numbers: Warsh (al-Husary, Abdul Basit), Qalun and al-Duri (al-Husary; he stands in when the chosen
  reciter did not record it). It needs a connection: the recordings (0.4–2.7 GB each) are not in the offline
  download.
- **Memorizing** (`PlayOptions`, «خيارات التلاوة», a button on the recitation's bar, a sheet on phones): repeats
  the ayah, the page, the surah or a range of ayahs (also «تكرار» on the ayahs selected), each ayah up to ten
  times and the whole as often as wanted, then rests at its start; a speed from ½ to 1½, kept in the
  settings; and a sleep timer (15, 30 or 60 minutes, or the surah's end), which stops at the end of an ayah.
  What comes next is `placeAfter` in `src/lib/reciters.ts`; the player moves within the same `<audio>` element.
- **Sync** (optional; `api/google.ts`, `src/lib/sync.ts`, `src/lib/sync-merge.ts`, `SyncPanel.tsx`): the khatma, the
  place last read, bookmarks and notes kept the same on the reader's devices, through one file in the app's hidden folder of their own Google
  Drive. Of two copies of an entry the later stands, and removals are kept as entries, so copies merge in any order.
  The function only signs in and renews access: it stores nothing, and what is saved never goes through it.
- **Khatma** (`/khatma`, `src/lib/khatma.ts`, `Khatma.tsx`): reading the mushaf through, in portions of it, in so
  many days or in so many pages a day. The portions (`src/lib/khatma-portions.ts`, by each riwaya's pages) are the
  Companions' seven days (3 surahs, 5, 7, 9, 11, 13, then from Qaf on), 3 juz a day for 10 days, 2 for 15, 1 for 30,
  or a hizb for 60: each day keeps its own, so the end stays and one missed is read with the next. In so many
  days, what is left is spread over the days left. The day's wird is on the home page. Pages count only when the reader says so («أتممت ورد اليوم», on the last
  page of the wird or on `/khatma`), not as they are turned. Kept on the device, and in the backup file.
  A daily reminder can be added to the reader's own calendar, saying what each day's wird is
  (`src/lib/calendar.ts`): an `.ics` file with an event for each day, or Google Calendar's page filled in, which
  makes one event that repeats, with the days listed in its notes.
- **Tajweed colours** (a reading setting, off by default): the rules' letters are coloured in both views
  of the reader, as in a printed tajweed mushaf (silent letters greyed). The places come down to the
  letter (`tajweed_marks.char_from/char_to`, `tajweedRuns` in `src/lib/quran-text.ts`).
- **غريب words in the text** (a reading setting, «تمييز الكلمات الغريبة», off by default): the words
  «السراج» explains are underlined in both views of the reader and in the ayah on the ayah page; a tap (or
  Enter on a focused word) opens a small popup by it with the meaning, and a link to the ayah's page
  (`GharibPopup`). `AyahText` marks the words (`<span class="gh" data-gh="2:2:1">`, several keys when a word
  is in two entries) and the page holds the meanings once (`GharibData`); the underline is CSS only
  (`html[data-gharib]`), so the static pages serve both states. The words of one entry have one line, which
  goes on through the space between them (`.gh-gap`), and are marked as one strip when pointed at or open
  (`entryStrip` in `src/lib/ayah-dom.ts`).
- **Similar places in the text** (a reading setting, «تمييز المتشابهات», off by default): the words an ayah
  shares with another are underlined (dotted, below the غريب line) in both views of the reader, the riwaya
  reader (through the Hafs words each riwaya word falls on) and the ayah page. A tap lights the span, its
  words that differ marked, and the same popup (`GharibPopup`) lists the other places with their differing
  words, read from the surah's `/data/mutashabihat/` file (in the offline download); a word that is also
  غريب shows both. The page carries only keys (`<span class="mt" data-mt="2.17* 2g5">`: pair 17 or group 5
  of surah 2's file, `*` on a word that differs; `src/lib/mutashabih.ts`). In the ayah view, an ayah with
  similar places gets an «المتشابه» link.
- **Home page**: surahs and juz in two tabs, with a filter for the surahs (by name, number or
  transliteration); «متابعة القراءة» shows how far into the mushaf the last page is.
- **Ayah page**: the tafsir first, then what explains the ayah, then the sciences of its recitation and wording, which
  start folded (`src/lib/ayah-sections.ts`); what the reader folds or opens stays so on every ayah. A folded section
  loads nothing. What an ayah has nothing of is named in one line at the end. A row of chips that stays under
  the header (`SectionBar`) marks the section being read, and jumps to the others, unfolding a folded one.
  «غريب الكلمات» lists the ayah's unusual words with their meaning; hovering or tapping one highlights it in
  the ayah, as the tajweed rows do. «أسباب النزول» gives the narrations of «الصحيح المسند» on the ayah, and
  «الناسخ والمنسوخ» each claim that it was abrogated: Ibn al-Jawzi's position as a badge, the ayahs cited as
  abrogating it (links), and his discussion folded; both cite the book's page (a link to it on Shamela).
  «الوقف والابتداء» lists, in the ayah's order, each place al-Ashmuni rules on in «منار الهدى»: his grade, the
  mushaf's mark there if it has one, and his reason; the marks he says nothing of keep their rule. His grades
  and the mushaf committee's marks are separate judgements, and the section says so.
  In the reader's ayah view, an ayah with entries gets «سبب النزول» / «الناسخ والمنسوخ» links that open
  those sections (`/ayah/?s=2&a=79#asbab`).
- **Qira'at** (`QiraatSection`, `/qiraat`): «القراءات» on the ayah page lists, from «البدور الزاهرة», the
  ayah's words that the ten readers read differently (farsh), each as the ayah writes it with the book's
  ruling; the readers it names are set apart (a hover gives the reader or rawi in full), and hovering or
  tapping a row highlights its words in the ayah. Each reader's own rules at that place (usul) and what is
  true for all readers are folded, and so are the lists the book gives at the end of each quarter (الممال,
  المدغم). Under each farsh ruling, its readings rawi by rawi («عاصم، الكسائي، روح: بإثبات ألف…»), split
  from the book's text by `parseRuling` (90% of them: «الباقون» is every rawi not named before it, and a
  «بخلف» note names the rawi it is about; a ruling that would put a rawi in two readings, or that makes
  an exception («إلا هشاما»), is not split and is shown as the book writes it only), and how the eight
  printed mushafs write those words, each in
  its riwaya's font. A filter (saved) keeps the items of one reader or one of the twenty rawis, through
  the split readings where there are any.
  Passages corrected by al-Sulami are marked «مُصحَّح». In the reader's ayah view an ayah with farsh gets an
  «القراءات» link.
- **Mutashabihat** (`MutashabihSection`, `/mutashabihat`): «المتشابه اللفظي» on the ayah page lists the
  places that share its wording, the near ones first: this ayah's span and the other's, the words that
  differ marked on both sides («فانفجرت» / «فانبجست»), or «بلفظها» when they are the same; hovering or
  tapping a row highlights the span in the ayah. Spans repeated in three places or more (فبأي آلاء ربكما
  تكذبان, 31 times) are folded into one row each, and al-Karmani's explanation of why the wording differs
  follows, its quotes linked to their ayahs.
- **Riwayat** (a reading setting, «الرواية»: Hafs, by default, Warsh, Qalun or al-Duri, those there is a recitation of): the whole reader follows it. Every mushaf page link opens that riwaya's own mushaf at the
  same ayah (`RiwayaRedirect` on `/page/N`; search, bookmarks and «متابعة القراءة» keep their Hafs links),
  rebuilt from the riwaya's own print: its 604 pages of 15 lines, its ayah numbers (Warsh counts 6214),
  juz and hizb, in the King Fahd Complex's font for it. Words read differently from Hafs are underlined:
  solid for farsh (a difference «البدور الزاهرة» lists on those words), dotted for usul (a reader's
  general rule: sila of mim al-jam', ibdal, imala…); «تمييز الأصول» hides the dotted ones. A tap shows the
  Hafs word and the book's ruling. The ayah view lists the riwaya's own ayahs, each linked to its Hafs
  ayah's tafsir; copy, share and bookmarks name the riwaya («برواية ورش عن نافع»). Switching back to Hafs
  returns to the same place. Each font is loaded only when its riwaya is shown (`next/font/local`,
  `preload: false`), and each riwaya's mushaf can be downloaded for offline reading on its own. The ayah
  page shows the ayah in the riwaya under its Hafs text (the sections below stay Hafs's). The texts of al-Bazzi,
  Qunbul, al-Susi and Shu'ba (`compared` in `pipeline/riwayat.ts`) are not offered as mushafs: they are in
  «القراءات» («في المصاحف:»), and what the qira'at book is checked against.
- **Keyboard**: a skip link to the content and a visible focus ring everywhere.

### Data model (`data/quran.db`)

| table | contents |
|---|---|
| `sources` | every source with author, license, URL, and required copyright notice |
| `surahs` | names, Meccan/Medinan, revelation order, ayah count, opening basmala as written |
| `ayahs` | Uthmani + simple text, juz, hizb quarter, page (1421H print), manzil, sajda |
| `mushaf_lines` | the 15 lines of every page: surah name, basmala, or a run of words `(ayah, word)…(ayah, word)` |
| `tafsir_entries` | `(source, surah, ayah_from, ayah_to, html)` — passages can span several ayahs |
| `waqf_types`, `waqf_marks` | the 7 Madinah-mushaf pause marks and where each occurs (word index) |
| `waqf_notes`, `waqf_stops` | الوقف والابتداء: a paragraph of the book `(source, surah, text, page, source_page)`, and each place it rules on `(note, ayah, word_from, word_to, grades, conditional)` — one stops after `word_to`; `grades` is a JSON array, his first one first, empty where he discusses the place without a grade; `conditional`: it depends on a reading, a parsing or someone's view |
| `tajweed_rules`, `tajweed_marks` | 18 rules (the source's obligatory madd split into muttasil and munfasil) and where each applies (`word_from..word_to`, and its letters: `char_from` in the first word to `char_to` in the last), per `riwaya` (only `hafs` so far) |
| `gharib_entries` | غريب القرآن: `(source, ayah, seq, headword, meaning, word_from, word_to)` — each explained word, in the book's order, and where it is among the ayah's words (NULL if not found) |
| `asbab_nuzul` | أسباب النزول: `(source, surah, ayah_from, ayah_to, seq, quote, text, footnotes, page, source_page)` — the book's paragraphs and footnotes as JSON, the printed page and the source's page id |
| `qiraat_readers` | the ten readers and their twenty rawis (`reader` = the reader's key) |
| `qiraat_entries` | القراءات: `(ayah, seq, word_from, word_to, headword, text, kind, readers, names, repeat, page, source_page)` — each item of the book on the words it is about; `kind` is `farsh`, `usul` or `general`; `readers` the readers it names (directly, by a rawi, or in a group), `names` where in the text (`[start, end, keys]`); an item on several places («معا») is repeated with `repeat = 1`; a farsh item's `readings` (`[reading, rawis, note]`, NULL when its ruling does not split) and `forms` (`[text, riwayat]`: how the printed mushafs write its words, grouped by reading) as JSON |
| `qiraat_quarters` | the book's lists at the end of each quarter of a hizb (الممال, المدغم, فوائد), on the ayahs of the quarter |
| `riwayat`, `riwaya_ayahs` | the seven other riwayat (their rawi, ayah count, hizb parts, basmala, and `reader`: whether the app offers its mushaf), and each Hafs ayah as each writes it: `words` (with its waqf signs), `ends` (`[word, ayah]` where an ayah of its own count ends) and `diffs` (`[word, Hafs words, farsh or usul]`) as JSON |
| `riwaya_words` | every word of each riwaya in order: its page, its own ayah (and number where the ayah ends), the Hafs ayah and words it falls on (`hafs_from..hafs_to`, as `ayah_words`), the Hafs words in its place when it is read differently and whether that is `farsh` or `usul`, and a juz, hizb or hizb part starting on it |
| `riwaya_lines`, `riwaya_pages` | each riwaya's printed layout: the 15 lines of its 604 pages (a surah's name, a basmala, or words `first_pos..last_pos`), and the juz and part each page starts in |
| `mutashabih_pairs` | المتشابه اللفظي, computed: two places that share wording, `(ayah_a, from_a, to_a, ayah_b, from_b, to_b, diffs_a, diffs_b, same)` — the word span on each side (as `ayah_words`), the indexes of the words that differ on each side (JSON) and how many words match |
| `mutashabih_groups`, `mutashabih_group_places` | spans repeated word for word in three places or more, and their places (ayah, `word_from..word_to`); their pairs are not stored |
| `mutashabih_notes` | توجيه المتشابه: `(source, seq, surah, ayah_id, text, quotes, page, source_page)` — each item of the book, on its ayah (NULL for one on the whole surah), its quotes (`{…}` in the text) as `[start, end, ayah, word_from, word_to]` |
| `naskh_entries`, `naskh_opinions` | الناسخ والمنسوخ: the book's discussion of each ayah claimed abrogated (as `asbab_nuzul`), and the scholar's attributed position on the claim (`rejects`, `affirms`, `partial`, `undecided`, `reported`) with the ayahs cited as abrogating it |

## Sources

- **Quran text & metadata:** [Tanzil](https://tanzil.net) (CC BY 3.0, verbatim). The basmala Tanzil prefixes to verse 1 is shown as an un-numbered surah heading; the verse text is otherwise unchanged.
- **Tafsir:** al-Muyassar, al-Sa'di, Ibn Kathir from the [Quran Foundation](https://quran.foundation) via
  [Content Sync](https://api-docs.quran.foundation/docs/tutorials/content-sync/getting-started/). HTML is reduced
  to an allowlist (`p`, `span`, `br` + a few classes) at build time. Upstream leaves 31 ayahs without an Ibn
  Kathir passage: verses of a multi-verse section he did not single out. `pipeline/tafsir-gaps.ts` joins each
  to a passage of its section, as the printed book groups them (checked against Shamela's copy, page by
  page). Sa'di's words on 16:64 are lost upstream and in Shamela's copy alike, so that ayah has no Sa'di
  tab (a known gap, reported as a note).
- **غريب القرآن:** «السراج في بيان غريب القرآن» by محمد بن عبد العزيز الخضيري (1st ed., 1429H), from
  [al-Maktaba al-Shamela](https://shamela.ws/book/14531). `npm run data:asseraj` reads the book's 428 pages
  once (cached in `data/raw/`) into `pipeline/sources/asseraj.json` (surah, ayah, headword, meaning; one
  entry per line, so a typo can be fixed by hand), which is committed: builds never contact Shamela. At build
  time `pipeline/gharib.ts` finds each headword among its ayah's Tanzil words (the book writes them in
  ordinary spelling) so the ayah page can highlight it; all 6107 are found. The book's own slips are
  corrected and reported: 16 words numbered one ayah off are listed where they are (by the build), one
  misprinted number (2:78 for 2:87) is fixed in `AYAH_FIXES` (`pipeline/asseraj.ts`), and two lines Shamela
  repeats (page 365) are dropped. (QUL's "Asseraj fi Bayan Gharib AlQuran" download is
  actually al-Sa'di's tafsir, so it is not used.)
- **أسباب النزول:** «الصحيح المسند من أسباب النزول» by مقبل بن هادي الوادعي (4th ed., مكتبة ابن تيمية،
  1408H), [Shamela 11547](https://shamela.ws/book/11547): only the narrations he judged authentic, with his
  takhrij. `npm run data:sahih-musnad` reads its pages once (cached in `data/raw/`; the parser is
  `pipeline/nuzul.ts`) into `pipeline/sources/sahih-musnad.json`, committed: 194 entries in 56 surahs. Each
  entry's ayah numbers are the book's («الآية ٧٩»), cross-checked against the ayah it quotes; where it gives
  none (the short surahs, a few others) the quote is located among the surah's ayahs (`pipeline/quote.ts`),
  and three surahs whose sabab it gives for the whole surah (المزمل، الضحى، المسد), quoting no ayah, are set
  by hand in `AYAH_FIXES` (`pipeline/sahih-musnad.ts`), as are ten passages headed «الآيات» or unnumbered
  whose narration bounds them («إلى قوله…», «حتى ختمها», the ayahs it quotes) and one range given in words
  («من آية ١٠٦-١٠٨»). Footnotes are kept with the entry that marks them.
- **الناسخ والمنسوخ:** «نواسخ القرآن» by ابن الجوزي (ت ٥٩٧هـ), ed. أبو عبد الله الداني آل زهوي (1422H),
  [Shamela 38121](https://shamela.ws/book/38121): every ayah claimed abrogated, who claimed it and by what, and
  his own view. `npm run data:nawasikh` (parser: `pipeline/naskh.ts`) writes `pipeline/sources/nawasikh.json`:
  235 entries in 60 surahs (الكهف, which he takes up inside the chapter before it, included). The ayah is the
  book's reference («[البقرة: ٨٣]»), checked against its quote (misprinted references and ranges are fixed in
  `AYAH_FIXES`). The abrogating ayahs are the references a sentence of naskh gives, or the items of a list
  headed «في ناسخها», but not those whose naskh is denied («غير منسوخ», «لا نسخا») or only supposed («ولو
  كان مثل هذا ناسخا»). Each is checked against the words it follows, and the lists the parser can't follow
  (one interrupted by isnads, a misprinted reference) are set by hand in `ABROGATING_BY_HAND`. **His position
  was read by hand for every entry** (`VERDICTS_BY_HAND` in `pipeline/nawasikh.ts`; a pattern over his
  sentences took views he reports for his own, and an entry without one stops the script): he rejects the
  claim on 178 ayahs, affirms it on 9, partly on 2, prefers no view on 28, and only reports it on 18. The app
  presents these as his opinion on a claim, not as a ruling.
- **القراءات:** «البدور الزاهرة في القراءات العشر المتواترة من طريقي الشاطبية والدرة» by عبد الفتاح القاضي
  (ت ١٤٠٣هـ), دار الكتاب العربي (1401H), [Shamela 57](https://shamela.ws/book/57): the ten readers and their
  twenty rawis, as al-Shatibiyya and al-Durra transmit them (no shadh readings). `npm run data:badur` (parser:
  `pipeline/qiraat.ts`, tests in `pipeline/qiraat.test.ts`) reads pages 11–346 once (cached in `data/raw/`)
  into `pipeline/sources/badur.json`, committed: 3699 items in all 114 surahs (a surah's unquoted word list right
  after its heading, as in التين, becomes an item on its first word) and 489
  quarter lists. The book gives no ayah numbers: its items follow the surah's order, so each quoted headword
  is found among the surah's Tanzil words from the place of the one before (near ahead first, then just
  behind, then loosely or by the dotless skeleton, since a headword may be spelled as another reader reads
  it; a far match must be confirmed by the next item). The 24 it can't place or places wrongly are set by
  hand in `PLACES_BY_HAND` (and the other places of an item on more words than its headword, in
  `ALSO_BY_HAND`), and an item that is still unplaced stops the script. «معا» puts an item on the second
  place too. Eleven of أبي خالد السلمي's corrections to the printed book are applied in
  `CORRECTIONS_BY_HAND` (the others are already right on Shamela) and marked «مُصحَّح»; eight of Shamela's
  typing slips («نحذفها» for «بحذفها») are set right in `SPELLING_BY_HAND`; one name the book drops
  («عاصم» in «ويحسبون» 43:37, where every other «يحسب» ruling has him) is added in `ADDED_BY_HAND` and
  marked «مَزيد». Items are classed as farsh, usul or general from the book's wording, and the readers
  named are found by their names and group names (الأخوان, الأصحاب, الكوفيون…).
  `pipeline/qiraat-audit.ts` compares each split ruling with the printed riwayat: a rawi should be printed
  as Hafs exactly when the ruling puts him with Hafs. Of 1805 items, 637 rawi places disagree, and every
  one is explained: 521 differ from Hafs only in what the rawi's usul change (sila, ibdal, imala, naql,
  tashil, idgham), 75 are readings in waqf only («وقف عليه بالهاء»), and 41 are explained one by one in
  `EXPLAINED` (the vowel of a tanwin before hamzat al-wasl, which no mushaf writes; Qalun's font writing
  «أنا» with a bare alef everywhere; another item's word inside the range; a reading the texts leave
  unmarked). `checks.ts` fails on any unexplained mismatch, and on an explanation that no longer matches
  one.
- **المتشابه اللفظي:** the places are computed from Tanzil's text at build time (`pipeline/mutashabihat.ts`,
  tests in `pipeline/mutashabihat.test.ts`), with no outside list. Words are compared without their marks and
  with the hamza, alef and ta-marbuta forms folded (a leading و/ف counts as near). Every two ayahs that share
  a run of three words (or two words neither of them a common particle) are aligned word by word, and a
  place is a span on each side where the matching words cover 70% or more and that has three matching words
  in a row with two content words among them (or four with one, or shorter runs a word or two apart that
  add up to four with three content words). The words inside the span that don't match are its
  differences. A span found word for word in three places or more becomes one group instead of its pairs.
  The result: 3945 pairs of places (2172 with differences) and 1120 repeated spans. QUL's mutashabihat
  dataset was not used: its download needs a login and its license is unconfirmed.
- **توجيه المتشابه:** «أسرار التكرار في القرآن المسمى البرهان في توجيه متشابه القرآن» by محمود بن حمزة
  الكرماني (ت ٥٠٥هـ), edited by عبد القادر أحمد عطا (دار الفضيلة), [Shamela 3580](https://shamela.ws/book/3580).
  `npm run data:karmani` (parser in `pipeline/mutashabihat.ts`) reads its 195 pages once (cached in
  `data/raw/`) into `pipeline/sources/karmani.json`, committed: 584 numbered items in 113 surahs (the book
  skips the numbers 231, 248, 308, 425, 469 and 579; one misprint, «٥٤٤» for 554, is set right in
  `KARMANI_FIXES`, and the missing heading of البروج in `KARMANI_SURAH_BY_HAND`). Each `{…}` quote is given
  its surah from the words before it («وفي الأعراف», «في هذه السورة», «وفيها», «في غيرها») and found among
  that surah's words, a short one by the item's other quotes and the computed places; an item's ayah is
  that of its first quote in its surah, and four are set by hand (`KARMANI_PLACES_BY_HAND`; three are on a
  whole surah). 2274 of 2357 quotes are placed. `pipeline/mutashabihat-audit.ts` checks the computed pairs
  against the book: of the 97 places the book names in another surah («وفي <surah>» before a quote), 44
  are computed pairs; most of the rest are quotes the book uses to explain a word, not places that look
  alike, so `checks.ts` holds a floor on that number and on the counts rather than explaining each miss.
- **Other riwayat:** the King Fahd Complex's digital mushafs of Qalun, Warsh, al-Bazzi, al-Duri, al-Susi
  and Shu'ba (each with its print's pages and lines), as [Quran.ws quran-text](https://github.com/quran-ws/quran-text) publishes them (data CC BY
  4.0, "Data from quran-text by Quran.ws"; the text and fonts under the Complex's own terms, which allow
  their use in websites and software). `npm run data:download` fetches the seven `data/mushaf/*.json`
  files (Hafs included, as the reference) at a pinned commit and checks their SHA-256
  (`pipeline/riwayat.ts`); nothing of them is committed. Quran.ws numbers every word with a number shared
  by all seven mushafs, so each riwaya's words are put on the Hafs ayah of the same numbers, and its own
  ayah ends kept. A word is marked as read differently when its letters, vowels, shadda or tanwin differ
  from Hafs's once each mushaf's own way of writing is set aside (`readingKey`: the sukun the North
  African mushafs leave out, the forms of hamzat al-wasl and of the alef carrying a hamza, the shadda of
  a letter merged into from the word before (only after a letter that can merge: al-Bazzi's «وَلَا
  تَّعَاوَنُواْ» is his own shadda), where tanwin sits; Hafs's sakt («مَرۡقَدِنَاۜ») and an alef read in waqf
  only («أَنَا۠», against Warsh's «أَنَآ» read in wasl) count; a Hafs word a riwaya does not have («هُوَ»
  in 57:24 for Qalun and Warsh) goes with its next word; the opening letters are compared by their
  letters; `pipeline/riwayat-audit.ts` lists the differences by pattern for review): Qalun 2.2k words,
  Warsh 7.9k, al-Bazzi 8.4k, Qunbul 8.4k, al-Duri 2.8k, al-Susi 5.0k, Shu'ba 610, mostly usul (sila of
  mim al-jam', ibdal, naql, imala). The Complex's font for each riwaya
  (`src/fonts/Uthmanic*-v-3.0.ttf`, `UthmanicDouri-V20.ttf`) is copied unmodified from that repository.
  Each font draws every character of its text (checked by shaping every word, with its waqf signs,
  with HarfBuzz: no missing glyph, no dotted circle). What looks unusual is each print's own way of
  writing: the two of Nafi' (Qalun, Warsh) follow the North African dabt, so «ٱلذِينَ», «ٱلتِي» and
  «ٱليْلِ» have no shadda on the lam, hamzat al-wasl carries the vowel before it (above, in the middle or
  below, with a dot for the vowel it starts with) but stays bare after و, ف and ب, the final ya is
  undotted (ے), and a tanween hidden in or merged into the next letter is open (U+08F0–U+08F2).
  One slip of a release's text is set right by hand, in `TEXT_FIXES` (`pipeline/riwayat.ts`), and fails
  the build if a new release changes that word: al-Susi's «مِّن ٱلنَّاسِ» in 14:36 lacked the nun's fatha,
  which his text has in the other 692 places and al-Duri's has there. A test checks every hamzat
  al-wasl's sign in Qalun's, Warsh's and al-Susi's text against the vowel before it.
  Each page's 15 lines are its text lines (`line_starts`) with a surah-name line and a basmala line before
  each surah, exactly 15 on every page of every file. al-Bazzi's file has no juz or hizb: they come from
  Hafs's, through the shared word numbers. A juz starts at its first hizb's mark: in six places a file's
  juz layer is a few ayahs off its own hizb and quarter marks (`divisionsOf`).
- **Qunbul:** the King Fahd Complex's Qunbul text and font (`qumbul.7.ttf`, copied unmodified) as
  [thetruetruth/quran-data-kfgqpc](https://github.com/thetruetruth/quran-data-kfgqpc) publishes them, at a
  pinned commit with SHA-256. It gives the text ayah by ayah; every ayah has al-Bazzi's page and lines and,
  but for three, his word count, so its words take al-Bazzi's word numbers and layout (where the two split
  an ayah into words differently, by letter counts).
- **Not covered:** the other twelve rawis (Hisham, Ibn Dhakwan, Khalaf, Khallad, Abu al-Harith, al-Duri
  'an al-Kisa'i, Ibn Wardan, Ibn Jammaz, Ruways, Rawh, Ishaq, Idris) have no digital text anywhere; they
  are covered by «القراءات» only, since generating their text from the rules could put errors into the
  Quran's text. Tajweed colours are Hafs's only (no source for the others), the only
  audio of the riwayat is Warsh, Qalun and al-Duri, and search matches Hafs's text (its results open in the chosen riwaya).
- **Recitations:** murattal recordings streamed from their publishers, none copied here (`RECORDINGS` in
  `src/lib/reciters.ts`). From [MP3Quran](https://www.mp3quran.net/ar) (its site lets any visitor or developer
  use its material), a file per surah: al-Husary (Hafs, Warsh, Qalun, al-Duri), al-Banna and al-Minshawi (Hafs),
  Abdul Basit (Warsh). `npm run data:recitations` reads its timing API once into
  `pipeline/sources/recitations/`, committed, and stops unless every surah has the riwaya's own number of
  ayahs, in order. Compared with the sound, the ayahs start on a pause in all but 16 of the 4836
  places checked in the first six (14 surahs of each) and 29 of 5443 in Abdul Basit's Warsh (all but surahs
  2–4); a place off a pause may be two ayahs read together. From
  Quran.com ([QuranicAudio](https://quranicaudio.com)), a file per surah with its API's times: Abdul Basit
  (Hafs), at 192 kbps where MP3Quran's copy is 32. Its times fall behind the sound by 5 ms an ayah, which is
  corrected, and those of al-Baqara are wrong (by 17 minutes at its end), so that surah is timed from the
  lengths of EveryAyah's files, and played from QuranicAudio's other copy of it, which browsers can seek in
  exactly. Its surahs have no basmala before them: that is played first, from
  [EveryAyah](https://everyayah.com), whose file per ayah is the same recording. Neither Quran.com's
  API nor EveryAyah states a license for it. EveryAyah's Abdul Basit in Warsh is clearer than MP3Quran's but not used: it numbers surahs
  26 and 67 differently and lacks 67:31.
- **When each word is recited:** the word times (segments) of the Quran.com API, which states no license for
  them, for al-Husary, Abdul Basit and al-Minshawi in Hafs; it has none for
  al-Banna or for the recordings of the other riwayat, which are followed by ayah. Two scripts build `pipeline/sources/recitations/words/`, committed.
  Abdul Basit's are for the very file played. The other two are timed on another copy of the recording, off by
  up to 25 seconds, with a drift and cuts of its own; so `pipeline/recitation-sound.ts` (needs ffmpeg) finds
  where a few seconds of that copy lie in the one played, at some 8,300 places, and
  `pipeline/recitation-words.ts` moves the times by them. An ayah is left without word times, and followed as an
  ayah, where they are missing, or do not agree with where the ayah itself starts and ends: 48 of al-Husary's
  (32 of them in al-Anbiya), 79 of al-Minshawi's (36 in al-Ra'd) and 127 of Abdul Basit's (surahs 30–37).
- **Waqf:** the pause marks embedded in Tanzil's Uthmani text (U+06D6–U+06DC).
- **الوقف والابتداء:** «منار الهدى في بيان الوقف والابتدا» by أحمد بن عبد الكريم الأشموني (ت نحو ١١٠٠هـ), ed.
  عبد الرحيم الطرهوني (دار الحديث، القاهرة، 2008), [Shamela 6496](https://shamela.ws/book/6496).
  `npm run data:manar` (parser: `pipeline/waqf.ts`) reads its 828 pages once (cached in `data/raw/`) into
  `pipeline/sources/manar.json`, committed: 10,083 paragraphs on 12,006 places, in all 114 surahs, 91% of the
  mushaf's pause marks among them. A paragraph opens with a quote and its ayah number, and must be found on the
  ayah's words or the script stops. Grades are only his own words just after the quote («تام», «كاف», «حسن»,
  «جائز», «ليس بوقف»…); where they depend on a reading or a parsing («تام إن جعل… وليس بوقف إن…») all are kept and
  marked, and 120 places he discusses without a grade of his own (or with another scholar's) have none.
  A word added by «ومثله» is looked for only up to the next place; 54 not found there stay in the text. Slips of
  the copy (a dropped zero in an ayah number, a wrong or empty quote) are put right by rule or in
  `pipeline/waqf-by-hand.ts`, the quotes against another print of the book
  ([Shamela 38091](https://shamela.ws/book/38091)). Left out: the editor's footnotes, and what opens a surah
  but its stops (counts, virtues).
- **Tajweed:** rule spans of the Quran.com API's tajweed text (`/quran/verses/uthmani_tajweed`), aligned to
  the Tanzil words and letters by `pipeline/tajweed.ts` (the two texts write some letters differently,
  so the characters are aligned word by word); only rule keys and word/character indexes are kept. One upstream tag is
  damaged (32:3); `TAJWEED_REPAIRS` restores it from the same words in 10:38 and 11:13.
- **Quran font:** KFGQPC HAFS Uthmanic Script, version 0.18, by the King Fahd Glorious Qur'an Printing
  Complex: `src/fonts/UthmanicHafs1Ver18.ttf`, the signed file unmodified (its license allows use, copying
  and distribution free of cost, but no changes; loaded with `next/font/local`). Older versions, such as
  the npm package `kfgqpc-uthmanic-script-hafs-regular` (version 0.09), draw iqlab's small low meem
  (U+06ED) as a placeholder circle.
- **Mushaf layout:** page and line of every word in the King Fahd Complex's 1421H Madinah print, from the
  public [Quran.com API](https://api.quran.com/api/v4) (`v2_page`, `line_v2`; the same layout as QUL's
  "KFGQPC V2"). `pipeline/layout.ts` aligns it to the Tanzil words and keeps only the numbers. Tanzil's own
  page numbers are those of the 1405H print, whose page breaks differ in 25 places, so the app uses the
  1421H pages throughout.

## Deploying

`npm run build` exports the whole site as static files in `out/` (no server, no runtime database), so any
static host works (only the optional Google sync needs a function). Every build needs `QF_CLIENT_ID` / `QF_CLIENT_SECRET` and must rerun at least every 7
days (next section). The build needs Node 24.2+ and network access to tanzil.net, api.quran.com and the
Quran Foundation API.

### Vercel

1. On vercel.com, **Add New → Project** and import this repository. The defaults are right (framework
   Next.js, `npm run build`; Vercel serves `out/` and picks Node 24 from `engines` in package.json).
2. **Settings → Environment Variables:** add `QF_CLIENT_ID` and `QF_CLIENT_SECRET` (Production), then redeploy.
3. **Settings → Git → Deploy Hooks:** create a hook for `main` and copy its URL.
4. In GitHub, **Settings → Secrets and variables → Actions:** add the secret `DEPLOY_HOOK_URL` with that URL.
   `refresh-content.yml` then redeploys every 3 days (run it once from the Actions tab to check).

The old ayah links (`/surah/2/255/`) are redirected by `vercel.json`: Vercel does not serve the files that the
postbuild step adds, which do it on other hosts.

Vercel's free Hobby plan is for non-commercial use.

#### Google sync (optional)

The site is static but for one function, `api/google.ts`, which Vercel runs beside it. Other static hosts do not, so
leave `NEXT_PUBLIC_GOOGLE_SYNC` unset there.

1. On console.cloud.google.com, create a project and enable the **Google Drive API**.
2. **Google Auth Platform:** set up the consent screen (External; privacy policy: `https://<site>/privacy/`), and under
   **Data Access** add the scope `https://www.googleapis.com/auth/drive.appdata` alone.
3. **Clients → Create client → Web application:** add the redirect URI `https://<site>/api/google/`, with the last
   slash, for each address it is used at.
4. In Vercel, add `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `SYNC_COOKIE_SECRET` (`openssl rand -base64 32`; a new one
   signs every reader out) and `NEXT_PUBLIC_GOOGLE_SYNC=1`, then redeploy.
5. While the consent screen is in **Testing**, only the test users listed can sign in, and only for 7 days at a time.
   Publish it for everyone else.

### GitHub Pages

1. **Settings → Pages → Build and deployment → Source:** GitHub Actions.
2. **Settings → Secrets and variables → Actions:** secrets `QF_CLIENT_ID` and `QF_CLIENT_SECRET`, and under
   Variables, `DEPLOY_TARGET` = `github-pages` (this switches `deploy-pages.yml` on and `refresh-content.yml`
   off).
3. Push to `main`, or run **Deploy to GitHub Pages** from the Actions tab. The site is published at
   `https://<user>.github.io/<repo>/`; the workflow sets the sub-path (`NEXT_PUBLIC_BASE_PATH`) itself.

GitHub Pages publishes at most 1 GB. The export is about 0.25 GB plus the tafsir data (each tafsir is stored
once, in `/data/tafsir/`), well under the limit; the workflow still stops with an error if it is ever over.

## Quran Foundation terms: what this project does to comply

The [Developer Terms](https://api-docs.quran.foundation/legal/developer-terms/) allow storing their content
only through Content Sync, refreshed at least every 7 days; a website built once and never re-synced is a
forbidden "build-time bundle". So:

- **Every build syncs first** (`prebuild` → `npm run data`), and `build-db` refuses a copy older than 7 days
  (`QF_ALLOW_STALE=1` overrides it for local experiments only; never deploy such a build).
- **Rebuild at least weekly.** Every 3 days, `.github/workflows/refresh-content.yml` calls your host's
  deploy hook (Vercel and others), or `.github/workflows/deploy-pages.yml` rebuilds the GitHub Pages site
  (see Deploying). GitHub emails you when a scheduled run fails: fix it before 7 days pass.
- **Device copies expire.** Tafsir text reaches a device only as `/data/tafsir/` files. Once the network is
  reachable, the service worker re-fetches cached copies older than 7 days and drops any it cannot refresh
  (offline, the last copy keeps working, which the terms allow). Pages and other data hold no QF content.
- **No content in git.** `data/` is ignored; the terms count their content in a source repository as
  redistribution.
- **Attribution** to the Quran Foundation in the footer and on `/about`, with each tafsir's last sync date.

## Roadmap

1. I'rab (إعراب) of each ayah, on the same per-ayah, source-attributed tables.

## License

The app's own code is under the [MIT License](LICENSE). The content it shows is not: the Quran text
(Tanzil, CC BY 3.0, verbatim only), the tafsirs (Quran Foundation terms, above), the HAFS font (King Fahd
Complex), «السراج» (its author), «الصحيح المسند من أسباب النزول», «نواسخ القرآن» and «منار الهدى» (their editions), the recordings, and the mushaf layout and tajweed data keep their own terms, listed on `/about` and under Sources.
