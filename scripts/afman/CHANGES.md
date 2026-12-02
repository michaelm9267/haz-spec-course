# AFMAN 24-604 data build — 6 June 2025, Change 1 (17 August 2026)

Source SHA-256: `85b23a7dfd61a0c0c616844ce448ab4f291446098689cfab8ef3b5a0fd90fcf7`

Validation: **passed with warnings**

- ✅ All 3 chapters and 29 attachments found
- ⚠️ Paragraphs bookmarked in the PDF were extracted: 198 of 199; missing: A24.4.1
- ✅ Every paragraph's parent paragraph exists
- ✅ Every Table A4.1 row located on a page of the table
- ⚠️ Every special provision code in Table A4.1 is defined in Table A4.2: 371, 382, 383, 386, 500, A198, N95
- ⚠️ Every packaging paragraph in Table A4.1 exists: A19, A27
- ⚠️ Packaging paragraph cells are clean references: A9.2.), P7.3
- ⚠️ Internal cross-references resolve: 14 unresolved
- ⚠️ Every table caption has content
- ✅ Every figure has an image

## Changes from the previous build
- Source file changed: no
- Paragraphs added: 1 A3.3.9.6.10.7
- Paragraphs removed: 0 
- Paragraphs changed: 1 A3.3.9.6.10.6.1

Datasets affected by paragraph changes: the library (all), and Tables A4.1–A4.3 if Attachment 4 changed (re-run scripts/parse_afman_a4.py).

Review against the PDF before merging. Nothing is deployed until this is merged and `npm run deploy` is run.
