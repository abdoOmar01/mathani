# علوم القرآن — Quran Sciences

A Quran web app (installable PWA) that shows the Uthmani text, and for each ayah its tafsir, waqf (pause) marks, and metadata. More sciences (asbab al-nuzul, naskh, qira'at, i'rab) are planned on the same per-ayah, source-attributed data model.

## Quick start

```bash
npm install
npm run data     # download sources → build data/quran.db → run sanity checks
npm run dev      # http://localhost:3000
npm run build    # prerenders ~7,100 pages (~2.5 min); runs `npm run data` first if the DB is missing
npm start
```

Requires Node 24+ (uses the built-in `node:sqlite` and native TypeScript for the pipeline).

## How it works

```
pipeline/download.ts  → data/raw/            Tanzil text + metadata, 3 tafsirs from the Quran.com API (cached)
pipeline/build-db.ts  → data/quran.db        normalizes everything into SQLite
pipeline/checks.ts                           114 surahs, 6236 ayahs, tafsir coverage, waqf marks…
src/app/**                                   Next.js pages read the DB at build time (no runtime backend)
```

Routes: `/` (surahs, juz, continue reading), `/surah/[n]`, `/surah/[n]/[ayah]` (tafsir & sciences), `/juz/[n]`,
`/page/[1-604]` (Madinah mushaf pages; ← → keys turn pages), `/search`, `/about` (sources & licenses).

### Reader features

- **Search** (`src/lib/search.ts`, client-side over `/search-index.json`, works offline once loaded): ignores
  diacritics and hamza/ta-marbuta/alef-maqsura variants; references like `2:255`, `البقرة 255`, `الكهف`,
  `صفحة 50` jump directly; exact-phrase matches rank first; 1–2 letter words match whole words only.
- **Reading settings** (header): Quran text size and light/dark/system theme, saved in localStorage and
  applied before first paint (`settingsBootScript` in `src/lib/prefs.ts`).
- **Continue reading**: the last ayah/page you read is remembered and offered on the home page.
- **Copy / share** each ayah with its reference (one delegated handler: `AyahActionsHandler`).

### Data model (`data/quran.db`)

| table | contents |
|---|---|
| `sources` | every source with author, license, URL, and required copyright notice |
| `surahs` | names, Meccan/Medinan, revelation order, ayah count, opening basmala as written |
| `ayahs` | Uthmani + simple text, juz, hizb quarter, page, manzil, sajda |
| `tafsir_entries` | `(source, surah, ayah_from, ayah_to, html)` — passages can span several ayahs |
| `waqf_types`, `waqf_marks` | the 7 Madinah-mushaf pause marks and where each occurs (word index) |
| `asbab_nuzul`, `naskh_opinions` | empty, schema ready for the next phases (attributed opinions, not verdicts) |

## Sources

- **Quran text & metadata:** [Tanzil](https://tanzil.net) (CC BY 3.0, verbatim). The basmala Tanzil prefixes to verse 1 is shown as an un-numbered surah heading; the verse text is otherwise unchanged.
- **Tafsir:** al-Muyassar, al-Sa'di, Ibn Kathir via the public [Quran.com API v4](https://api.quran.com/api/v4). HTML is reduced to an allowlist (`p`, `span`, `br` + a few classes) at build time.
- **Waqf:** the pause marks embedded in Tanzil's Uthmani text (U+06D6–U+06DC).

Before a public launch, review the Quran Foundation API terms (they now offer an authenticated API) and each tafsir edition's license.

## Roadmap

1. **Asbab al-nuzul** — al-Wahidi, al-Suyuti's *Lubab al-Nuqul*, Muqbil al-Wadi'i's *al-Sahih al-Musnad* (with grading).
2. **Naskh** — curated, attributed opinions (al-Nahhas, Ibn al-Jawzi, Makki, al-Suyuti, al-Dihlawi).
3. Qira'at (KFGQPC texts), i'rab / morphology (Quranic Arabic Corpus), mutashabihat, audio, search, English UI.
