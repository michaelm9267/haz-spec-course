#!/usr/bin/env python3
"""Build HazRef's AFMAN 24-604 reference data from the publication PDF.

    python3 -m venv .venv-afman && .venv-afman/bin/pip install -r scripts/afman/requirements.txt
    .venv-afman/bin/python -I scripts/afman/build_afman.py                    # repo PDF
    .venv-afman/bin/python -I scripts/afman/build_afman.py --pdf path/to/new.pdf

Source: AFMAN 24-604, 6 June 2025, incorporating Change 1, 17 August 2026
(src/data-file/AFMAN 24-604 2025.pdf). The official e-Publishing URL refuses automated
downloads (HTTP 403), so the PDF in the repository is the source; its SHA-256 is recorded.

Writes
  public/data/AFMAN24-604.sqlite         normalized tables + FTS4 search (library searches only)
  public/data/afman/containers/*.json    one file per chapter/attachment for the library pages
  public/data/afman/figures/*.png        figure images (the publication has no releasability restrictions)
  public/data/afman/index.json           contents, tables, figures, glossary counts
  src/data-file/afman/meta.json          edition, hash, validation status (read by the app)
  scripts/afman/quality-report.json      machine-readable data quality report
  scripts/afman/CHANGES.md               differences from the previous build

Nothing is marked "source verified" or "manually reviewed" by this script: those states need a
person. Records that pass the structural checks are "structurally validated"; anomalies are
"ambiguous"; things the structure says should exist but weren't found are "missing".
"""
import argparse
import datetime
import hashlib
import json
import os
import re
import sqlite3
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent
sys.path.insert(0, str(HERE))

import extract as X  # noqa: E402

SOURCE_URL = "https://static.e-publishing.af.mil/production/1/af_a4/publication/afman24-604/afman24-604.pdf"
DEFAULT_PDF = ROOT / "src" / "data-file" / "AFMAN 24-604 2025.pdf"
DATA = ROOT / "src" / "data-file"
OUT = ROOT / "public" / "data" / "afman"

# references inside the text
A_REF = re.compile(r"(?<![\w.])A(\d{1,2})\.(\d{1,3}(?:\.\d{1,3})*)\.?")
CH_PARA_REF = re.compile(r"\b(?:[Pp]aragraphs?|[Pp]ara\.?)\s+(\d\.\d{1,2}(?:\.\d{1,2})*)\.?")
TABLE_REF = re.compile(r"\bTable\s+(A?\d{1,2}\.\d{1,2})\b")
FIGURE_REF = re.compile(r"\bFigure\s+(A?\d{1,2}\.\d{1,2})\b")
ATT_REF = re.compile(r"\bAttachments?\s+(\d{1,2})\b")
CHAP_REF = re.compile(r"\bChapter\s+([1-3])\b(?!\s*\d)")
EXTERNAL = [
    ("49 CFR", re.compile(r"\b49\s*CFR\b[^,;)]{0,40}")),
    ("DTR 4500.9-R", re.compile(r"\bDTR\s*4500\.9-?R\b[^,;)]{0,30}")),
    ("MIL-STD-129", re.compile(r"\bMIL-STD-129\b")),
    ("DAFMAN 24-210", re.compile(r"\bDAFMAN\s*24-210\b")),
    ("ICAO TI", re.compile(r"\bICAO\b")),
    ("IATA DGR", re.compile(r"\bIATA\b")),
]
CATEGORIES = {
    "attachment-14": "marking", "attachment-15": "labeling", "attachment-16": "placarding", "attachment-17": "certification",
    "attachment-18": "compatibility", "attachment-19": "quantity_limits", "attachment-20": "absorbent_cushioning_closure",
    "attachment-21": "briefing", "attachment-22": "passenger_eligibility", "attachment-23": "contract_carriers", "attachment-24": "special_cargo",
    "attachment-25": "training", "attachment-26": "conversions", "attachment-28": "inspection", "chapter-2": "waivers_deviations", "chapter-3": "tactical_contingency",
    **{f"attachment-{n}": "packaging" for n in range(5, 14)}, "attachment-27": "packaging",
}


