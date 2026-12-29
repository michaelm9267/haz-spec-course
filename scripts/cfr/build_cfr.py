#!/usr/bin/env python3
"""Build HazRef's 49 CFR data from the official eCFR (and the Federal Register).

Standard library only. From the repo root:

    python3 scripts/cfr/build_cfr.py                  # latest eCFR date
    python3 scripts/cfr/build_cfr.py --date 2026-11-30
    python3 scripts/cfr/build_cfr.py --check          # exit 10 if eCFR has a newer date than the data

Downloads 49 CFR Parts 105–110 and 171–180 (full XML, eCFR versioner API), 40 CFR Part 302
(the hazardous substances and radionuclides lists, which § 172.101 Appendix A refers to), the
per-section amendment history (eCFR versions API) and PHMSA final rules (Federal Register API),
then writes:

  public/data/49CFR.sqlite      full regulatory text (sections, paragraphs, tables, notes),
                                §172.101 table and appendices, special provisions, packaging
                                references, cross-references, amendment history, validation
                                results, FTS4 full-text index (what the browser's sql.js has)
  src/data-file/cfr/*.json      the lightweight files the app reads at startup (HMT, special
                                provisions, substances, marine pollutants, radionuclides,
                                section index, meta with dates and validation status)
  scripts/cfr/report.json       counts, validation results, differences from the previous data
  scripts/cfr/CHANGES.md        human-readable change report

Wording, numbering and units are kept as published (superscripts as Unicode: m³). Values the
regulation leaves blank stay blank (""), distinct from "None", "Forbidden" and "No limit".
"""
import argparse
import datetime
import gzip
import hashlib
import json
import os
import re
import sqlite3
import sys
import time
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from decimal import Decimal
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent
sys.path.insert(0, str(HERE))
sys.path.insert(0, str(HERE.parent))

import ecfr_parse as E  # noqa: E402
import fetch_49cfr as F  # noqa: E402  (special provision parser, shared with the old script)

F.text = E.text  # keep superscripts (m³) in the special provisions too

API = "https://www.ecfr.gov/api/versioner/v1"
FR_API = "https://www.federalregister.gov/api/v1/documents.json"
PARTS = ["105", "106", "107", "109", "110", "171", "172", "173", "174", "175", "176", "177", "178", "179", "180"]
JSON_DIR = ROOT / "src" / "data-file" / "cfr"
HMT_COLUMNS = F.HMT_COLUMNS
UA = "HazRef data build (github.com/michaelm9267/haz-spec-course)"


# ---------- download ----------
def fetch(url, tries=4):
    for n in range(tries):
        try:
            req = urllib.request.Request(url, headers={"Accept-Encoding": "gzip", "User-Agent": UA})
            with urllib.request.urlopen(req, timeout=300) as resp:
                data = resp.read()
                if resp.headers.get("Content-Encoding") == "gzip":
                    data = gzip.decompress(data)
                return data
        except Exception:
            if n == tries - 1:
                raise
            time.sleep(15 * (n + 1))  # eCFR sometimes answers 503 for a minute or so


def cached(cache, name, url):
    path = cache / name
    if path.exists() and path.stat().st_size > 0:
        return path.read_bytes()
    data = fetch(url)
    path.write_bytes(data)
    time.sleep(0.5)
    return data


def latest_date(title=49):
    titles = json.loads(fetch(f"{API}/titles.json"))["titles"]
    return next(t for t in titles if t["number"] == title)["up_to_date_as_of"]


def fr_rules(cache):
    """PHMSA final rules in the Federal Register that affect the parts we import."""
    docs = {}
    fields = ["document_number", "title", "publication_date", "effective_on", "cfr_references", "html_url", "docket_ids", "regulation_id_numbers", "citation", "action", "type"]
    for part in PARTS:
        page = 1
        while True:
            q = [("per_page", "1000"), ("page", str(page)), ("order", "newest"), ("conditions[agencies][]", "pipeline-and-hazardous-materials-safety-administration"),
                 ("conditions[cfr][title]", "49"), ("conditions[cfr][part]", part), ("conditions[type][]", "RULE")] + [("fields[]", f) for f in fields]
            data = json.loads(cached(cache, f"fr-{part}-{page}.json", f"{FR_API}?{urllib.parse.urlencode(q)}"))
            for d in data.get("results", []):
                docs[d["document_number"]] = d
            if page >= data.get("total_pages", 1):
                break
            page += 1
    return sorted(docs.values(), key=lambda d: d.get("publication_date") or "", reverse=True)


