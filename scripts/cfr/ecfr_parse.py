"""Parse eCFR XML (versioner API, title 49) into sections, paragraphs, tables and references.

Hierarchy: DIV5 part > DIV6 subpart > DIV8 section; DIV9 appendix. A section's content is
kept as an ordered list of blocks (paragraphs, flush paragraphs, tables, notes, images,
headings) so it renders in the original order and wording. Paragraph designations
("(a)(1)(i)") are resolved into a path with the usual CFR levels:
(a) → (1) → (i) → (A) → (1 italic) → (i italic).
"""
import json
import re
import xml.etree.ElementTree as ET

SUP = str.maketrans("0123456789+-", "⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻")
SUB = str.maketrans("0123456789", "₀₁₂₃₄₅₆₇₈₉")


def text(el, keep_breaks=False):
    """Element text with superscripts/subscripts kept as Unicode (m³, CO₂) and whitespace collapsed."""
    if el is None:
        return ""
    parts = []

    def walk(e):
        if e.tag == "sup":
            t = "".join(e.itertext())
            parts.append(t.translate(SUP) if re.fullmatch(r"[\d+-]+", t.strip()) else t)
        elif e.tag == "sub":
            t = "".join(e.itertext())
            parts.append(t.translate(SUB) if re.fullmatch(r"\d+", t.strip()) else t)
        elif e.tag == "br":
            parts.append("\n" if keep_breaks else " ")
        else:
            if e.text:
                parts.append(e.text)
            for c in e:
                walk(c)
                if c.tail:
                    parts.append(c.tail)

    walk(el)
    s = "".join(parts)
    if keep_breaks:
        return "\n".join(re.sub(r"[ \t\r\f\v]+", " ", line).strip() for line in s.split("\n")).strip()
    return re.sub(r"\s+", " ", s).strip()


# ---------- paragraph designations ----------
ROMAN = {"i": 1, "v": 5, "x": 10, "l": 50, "c": 100}


def roman(s):
    s = s.lower()
    if not s or any(ch not in ROMAN for ch in s):
        return None
    total, prev = 0, 0
    for ch in reversed(s):
        v = ROMAN[ch]
        total = total - v if v < prev else total + v
        prev = max(prev, v)
    return total


def kinds(token, italic):
    """Possible level types for a designation token."""
    out = []
    if italic:
        if token.isdigit():
            return ["idigit"]
        if roman(token):
            return ["iroman"]
    if token.isdigit():
        out.append("digit")
    if re.fullmatch(r"[a-z]{1,2}", token):
        out.append("lower")
    if roman(token) and token.islower():
        out.append("roman")
    if re.fullmatch(r"[A-Z]{1,2}", token):
        out.append("upper")
    return out


ORDER = ["lower", "digit", "roman", "upper", "idigit", "iroman"]


def value(kind, token):
    if kind in ("digit", "idigit"):
        return int(token)
    if kind in ("roman", "iroman"):
        return roman(token)
    # a..z then aa, bb (CFR doubles letters after z)
    if len(token) == 2:
        return 26 + (ord(token[0].lower()) - 96)
    return ord(token.lower()) - 96


class Designations:
    """Tracks the current paragraph path while reading a section."""

    def __init__(self):
        self.stack = []  # [(kind, value, token)]

    def push(self, token, italic=False):
        cands = kinds(token, italic)
        if not cands:
            return None
        # 1) continues a level already on the stack (next in sequence)
        for depth in range(len(self.stack) - 1, -1, -1):
            k, v, _ = self.stack[depth]
            if k in cands and value(k, token) == v + 1:
                # "i" after "h" is a letter; after a digit level it would be roman: prefer the sequence
                self.stack = self.stack[: depth] + [(k, value(k, token), token)]
                return self.path()
        # 2) starts a new, deeper level (first item)
        for k in sorted(cands, key=ORDER.index):
            if value(k, token) == 1 and (not self.stack or ORDER.index(k) > ORDER.index(self.stack[-1][0])):
                self.stack.append((k, 1, token))
                return self.path()
        # 3) out of sequence (amended/reserved numbering): place by level type
        k = sorted(cands, key=ORDER.index)[0]
        depth = next((i for i, s in enumerate(self.stack) if s[0] == k), None)
        if depth is None:
            self.stack.append((k, value(k, token), token))
        else:
            self.stack = self.stack[:depth] + [(k, value(k, token), token)]
        return self.path()

    def path(self):
        return "".join(f"({t})" for _, _, t in self.stack)