def sha256(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def container_of(ref):
    """Which chapter/attachment a paragraph, table or figure number belongs to."""
    m = re.match(r"^A(\d{1,2})\.", ref)
    if m:
        return f"attachment-{m.group(1)}"
    m = re.match(r"^(\d)\.", ref)
    return f"chapter-{m.group(1)}" if m else None


def norm_para(s):
    return s.strip().rstrip(".").replace(" ", "")


def references(text):
    """[(kind, target, context)] referenced in a text."""
    out = []
    # numbers that follow "Table"/"Figure" are table/figure references, not paragraphs
    masked = re.sub(r"\b(Table|Figure)\s+A?\d{1,2}\.\d{1,2}\.?", lambda m: " " * len(m.group(0)), text)
    for m in A_REF.finditer(masked):
        target = f"A{m.group(1)}.{m.group(2)}"
        out.append(("paragraph", target, m.group(0)))
    for m in CH_PARA_REF.finditer(text):
        out.append(("paragraph", m.group(1), m.group(0)))
    for m in TABLE_REF.finditer(text):
        out.append(("table", m.group(1), m.group(0)))
    for m in FIGURE_REF.finditer(text):
        out.append(("figure", m.group(1), m.group(0)))
    for m in ATT_REF.finditer(text):
        out.append(("attachment", m.group(1), m.group(0)))
    for m in CHAP_REF.finditer(text):
        out.append(("chapter", m.group(1), m.group(0)))
    for name, rx in EXTERNAL:
        for m in rx.finditer(text):
            out.append(("external", name, m.group(0).strip()))
    # a paragraph number that is also captured as a table/figure number is a table/figure reference
    tf = {t for k, t, _ in out if k in ("table", "figure")}
    return [(k, t, c) for k, t, c in out if not (k == "paragraph" and t in tf and re.search(rf"(Table|Figure)\s+{re.escape(t)}", c) is None and False)]


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--pdf", default=str(DEFAULT_PDF))
    ap.add_argument("--db", default=str(ROOT / "public" / "data" / "AFMAN24-604.sqlite"))
    ap.add_argument("--no-figures", action="store_true")
    args = ap.parse_args()

    import pymupdf as fitz

    pdf_path = Path(args.pdf)
    doc = fitz.open(pdf_path)
    digest = sha256(pdf_path)
    cover = doc[0].get_text()
    edition = (re.search(r"(\d{1,2} [A-Z]+ \d{4})\s*\n\s*Incorporating", cover) or re.search(r"\n\s*(\d{1,2} [A-Z]+ \d{4})\s*\n", cover))
    change = re.search(r"Incorporating Change (\d+),\s*(\d{1,2} [A-Z]+ \d{4})", cover)
    today = datetime.date.today().isoformat()
    source = {
        "title": "AFMAN 24-604, Preparing Hazardous Materials for Military Air Shipments (TM 38-250, NAVSUP PUB 505, MCO P4030.19, DLAI 4145.3)",
        "publication_date": edition.group(1).title() if edition else "",
        "change_number": change.group(1) if change else "",
        "change_date": change.group(2).title() if change else "",
        "pdf_pages": doc.page_count,
        "stated_pages": (re.search(r"Pages:\s*(\d+)", cover) or [None, ""])[1],
        "sha256": digest,
        "file": str(pdf_path.relative_to(ROOT)) if str(pdf_path).startswith(str(ROOT)) else pdf_path.name,
        "file_bytes": pdf_path.stat().st_size,
        "file_modified": datetime.datetime.fromtimestamp(pdf_path.stat().st_mtime).date().isoformat(),
        "pdf_created": doc.metadata.get("creationDate", ""),
        "pdf_modified": doc.metadata.get("modDate", ""),
        "source_url": SOURCE_URL,
        "retrieval": "PDF supplied in the repository. The official e-Publishing URL refuses automated downloads (HTTP 403), so the file's hash is the version check.",
        "releasability": "There are no releasability restrictions on this publication." if "no releasability restrictions" in cover else "",
        "built": today,
    }
    containers, nodes, rejected, printed_pages = X.extract(doc)

    # ---------- bookmarks: an independent structure from the same PDF ----------
    bookmarks = {}
    for lvl, title, page in doc.get_toc():
        m = re.match(r"^((?:A\d{1,2}\.)?\d{1,3}(?:\.\d{1,3})+)\.?\s", title)
        if m:
            bookmarks.setdefault(m.group(1), page)

    paras = [n for n in nodes if n["type"] == "para"]
    para_set = {p["number"] for p in paras}
    tables = [n for n in nodes if n["type"] == "table"]
    figures = [n for n in nodes if n["type"] == "figure"]
    table_set = {t["number"] for t in tables}
    figure_set = {f["number"] for f in figures}
    anomalies = []
    for n in sorted(set(bookmarks) - para_set):
        anomalies.append({"kind": "missing_paragraph", "ref": n, "page": bookmarks[n], "detail": f"Bookmarked in the PDF (page {bookmarks[n]}) but not found as a paragraph in its chapter/attachment; see the text of the paragraph before it."})
    for r in rejected:
        anomalies.append({"kind": "lowercase_paragraph_start" if r.get("accepted") else "out_of_order_number", "ref": r["number"], "page": r["page"], "detail": r["text"]})
    header_dates = set()
    for i in range(doc.page_count):
        for d in re.findall(r"AFMAN24-604\s+(\d{1,2} [A-Z]+ \d{4})", doc[i].get_text()[:200]):
            header_dates.add(d)
    if len(header_dates) > 1:
        anomalies.append({"kind": "running_head", "ref": "", "page": None, "detail": f"Running heads show different dates: {', '.join(sorted(header_dates))} (the cover date is {source['publication_date']})."})

    for p in paras:
        status = "structurally_validated" if (not p["parent"] or p["parent"] in para_set) else "ambiguous"
        p["status"] = status
        p["bookmarked"] = p["number"] in bookmarks

    # ---------- tables: structure where the PDF's ruling allows it ----------
    existing = {
        "A4.1": json.loads((DATA / "item-table.json").read_text())["HazData"],
        "A4.2": json.loads((DATA / "special-provisions.json").read_text())["P"],
        "A4.3": json.loads((DATA / "hazardous_substances.json").read_text()),
    }
    node_pos = [(n["page"], n.get("y", 0), n) for n in nodes]
    for t in tables:
        t["rows"], t["method"] = [], "text"
        t["footnotes"] = [l for l in t["text"].split("\n") if re.match(r"^\s*(Notes?|NOTES?)\b|^\s*\d\.\s+[A-Z]", l)]
        if t["number"] in existing:
            t["method"] = "existing_parser"  # scripts/parse_afman_a4.py (pdfplumber, cell rectangles)
            continue
        found = []
        for i, pg in enumerate(t["pages"]):
            y0 = t["y"] if i == 0 else X.HEADER_Y
            nxt = next((y for (p2, y, n) in node_pos if p2 == pg and y > y0 + 2 and n is not t), None)
            y1 = nxt if nxt else X.BOTTOM_Y
            try:
                for tb in doc[pg - 1].find_tables(clip=fitz.Rect(30, y0, 590, y1)).tables:
                    rows = [[(c or "").strip() for c in r] for r in tb.extract()]
                    rows = [r for r in rows if any(r)]
                    if rows:
                        found.append({"page": pg, "rows": rows})
            except Exception as e:  # noqa: BLE001
                anomalies.append({"kind": "table_extraction_error", "ref": f"Table {t['number']}", "page": pg, "detail": str(e)})
        if found:
            t["rows"], t["method"] = found, "ruled_table"
        else:
            anomalies.append({"kind": "table_structure", "ref": f"Table {t['number']}", "page": t["page"], "detail": "No ruled cells found; kept as text lines with column gaps as tabs. Check the table in the PDF."})

    # ---------- figures: rendered from the page region under the caption ----------
    fig_dir = OUT / "figures"
    fig_dir.mkdir(parents=True, exist_ok=True)
    if not args.no_figures:
        for old in fig_dir.glob("*.png"):
            old.unlink()
    for f in figures:
        f["images"] = []
        for i, pg in enumerate(f["pages"][:12]):
            y0 = f["y"] - 4 if i == 0 else X.HEADER_Y
            nxt = next((y for (p2, y, n) in node_pos if p2 == pg and y > y0 + 6 and n is not f), None)
            y1 = (nxt - 4) if nxt else X.BOTTOM_Y
            if y1 - y0 < 30:
                continue
            name = f"figure-{f['number']}-{i + 1}.png"
            if not args.no_figures:
                pix = doc[pg - 1].get_pixmap(clip=fitz.Rect(36, y0, 580, y1), dpi=144)
                pix.save(fig_dir / name)
            f["images"].append({"file": f"data/afman/figures/{name}", "page": pg})
        if not f["images"]:
            anomalies.append({"kind": "figure_region", "ref": f"Figure {f['number']}", "page": f["page"], "detail": "Couldn't find the figure's region on the page."})

    # ---------- Table A4.1, A4.2, A4.3: audit and provenance ----------
    a41_pages = next(t for t in tables if t["number"] == "A4.1")["pages"]
    a42_pages = next(t for t in tables if t["number"] == "A4.2")["pages"]
    page_text = {pg: re.sub(r"\s+", " ", doc[pg - 1].get_text()) for pg in range(a41_pages[0], a42_pages[-1] + 1)}
    squash = lambda s: re.sub(r"[^A-Z0-9]", "", s.upper())  # noqa: E731
    squashed = {pg: squash(t) for pg, t in page_text.items()}
    items = existing["A4.1"]
    sp_defined = {p["provision"] for p in existing["A4.2"]}
    hm_rows, names, pkg_refs, item_sp = [], [], [], []
    audit = {"items": len(items), "located_on_page": 0, "not_located": [], "undefined_special_provisions": {}, "packaging_unresolved": {}, "packaging_artifacts": {}}
    last_pg = a41_pages[0]
    for i, r in enumerate(items):
        psn = r["PSN"]
        probe = squash(psn)[:28]
        pg = next((p for p in range(last_pg, a41_pages[-1] + 1) if probe and probe in squashed[p]), None)
        if pg is None:
            pg = next((p for p in a41_pages if probe and probe in squashed[p]), None)
        if pg:
            audit["located_on_page"] += 1
            last_pg = pg
        else:
            audit["not_located"].append(psn[:80])
        kind = "see" if re.search(r",\s*see\b|\bsee\s", psn, re.I) and not r["UN"] and not r["Class"] else "forbidden" if re.search(r"forbidden", r["PackingPara"], re.I) else "entry" if r["UN"] or r["Class"] else "reference"
        codes = sorted(set((r["SpecProv"] or "").upper().replace(" ", ",").split(",")) - {""})
        codes = sorted({c for c in re.findall(r"[A-Z]*\d+", (r["SpecProv"] or "").upper())})
        for c in codes:
            item_sp.append((i, c, int(c in sp_defined)))
            if c not in sp_defined:
                audit["undefined_special_provisions"].setdefault(c, []).append(f"{r['UN']} {psn[:50]}")
        para_raw = r["PackingPara"] or ""
        if kind != "forbidden":
            for tok in re.split(r"[,;\s]+", para_raw):
                if not tok:
                    continue
                cleaned = tok.strip(".)( ")
                if not re.fullmatch(r"A\d{1,2}(?:\.\d{1,3})*", cleaned):
                    if re.search(r"\d", tok):
                        audit["packaging_artifacts"].setdefault(tok, []).append(f"{r['UN']} {psn[:50]}")
                    continue
                ok = cleaned in para_set
                if tok not in (cleaned, cleaned + "."):
                    audit["packaging_artifacts"].setdefault(tok, []).append(f"{r['UN']} {psn[:50]}")
                pkg_refs.append((i, cleaned, int(ok), tok))
                if not ok:
                    audit["packaging_unresolved"].setdefault(cleaned, []).append(f"{r['UN']} {psn[:50]}")
        see = re.match(r"^(.*?),?\s+see(?: also)?\s+(.*)$", psn, re.I)
        names.append((i, psn if not see else see.group(1), "primary" if not see else "alternate", see.group(2) if see else ""))
        status = "structurally_validated" if pg else "ambiguous"
        hm_rows.append((i, kind, r["TN"], r["UN"], psn, r["Class"], r["SubClass"], r["PG"], r["SpecProv"], r["PackingPara"], pg, status))
    # independent count: identification numbers printed in Table A4.1 vs the dataset
    printed_ids = []
    for pg in a41_pages:
        printed_ids += re.findall(r"(?<![A-Z0-9])((?:UN|NA|ID)\d{4})(?!\d)", page_text[pg])
    from collections import Counter
    pc, dc = Counter(printed_ids), Counter(r["UN"] for r in items if r["UN"])
    audit["identification_numbers"] = {
        "in_pdf_text": sum(pc.values()),
        "in_dataset": sum(dc.values()),
        "only_in_pdf": sorted((pc - dc).elements())[:200],
        "only_in_dataset": sorted((dc - pc).elements())[:200],
        "note": "PDF text counts include identification numbers mentioned inside shipping names (e.g. “see … (UN 1369)” is written with a space and isn't counted).",
    }
    sp_rows = []
    for p in existing["A4.2"]:
        probe = squash(p["details"])[:30]
        pg = next((x for x in a42_pages if probe in squashed.get(x, "")), None)
        sp_rows.append((p["provision"], p["details"], "P" if p["provision"].startswith("P") else re.match(r"^[A-Z]*", p["provision"]).group(0) or "numeric", pg, "structurally_validated" if pg else "ambiguous"))

    # ---------- cross-references ----------
    def resolve(kind, target):
        if kind == "paragraph":
            return target in para_set
        if kind == "table":
            return target in table_set
        if kind == "figure":
            return target in figure_set
        if kind == "attachment":
            return 1 <= int(target) <= 29
        if kind == "chapter":
            return 1 <= int(target) <= 3
        return None

    xrefs = []
    sources = [("paragraph", p["number"], p["text"]) for p in paras]
    sources += [("table", t["number"], t["title"] + "\n" + t["text"]) for t in tables if t["number"] not in ("A4.1", "A4.3")]
    sources += [("special_provision", p["provision"], p["details"]) for p in existing["A4.2"]]
    sources += [("definition", n["term"], n["text"]) for n in nodes if n["type"] == "definition"]
    sources += [("index", n["text"][:60], n["text"]) for n in nodes if n["type"] == "index"]
    for skind, sref, text in sources:
        for kind, target, ctx in references(text):
            ok = resolve(kind, target)
            if kind == "paragraph" and not ok and target + ".1" in para_set:
                ok = True
            flag = "self" if skind == "paragraph" and kind == "paragraph" and target == sref else ("ok" if ok else ("external" if ok is None else "broken"))
            xrefs.append((skind, sref, kind, target, ctx, flag))
    pairs = {(s, t) for sk, s, k, t, c, f in xrefs if sk == "paragraph" and k == "paragraph"}
    mutual = sorted({tuple(sorted((s, t))) for s, t in pairs if (t, s) in pairs and s != t})
    broken = [x for x in xrefs if x[5] == "broken"]

    # ---------- definitions, acronyms, references, index ----------
    defs = [n for n in nodes if n["type"] == "definition"]
    acrs = [n for n in nodes if n["type"] == "acronym"]
    refs = [n for n in nodes if n["type"] == "reference"]
    index = [n for n in nodes if n["type"] == "index"]
    summary = "\n".join(n["text"] for n in nodes if n["container"] == "front")

    # ---------- validation ----------
    checks = []

    def check(name, ok, detail="", level="error"):
        checks.append({"check": name, "status": "pass" if ok else level, "detail": detail})

    found_c = {c["id"] for c in containers}
    expected_c = {f"chapter-{i}" for i in (1, 2, 3)} | {f"attachment-{i}" for i in range(1, 30)}
    check("All 3 chapters and 29 attachments found", expected_c <= found_c, ", ".join(sorted(expected_c - found_c)))
    bm_found = len(set(bookmarks) & para_set)
    check("Paragraphs bookmarked in the PDF were extracted", bm_found == len(bookmarks), f"{bm_found} of {len(bookmarks)}; missing: {', '.join(sorted(set(bookmarks) - para_set))}", "warn")
    orphans = [p["number"] for p in paras if p["parent"] and p["parent"] not in para_set]
    check("Every paragraph's parent paragraph exists", not orphans, ", ".join(orphans[:30]), "warn")
    check("Every Table A4.1 row located on a page of the table", not audit["not_located"], f"{len(audit['not_located'])} not located", "warn")
    check("Every special provision code in Table A4.1 is defined in Table A4.2", not audit["undefined_special_provisions"], ", ".join(sorted(audit["undefined_special_provisions"])), "warn")
    check("Every packaging paragraph in Table A4.1 exists", not audit["packaging_unresolved"], ", ".join(sorted(audit["packaging_unresolved"])), "warn")
    check("Packaging paragraph cells are clean references", not audit["packaging_artifacts"], ", ".join(sorted(audit["packaging_artifacts"])), "warn")
    check("Internal cross-references resolve", not broken, f"{len(broken)} unresolved", "warn")
    check("Every table caption has content", all(t["text"] or t["method"] == "existing_parser" for t in tables), "", "warn")
    check("Every figure has an image", all(f["images"] for f in figures) or args.no_figures, "", "warn")
    status = "failed" if any(c["status"] == "error" for c in checks) else "passed with warnings" if any(c["status"] == "warn" for c in checks) else "passed"

    # ---------- previous build: differences ----------
    meta_path = DATA / "afman" / "meta.json"
    prev_meta = json.loads(meta_path.read_text()) if meta_path.exists() else {}
    prev_index_path = OUT / "paragraph-hashes.json"
    prev_hashes = json.loads(prev_index_path.read_text()) if prev_index_path.exists() else {}
    hashes = {p["number"]: hashlib.sha1(p["text"].encode()).hexdigest()[:16] for p in paras}
    changes = {
        "previous_sha256": prev_meta.get("sha256"),
        "sha256": digest,
        "source_changed": bool(prev_meta) and prev_meta.get("sha256") != digest,
        "paragraphs_added": sorted(set(hashes) - set(prev_hashes)) if prev_hashes else [],
        "paragraphs_removed": sorted(set(prev_hashes) - set(hashes)) if prev_hashes else [],
        "paragraphs_modified": sorted(k for k in set(hashes) & set(prev_hashes) if hashes[k] != prev_hashes[k]),
        "note": "" if prev_hashes else "No previous build to compare with.",
    }

    # ---------- database ----------
    db_path = Path(args.db)
    tmp = db_path.with_suffix(".tmp")
    if tmp.exists():
        tmp.unlink()
    db = sqlite3.connect(tmp)
    db.executescript(SCHEMA)
    db.execute("insert into documents values (1, ?, ?, ?, ?, ?, ?)", (source["title"], source["publication_date"], source["change_number"], source["change_date"], source["source_url"], digest))
    for k, v in source.items():
        db.execute("insert into source_metadata values (?, ?)", (k, str(v)))
    for c in containers:
        if c["kind"] == "chapter":
            db.execute("insert into chapters values (?, ?, ?, ?)", (c["number"], c["title"].title(), c["page"], c.get("printed_page")))
        elif c["kind"] == "attachment":
            db.execute("insert into attachments values (?, ?, ?, ?, ?)", (c["number"], c["title"].title(), c["page"], c.get("printed_page"), CATEGORIES.get(c["id"], "")))
    for p in paras:
        db.execute(
            "insert into regulatory_paragraphs(number, container, parent, level, title, text, pdf_page, pdf_page_end, printed_page, tiers, bookmarked, extraction_method, validation_status, source_sha256) values (?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
            (p["number"], p["container"], p["parent"], p["level"], p["title"], p["text"], p["page"], p.get("page_end", p["page"]), p.get("printed_page"), ",".join(p["tiers"]), int(p["bookmarked"]), "pdf_layout", p["status"], digest),
        )
        for line in p["text"].split("\n"):
            m = re.match(r"^(Note|NOTE|WARNING|CAUTION)\b[:.\s—-]*(.*)$", line)
            if m:
                db.execute("insert into notes(paragraph, kind, text) values (?,?,?)", (p["number"], m.group(1).lower(), line))
        cat = CATEGORIES.get(p["container"])
        if cat:
            db.execute("insert into requirement_index(category, ref, reason) values (?,?,?)", (cat, p["number"], f"in {p['container'].replace('-', ' ').title()}"))
        if re.search(r"\b(exception|exceptions|excepted|exempt)\b", p["title"], re.I):
            db.execute("insert into requirement_index(category, ref, reason) values ('exceptions', ?, 'paragraph heading')", (p["number"],))
        if p["container"] == "chapter-2" or re.search(r"\bwaiver", p["title"], re.I):
            db.execute("insert into requirement_index(category, ref, reason) values ('waivers', ?, ?)", (p["number"], "Chapter 2" if p["container"] == "chapter-2" else "paragraph heading"))
        if p["container"] == "attachment-4" and p["number"].startswith("A4.2"):
            db.execute("insert into requirement_index(category, ref, reason) values ('classification', ?, 'A4.2 classifying hazardous materials')", (p["number"],))
    for t in tables:
        tid = db.execute(
            "insert into regulatory_tables(number, container, title, pdf_pages, printed_page, method, text, validation_status) values (?,?,?,?,?,?,?,?)",
            (t["number"], t["container"], t["title"], ",".join(map(str, t["pages"])), t.get("printed_page"), t["method"], t["text"] if t["number"] not in ("A4.1", "A4.3") else "", "structurally_validated" if t["method"] != "text" else "extracted"),
        ).lastrowid
        for blk in t["rows"]:
            for n, row in enumerate(blk["rows"]):
                db.execute("insert into table_rows(table_id, pdf_page, seq, cells) values (?,?,?,?)", (tid, blk["page"], n, json.dumps(row, ensure_ascii=False)))
        for fn in t["footnotes"]:
            db.execute("insert into table_footnotes(table_id, text) values (?,?)", (tid, fn))
        if t["number"].startswith("A18."):
            db.execute("insert into requirement_index(category, ref, reason) values ('segregation', ?, 'Attachment 18 table')", ("Table " + t["number"],))
        if t["number"] in ("A19.1", "A19.2", "A3.1"):
            db.execute("insert into requirement_index(category, ref, reason) values ('quantity_limits', ?, 'quantity table')", ("Table " + t["number"],))
    for f in figures:
        db.execute("insert into figures(number, container, title, pdf_pages, printed_page, images, text) values (?,?,?,?,?,?,?)",
                   (f["number"], f["container"], f["title"], ",".join(map(str, f["pages"])), f.get("printed_page"), json.dumps(f["images"]), f["text"]))
    db.executemany("insert into hazardous_materials values (?,?,?,?,?,?,?,?,?,?,?,?)", hm_rows)
    db.executemany("insert into shipping_names(item_id, name, kind, see) values (?,?,?,?)", names)
    db.executemany("insert into special_provisions values (?,?,?,?,?)", sp_rows)
    db.executemany("insert into item_special_provisions values (?,?,?)", item_sp)
    db.executemany("insert into authorized_packaging(item_id, paragraph, resolved, raw) values (?,?,?,?)", pkg_refs)
    for para in sorted({r[1] for r in pkg_refs}):
        n = sum(1 for r in pkg_refs if r[1] == para)
        p = next((x for x in paras if x["number"] == para), None)
        db.execute("insert into packaging_instructions values (?,?,?,?)", (para, p["title"] if p else "", n, int(bool(p))))
    for s in existing["A4.3"]:
        db.execute("insert into hazardous_substances(substance, rq_lb, rq_kg) values (?,?,?)", (s["substance"], s.get("reportable_quantity_lbs", ""), s.get("reportable_quantity_kg", "")))
    db.executemany("insert into cross_references(source_kind, source_ref, target_kind, target, context, status) values (?,?,?,?,?,?)", xrefs)
    for d in defs:
        db.execute("insert into definitions(term, text, pdf_page, printed_page) values (?,?,?,?)", (d["term"], d["text"], d["page"], d.get("printed_page")))
    for a in acrs:
        db.execute("insert into acronyms(acronym, expansion, pdf_page) values (?,?,?)", (a["term"], a["text"], a["page"]))
    for r in refs:
        db.execute("insert into publication_references(text, pdf_page) values (?,?)", (r["text"], r["page"]))
    for ix in index:
        db.execute("insert into subject_index(entry, refs, pdf_page) values (?,?,?)", (ix["text"], json.dumps([[k, t] for k, t, _ in references(ix["text"])]), ix["page"]))
    db.execute("insert into amendment_history values (?,?,?,?)", (source["publication_date"], source["change_number"], source["change_date"], summary))
    for a in anomalies:
        db.execute("insert into anomalies(kind, ref, pdf_page, detail) values (?,?,?,?)", (a["kind"], a["ref"], a["page"], a["detail"]))
    for c in checks:
        db.execute("insert into validation_results(check_name, status, detail, checked) values (?,?,?,?)", (c["check"], c["status"], c["detail"], today))
    db.execute("""CREATE VIRTUAL TABLE search USING fts4(kind, ref, title, text, tokenize=unicode61)""")
    for p in paras:
        db.execute("insert into search values ('paragraph', ?, ?, ?)", (p["number"], p["title"], p["text"]))
    for t in tables:
        db.execute("insert into search values ('table', ?, ?, ?)", (t["number"], t["title"], t["text"][:20000] if t["number"] not in ("A4.1", "A4.3") else ""))
    for f in figures:
        db.execute("insert into search values ('figure', ?, ?, ?)", (f["number"], f["title"], f["text"]))
    for d in defs:
        db.execute("insert into search values ('definition', ?, ?, ?)", (d["term"], d["term"], d["text"]))
    for a in acrs:
        db.execute("insert into search values ('acronym', ?, ?, ?)", (a["term"], a["term"], a["text"]))
    for p in existing["A4.2"]:
        db.execute("insert into search values ('special_provision', ?, ?, ?)", (p["provision"], p["provision"], p["details"]))
    for i, r in enumerate(items):
        db.execute("insert into search values ('item', ?, ?, ?)", (str(i), f"{r['UN']} {r['PSN']}".strip(), f"{r['Class']} {r['PG']} {r['SpecProv']} {r['PackingPara']}"))
    for ix in index:
        db.execute("insert into search values ('index', ?, ?, ?)", (ix["text"][:80], ix["text"], ""))
    db.executescript(VIEWS)
    counts = {k: db.execute(f"select count(*) from {k}").fetchone()[0] for k in (
        "chapters", "attachments", "regulatory_paragraphs", "regulatory_tables", "table_rows", "table_footnotes", "figures", "notes", "hazardous_materials", "shipping_names",
        "special_provisions", "item_special_provisions", "packaging_instructions", "authorized_packaging", "hazardous_substances", "cross_references", "definitions", "acronyms",
        "publication_references", "subject_index", "requirement_index", "anomalies")}
    db.commit()
    db.execute("VACUUM")
    db.close()
    os.replace(tmp, db_path)

    # ---------- library files ----------
    cdir = OUT / "containers"
    cdir.mkdir(parents=True, exist_ok=True)
    for old in cdir.glob("*.json"):
        old.unlink()
    xr_by_target = {}
    for sk, sref, k, t, c, f in xrefs:
        if k == "paragraph" and f == "ok" and sk == "paragraph":
            xr_by_target.setdefault(t, set()).add(sref)
    for c in containers:
        items_out = []
        for n in nodes:
            if n["container"] != c["id"]:
                continue
            base = {"type": n["type"], "page": n["page"], "printed": n.get("printed_page")}
            if n["type"] == "para":
                base.update({"number": n["number"], "parent": n["parent"], "level": n["level"], "title": n["title"], "text": n["text"], "tiers": n["tiers"], "status": n["status"], "citedBy": sorted(xr_by_target.get(n["number"], set()))[:40]})
            elif n["type"] == "table":
                base.update({"number": n["number"], "title": n["title"], "pages": n["pages"], "method": n["method"], "rows": n["rows"][:40] if n["number"] not in ("A4.1", "A4.2", "A4.3") else [], "text": n["text"] if n["number"] not in ("A4.1", "A4.2", "A4.3") else "", "footnotes": n["footnotes"]})
            elif n["type"] == "figure":
                base.update({"number": n["number"], "title": n["title"], "pages": n["pages"], "images": n["images"], "text": n["text"]})
            elif n["type"] in ("definition", "acronym"):
                base.update({"term": n["term"], "text": n["text"]})
            else:
                base.update({"text": n.get("text", ""), "title": n.get("title", "")})
            items_out.append(base)
        (cdir / f"{c['id']}.json").write_text(json.dumps({"id": c["id"], "kind": c["kind"], "number": c["number"], "title": c["title"].title(), "page": c["page"], "printed": c.get("printed_page"), "nodes": items_out, "sha256": digest}, ensure_ascii=False, separators=(",", ":")))
    (OUT / "index.json").write_text(json.dumps({
        "source": source,
        "containers": [{"id": c["id"], "kind": c["kind"], "number": c["number"], "title": c["title"].title(), "page": c["page"], "paragraphs": sum(1 for p in paras if p["container"] == c["id"])} for c in containers],
        "tables": [{"number": t["number"], "title": t["title"], "container": t["container"], "page": t["page"]} for t in tables],
        "figures": [{"number": f["number"], "title": f["title"], "container": f["container"], "page": f["page"], "images": f["images"]} for f in figures],
        "glossary": {"definitions": [{"term": d["term"], "text": d["text"], "page": d["page"]} for d in defs], "acronyms": [{"term": a["term"], "text": a["text"]} for a in acrs]},
        "validation": {"status": status, "checks": checks, "anomalies": anomalies[:300]},
    }, ensure_ascii=False, separators=(",", ":")))
    prev_index_path.write_text(json.dumps(hashes, separators=(",", ":")))

    meta = {"edition": source["publication_date"], "change": f"Change {source['change_number']}, {source['change_date']}" if source["change_number"] else "", "sha256": digest,
            "built": today, "validation": status, "checks": f"{sum(c['status'] == 'pass' for c in checks)} of {len(checks)} passed", "sourceUrl": SOURCE_URL, "pdfPages": doc.page_count}
    meta_path.parent.mkdir(parents=True, exist_ok=True)
    meta_path.write_text(json.dumps(meta, indent=1))

    report = {
        "source": source,
        "validation": {"status": status, "checks": checks},
        "counts": {**counts, "pdf_pages_processed": doc.page_count, "bookmarked_paragraphs": len(bookmarks), "bookmarked_found": bm_found},
        "coverage": {
            "containers": f"{len(expected_c & found_c)} of {len(expected_c)}",
            "bookmarked_paragraphs_pct": round(100 * bm_found / max(1, len(bookmarks)), 1),
            "table_a41_rows_located_pct": round(100 * audit["located_on_page"] / max(1, len(items)), 1),
            "tables_with_cell_structure": f"{sum(1 for t in tables if t['method'] != 'text')} of {len(tables)}",
            "figures_with_images": f"{sum(1 for f in figures if f['images'])} of {len(figures)}",
            "source_verified_records": 0,
            "manually_reviewed_records": 0,
        },
        "existing_dataset_audit": audit,
        "cross_references": {"total": len(xrefs), "internal_ok": sum(1 for x in xrefs if x[5] == "ok"), "broken": [{"from": f"{x[0]} {x[1]}", "to": f"{x[2]} {x[3]}", "context": x[4]} for x in broken][:400],
                             "self": sum(1 for x in xrefs if x[5] == "self"), "mutual_pairs": len(mutual), "external": sum(1 for x in xrefs if x[5] == "external")},
        "anomalies": anomalies,
        "changes": changes,
        "database_bytes": db_path.stat().st_size,
    }
    (HERE / "quality-report.json").write_text(json.dumps(report, ensure_ascii=False, indent=1))
    (HERE / "CHANGES.md").write_text(change_report(report))
    print(json.dumps({"validation": status, "counts": report["counts"], "coverage": report["coverage"], "broken_refs": len(broken), "db_kb": db_path.stat().st_size // 1024}, indent=1))
    if status == "failed":
        sys.exit(1)


SCHEMA = """
CREATE TABLE documents(id INTEGER PRIMARY KEY, title TEXT, publication_date TEXT, change_number TEXT, change_date TEXT, source_url TEXT, sha256 TEXT);
CREATE TABLE source_metadata(key TEXT PRIMARY KEY, value TEXT);
CREATE TABLE chapters(number INTEGER PRIMARY KEY, title TEXT, pdf_page INTEGER, printed_page INTEGER);
CREATE TABLE attachments(number INTEGER PRIMARY KEY, title TEXT, pdf_page INTEGER, printed_page INTEGER, category TEXT);
CREATE TABLE regulatory_paragraphs(id INTEGER PRIMARY KEY, number TEXT UNIQUE, container TEXT, parent TEXT, level INTEGER, title TEXT, text TEXT,
  pdf_page INTEGER, pdf_page_end INTEGER, printed_page INTEGER, tiers TEXT, bookmarked INTEGER, extraction_method TEXT, validation_status TEXT, source_sha256 TEXT);
CREATE INDEX paragraphs_container ON regulatory_paragraphs(container);
CREATE INDEX paragraphs_parent ON regulatory_paragraphs(parent);
CREATE TABLE notes(id INTEGER PRIMARY KEY, paragraph TEXT, kind TEXT, text TEXT);
CREATE TABLE regulatory_tables(id INTEGER PRIMARY KEY, number TEXT, container TEXT, title TEXT, pdf_pages TEXT, printed_page INTEGER, method TEXT, text TEXT, validation_status TEXT);
CREATE TABLE table_rows(id INTEGER PRIMARY KEY, table_id INTEGER, pdf_page INTEGER, seq INTEGER, cells TEXT);
CREATE INDEX table_rows_table ON table_rows(table_id);
CREATE TABLE table_footnotes(id INTEGER PRIMARY KEY, table_id INTEGER, text TEXT);
CREATE TABLE figures(id INTEGER PRIMARY KEY, number TEXT, container TEXT, title TEXT, pdf_pages TEXT, printed_page INTEGER, images TEXT, text TEXT);
CREATE TABLE hazardous_materials(id INTEGER PRIMARY KEY, kind TEXT, symbol TEXT, un TEXT, psn TEXT, class TEXT, subsidiary TEXT, pg TEXT,
  special_provisions TEXT, packing_paragraph TEXT, pdf_page INTEGER, validation_status TEXT);
CREATE INDEX hazardous_materials_un ON hazardous_materials(un);
CREATE TABLE shipping_names(id INTEGER PRIMARY KEY, item_id INTEGER, name TEXT, kind TEXT, see TEXT);
CREATE TABLE special_provisions(code TEXT PRIMARY KEY, text TEXT, kind TEXT, pdf_page INTEGER, validation_status TEXT);
CREATE TABLE item_special_provisions(item_id INTEGER, code TEXT, defined INTEGER);
CREATE TABLE packaging_instructions(paragraph TEXT PRIMARY KEY, title TEXT, items INTEGER, resolved INTEGER);
CREATE TABLE authorized_packaging(id INTEGER PRIMARY KEY, item_id INTEGER, paragraph TEXT, resolved INTEGER, raw TEXT);
CREATE INDEX authorized_packaging_para ON authorized_packaging(paragraph);
CREATE TABLE hazardous_substances(id INTEGER PRIMARY KEY, substance TEXT, rq_lb TEXT, rq_kg TEXT);
CREATE TABLE cross_references(id INTEGER PRIMARY KEY, source_kind TEXT, source_ref TEXT, target_kind TEXT, target TEXT, context TEXT, status TEXT);
CREATE INDEX cross_references_target ON cross_references(target_kind, target);
CREATE TABLE definitions(id INTEGER PRIMARY KEY, term TEXT, text TEXT, pdf_page INTEGER, printed_page INTEGER);
CREATE TABLE acronyms(id INTEGER PRIMARY KEY, acronym TEXT, expansion TEXT, pdf_page INTEGER);
CREATE TABLE publication_references(id INTEGER PRIMARY KEY, text TEXT, pdf_page INTEGER);
CREATE TABLE subject_index(id INTEGER PRIMARY KEY, entry TEXT, refs TEXT, pdf_page INTEGER);
CREATE TABLE requirement_index(id INTEGER PRIMARY KEY, category TEXT, ref TEXT, reason TEXT);
CREATE INDEX requirement_index_cat ON requirement_index(category);
CREATE TABLE amendment_history(publication_date TEXT, change_number TEXT, change_date TEXT, summary TEXT);
CREATE TABLE anomalies(id INTEGER PRIMARY KEY, kind TEXT, ref TEXT, pdf_page INTEGER, detail TEXT);
CREATE TABLE validation_results(id INTEGER PRIMARY KEY, check_name TEXT, status TEXT, detail TEXT, checked TEXT);
"""

# Requirement views: paragraphs grouped by where they sit in the manual (by attachment or
# heading), not interpreted rules. A paragraph's presence doesn't mean it applies to a shipment.
VIEWS = "\n".join(
    f"CREATE VIEW {name} AS SELECT p.* FROM regulatory_paragraphs p JOIN requirement_index r ON r.ref = p.number WHERE r.category = '{cat}';"
    for name, cat in [
        ("marking_requirements", "marking"), ("labeling_requirements", "labeling"), ("certification_requirements", "certification"),
        ("inspection_requirements", "inspection"), ("compatibility_rules", "compatibility"), ("passenger_eligibility", "passenger_eligibility"),
        ("exceptions", "exceptions"), ("waivers", "waivers"), ("classification_criteria", "classification"), ("quantity_limits", "quantity_limits"),
    ]
) + "\nCREATE VIEW segregation_requirements AS SELECT t.* FROM regulatory_tables t WHERE t.number LIKE 'A18.%';"


def change_report(r):
    c = r["changes"]
    out = [f"# AFMAN 24-604 data build — {r['source']['publication_date']}, Change {r['source']['change_number']} ({r['source']['change_date']})", "",
           f"Source SHA-256: `{c['sha256']}`" + (f" (previous `{c['previous_sha256']}`)" if c["previous_sha256"] and c["source_changed"] else ""), "",
           f"Validation: **{r['validation']['status']}**", ""]
    for ck in r["validation"]["checks"]:
        mark = {"pass": "✅", "warn": "⚠️", "error": "❌"}[ck["status"]]
        out.append(f"- {mark} {ck['check']}" + (f": {ck['detail']}" if ck["detail"] and ck["status"] != "pass" else ""))
    out += ["", "## Changes from the previous build",
            f"- Source file changed: {'yes' if c['source_changed'] else 'no'}",
            f"- Paragraphs added: {len(c['paragraphs_added'])} {', '.join(c['paragraphs_added'][:80])}",
            f"- Paragraphs removed: {len(c['paragraphs_removed'])} {', '.join(c['paragraphs_removed'][:80])}",
            f"- Paragraphs changed: {len(c['paragraphs_modified'])} {', '.join(c['paragraphs_modified'][:120])}"]
    if c["note"]:
        out.append(f"- {c['note']}")
    out += ["", "Datasets affected by paragraph changes: the library (all), and Tables A4.1–A4.3 if Attachment 4 changed (re-run scripts/parse_afman_a4.py).",
            "", "Review against the PDF before merging. Nothing is deployed until this is merged and `npm run deploy` is run."]
    return "\n".join(out) + "\n"


if __name__ == "__main__":
    main()