# ---------- §172.101 ----------
def hmt_rows(sec172101):
    """Rows of the §172.101 table, with continuation rows marked and inherited fields listed."""
    table = next(t for t in sec172101.iter("TABLE") if E.text(t.find("CAPTION")).startswith("§ 172.101 Hazardous Materials Table"))
    rows, dropped = [], []
    for i, tr in enumerate(table.find("TBODY").iter("TR")):
        cells = [E.text(td) for td in tr.findall("TD")]
        if len(cells) != len(HMT_COLUMNS):
            dropped.append({"row": i, "cells": cells, "why": f"{len(cells)} cells"})
            continue
        row = dict(zip(HMT_COLUMNS, cells))
        if row["name"]:
            row["continuation"] = False
            row["inherited"] = []
            rows.append(row)
        elif rows and any(cells):
            # a further packing group of the entry above: blank identification cells repeat it
            prev = next(r for r in reversed(rows) if not r["continuation"])
            row["inherited"] = [k for k in ("symbols", "name", "hazardClass", "un", "labels") if not row[k] and prev[k]]
            for k in row["inherited"]:
                row[k] = prev[k]
            row["continuation"] = True
            rows.append(row)
        else:
            dropped.append({"row": i, "cells": cells, "why": "blank row"})
    for n, r in enumerate(rows):
        r["source_row"] = n
    return rows, dropped


def table_by_caption(root, start):
    return next(t for t in root.iter("TABLE") if E.text(t.find("CAPTION")).startswith(start))


def body(table):
    tb = table.find("TBODY")
    return [[E.text(td) for td in tr.findall("TD")] for tr in tb.iter("TR")] if tb is not None else []


def rq(value):
    m = re.match(r"^\s*([\d.,]+)\s*\(([\d.,]+)\)", value)
    return (m[1], m[2]) if m else (value, "")


def appendix_tables(sec):
    """§ 172.101 Appendix B (marine pollutants) and the label substitution table.

    Appendix A (hazardous substances, radionuclides) no longer has tables of its own since the
    2026-12-10 edition: it refers to 40 CFR 302.4, read by epa_tables().
    """
    marine = []
    for c in body(table_by_caption(sec, "List of Marine Pollutants")):
        if len(c) == 2 and c[1]:
            marine.append({"severe": c[0] == "PP", "symbol": c[0], "name": c[1]})
    labels = []
    for c in body(table_by_caption(sec, "Label Substitution Table")):
        if len(c) == 2 and c[0]:
            labels.append({"code": c[0], "name": c[1]})
    return marine, labels


# 40 CFR 302.4 names carry line-break artifacts from the printed table ("2- chloroethyl"):
# a hyphen followed by a space inside a chemical name is joined up again.
BROKEN_HYPHEN = re.compile(r"(?<=[\w\])′])- (?=[\w\[(])")
# Appendix B to § 302.4 footnote marks on radionuclide names (Radium-226Φ, Radionuclides@)
RAD_FOOTNOTE = re.compile(r"[@&§$†*ΦφΘ]+$")


def tbq_text(bq):
    """Becquerels as terabecquerels written the way the old § 172.101 table did (".037", "3.7")."""
    v = format(Decimal(str(bq)) / Decimal(10) ** 12, "f").rstrip("0").rstrip(".")
    return v[1:] if v.startswith("0.") else v


def name_text(td):
    """A Table 302.4 name cell without its footnote marks (Benzene<sup>a</sup>, Zinc<sup>III</sup>)."""
    td = ET.fromstring(ET.tostring(td))
    for parent in list(td.iter()):
        for i, child in reversed(list(enumerate(parent))):
            if child.tag == "sup":
                tail = child.tail or ""
                parent.remove(child)
                if i:
                    parent[i - 1].tail = (parent[i - 1].tail or "") + tail
                else:
                    parent.text = (parent.text or "") + tail
    return E.text(td)


def epa_tables(root):
    """40 CFR 302.4: Table 302.4 (hazardous substances) and Appendix B (radionuclides).

    Kept in the shape the old § 172.101 Appendix A tables had: RQ in pounds (kg) and in
    curies (TBq), RCRA F and K wastes by their code. Table 302.4 entries whose RQ isn't a
    number ("**" for broad classes with none assigned, "§" pointing to Appendix B, "(##)",
    blank headings) are returned separately as `skipped`.
    """
    subs, skipped = [], []
    for tr in table_by_caption(root, "Table 302.4").find("TBODY").iter("TR"):
        tds = tr.findall("TD")
        if len(tds) != 5:
            continue
        name = BROKEN_HYPHEN.sub("-", name_text(tds[0]))
        if not name:
            continue
        name = re.sub(r"^([FK]\d{3})\s*—.*", r"\1", name, flags=re.S)  # "K062—Spent pickle liquor …" → "K062"
        rcra = E.text(tds[3]).strip()
        if re.fullmatch(r"D\d{3}", rcra) and not name.startswith(rcra):
            name = f"{rcra} {name}"  # "D001 Unlisted Hazardous Wastes Characteristic of Ignitability"
        raw = E.text(tds[4]).strip()
        m = re.match(r"^([\d.,]+)\s*\(([\d.,]+)\)$", raw)
        (subs if m else skipped).append({"substance": name, "lbs": m[1] if m else "", "kg": m[2] if m else "", "raw": raw, "casrn": E.text(tds[1])})
    rads = []
    for c in body(table_by_caption(root, "Appendix B to § 302.4")):
        if len(c) == 3 and c[0]:
            raw = c[2].strip()
            m = re.match(r"^([\d.]+)\s*&?\s*\(([\d.]+)\s*E\s*(\d+)\)$", raw)
            ci, tbq = (m[1], tbq_text(Decimal(m[2]) * Decimal(10) ** int(m[3]))) if m else (raw, "")
            rads.append({"radionuclide": RAD_FOOTNOTE.sub("", c[0]).strip(), "atomicNumber": c[1], "rqCi": ci, "rqTBq": tbq, "raw": raw})
    return subs, rads, skipped


