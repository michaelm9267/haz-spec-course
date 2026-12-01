"""Parse the FedEx Ground Service Hazardous Materials Table (column 9, "FedEx ground
service Restrictions") into the app's JSON file.

Usage (from the repo root, with PyPDF2 installed, e.g. the project's .venv):
  python scripts/parse_fedex_ground.py "path/to/FedEx Ground HazmatShippingTable.pdf"

Writes:
  src/data-file/fedex/ground-restrictions.json
    { "asOf": "07/08/2025", "entries": { "UN1702|II|6.1": "sp13", ... } }

The key is ID number | packing group | primary hazard class, which is how the rows
line up with the 49 CFR § 172.101 table the FedEx table is built on. Each value is
a restriction code; what the codes mean (and their wording) lives in src/utils/fedex.js.
A key whose rows carry different restrictions (only Methanol, UN1230 II 3: the "D"
entry needs the domestic option) gets a "D:" entry for the domestic-symbol row.
"""

import json
import re
import sys
from collections import Counter
from pathlib import Path

import PyPDF2

OUT = Path(__file__).resolve().parent.parent / "src" / "data-file" / "fedex" / "ground-restrictions.json"

# Restriction text starts right after column 8A (a § 173 section number or "None").
RESTRICTION = re.compile(
    r"(?:\b(?:\d{2,3}[a-z]?|None))\s?((?:FedEx|Not Accepted|Not accepted|Accepted|Must|Shippers|Packages may|Restricted|Alpha|"
    r"Please refer|See 49|May not|If you have)[^\n]*)$",
    re.I,
)
# the packing group can run into the label text ("UN1183 IDANGEROUS WHEN WET"); INFECTIOUS is a label, not PG I
ID = re.compile(r"\b((?:UN|NA|ID)\d{4})(?!\d)(?:\s*(III|II|I)(?!NFECTIOUS)(?=[\sA-Z,]|$))?")
CLASS = re.compile(r"((?:\d(?:\.\d[A-Z]?)?|Comb liq)(?:,\s*\d(?:\.\d[A-Z]?)?)*)\s*$")
# lines that continue a restriction cell (rather than start the next entry)
CONTINUATION = re.compile(
    r"^(materials|accordance|applicable|49 ?CFR|173|and |or |with |approval|packaged|DOT |to exceed|accepted as|"
    r"Provision|the package|Mercury$|Table$|ground|Special|PGH|Legal|transport|vehicle|fedex|http|exception|"
    r"FedEx Hazardous|FedEx Shipping|page|quantity|than|through|on the shipping|49CFR 172|Group$|refer to the FAQ|\()"
)

# first match wins
CODES = [
    (r"^If you have questions", None),  # points to FedEx's internal FAQ: nothing for the shipper
    (r"Not accepted unless contained in a device", "mercuryDevice"),
    (r"^Not Accepted", "notAccepted"),
    (r"Not accepted as Limited Quantity", "sp13NoLq"),
    (r"10 lb", "sp13Max10lb"),
    (r"1 lb\. \(0\.454 kg\) per package", "sp13Max1lb"),
    (r"173\.152", "sp13or152"),
    (r"173\.320", "only320"),
    (r"173\.151", "only151"),
    (r"173\.150 \(c\) or \(d\)", "only150cdApproval"),
    (r"Limited quantity or ORM-D", "lqOnly"),
    (r"approval per Special", "approvalPerSp147"),
    (r"page 8", "guidePaint"),
    (r"page 9", "guideRadioactive"),
    (r"100 lb", "max100lbVehicle"),
    (r"domestic option", "domesticOption"),
    (r"special permit or (?:when packaged in accordance with DOT exception )?49 ?CFR 173\.13", "sp13"),
    (r"applicable special permit$", "spOnly"),
    (r"EX number", "exNumber"),
    (r"Alaska and Hawaii", "alaskaHawaii"),
    (r"LAA number", "laaNumber"),
    (r"173\.166", "see173166"),
    (r"Special Provision 40", "sp40"),
    (r"May not be regulated via highway", "combustibleHighway"),
]


def code_for(text):
    for pattern, code in CODES:
        if re.search(pattern, text, re.I):
            return code
    raise ValueError(f"Unrecognised FedEx Ground restriction: {text!r}")


def page_text(pdf_path):
    reader = PyPDF2.PdfReader(pdf_path)
    text = "\n".join(p.extract_text() for p in reader.pages)
    as_of = re.search(r"Current as of ([\d/]+)", text).group(1)
    text = re.sub(r"Fedex Ground Service Hazardous Materials Table\n.*?\(9\)\n", "", text, flags=re.S)
    text = re.sub(r"Current as of [\d/]+\n\s*\d+\n?", "", text)
    return text.split("\n"), as_of


def parse(lines):
    rows = []
    for i, line in enumerate(lines):
        m = RESTRICTION.search(line)
        if not m:
            continue
        text, j = m.group(1), i + 1
        while j < len(lines) and CONTINUATION.match(lines[j].strip()) and not ID.search(lines[j]):
            text += " " + lines[j].strip()
            j += 1
        text = re.sub(r"\s+", " ", text).strip()
        code = code_for(text)
        if code is None:
            continue

        # the entry's ID number: the last one before the restriction, on this line or the few above
        context, back = line[: m.start(1)], i
        ids = list(ID.finditer(context))
        while not ids and i - back < 7 and back > 0:
            back -= 1
            context = lines[back] + " " + context
            ids = list(ID.finditer(context))
        if not ids:
            raise ValueError(f"No ID number for the restriction on line {i}: {line!r}")
        idm = ids[-1]
        before = context[: idm.start()]
        cls = CLASS.search(before)
        rows.append(
            {
                "un": idm.group(1),
                "pg": idm.group(2) or "",
                "cls": cls.group(1).split(",")[0].strip() if cls else "",
                "domestic": bool(re.search(r"(^|\s)D [A-Z]", before[-80:])),
                "code": code,
            }
        )
    return rows


def main(pdf_path):
    lines, as_of = page_text(pdf_path)
    rows = parse(lines)
    entries, seen = {}, {}
    for r in rows:
        key = f"{r['un']}|{r['pg']}|{r['cls']}"
        if key in seen and seen[key] != r["code"]:
            # same key, different restriction: keep both, the domestic-symbol row under "D:"
            dkey = "D:" + key
            if r["domestic"]:
                entries[dkey] = r["code"]
            else:
                entries[dkey] = seen[key]
                entries[key] = r["code"]
            continue
        seen[key] = r["code"]
        entries.setdefault(key, r["code"])
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps({"asOf": as_of, "entries": dict(sorted(entries.items()))}, indent=1) + "\n")
    print(f"{len(rows)} restrictions, {len(entries)} keys, as of {as_of} -> {OUT}")
    print(Counter(entries.values()))


if __name__ == "__main__":
    main(sys.argv[1])
