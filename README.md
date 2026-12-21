# Voter Search — ভোটার খুঁজুন

Search Bangladesh Election Commission **Form-1 final voter list** PDFs. Upload a voter-list PDF once, then search by name, voter number, serial (ক্রমিক নং), father's name, mother's name, date of birth / birth year, or address — in Bangla or English.

**Live demo:** https://voter-search-delta.vercel.app

## Stack
- Next.js + React + TypeScript
- In-browser PDF parsing (records stay in the user's own browser)
- Tests included in `tests/`

## The hard part
The EC PDFs use an embedded Bangla font without a Unicode mapping for shaped/conjunct glyphs, so standard text extraction breaks Bangla names. This app decodes glyph codes directly with a mapped glyph table to recover clean Bangla records.

## Run locally
```bash
npm install
npm run dev
```