SP_KIND = re.compile(r"^(TP|IB|IP|[ABNRTW])?\d+$")


def sp_kind(code):
    m = re.match(r"^(TP|IB|IP|[ABNRTW])", code)
    return m.group(1) if m else "general"


# ---------- validation ----------
QTY_OK = re.compile(r"^(|Forbidden|No limit|No Limit|See A105|Less than \.1 kg|[\d.,]+ ?(kg|L|g|mL)( gross| G)?(\(\w+\))?.*)$")
UN_OK = re.compile(r"^(|UN\d{4}|NA\d{4}|ID\d{4})$")


def validate(rows, dropped, sps, sections, xref_missing, pkg_unresolved, structure_counts, parsed_counts, subs, rads, marine, no_rq=()):
    checks = []

    def check(name, ok, detail="", level="error"):
        checks.append({"check": name, "status": "pass" if ok else level, "detail": detail})

    check("§172.101: every table row has 14 columns", not [d for d in dropped if d["why"] != "blank row"], json.dumps([d for d in dropped if d["why"] != "blank row"])[:400])
    check("§172.101: entries parsed", len(rows) > 3000, f"{len(rows)} rows ({sum(r['continuation'] for r in rows)} packing-group continuation rows)")
    bad_un = sorted({r["un"] for r in rows if not UN_OK.match(r["un"])})
    check("§172.101: identification numbers are UN/NA/ID + 4 digits or blank", not bad_un, ", ".join(bad_un[:20]))
    bad_pg = sorted({r["pg"] for r in rows if r["pg"] not in ("", "I", "II", "III")})
    check("§172.101: packing groups are I, II, III or blank", not bad_pg, ", ".join(bad_pg))
    bad_q = sorted({r[k] for r in rows for k in ("qtyPassenger", "qtyCargo") if not QTY_OK.match(r[k])})
    check("§172.101: column 9 values are quantities, Forbidden, No limit or blank", not bad_q, "; ".join(bad_q[:20]), "warn")
    defined = {s["provision"] for s in sps}
    used = sorted({c for r in rows for c in re.split(r"[,\s]+", r["specialProvisions"]) if c})
    undefined = [c for c in used if c not in defined]
    check("§172.102: every special provision code in column 7 is defined", not undefined, ", ".join(undefined), "warn")
    check("§172.101 column 8: every packaging reference resolves to a § 173 section", not pkg_unresolved, ", ".join(sorted(pkg_unresolved)), "warn")
    miss = {p: (structure_counts.get(p), parsed_counts.get(p)) for p in PARTS if structure_counts.get(p) != parsed_counts.get(p)}
    check("Every section and appendix in the eCFR structure was parsed", not miss, json.dumps(miss))
    check("Cross-references point to sections that exist", not xref_missing, ", ".join(sorted(xref_missing)[:40]), "warn")
    check("40 CFR 302.4 Table 302.4 (hazardous substances) parsed", len(subs) > 1000, f"{len(subs)} substances")
    check("40 CFR 302.4 Appendix B (radionuclides) parsed", len(rads) > 500, f"{len(rads)} radionuclides")
    check("40 CFR 302.4: entries without a numeric RQ left out of the list (broad classes, headings)", len(no_rq) < 80,
          f"{len(no_rq)}: " + "; ".join(f"{x['substance'][:40]} ({x['raw'] or 'blank'})" for x in no_rq[:12]), "warn")
    footnoted = [x["radionuclide"] for x in rads if re.search(r"[^\w\s().-]", x["radionuclide"])]
    check("40 CFR 302.4 Appendix B: radionuclide names have no footnote marks left", not footnoted, ", ".join(footnoted), "warn")
    check("Appendix B (marine pollutants) parsed", len(marine) > 400, f"{len(marine)} marine pollutants")
    numbers = {s["number"] for s in sections}
    # a section whose text is all in numbered subsections (178.33 → 178.33-1 …) is a group heading
    groups = {s["number"] for s in sections if any(n.startswith(s["number"] + "-") for n in numbers)}
    images = {s["number"] for s in sections if any(b["k"] == "img" for b in s["blocks"])}
    empty = [s["number"] for s in sections if not s["reserved"] and len(s["text"]) < 20 and s["number"] not in groups | images]
    check("No empty sections (other than reserved ones, group headings and figure-only appendices)", not empty, ", ".join(empty[:20]), "warn")
    return checks


# ---------- differences from the previous data ----------
UNSCRIPT = str.maketrans("⁰¹²³⁴⁵⁶⁷⁸⁹₀₁₂₃₄₅₆₇₈₉", "01234567890123456789")


