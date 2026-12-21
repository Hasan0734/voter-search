# ভোটার খুঁজুন — Voter List Search (Next.js)

Bangladesh Election Commission **Form-1 final voter list** PDF search app.
Upload a voter-list PDF once, then search by name, voter number, serial
(ক্রমিক নং), father's name, mother's name, date of birth / birth year,
address or area — in Bangla or English digits.

**Privacy by design:** everything runs in the user's browser. PDFs are
parsed locally and records are stored in IndexedDB. No server, no uploads,
no tracking. Each user's data stays in their own browser, separately.

---

## Quick start

```bash
npm install
npm run dev        # http://localhost:3000
```

Other scripts:

```bash
npm run build      # production build
npm start          # run the production build
npm run test       # parser + search unit tests (node:test via tsx)
npm run typecheck  # tsc --noEmit
```

Requirements: Node.js 18.18+ (20/22 recommended).

Try it without a PDF: open the app and tap **"নমুনা ডেটা দিয়ে দেখুন"**
(fictional sample data), then search `42` or `৪২` for the serial demo.

## Deploy

### Vercel (recommended for the Next.js version)
Import the repo in Vercel — zero config. Or `npx vercel`.

### Static export (Netlify / Cloudflare Pages / GitHub Pages / any static host)
The app is fully client-side, so it can be exported as static HTML:

1. In `next.config.ts`, uncomment `output: "export"`.
2. `npm run build` → deploy the generated `out/` folder.

Limits of static export: no API routes, no server actions, no middleware.
That is fine today; if you add auth/DB/payment later, switch back to a
Node host (Vercel or a VPS with `npm start`).

### Self-host (VPS)
```bash
npm install && npm run build && npm start   # port 3000, put nginx in front
```

> **Data note:** IndexedDB data is per-browser **and per-domain**. Pick your
> final domain before users upload data, and remind users about the built-in
> JSON backup/restore for moving data between devices/domains.

## Project structure

```
app/
  layout.tsx          Root layout, Bangla font (next/font), metadata
  page.tsx            Server shell -> <VoterApp />
  globals.css         Design system (plain CSS, no Tailwind)
components/
  VoterApp.tsx        Main client app: state, upload queue, search wiring
  Header.tsx          Sticky top bar
  HeroSearch.tsx      Hero + universal search pill + chips
  StatsBar.tsx        Totals strip
  VoterCard.tsx       Result card with match highlighting
  VoterDetailModal.tsx  Detail sheet, voter slip print/download/copy
  AdvancedSearch.tsx  Field-by-field search
  UploadDropzone.tsx  Drag-drop / tap upload + per-file progress
  DatasetList.tsx     Uploaded files (datasets) list
  LandingSections.tsx How-it-works, features, privacy, FAQ
  MobileBottomBar.tsx Mobile sticky bottom navigation
lib/
  types.ts            VoterRecord, Dataset, AreaMeta, SearchFilters
  ec-parser.ts        ★ Raw EC PDF parser (see below) — pure, testable
  pdf-fallback.ts     PDF.js fallback for non-EC PDFs + .txt lists
  db.ts               IndexedDB wrapper (datasets store)
  search.ts           Universal/advanced search, digit + nukta normalization
  export.ts           CSV export, JSON backup/restore, voter slip text
  sample-data.ts      Fictional sample dataset (never real voter data)
tests/
  parser.test.ts      CID decoding, layout, serial-search tests
```

## How the PDF parser works (important!)

EC Form-1 PDFs are generated with iText and an embedded custom **"Bangla"
CID font**. Its ToUnicode map covers only ~74 basic characters; the 67
shaped/conjunct glyphs (ক্ষ, ন্ত, ণ্ড, গ্র, স্ত্র, vowel-sign variants…) have
**no Unicode mapping**. Normal extraction (PDF.js, pdftotext, copy-paste)
therefore drops them and Bangla breaks:

```
ভোটার -> ভাটার    পেশা -> পশা    জন্ম -> জ    মণ্ডল -> ম ডল    শিক্ষক -> িশ ক
```

`lib/ec-parser.ts` parses the PDF binary directly instead:

1. Inflate FlateDecode streams (`DecompressionStream`).
2. Read `BT...ET` blocks: `Td` position + hex `Tj` strings = 2-byte glyph CIDs.
3. Decode CIDs with the file's own ToUnicode CMap **plus** a shaped-glyph
   table (`SHAPED_GLYPHS`, identified from the embedded font and verified
   against a real 104-page EC PDF: 1,822 records parsed cleanly).
4. Convert visual glyph order to logical Unicode (preposed ি/ে/ৈ, রেফ,
   split ো/ৌ, চাঁদপুর-type ঁ ordering).
5. Rebuild records from the 3-column box layout using coordinates;
   serial lines (`০০৪২.`) anchor each record, migrated/deleted boxes are
   detected, header metadata (জেলা/উপজেলা/ইউনিয়ন/ওয়ার্ড/এলাকা…) is parsed.

If a PDF is not in this format, the app falls back to PDF.js text
extraction (`lib/pdf-fallback.ts`). Scanned/image PDFs show a Bangla error.

**Do not "simplify" the parser to PDF.js text** — that is the bug this
project exists to fix. Run `npm test` after touching it.

## Features

- Multiple PDF upload (queue, per-file progress, one bad file doesn't fail the batch)
- Each file = one dataset in IndexedDB; persists across reloads;
  re-uploading the same area replaces instead of duplicating
- Hero universal search: name / voter no / **serial ক্রমিক নং** / father /
  mother / birth year / address / area, tokenized AND, Bangla+English digits,
  nukta-insensitive (য় = য+়), exact serial ranks first (`42` = `০০৪২`)
- Advanced search fields + status filter (সক্রিয়/মাইগ্রেট/কর্তন) + area filter
- Stats strip, highlighted result cards, detail sheet, voter slip
  print/download/copy, load-more pagination
- CSV export of results, JSON backup export/import
- Landing page: hero, how-it-works, features, privacy, FAQ
- Mobile-first: sticky search, bottom bar, 48px targets, 16px inputs

## Roadmap — adding features later

The structure is ready for a small SaaS. Suggested order:

1. **Auth** — add `app/api/auth/*` (e.g. Auth.js) + login UI; keep the
   browser-only mode as "guest" so the free tool keeps working.
2. **Database / cloud sync** — Postgres (Neon/Supabase) + Prisma; move
   `Dataset`/`VoterRecord` shapes from `lib/types.ts` into schema models;
   replace `lib/db.ts` calls with API calls (same Promise interface).
3. **Server-side parsing** — reuse `lib/ec-parser.ts` in an API route
   (it is pure TypeScript; only `DecompressionStream` is needed, available
   in Node 18+). Useful for very large files or shared area datasets.
4. **Payments** — bKash/Nagad via a local gateway, or Stripe for cards;
   gate cloud sync / bulk export behind a plan.
5. **Nice-to-haves** — PWA install + offline, shareable voter slip link,
   duplicate-voter detection across areas, age filter, print full area list.

## Notes

- Sample data in `lib/sample-data.ts` is fictional. Never commit real
  voter data to the repo.
- If `next/font/google` cannot download at build time (offline CI),
  remove it from `app/layout.tsx` and add a Google Fonts `@import`
  at the top of `app/globals.css` instead.
- `.env.example` lists future env vars; none are required today.