LEAD = re.compile(r"^\s*\((\w{1,4})\)")


def leading_designations(p):
    """[(token, italic)] at the start of a <P>: "(a)(1) Text" or "(<I>1</I>) Text"."""
    out = []
    raw = ET.tostring(p, encoding="unicode")
    body = re.sub(r"^<P[^>]*>", "", raw)
    i = 0
    while True:
        m = re.match(r"\s*\((?:<I>(\w{1,4})</I>|(\w{1,4}))\)", body[i:])
        if not m and out:
            # "(b) <I>Quantity limitations.</I> (1) …": a paragraph heading between designations
            m = re.match(r"\s*<I>[^<]{1,160}</I>\s*\((?:<I>(\w{1,4})</I>|(\w{1,4}))\)", body[i:])
        if not m:
            break
        tok = m.group(1) or m.group(2)
        out.append((tok, bool(m.group(1))))
        i += m.end()
    return out


# ---------- tables ----------
def table_json(t):
    cap = t.find("CAPTION")
    head = [[text(c) for c in tr if c.tag in ("TH", "TD")] for tr in t.iter("TR") if tr.find("TH") is not None]
    body = []
    tb = t.find("TBODY")
    for tr in (tb.iter("TR") if tb is not None else []):
        body.append([{"t": text(td, keep_breaks=True), **({"cs": int(td.get("colspan"))} if td.get("colspan") else {}), **({"rs": int(td.get("rowspan"))} if td.get("rowspan") else {})} for td in tr if td.tag in ("TD", "TH")])
    foot = t.find("TFOOT")
    return {"caption": text(cap), "head": head, "rows": body, "foot": text(foot, keep_breaks=True) if foot is not None else ""}


# ---------- sections ----------
NUM = r"(10[5-9]|110|17[1-9]|180)\.(\d+[a-z]?(?:-\d+(?!\d|\.\d))?)((?:\([a-zA-Z0-9]{1,4}\))*)"
SECTION_REF = re.compile(NUM)
# "§ 173.202", "§§ 173.24 and 173.24a", "§§ 178.356-2, 178.358-2", "§ 172.101(c)(11)"
CITED = re.compile(r"§§?\s*" + NUM + r"(?:(?:,|;|,? and|,? or|,? through| to)\s*(?:§\s*)?" + NUM + r")*")
PART_REF = re.compile(r"\b[Pp]arts? (10[5-9]|110|17[1-9]|180)\b")


def references(t):
    """Section references cited with § / §§ ("§ 172.101(c)(11)", "§§ 173.24 and 173.24a") and
    part references in a text. Bare numbers ("110.2 lbs", "172.4 kPa") are not references."""
    secs = []
    for m in CITED.finditer(t):
        secs.extend((f"{x.group(1)}.{x.group(2)}", x.group(3)) for x in SECTION_REF.finditer(m.group(0)))
    parts = [m.group(1) for m in PART_REF.finditer(t)]
    return secs, parts