def plain(v):
    """Compare text without the superscript/subscript formatting the old data didn't keep (m³ = m3)."""
    return (v or "").translate(UNSCRIPT) if isinstance(v, str) else v


def diff_hmt(old, new):
    def key(r):
        return (r.get("un", ""), plain(r.get("name", "")), r.get("pg", ""), r.get("hazardClass", ""))

    o, n = {}, {}
    for r in old:
        o.setdefault(key(r), []).append(r)
    for r in new:
        n.setdefault(key(r), []).append(r)
    added = [k for k in n if k not in o]
    removed = [k for k in o if k not in n]
    changed = []
    for k in n:
        if k in o:
            for a, b in zip(o[k], n[k]):
                cols = [c for c in HMT_COLUMNS if plain(a.get(c) or "") != plain(b.get(c) or "")]
                if cols:
                    changed.append({"entry": " ".join(x for x in k if x), "columns": {c: [a.get(c), b.get(c)] for c in cols}})
    return {"added": [" | ".join(k) for k in added], "removed": [" | ".join(k) for k in removed], "changed": changed}


def diff_map(old, new):
    old = {plain(k): tuple(map(plain, v)) if isinstance(v, (list, tuple)) else plain(v) for k, v in old.items()}
    new = {plain(k): tuple(map(plain, v)) if isinstance(v, (list, tuple)) else plain(v) for k, v in new.items()}
    added = sorted(set(new) - set(old))
    removed = sorted(set(old) - set(new))
    changed = sorted(k for k in set(new) & set(old) if old[k] != new[k])
    return {"added": added, "removed": removed, "changed": changed}


