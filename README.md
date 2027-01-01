# HazRef

A searchable hazmat reference for **AFMAN 24-604**, **49 CFR** and the **IATA DGR**, plus an AFMAN navigation course for Air Force technical specialist trainees and increment monitors. It works in any browser, can be added to a phone's home screen like an app, and has optional accounts that sync your work between devices.

Live site: https://michaelm9267.github.io/haz-spec-course/

## Features

- **Regulation switcher** (header): work out of AFMAN 24-604, 49 CFR or the IATA DGR. The choice is in the URL (`#/afman/...`, `#/cfr/...`, `#/iata/...`) and is remembered between visits. If you switch while viewing an item, HazRef opens the matching entry in the other regulation when it finds one.
- **Search** (header): find any item in the active regulation by UN/ID number or proper shipping name. Use the arrow keys and Enter to pick a result.
- **Wildcards in every search box** (header search, item and gas pickers, table filters, the 49 CFR and AFMAN library searches, glossary, rulemakings and DoDAAC search): `*` any characters (`acet*ne`), `?` one character (`UN10?3`), `#` one digit (`UN###3`), `"…"` whole word or exact phrase (`"flammable liquid"`), `a | b` or `a OR b` either, `-word` leave out (`sodium -solution`), `^` / `$` start / end of a field (`^UN1203$`). Text with none of these is found as typed, as before; once one is used, separate words must all appear, in any order. A "Search tips" panel under the main search boxes lists them. The logic is in `src/utils/wildcard.js`.
- **Field searches** (`field:value`, combined with wildcards, `-` and `|`): each search box has its own fields, listed in its Search tips and tooltip and defined in `src/utils/searchScopes.js`.
  - Hazmat items (header search, item and gas pickers, Item Table): `un:10##`, `name:*acid*`, `class:2.*`, `sub:6.1`, `pg:II`, `sp:A#`, `sym:G`.
  - Special provisions: `code:IB#`, `text:aerosol*`. Hazardous substances: `name:`, `rq:1`, `kg:`. Radionuclides: `name:`, `z:92`, `rq:`. Marine pollutants: `name:`, `severe:yes`.
  - DoDAAC: `dodaac:WC*`, `unit:*LRS*`, `base:HILL*`, `state:AK`, `zip:995*`, `country:JP`, `apoe:EDF`, `apod:`, `icao:`, `addr:`.
  - 49 CFR text: `section:173.2##`, `part:175`, `title:*aircraft*`, `text:overpack*`. AFMAN: `kind:table` (or `para`, `figure`, `sp`, `item`, `def`, `acr`), `ref:A3.3.*`, `att:14`, `ch:2`, `title:`, `text:`.
  - AFMAN glossary: `term:HAZ*`, `def:*explosive*`, `type:acronym`. Rulemakings: `docket:*HM-215*`, `part:175`, `title:`, `year:2024`, `fr:2026-*`.
  - Codes, classes, packing groups, states and ports match the whole value (`pg:II` isn't `III`; use `*` for more); a word before a colon that isn't one of that box's fields is ordinary text.
- **Tables**: three tabs for each regulation.
  - AFMAN 24-604: Item Table (A4.1), Special Provisions, Hazardous Substances & RQs (A4.3).
  - 49 CFR: Hazardous Materials Table (§172.101), Special Provisions (§172.102), Hazardous Substances (Appendix A).

  Every tab can be filtered and paged. The tab, filter and page are kept in the URL.
- **Item detail**: shows the hazard class, subsidiary classes or required labels, the packing group and the meaning of each column-1 symbol. Special provisions are spelled out. Forbidden and Cargo Aircraft Only items are flagged. 49 CFR entries also show packaging sections (linked to eCFR), quantity limits and vessel stowage.
- **Excepted & limited quantities** (item detail page): whether the entry can ship as an excepted or limited quantity, and the inner and per-package limits that apply.
  - AFMAN 24-604: Attachment 19 (A19.2, Table A19.1, A19.3, Table A19.2).
  - 49 CFR: §173.4a, the §173.150–155 and §173.306 ground limited quantities, and §173.27(f) Table 3 for aircraft.
  - The logic is in `src/utils/quantities.js`, and each result cites its paragraph.
- **Load compatibility** (`#/compatibility`): build a load from the active regulation's table and check every pair of items. The page shows a matrix, an overall verdict, and each pair's reasons with citations. The load is kept in the URL, and each item page links here.
  - AFMAN 24-604 Chapter 2: Table A18.1 and its notes 1–12, and Table A18.2 (explosive compatibility groups) with its notes 1–8. Items can be flagged as an excepted quantity or as Fissile Class III.
  - AFMAN 24-604 Chapter 3: the A18.4 rules. Pairs that are normally incompatible become "separate to the maximum extent possible", and the five mandatory restrictions still apply.
  - 49 CFR: §175.78 aircraft segregation (primary and subsidiary labels) and §177.848 highway segregation, including the Class 1 table.
  - The logic is in `src/utils/compatibility.js`.
- **Shipper's declaration** (`#/declaration`): enter the shipment, add each hazardous material by UN number, and generate a declaration you can edit in place and print or save as a PDF.
  - AFMAN 24-604: laid out like DAF Form 7507 (20250131). Page 1 is the Shipper's Declaration for Dangerous Goods: shipper with phone and DSN, air waybill, TCN, consignee, aircraft limitation and shipment type with the non-applicable choices struck through, the dangerous goods table (for Class 1 the NEW replaces the mass per package in the quantity and type of packing column; Cargo Aircraft Only is shown only by the aircraft limitation box; RQ precedes the UN number, and limited quantities show A19.3 in Packing Inst and LTD QTY in Authorization), additional handling information, the emergency telephone number (numbers only; the agency stays on the entry form) and the certification. The ERG guide lines print under Additional Handling Information only when "Print ERG guides on the form" is ticked. If an item doesn't fully fit in the Dangerous Goods Identification box, it and the items after it continue on another declaration page (the whole page is repeated, numbered PAGE n OF n PAGES). The blank Shipper's Checklist comes last. A "Red borders" checkbox turns the red-striped side borders on or off; the choice is remembered. Turn it off to print on stock that already has the red borders: the boxes stay in exactly the same place either way. Each page prints on one US Letter sheet. The layout is in `src/components/DafForm7507.jsx`.
  - 49 CFR: a shipping paper in the same layout as the DAF Form 7507, with the §172.202 basic description in the identification columns and the §172.203 additional entries (RQ under the ID number, technical name, inhalation-hazard zone, LTD QTY in Authorization, Cargo Aircraft Only shown by the aircraft box). By highway or rail it shows the mode of transport, origin and destination, and the BOL number; by air the aircraft limitation, airports and air waybill number. The TCN goes in the shipper's reference box, as on the DAF form. The ERG emergency response information always prints (§172.602), the §172.604 emergency number keeps the name identifying its provider, and the certification is the §172.204 text plus the air statement by air. The footer names 49 CFR Part 172 Subpart C instead of the DAF form, and there is no AFMAN checklist page. Red borders and continuation pages work the same way.
  - The page flags problems before you generate: missing required fields and technical names, cargo-aircraft-only items on passenger aircraft, 49 CFR column 9 aircraft quantity limits, possible RQ substances, and compatibility conflicts.
  - Emergency response information is filled in from the ERG2024 guide for each UN number added (for example `UN1203: ERG2024 Guide 128 — Flammable Liquids (Water-Immiscible)`), and entries the ERG highlights green get a toxic inhalation hazard / Table 1 note. Class 1 uses the ERG's division rows (Guide 112 or 114). Each line shows its guide, and the text can be edited; "Fill from UN numbers" restores it. Entries the ERG doesn't list are flagged.
  - The 24-hour emergency phone and the agency fill in from the ERG2024's numbers for DoD (military) shipments: the U.S. Army Operations Center (703-695-4695/4696) for explosives/ammunition, the Defense Logistics Agency (1-800-851-8061) for everything else, and both, labelled, for a mixed load. Entries with an explosive subsidiary hazard (the type B organic peroxides UN3101/3102/3111/3112) get both. Ticking "International shipment" (ticked automatically when an overseas DoDAAC is picked) gives the Army number in +1 form, collect calls accepted, and warns that DLA's U.S. toll-free line may not be reachable from abroad. Typing a value overrides it; clearing the field brings the ERG number back. For non-DoD 49 CFR shipments, enter your registered emergency response provider (§ 172.604(b)). The logic is in `src/utils/erg.js`.
  - Home station: the first time the page is opened it asks for your duty ZIP code and lists the DoDAACs in and near it, plus the DoDAACs near your current location if the browser allows it (matched in the browser against `src/data-file/dodaac-zip-points.json`, ZIP locations from the Census ZIP gazetteer built by `scripts/dodaac/build_zip_points.py`; the location isn't saved or sent anywhere). The DoDAAC you pick becomes the default shipper for new declarations, and picking one in "Fill shipper from a DoDAAC" fills the same fields: address, phone (the DoDAAC registry's own number first), DSN, its APOE as the airport of departure (its city as the origin for 49 CFR by highway, rail or vessel), and its city as the place on the certification. The DSN is the recorded one, or in Alaska, Hawaii and Guam the commercial number with the DSN area code (907-552-2131 → 317-552-2131); in the continental U.S. the DSN exchange usually differs, so it's left blank when the record has none. "Change" picks another, and "Save the shipper below as my default" keeps edits such as a DSN the DoDAAC record lacks.
  - Drafts are saved per regulation in the browser. The logic is in `src/utils/declaration.js`.
  - **My declarations**: save the form under a name (it suggests the TCN or the consignee), then open or delete saved declarations from the list. Use it for regular shipments and mission loads you reuse. Opening one from another regulation switches to it, and the page asks before replacing a draft that has work in it. Saved declarations stay in the browser, and sync to every device when you're signed in to an account. The code is in `src/utils/savedDeclarations.js` and `src/components/SavedDeclarations.jsx`.
  - Save as file / Open file: a declaration (any regulation) downloads as an XML file to keep with the shipment's records, reuse as a template, or pass to someone else, and opens again on any computer. Opening a file from another regulation switches to it. Each item is stored with its UN number, proper shipping name, class, PG and printed description, and matched to the current hazmat table by UN number and name when opened, so files survive table updates; anything that couldn't be matched is reported. The format is described in `public/declaration.xsd` (served at `declaration.xsd`); the code is in `src/utils/declarationXml.js`. The signed paper form stays the record of what was certified: the file is a working copy.
- **DoDAAC lookup** (`#/dodaac`, `#/dodaac?code=FB2029`): search by DoDAAC, unit name, base/city or ZIP and see the address, aerial and surface ports (APOE/APOD/SPOE/SPOD), ICAO code and any other addresses recorded under the code. Generic codes shared by many organizations (FB0000, FB1234 …) are flagged. The Shipper and Consignee boxes on the shipper's declaration can be filled from a DoDAAC. The logic is in `src/utils/dodaac.js`.
- **Packaging guide** (`#/packaging`): add each material with its physical state and container, and the quantity (per inner receptacle and number of inners for combination packagings, or the amount in a single packaging), and choose the mode (aircraft type for AFMAN). For each package it suggests the packaging (AFMAN packing paragraph or § 173 section, UN specification performance level X/Y/Z from the packing group, including the AFMAN A3.1.9 exception for specified PG III hazards, and air requirements for liquids), the markings (shipping name and ID, RQ, technical name, addresses, UN specification mark, orientation arrows, AIR ELIGIBLE, limited quantity mark, INHALATION HAZARD, KEEP AWAY FROM HEAT) and the labels (primary, subsidiary, Cargo Aircraft Only), each with its citation. Containers: combination packagings (fiberboard 4G, wooden 4C1 or plastic 4H2 box, or a steel, plastic or fiber open-head drum as the outer), single packagings for liquids (closed-head drums 1A1/1H1, jerricans 3A1/3H1, composite 6HA1) and solids (open-head drums 1A2/1H2/1G), and cylinders for gases. The choice changes the UN specification mark (gross mass and S, or specific gravity and test pressure for liquids in single packagings), whether orientation arrows and AIR ELIGIBLE apply, and limited quantity eligibility (combination packagings only). It draws the package — box, drum, jerrican or cylinder in the chosen material — with the labels and marks where they go, numbered to match the lists. Each package is checked against the limited quantity rules for its UN number and the quantities entered: when it qualifies, the page suggests shipping it as a limited quantity (with what changes) and a "Use limited quantity" button applies it; when the entry allows it but the package is too big or in a single packaging, it says which limit is exceeded and what would qualify. "Ship as a limited quantity" applies it directly. 49 CFR air shipments are checked against the column 9A/9B limits, adding the Cargo Aircraft Only label when the package exceeds the passenger limit. "Create DAF Form 7507" (or "Create shipping paper" for 49 CFR) puts the packages on the Shipper's Declaration — shipping name, ID, class, PG, number and type of packages, quantity per package, packing paragraph, NEW, RQ, LTD QTY, the aircraft or mode, radioactive shipment type, and the ERG emergency information and DoD phone number — keeping the shipper, consignee and anything else already entered (replace the materials already on it, or add to them), and generates the form. It is a study aid; the packing paragraph or section has the final word. The logic is in `src/utils/packaging.js`, the drawing in `src/components/PackageDrawing.jsx`.
- **Calculators**: a compressed gas cylinder calculator. Pick the gas by UN number from the active regulation's Class 2 entries (`#/calculators?un=UN1066`; Class 2 item pages link here). Choose a cylinder type (lecture bottle; industrial steel sizes 40–300; medical M6 through H; SCUBA AL80; propane and CO₂ cylinders sold by weight) to fill in typical values (`CYLINDERS` in `src/utils/gas.js`), or enter the water capacity and fill pressure yourself, to get the free gas volume, and the gas mass when the molar mass is known (`GAS_DATA` in `src/utils/gas.js`). It warns when the entry is liquefied, refrigerated, dissolved or an article, because the pressure-based estimate does not apply, and for 49 CFR it compares the mass to the per-package limits for passenger and cargo aircraft.
- **Course**: a two-day, 75-slide AFMAN navigation course covering Chapters 1–3 and Attachments 1–29, with guided lookups, a capstone, and a 15-question open-manual knowledge check. Trainees enter a supporting citation for each answer and receive cited feedback after submitting. The practice target is 12 of 15.
- **Share and QR code** (the Share button in the header, and Settings): a QR code that a phone camera scans to open HazRef, either the home page or the page you're on. Share… opens the device's share menu, Copy link copies it, and Download QR code saves a print-ready PNG for a workcenter or classroom. The code is drawn in the browser (`src/components/QrCode.jsx`, with the `qrcode-generator` library), so no outside service is involved.
- **Add to home screen**: HazRef installs like an app, opening full screen from its own icon. On Android and in desktop Chrome or Edge, the button shows the browser's install prompt. On iPhone and iPad, where Safari doesn't allow that, it shows the steps (Share → Add to Home Screen). On phones a bar at the bottom offers it until it's installed or dismissed. The web app manifest (`public/manifest.json`) gives the name, the icons in `public/icons/` and shortcuts to the Shipper's Declaration, Packaging Guide and DoDAAC Lookup. The logic is in `src/utils/install.js` and `src/components/InstallHelp.jsx`.
- **Settings** (`#/settings`, the gear in the nav):
  - Account: create one, sign in, sync now, change password, sign out (optionally removing this device's copy), delete account.
  - Install and share.
  - Defaults: the regulation that opens first, home station, AFMAN Chapter 3 mission.
  - Display: text size (Standard, Large or Extra large, which scales the whole site), red borders on the declaration, the home screen reminder and the account invitation.
  - Saved on this device: everything HazRef keeps in the browser, with the size of each item, and buttons to delete one or clear all of it (for shared computers).
  - About the data: the 49 CFR and AFMAN dates.

  Settings live in `localStorage` (`src/utils/settings.js`).
- **Accounts (optional)**: sign in to sync Shipper's Declaration drafts, My declarations, Packaging Guide answers, home station and recent DoDAACs between devices, encrypted on the device first. Signed-out visitors see an invitation listing the benefits a moment after the site opens. It has Create account, I have an account, Not now (asks again on a later visit) and Don't show this again (turn it back on in Settings). See [Accounts](#accounts-optional) below.
- **Shared declarations** (`/shared`): signed-in users can **Share** a saved declaration from My declarations, and search what others share by UN number, material, name, station or username. **Open in form** or **Save a copy** puts it in their own My declarations. Each account is **Private** (the default: nothing visible) or **Public** (shared declarations are listed under the username), set in Settings → Account. The signer's name and title are never shared.
- **Forum** (`/forum`): questions and answers anyone can read and search, with or without an account. Asking and answering needs an account, and any post can be anonymous. Answers from the admin carry an **Admin** badge and are listed first.
- **Help** (the ? in the nav): searches answered forum questions first, then lets people ask the admin privately, with an optional contact. Questions are saved for the Admin page and emailed to the admin with Resend once that's set up. Signed-in askers see replies in the Help dialog.
- **Admin** (`/admin`, for the usernames in `ADMIN_USERNAMES`): usage figures; the Help inbox (reply, mark answered, delete, or **Answer in the forum**, which posts an edited copy of the question and the answer anonymously); a search of shared declarations with Remove; and the account list (usernames, dates and sizes only, since synced data is encrypted).
- **Phones and tablets**: works down to 320px wide with no sideways scrolling. On laptops (1180–1899px) the nav moves to a second header row; below 1180px the nav links fold behind a menu button (☰), and on phones the regulation switch gets its own row; below 900px each table row becomes a card with labelled fields; the DAF Form 7507 is shown zoomed to fit the screen and still prints at full Letter size.

## Development

```bash
npm install
npm start        # dev server at http://localhost:3000
npm test         # run tests
npm run deploy   # build and publish to GitHub Pages
```

Build settings (React reads them when `npm start` or `npm run build` starts, so restart after changing one):

| Variable | Where | Effect |
| --- | --- | --- |
| `REACT_APP_DODAAC_API` | `.env.production` | DoDAAC searches go to the DoDAAC Worker instead of downloading the database |
| `REACT_APP_ACCOUNT_API` | `.env.production` (live: `https://hazref-accounts.hazref.workers.dev`); `.env.development.local` for `npm start` | Turns accounts on and names the account service. Without it, there's no Account section and no invitation |
| `REACT_APP_COURSE_PUBLISHED` | command line | `true` shows the Course in a production build |

To try accounts with `npm start`, run the account service on your computer in a second terminal:

```bash
scripts/accounts/dev.sh   # local Turso database + the Worker at http://127.0.0.1:8787
npm start                 # .env.development.local points the app at it
```

It needs `accounts-worker/.dev.vars` (git-ignored: `TURSO_DATABASE_URL=http://127.0.0.1:8080`, `TURSO_AUTH_TOKEN=local`, `PEPPER=<random>`) and `.env.development.local` containing `REACT_APP_ACCOUNT_API=http://127.0.0.1:8787`. Local test accounts stay in `accounts-worker/.dev-db/`, and nothing touches the live service.

The app icons in `public/icons/` (a hazmat-placard diamond reading "Haz Ref") are drawn from `public/icons/icon.svg`. The PNGs are that drawing at 512px, plus a full-bleed version for Android's maskable icon and iPhone's `apple-touch-icon` (180px).

The app uses `HashRouter`, so deep links work on GitHub Pages. Public assets are referenced through `assetUrl()` in `src/utils/hazard.js` so they resolve under the `/haz-spec-course/` sub-path.

The Course tab is available in local development and disabled in production builds while the course is in development. When the course is ready, publish with `REACT_APP_COURSE_PUBLISHED=true npm run deploy`.

Each regulation is a module in `src/regulations/` (`afman.jsx`, `cfr.jsx`). It loads that regulation's data, converts it to a shared item format and defines the table columns and detail fields. Adding another regulation means adding another module and registering it in `RegulationContext.jsx`.

## Data

| File | Contents |
| --- | --- |
| `src/data-file/item-table.json` | Table A4.1 item table |
| `src/data-file/special-provisions.json` | Special provision codes and text |
| `src/data-file/hazardous_substances.json` | Table A4.3 reportable quantities |
| `src/data-file/hazardClasses.json` | Hazard class names and label images |
| `src/data-file/cfr/` | 49 CFR §172.101 table, §172.102 special provisions, Appendix A (RQs, radionuclides), Appendix B (marine pollutants), section index, § 173 packaging-code index, `meta.json` (eCFR date, retrieval date, validation status) |
| `public/data/49CFR.sqlite` | Full text of 49 CFR Parts 105–110 and 171–180 with normalized tables and FTS4 search (downloaded only for library searches) |
| `public/data/cfr/` | One JSON file per section for the library pages, plus parts, Federal Register rules and validation results |
| `public/data/DODAACs.sqlite` | DoDAAC addresses (SQLite) |
| `src/data-file/erg.json` | ERG2024 ID number → guide, green (TIH) highlights, guide titles |

### ERG data

`src/data-file/erg.json` is parsed from the official ERG2024 PDF ([Transport Canada copy](https://tc.canada.ca/en/dangerous-goods/canutec/emergency-response-guidebook/pdf-version); PHMSA blocks scripted downloads). To refresh it for a new edition, run from the repo root:

```bash
pip install pdfplumber
python scripts/parse_erg.py "path/to/2024-emergency-response-guidebook.pdf"
```

It reads the yellow section (ID number, guide, name, green highlight) and the orange guide titles. Spot-check a few entries, including some green ones, against the PDF.

### DoDAAC database

`public/data/DODAACs.sqlite` (table `dodaacs`, indexed on `DODAAC_ID`, `ORGN_NAME`, `ORGN_CITY` and `ORGN_ZIP`) is served as a static file and queried in the browser with [sql.js](https://sql.js.org) (SQLite compiled to WebAssembly). It is downloaded only when a lookup is first used.

- Create React App's webpack can't bundle sql.js, so `scripts/copy-sqljs.js` copies its browser runtime from `node_modules` to `public/vendor/sql.js/` (git-ignored). This runs automatically before `npm start` and `npm run build`, so `npm run deploy` publishes both the runtime and the database.
- The table is a CSV import with many rows per DoDAAC and some rows whose columns are shifted. Queries keep only rows with a six-character code and address type `D` or `M`, and merge rows that share the same address.
- **DoDAAC service on Turso (optional).** By default the browser downloads `public/data/DODAACs.sqlite` and searches it locally. Set `REACT_APP_DODAAC_API` in `.env.production` to the address of the Cloudflare Worker in `worker/`, and DoDAAC searches go to it instead; it answers from a Turso copy of the same file, so nothing large is downloaded and DoDAAC updates show up without redeploying the site. The Worker and the app run the same queries (`src/utils/dodaacQueries.js`, written once as generators driven by `runSync` for sql.js and `runAsync` for Turso), so the answers are identical. The Worker answers only those queries (`/lookup`, `/page`, `/search`, `/count`, `/popular`, `/inZip`, `/nearby`), checks every argument, allows only the origins in `worker/wrangler.toml`, uses a read-only token, and caches answers at the edge for an hour. If it's down or unreachable, the app falls back to the local file for the rest of the visit. For "near me", only the center of the nearest ZIP code is sent, never the exact location.
  - One-time setup: `brew install tursodatabase/tap/turso`, `turso auth login`; `cd worker && npm install && npx wrangler login && npx wrangler deploy` (note the `*.workers.dev` address it prints); then `scripts/dodaac/turso_publish.sh`; then put the Worker's address in `.env.production` and `npm run deploy`.
  - After each DoDAAC update: `scripts/dodaac/turso_publish.sh` (a new Turso database from the file, a read-only token, and the Worker switched to it with no downtime; remove old ones with `turso db destroy`). Commit the file too, since it's the fallback.
- `public/data/DODAACs.sqlite` is maintained by hand (currently built from `results (5).csv`). To fill it out from another DoDAAC database, run `python3 scripts/dodaac/add_missing.py public/data/DODAACs.sqlite <other.sqlite>`: it adds only DoDAACs the file lacks (or has without an address), with complete addresses, one row per address, and skips generic codes and units already listed under another code; it records what it added in `merge_metadata`. `scripts/dodaac/build_site_db.py <full.sqlite> <out.sqlite>` makes a slim copy of a large export to merge from. After changing the file, rebuild the ZIP locations with `scripts/dodaac/build_zip_points.py` and run `npm test` (`src/dodaac.test.js` runs the real queries against it).

### Accounts (optional)

People can use HazRef without an account. With one, their Shipper's Declaration drafts, **My declarations** (declarations saved by name), Packaging Guide answers, home station and recent DoDAACs sync between their devices. Display settings stay per device. Accounts are off until `REACT_APP_ACCOUNT_API` is set; without it the Account section doesn't appear and nothing is sent anywhere.

- **Sign-in:** a username and password, with no email. There's no password reset by email; a recovery code shown once at sign-up sets a new password. If someone loses both, their synced data can't be recovered, but each device's local copy stays.
- **Encryption** (`src/utils/accountCrypto.js`): the password never leaves the browser. PBKDF2-SHA-256 (600,000 rounds) turns it into an auth key, which the server stores only as an HMAC, and a wrap key, which stays in the browser. A random AES-256-GCM data key encrypts every synced item, bound to its item name. The server holds that key only wrapped by the password and by the recovery code. The database therefore holds usernames and ciphertext only, and the operator can't read anyone's declarations. The exceptions are what people choose to make readable: declarations they **Share** (kept in the `shared` table, listed only while their account is public), forum posts, and Help questions.
- **Sync** (`src/utils/accountSync.js`): every synced `localStorage` key is one item with a per-account sequence number. Uploads name the version they replace, and the server refuses stale ones, so two devices can't silently overwrite each other. When two devices edit the same item, the newer edit wins. A losing Shipper's Declaration draft, or a device's own draft met at first sign-in, is saved to My declarations instead of being discarded.
- **Service** (`accounts-worker/`): a Cloudflare Worker with its own Turso database, separate from the read-only DoDAAC one. It creates its tables on first use, rate-limits wrong passwords and recovery codes per username and per IP address, keeps sessions for 60 days (sliding), and caps each account at 1,000 items and 20 MB. `accounts-worker/src/handler.js` has no Cloudflare or Turso code, so `src/accounts.test.js`, `src/community.test.js` and `src/accountUi.test.js` run it on an in-memory SQLite database.
- **Setup (done once, already done for the live site):** `scripts/accounts/setup.sh` created the Turso database `hazref-accounts`, stored the Worker's secrets (`TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`, a random `PEPPER`) and deployed the Worker. The live service is `https://hazref-accounts.hazref.workers.dev`, set as `REACT_APP_ACCOUNT_API` in `.env.production`. Never change `PEPPER` once accounts exist, because every password would stop working. Add any other address the site is served from to `ALLOWED_ORIGINS` in `accounts-worker/wrangler.toml`.
- **Admin and Help email:** run `scripts/accounts/admin-setup.sh`. It asks for your admin username(s) (`ADMIN_USERNAMES`) and, optionally, a Resend API key (`RESEND_API_KEY`) and the address to email Help questions to (`HELP_EMAIL_TO`). All three are stored as Worker secrets, so neither your username nor your email address is in the repository or sent to browsers. The script then deploys the Worker. For Resend, sign up free at resend.com with the address that should receive questions, then create an API key with Sending access. Without your own domain, Resend sends from `onboarding@resend.dev` and only to your own address, which is all Help needs. A question whose asker left an email address arrives with Reply-To set to it, so you can answer from your inbox. If email isn't set up or fails, questions still reach the Admin page.
- **Updating the service:** after changing `accounts-worker/`, run `cd accounts-worker && npx wrangler deploy`. Tables are created with `IF NOT EXISTS`, so a new column needs an `ALTER TABLE`, run with `turso db shell hazref-accounts`.
- **Looking at it:** the Admin page shows most of it. The database's tables are `users`, `sessions`, `items` (encrypted data), `attempts` (rate limits), `profiles` (public or private), `shared` (shared declarations), `help` (Help questions), and `forum_posts` and `forum_answers`. For example:

  ```bash
  turso db shell hazref-accounts "SELECT username, datetime(created_at/1000,'unixepoch') FROM users"
  turso db shell hazref-accounts "SELECT COUNT(*) AS accounts FROM users"
  ```

  Users delete their own account under Settings → Delete account. That removes their synced data, shared declarations and profile. Their forum posts stay, without their name, so the answers aren't lost.
- **The invitation** (`AccountPrompt` in `src/components/AccountPanel.jsx`) appears 1.5 seconds after the site opens for signed-out visitors, except on the Settings page. Not now hides it until the browser is closed (`sessionStorage`). Don't show this again turns off `accountPrompt` in the settings, and Settings → Display → Account invitation turns it back on.
- **Classified data:** HazRef isn't an authorized system for classified information or CUI, and the sign-up screen says so. Encryption keeps the data unreadable to the server, but users are still told not to enter classified information.

### 49 CFR data

Everything comes from the official [eCFR API](https://www.ecfr.gov/developers/documentation/api/v1) (Title 49, Parts 105–110 and 171–180), plus PHMSA final rules from the [Federal Register API](https://www.federalregister.gov/developers/documentation/api/v1). To rebuild it from the repo root (Python standard library only):

```bash
python3 scripts/cfr/build_cfr.py                  # latest eCFR date
python3 scripts/cfr/build_cfr.py --date 2026-11-30
python3 scripts/cfr/build_cfr.py --check          # exit code 10 if eCFR is newer than the data
```

(`scripts/fetch_49cfr.py` still works and runs the same pipeline.) Downloads are cached in `scripts/cfr/.cache/` (git-ignored).

**What it builds.**
- `public/data/49CFR.sqlite` has these tables:
  - `sections`, `paragraphs` and `section_tables`: the text in its original order and wording, with paragraph paths such as `(f)(2)(i)(A)` and the tables with their captions, headers, rows and footnotes.
  - `footnotes`.
  - `hmt`: §172.101, one row per table row. Continuation rows for further packing groups are marked, and the fields they repeat are listed.
  - `special_provisions` and `hmt_special_provisions`.
  - `packaging_refs`: each column 8 value linked to its §173 section.
  - `hazardous_substances`, `radionuclides`, `marine_pollutants` and `label_substitution`.
  - `cross_refs`: § citations between sections.
  - `section_versions` (eCFR amendment history) and `fr_rules` (Federal Register final rules).
  - `validation`, and FTS4 indexes `sections_fts` and `paragraphs_fts` (the browser's sql.js has FTS4, not FTS5).
- Values are kept exactly as published. A blank cell stays blank, distinct from "None", "Forbidden" and "No limit". Superscripts are kept (m³). Entries that share a UN number are never merged.
- The app reads small JSON files: the tables in `src/data-file/cfr/`, one file per section in `public/data/cfr/sections/` for the section pages, and `packaging-codes.json` (the UN packaging codes each §173 paragraph lists).

**Validation.** Every build runs automated checks:
- every §172.101 row has 14 columns;
- identification numbers, packing groups and column 9 values have valid forms;
- every special provision code in the table is defined in §172.102;
- every column 8 packaging reference resolves to a §173 section;
- every section in eCFR's structure was parsed;
- every cross-reference resolves;
- Appendices A and B are present;
- no section is empty.

Errors stop the build; warnings are recorded. The results go to `scripts/cfr/report.json`, the change report against the previous data to `scripts/cfr/CHANGES.md`, and both appear in the app (*49 CFR library → Data status*). `src/cfr-data.test.js` also compares the hand-coded segregation rules (§175.78, §177.848, Class 1 compatibility) cell by cell with the extracted official tables. These checks confirm the extraction; they aren't a legal review.

**Automatic updates.** `.github/workflows/ecfr-update.yml` checks eCFR daily. When there's a newer date it:
1. rebuilds the data, failing on validation errors;
2. runs the tests and the production build;
3. opens a pull request with the change report.

It never deploys. Enable *Settings → Actions → General → Allow GitHub Actions to create and approve pull requests*.

**In the app.**
- `#/49cfr` is the library. It has:
  - **Contents:** every part and section, plus "go to § …".
  - **Search:** full-text search by paragraph, which downloads the database on first use.
  - **Rulemakings** and **Data status**.
- `#/49cfr/173.202?p=c` opens a section at a paragraph. Each section page shows:
  - the full text and tables;
  - links to the sections it cites and the sections that cite it;
  - how many Hazardous Materials Table entries use it, and its amendment history.
- Every 49 CFR citation in the app is a link into the library: §172.101 packaging columns, special provisions, packaging guide citations, quantity cards and declaration checks. The library is outside the regulation URLs, so following a link doesn't switch the active regulation.
- The 49 CFR tab adds Radionuclides (App. A Table 2), Marine Pollutants (App. B) and the library.
- The packaging guide says whether the chosen UN packaging code appears in the §173 section from column 8B. This is a check of the extracted text, not a validated authorization rule.

### AFMAN data

The app uses AFMAN 24-604 dated 6 June 2025, incorporating Change 1 dated 17 August 2026. The AFMAN reference tables and course introduction link to the official Air Force e-Publishing PDF. The source file used to generate the tables is `src/data-file/AFMAN 24-604 2025.pdf`. To regenerate the data from Attachment 4 of this PDF, run the following from the repo root.

```bash
pip install pdfplumber
python scripts/parse_afman_a4.py "src/data-file/AFMAN 24-604 2025.pdf" --pages 108 272
```

For a later revision, update the PDF and source citation and pass the new inclusive PDF page range for Tables A4.1–A4.3. An Attachment 4 excerpt can be passed without `--pages`.

The script reads each table from the PDF's layout (word positions and the ruling lines between rows), so wrapped rows stay together. It writes:
- `item-table.json` (Table A4.1), with one row per packing group.
- `special-provisions.json` (Table A4.2).
- `hazardous_substances.json` (Table A4.3).

After running it, spot-check a few entries against the PDF.