def parse_section(div, part, subpart, kind="section"):
    head = text(div.find("HEAD"))
    number = div.get("N") or ""
    blocks = []
    paragraphs = []
    tables = []
    footnotes = []
    des = Designations()
    current = ""

    def add_par(path, t):
        if paragraphs and paragraphs[-1]["path"] == path:
            paragraphs[-1]["text"] += "\n" + t
        else:
            paragraphs.append({"path": path, "text": t})

    def walk(el, in_extract=False):
        nonlocal current
        for c in el:
            tag = c.tag
            if tag in ("HEAD",):
                continue
            if tag == "P":
                toks = leading_designations(c)
                t = text(c)
                if toks and not in_extract:
                    for tok, it in toks:
                        current = des.push(tok, it) or current
                blocks.append({"k": "p", "t": t, "path": current})
                add_par(current, t)
            elif tag.startswith("FP") or tag in ("PSPACE",):
                t = text(c, keep_breaks=True)
                if t:
                    blocks.append({"k": "fp", "t": t, "path": current})
                    add_par(current, t)
            elif tag == "TABLE":
                tj = table_json(c)
                tables.append({**tj, "path": current, "n": len(tables) + 1})
                blocks.append({"k": "table", "n": len(tables), "path": current})
                add_par(current, f"[Table: {tj['caption']}]" if tj["caption"] else "[Table]")
            elif tag in ("EXTRACT",):
                walk(c, True)
            elif tag in ("NOTE", "EDNOTE"):
                blocks.append({"k": "note", "t": text(c, keep_breaks=True), "path": current})
            elif tag in ("HED", "HD1", "HD2", "HD3", "TCAP"):
                blocks.append({"k": "h", "t": text(c), "path": current})
            elif tag == "img":
                blocks.append({"k": "img", "src": c.get("src", ""), "path": current})
            elif tag == "MATH":
                blocks.append({"k": "math", "t": text(c), "path": current})
            elif tag == "FTNT":
                t = text(c, keep_breaks=True)
                footnotes.append(t)
                blocks.append({"k": "foot", "t": t, "path": current})
            elif tag in ("CITA", "SOURCE", "AUTH"):
                blocks.append({"k": "cita", "t": text(c), "path": ""})
            elif tag == "DIV":
                walk(c, in_extract)
            else:
                t = text(c)
                if t:
                    blocks.append({"k": "p", "t": t, "path": current})

    walk(div)
    full = "\n".join(b.get("t", "") for b in blocks if b.get("t")) + "\n" + "\n".join(
        "\n".join(" | ".join(c["t"] for c in r) for r in tb["rows"]) for tb in tables
    )
    if not blocks and head:
        # a few sections are a single sentence in the heading (§ 179.100-1): keep it as the text
        full = head
        paragraphs.append({"path": "", "text": head})
    m = re.match(r"^§\s*([\d.]+[a-z]?(?:-\d+)?)\s+(.*)$", head)
    title = m.group(2).rstrip(".") if m else head
    reserved = bool(re.search(r"\[?Reserved\]?\s*$", head))
    return {
        "kind": kind,
        "number": number,
        "part": part,
        "subpart": subpart,
        "heading": head,
        "title": title,
        "reserved": reserved,
        "blocks": blocks,
        "paragraphs": paragraphs,
        "tables": tables,
        "footnotes": footnotes,
        "text": full.strip(),
    }


def parse_part(xml_bytes, part):
    """[section dicts] for one part, sections and appendices, in document order."""
    root = ET.fromstring(xml_bytes)
    out = []
    subpart = ""
    subpart_title = ""
    for el in root.iter():
        if el.tag == "DIV6":
            subpart = el.get("N") or ""
            subpart_title = text(el.find("HEAD"))
        elif el.tag == "DIV8" and el.get("TYPE") == "SECTION":
            s = parse_section(el, part, subpart)
            s["subpart_title"] = subpart_title
            out.append(s)
        elif el.tag == "DIV9" and el.get("TYPE") == "APPENDIX":
            s = parse_section(el, part, subpart, kind="appendix")
            s["number"] = el.get("N") or s["heading"]
            s["title"] = s["heading"]
            s["subpart_title"] = subpart_title
            out.append(s)
    part_head = root.find(".//DIV5/HEAD")
    return out, text(part_head)


def dumps(x):
    return json.dumps(x, ensure_ascii=False, separators=(",", ":"))