# ---------- main ----------
SCHEMA = """
CREATE TABLE meta(key TEXT PRIMARY KEY, value TEXT);
CREATE TABLE parts(part TEXT PRIMARY KEY, title TEXT, sections INTEGER);
CREATE TABLE sections(id INTEGER PRIMARY KEY, number TEXT UNIQUE, kind TEXT, part TEXT, subpart TEXT, subpart_title TEXT,
  heading TEXT, title TEXT, reserved INTEGER, blocks TEXT, text TEXT, last_amended TEXT, sha1 TEXT);
CREATE TABLE paragraphs(id INTEGER PRIMARY KEY, section TEXT, path TEXT, seq INTEGER, text TEXT);
CREATE INDEX paragraphs_section ON paragraphs(section, path);
CREATE TABLE section_tables(id INTEGER PRIMARY KEY, section TEXT, n INTEGER, path TEXT, caption TEXT, data TEXT);
CREATE TABLE footnotes(id INTEGER PRIMARY KEY, section TEXT, text TEXT);
CREATE TABLE hmt(id INTEGER PRIMARY KEY, source_row INTEGER, symbols TEXT, name TEXT, hazard_class TEXT, un TEXT, pg TEXT, labels TEXT,
  special_provisions TEXT, pkg_exceptions TEXT, pkg_nonbulk TEXT, pkg_bulk TEXT, qty_passenger TEXT, qty_cargo TEXT,
  vessel_location TEXT, vessel_other TEXT, continuation INTEGER, inherited TEXT);
CREATE INDEX hmt_un ON hmt(un);
CREATE TABLE special_provisions(code TEXT PRIMARY KEY, kind TEXT, text TEXT);
CREATE TABLE hmt_special_provisions(hmt_id INTEGER, code TEXT, defined INTEGER);
CREATE TABLE packaging_refs(hmt_id INTEGER, col TEXT, raw TEXT, section TEXT, resolved INTEGER, section_title TEXT);
CREATE INDEX packaging_refs_section ON packaging_refs(section);
CREATE TABLE hazardous_substances(id INTEGER PRIMARY KEY, substance TEXT, rq_lb TEXT, rq_kg TEXT, raw TEXT);
CREATE TABLE radionuclides(id INTEGER PRIMARY KEY, radionuclide TEXT, atomic_number TEXT, rq_ci TEXT, rq_tbq TEXT, raw TEXT);
CREATE TABLE marine_pollutants(id INTEGER PRIMARY KEY, name TEXT, severe INTEGER, symbol TEXT);
CREATE TABLE label_substitution(code TEXT, name TEXT);
CREATE TABLE cross_refs(id INTEGER PRIMARY KEY, from_section TEXT, from_path TEXT, to_section TEXT, to_path TEXT, to_part TEXT, resolved INTEGER);
CREATE INDEX cross_refs_to ON cross_refs(to_section);
CREATE INDEX cross_refs_from ON cross_refs(from_section);
CREATE TABLE section_versions(id INTEGER PRIMARY KEY, identifier TEXT, part TEXT, type TEXT, date TEXT, amendment_date TEXT, issue_date TEXT,
  substantive INTEGER, removed INTEGER, name TEXT);
CREATE INDEX section_versions_id ON section_versions(identifier);
CREATE TABLE fr_rules(document_number TEXT PRIMARY KEY, title TEXT, publication_date TEXT, effective_on TEXT, parts TEXT, dockets TEXT,
  rins TEXT, citation TEXT, action TEXT, url TEXT);
CREATE TABLE validation(id INTEGER PRIMARY KEY, check_name TEXT, status TEXT, detail TEXT);
"""


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--date", help="eCFR date (YYYY-MM-DD); default: latest")
    ap.add_argument("--check", action="store_true", help="only report whether eCFR has a newer date (exit 10 if so)")
    ap.add_argument("--cache", default=str(HERE / ".cache"))
    ap.add_argument("--db", default=str(ROOT / "public" / "data" / "49CFR.sqlite"))
    ap.add_argument("--no-fr", action="store_true", help="skip the Federal Register rules index")
    args = ap.parse_args()

    meta_path = JSON_DIR / "meta.json"
    previous_meta = json.loads(meta_path.read_text()) if meta_path.exists() else {}
    date = args.date or latest_date()
    if args.check:
        newer = date != previous_meta.get("asOf")
        print(json.dumps({"current": previous_meta.get("asOf"), "latest": date, "newer": newer}))
        sys.exit(10 if newer else 0)

    cache = Path(args.cache) / date
    cache.mkdir(parents=True, exist_ok=True)
    print(f"49 CFR as of {date}")
    retrieved = datetime.datetime.now(datetime.timezone.utc).replace(microsecond=0).isoformat()

    structure = json.loads(cached(cache, "structure.json", f"{API}/structure/{date}/title-49.json"))
    structure_counts = {}

    def walk(n):
        yield n
        for c in n.get("children") or []:
            yield from walk(c)

    for n in walk(structure):
        if n.get("type") == "part" and n.get("identifier") in PARTS and not n.get("reserved"):
            structure_counts[n["identifier"]] = sum(1 for x in walk(n) if x.get("type") in ("section", "appendix"))

    sections, part_titles, xml = [], {}, {}
    for p in PARTS:
        data = cached(cache, f"part-{p}.xml", f"{API}/full/{date}/title-49.xml?part={p}")
        xml[p] = data
        secs, title = E.parse_part(data, p)
        sections.extend(secs)
        part_titles[p] = title
        print(f"  part {p}: {len(secs)} sections/appendices")
    parsed_counts = {p: sum(1 for s in sections if s["part"] == p) for p in PARTS}

    versions = []
    for p in PARTS:
        v = json.loads(cached(cache, f"versions-{p}.json", f"{API}/versions/title-49.json?part={p}"))
        versions.extend(v.get("content_versions", []))
    last_amended = {}
    for v in versions:
        if v.get("substantive") and v["amendment_date"] <= date:
            last_amended[v["identifier"]] = max(last_amended.get(v["identifier"], ""), v["amendment_date"])

    rules = [] if args.no_fr else fr_rules(cache)

    # §172.101, its appendices, §172.102
    root172 = ET.fromstring(xml["172"])
    sec101 = next(d for d in root172.iter("DIV8") if d.get("N") == "172.101")
    sec102 = next(d for d in root172.iter("DIV8") if d.get("N") == "172.102")
    rows, dropped = hmt_rows(sec101)
    marine, label_subst = appendix_tables(sec101)

    # § 172.101 Appendix A refers to 40 CFR 302.4 for hazardous substances and radionuclides.
    # Title 40's eCFR date can lag title 49's: use the latest one not after the 49 CFR date.
    epa_date = min(date, latest_date(40))
    epa_xml = cached(cache, f"t40-part-302-{epa_date}.xml", f"{API}/full/{epa_date}/title-40.xml?part=302")
    subs, rads, no_rq = epa_tables(ET.fromstring(epa_xml))
    sps = F.parse_special_provisions(sec102)

    numbers = {s["number"] for s in sections}
    titles = {s["number"]: s["title"] for s in sections}

    # cross-references
    xrefs, xref_missing = [], set()
    for s in sections:
        if s["reserved"]:
            continue  # "§§ 171.17-171.18 [Reserved]" cites only its own numbers
        for par in s["paragraphs"]:
            secs, parts = E.references(par["text"])
            for to, path in secs:
                if to == s["number"] and not path:
                    continue
                ok = to in numbers
                if not ok:
                    xref_missing.add(to)
                xrefs.append((s["number"], par["path"], to, path, to.split(".")[0], int(ok)))
            for to_part in parts:
                xrefs.append((s["number"], par["path"], "", "", to_part, 1))

    # packaging references (column 8): § 173.<n> sections
    pkg_refs, pkg_unresolved = [], set()
    for i, r in enumerate(rows):
        for col, key in (("8A", "pkgExceptions"), ("8B", "pkgNonBulk"), ("8C", "pkgBulk")):
            raw = r[key]
            if re.fullmatch(r"\d+[a-z]?", raw):
                sec = f"173.{raw}"
                ok = sec in numbers
                if not ok:
                    pkg_unresolved.add(sec)
                pkg_refs.append((i + 1, col, raw, sec, int(ok), titles.get(sec, "")))
            else:
                pkg_refs.append((i + 1, col, raw, "", 0, ""))

    checks = validate(rows, dropped, sps, sections, xref_missing, pkg_unresolved, structure_counts, parsed_counts, subs, rads, marine, no_rq)
    errors = [c for c in checks if c["status"] == "error"]
    warns = [c for c in checks if c["status"] == "warn"]
    status = "failed" if errors else "passed with warnings" if warns else "passed"

    # differences from the previous data (before anything is overwritten)
    def load_json(name, default):
        p = JSON_DIR / name
        return json.loads(p.read_text()) if p.exists() else default

    old_hmt = load_json("hmt.json", [])
    new_hmt = [{k: r[k] for k in HMT_COLUMNS} for r in rows]
    changes = {
        "from": previous_meta.get("asOf"),
        "to": date,
        "hmt": diff_hmt(old_hmt, new_hmt),
        "special_provisions": diff_map({x["provision"]: x["details"] for x in load_json("special-provisions.json", [])}, {x["provision"]: x["details"] for x in sps}),
        "hazardous_substances": diff_map({x["substance"]: (x["lbs"], x["kg"]) for x in load_json("hazardous-substances.json", [])}, {x["substance"]: (x["lbs"], x["kg"]) for x in subs}),
    }
    old_index = {x["number"]: x.get("sha1") for x in load_json("sections-index.json", [])}
    new_index = {s["number"]: hashlib.sha1(s["text"].encode()).hexdigest() for s in sections}
    changes["sections"] = diff_map(old_index, new_index) if old_index else {"added": [], "removed": [], "changed": [], "note": "no previous section index"}

    # ---------- write the database ----------
    db_path = Path(args.db)
    db_path.parent.mkdir(parents=True, exist_ok=True)
    tmp = db_path.with_suffix(".tmp")
    if tmp.exists():
        tmp.unlink()
    db = sqlite3.connect(tmp)
    db.executescript(SCHEMA)
    for p in PARTS:
        db.execute("insert into parts values (?,?,?)", (p, part_titles[p], parsed_counts[p]))
    for s in sections:
        sid = db.execute(
            "insert into sections(number, kind, part, subpart, subpart_title, heading, title, reserved, blocks, text, last_amended, sha1) values (?,?,?,?,?,?,?,?,?,?,?,?)",
            (s["number"], s["kind"], s["part"], s["subpart"], s.get("subpart_title", ""), s["heading"], s["title"], int(s["reserved"]),
             E.dumps(s["blocks"]), s["text"], last_amended.get(s["number"], ""), new_index[s["number"]]),
        ).lastrowid
        for n, par in enumerate(s["paragraphs"]):
            db.execute("insert into paragraphs(section, path, seq, text) values (?,?,?,?)", (s["number"], par["path"], n, par["text"]))
        for t in s["tables"]:
            db.execute("insert into section_tables(section, n, path, caption, data) values (?,?,?,?,?)", (s["number"], t["n"], t["path"], t["caption"], E.dumps(t)))
        for f in s["footnotes"]:
            db.execute("insert into footnotes(section, text) values (?,?)", (s["number"], f))
        del sid
    for i, r in enumerate(rows, 1):
        db.execute(
            "insert into hmt values (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
            (i, r["source_row"], r["symbols"], r["name"], r["hazardClass"], r["un"], r["pg"], r["labels"], r["specialProvisions"], r["pkgExceptions"],
             r["pkgNonBulk"], r["pkgBulk"], r["qtyPassenger"], r["qtyCargo"], r["vesselLocation"], r["vesselOther"], int(r["continuation"]), ",".join(r["inherited"])),
        )
        for code in [c for c in re.split(r"[,\s]+", r["specialProvisions"]) if c]:
            db.execute("insert into hmt_special_provisions values (?,?,?)", (i, code, int(any(x["provision"] == code for x in sps))))
    db.executemany("insert into packaging_refs values (?,?,?,?,?,?)", pkg_refs)
    for x in sps:
        db.execute("insert or replace into special_provisions values (?,?,?)", (x["provision"], sp_kind(x["provision"]), x["details"]))
    db.executemany("insert into hazardous_substances(substance, rq_lb, rq_kg, raw) values (?,?,?,?)", [(x["substance"], x["lbs"], x["kg"], x["raw"]) for x in subs])
    db.executemany("insert into radionuclides(radionuclide, atomic_number, rq_ci, rq_tbq, raw) values (?,?,?,?,?)", [(x["radionuclide"], x["atomicNumber"], x["rqCi"], x["rqTBq"], x["raw"]) for x in rads])
    db.executemany("insert into marine_pollutants(name, severe, symbol) values (?,?,?)", [(x["name"], int(x["severe"]), x["symbol"]) for x in marine])
    db.executemany("insert into label_substitution values (?,?)", [(x["code"], x["name"]) for x in label_subst])
    db.executemany("insert into cross_refs(from_section, from_path, to_section, to_path, to_part, resolved) values (?,?,?,?,?,?)", xrefs)
    db.executemany(
        "insert into section_versions(identifier, part, type, date, amendment_date, issue_date, substantive, removed, name) values (?,?,?,?,?,?,?,?,?)",
        [(v["identifier"], v["part"], v["type"], v["date"], v["amendment_date"], v["issue_date"], int(bool(v["substantive"])), int(bool(v["removed"])), v["name"]) for v in versions],
    )
    for d in rules:
        db.execute(
            "insert or replace into fr_rules values (?,?,?,?,?,?,?,?,?,?)",
            (d["document_number"], d["title"], d.get("publication_date"), d.get("effective_on"), ",".join(sorted({str(c.get("part")) for c in d.get("cfr_references") or [] if c.get("part")})),
             "; ".join(d.get("docket_ids") or []), ", ".join(d.get("regulation_id_numbers") or []), d.get("citation") or "", d.get("action") or "", d.get("html_url") or ""),
        )
    db.executemany("insert into validation(check_name, status, detail) values (?,?,?)", [(c["check"], c["status"], c["detail"]) for c in checks])
    db.execute("CREATE VIRTUAL TABLE sections_fts USING fts4(content='sections', number, heading, text, tokenize=unicode61)")
    db.execute("INSERT INTO sections_fts(sections_fts) VALUES('rebuild')")
    db.execute("CREATE VIRTUAL TABLE paragraphs_fts USING fts4(content='paragraphs', section, path, text, tokenize=unicode61)")
    db.execute("INSERT INTO paragraphs_fts(paragraphs_fts) VALUES('rebuild')")
    counts = {t: db.execute(f"select count(*) from {t}").fetchone()[0] for t in
              ("sections", "paragraphs", "section_tables", "footnotes", "hmt", "special_provisions", "hmt_special_provisions", "packaging_refs", "hazardous_substances",
               "radionuclides", "marine_pollutants", "label_substitution", "cross_refs", "section_versions", "fr_rules", "validation")}
    meta = {
        "asOf": date,
        "retrieved": retrieved,
        "source": f"eCFR (https://www.ecfr.gov), Title 49 Parts 105–110 and 171–180; Title 40 § 302.4 as of {epa_date} (hazardous substances, radionuclides); Federal Register API (final rules)",
        "validation": status,
        "checks": f"{sum(c['status'] == 'pass' for c in checks)} of {len(checks)} passed",
        "counts": counts,
    }
    for k, v in meta.items():
        db.execute("insert into meta values (?,?)", (k, json.dumps(v) if isinstance(v, dict) else v))
    db.commit()
    db.execute("VACUUM")
    db.close()
    os.replace(tmp, db_path)

    # ---------- JSON for the app ----------
    def write(name, data):
        (JSON_DIR / name).write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")

    write("hmt.json", new_hmt)
    write("special-provisions.json", sps)
    write("hazardous-substances.json", [{"substance": x["substance"], "lbs": x["lbs"], "kg": x["kg"]} for x in subs])
    write("radionuclides.json", rads)
    write("marine-pollutants.json", marine)
    write("sections-index.json", [{"number": s["number"], "title": s["title"], "part": s["part"], "subpart": s["subpart"], "kind": s["kind"], "reserved": s["reserved"], "sha1": new_index[s["number"]]} for s in sections])
    # one small file per section for the section pages (no need to download the whole database)
    sec_dir = ROOT / "public" / "data" / "cfr" / "sections"
    sec_dir.mkdir(parents=True, exist_ok=True)
    for old in sec_dir.glob("*.json"):
        old.unlink()
    cited_by, cites = {}, {}
    for fs, fp, to, tp, to_part, ok in xrefs:
        if to:
            cited_by.setdefault(to, set()).add(fs)
            cites.setdefault(fs, set()).add(to)
    hmt_by_section = {}
    for hid, col, raw, sec, ok, _ in pkg_refs:
        if sec:
            hmt_by_section.setdefault(sec, {}).setdefault(col, 0)
            hmt_by_section[sec][col] += 1
    history = {}
    for v in versions:
        if v["amendment_date"] <= date:
            history.setdefault(v["identifier"], []).append({"date": v["amendment_date"], "substantive": bool(v["substantive"]), "removed": bool(v["removed"])})
    for i, sct in enumerate(sections):
        doc = {
            "number": sct["number"], "kind": sct["kind"], "part": sct["part"], "subpart": sct["subpart"], "subpartTitle": sct.get("subpart_title", ""),
            "heading": sct["heading"], "title": sct["title"], "reserved": sct["reserved"], "blocks": sct["blocks"], "tables": sct["tables"],
            "cites": sorted(cites.get(sct["number"], set()) - {sct["number"]}), "citedBy": sorted(cited_by.get(sct["number"], set()) - {sct["number"]}),
            "hmtRefs": hmt_by_section.get(sct["number"], {}), "lastAmended": last_amended.get(sct["number"], ""),
            "history": sorted(history.get(sct["number"], []), key=lambda h: h["date"], reverse=True)[:30],
            "prev": sections[i - 1]["number"] if i and sections[i - 1]["part"] == sct["part"] else None,
            "next": sections[i + 1]["number"] if i + 1 < len(sections) and sections[i + 1]["part"] == sct["part"] else None,
            "asOf": date,
        }
        (sec_dir / f"{section_file(sct['number'])}.json").write_text(E.dumps(doc), encoding="utf-8")
    (sec_dir.parent / "parts.json").write_text(E.dumps([{"part": p, "title": part_titles[p], "sections": parsed_counts[p]} for p in PARTS]), encoding="utf-8")
    (sec_dir.parent / "rules.json").write_text(E.dumps([{"number": d["document_number"], "title": d["title"], "published": d.get("publication_date"), "effective": d.get("effective_on"),
        "parts": sorted({str(c.get("part")) for c in d.get("cfr_references") or [] if c.get("part")}), "dockets": d.get("docket_ids") or [], "url": d.get("html_url")} for d in rules]), encoding="utf-8")
    (sec_dir.parent / "validation.json").write_text(E.dumps({"asOf": date, "retrieved": retrieved, "status": status, "checks": checks}), encoding="utf-8")

    # UN packaging codes each § 173 section lists, by paragraph — an extracted-text index the
    # packaging guide uses to say whether a chosen packaging appears in the section. It is not a
    # validated authorization rule: conditions in the text still apply.
    code_re = re.compile(r"(?<![\w-])([1-6](?:[A-HLMNP]|H[AH]?|P[A-H]|[A-H][ABGHN])\d?)(?![\w-])")
    pkg_codes = {}
    for sct in sections:
        if sct["part"] != "173" or sct["kind"] != "section":
            continue
        by_par = {}
        for par in sct["paragraphs"]:
            codes = sorted(set(m.group(1) for m in code_re.finditer(par["text"]) if re.fullmatch(r"[1-6][A-Z]{1,2}\d?", m.group(1))))
            if codes:
                by_par[par["path"]] = codes
        if by_par:
            pkg_codes[sct["number"]] = by_par
    write("packaging-codes.json", pkg_codes)

    write("meta.json", {"asOf": date, "retrieved": retrieved, "source": "https://www.ecfr.gov/current/title-49", "rqSource": "40 CFR 302.4", "rqAsOf": epa_date, "validation": status, "checks": meta["checks"]})

    report = {"date": date, "retrieved": retrieved, "validation": status, "checks": checks, "counts": counts, "database_bytes": db_path.stat().st_size,
              "changes": {k: ({kk: (len(vv) if isinstance(vv, list) else vv) for kk, vv in v.items()} if isinstance(v, dict) else v) for k, v in changes.items()},
              "dropped_rows": dropped, "unresolved_packaging_refs": sorted(pkg_unresolved), "unresolved_cross_refs": sorted(xref_missing)}
    (HERE / "report.json").write_text(json.dumps(report, ensure_ascii=False, indent=2))
    (HERE / "CHANGES.md").write_text(change_report(changes, checks, status, date, previous_meta.get("asOf")))
    print(json.dumps({"validation": status, "counts": counts, "db_kb": db_path.stat().st_size // 1024}, indent=2))
    if errors:
        sys.exit(1)


def section_file(number):
    """File name for a section: "173.202" → "173.202", "Appendix A to Part 172" → "appendix-a-to-part-172"."""
    return re.sub(r"[^a-z0-9.-]+", "-", number.lower()).strip("-")


def change_report(changes, checks, status, date, prev):
    out = [f"# 49 CFR data update: {prev or '—'} → {date}", "", f"Validation: **{status}**", ""]
    for c in checks:
        mark = {"pass": "✅", "warn": "⚠️", "error": "❌"}[c["status"]]
        out.append(f"- {mark} {c['check']}{': ' + c['detail'] if c['detail'] and c['status'] != 'pass' else ''}")
    h = changes["hmt"]
    out += ["", "## §172.101 Hazardous Materials Table", f"- Added entries: {len(h['added'])}", f"- Removed entries: {len(h['removed'])}", f"- Changed entries: {len(h['changed'])}"]
    out += [f"  - added: {a}" for a in h["added"][:100]]
    out += [f"  - removed: {a}" for a in h["removed"][:100]]
    for c in h["changed"][:200]:
        out.append(f"  - changed: {c['entry']}: " + "; ".join(f"{k}: “{v[0]}” → “{v[1]}”" for k, v in c["columns"].items()))
    for name, label in (("special_provisions", "§172.102 special provisions"), ("hazardous_substances", "40 CFR 302.4 hazardous substances"), ("sections", "Regulatory text (sections)")):
        d = changes[name]
        out += ["", f"## {label}", f"- Added: {', '.join(d['added'][:60]) or 'none'}", f"- Removed: {', '.join(d['removed'][:60]) or 'none'}", f"- Changed: {', '.join(d['changed'][:120]) or 'none'}"]
        if d.get("note"):
            out.append(f"- {d['note']}")
    out += ["", "Review the changes against the eCFR before merging. Nothing is published until this pull request is merged and the site is deployed."]
    return "\n".join(out) + "\n"


if __name__ == "__main__":
    main()
