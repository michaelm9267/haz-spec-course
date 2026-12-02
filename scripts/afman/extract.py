"""Structure of AFMAN 24-604 from its PDF (PyMuPDF): chapters, attachments, numbered
paragraphs, tables, figures, definitions, acronyms, references and the subject index.

Lines are read in page order with their position and font. A line starts a paragraph only if
it begins with a number that belongs to the current chapter/attachment (1.10.3 in Chapter 1,
A14.3.5 in Attachment 14), whose parent paragraph was already seen, and that comes after the
previous paragraph in document order — so references inside tables ("A5.3") don't start
paragraphs. Table and figure captions are bold lines ("Table A18.1.", "Figure A14.5.").
"""
import re

HEADER_Y = 55  # running head (title, date, page number) sits above this
BOTTOM_Y = 770

# the number, then "." / ".." and spaces — or a dot straight into the text ("A4.2.4.1.1.The")
PARA_RE = re.compile(r"^((?:A(\d{1,2})\.)?(\d{1,3}(?:\.\d{1,3})*))(?:\.{1,2}\s*|\s+|$)")
CAPTION_RE = re.compile(r"^(Table|Figure)\s+(A?\d{1,2}\.\d{1,2})\.?\s*(.*)$")
CONTAINER_RE = re.compile(r"^(Chapter|Attachment)\s+(\d{1,2})\s*$")
TIER_RE = re.compile(r"\(T-([0-3])\)")


def key(number):
    """Sort key for a paragraph number: "A14.3.10" → (14, 3, 10); "1.2" → (1, 2)."""
    return tuple(int(x) for x in number.lstrip("A").split("."))


def is_next(number, last):
    """The next sibling (+1) or first child (.1) of `last`."""
    k, lk = key(number), key(last)
    if len(k) == len(lk) + 1 and k[:-1] == lk:
        return k[-1] == 1
    return len(k) == len(lk) and k[:-1] == lk[:-1] and k[-1] == lk[-1] + 1


def near(number, last):
    """Plausibly the next paragraph after `last`: a first child (.1–.3), or the next sibling
    (+1–+3) of `last` or of one of its ancestors, or a new top-level paragraph."""
    k = key(number)
    if last is None:
        return len(k) == 2 and k[1] <= 3
    lk = key(last)
    if len(k) == len(lk) + 1 and k[:-1] == lk:
        return k[-1] <= 3
    for depth in range(len(lk), 1, -1):
        anc = lk[:depth]
        if len(k) == depth and k[:-1] == anc[:-1]:
            return 0 < k[-1] - anc[-1] <= 3
    return False


def page_lines(page):
    """[(x, y, text, bold_prefix, all_bold)] for a page, header removed, in reading order."""
    out = []
    printed = None
    for b in page.get_text("dict")["blocks"]:
        for l in b.get("lines", []):
            spans = [s for s in l["spans"] if s["text"]]
            text = "".join(s["text"] for s in spans)
            if not text.strip():
                continue
            x, y = l["bbox"][0], l["bbox"][1]
            if y < HEADER_Y:
                m = re.fullmatch(r"\s*(\d{1,3})\s*", text) or re.search(r"(?:^|\s)(\d{1,3})\s*$", text)
                if m and "JUNE" not in text[-6:]:
                    printed = int(m.group(1))
                continue
            bold_prefix = ""
            for s in spans:
                if s["flags"] & 16:
                    bold_prefix += s["text"]
                elif s["text"].strip():
                    break
                else:
                    bold_prefix += s["text"]
            all_bold = all((s["flags"] & 16) or not s["text"].strip() for s in spans)
            out.append({"x": round(x, 1), "y": round(y, 1), "text": text.rstrip(), "bold": bold_prefix.strip(), "all_bold": all_bold, "spans": [(round(s["bbox"][0], 1), s["text"]) for s in spans]})
    out.sort(key=lambda l: (round(l["y"] / 2), l["x"]))
    return out, printed


def table_line(line):
    """A table line with wide gaps between spans kept as tabs (rough column structure)."""
    parts, last_end = [], None
    for x, t in line["spans"]:
        if last_end is not None and x - last_end > 12:
            parts.append("\t")
        parts.append(t)
        last_end = x + len(t) * 4.5
    return re.sub(r"[ ]{2,}", " ", "".join(parts)).strip()


def extract(doc):
    containers = []  # chapters, attachments (and front matter)
    nodes = []  # paragraphs, tables, figures, headings, entries — in document order
    rejected = []
    cur_container = {"kind": "front", "number": 0, "id": "front", "title": "Front matter and Summary of Changes", "page": 1}
    containers.append(cur_container)
    seen = set()
    last_para = None
    last_x = None
    node = None
    expect_title = False
    a1_section = None  # Attachment 1 subsections: References, Adopted Forms, Abbreviations and Acronyms, Terms
    printed_pages = {}
    cur_y = 0

    def start(n):
        nonlocal node
        n.setdefault("lines", [])
        n.setdefault("y", cur_y)
        n["container"] = cur_container["id"]
        nodes.append(n)
        node = n
        return n

    for pi in range(doc.page_count):
        lines, printed = page_lines(doc[pi])
        page = pi + 1
        printed_pages[page] = printed
        for ln in lines:
            cur_y = ln["y"]
            t = ln["text"].strip()
            if ln["y"] > BOTTOM_Y and re.fullmatch(r"\d{1,3}", t):
                continue
            # chapter / attachment
            m = CONTAINER_RE.match(t)
            if m and ln["all_bold"] and ln["x"] > 150:
                kind = m.group(1).lower()
                cur_container = {"kind": kind, "number": int(m.group(2)), "id": f"{kind}-{m.group(2)}", "title": "", "page": page, "printed_page": printed}
                containers.append(cur_container)
                seen, last_para, node, expect_title, a1_section = set(), None, None, True, None
                last_x = None
                continue
            if expect_title and ln["all_bold"] and t.upper() == t:
                cur_container["title"] = f"{cur_container['title']} {t}".strip()
                continue
            expect_title = False
            # captions
            m = CAPTION_RE.match(t)
            if m and ln["bold"].startswith(m.group(1)):
                kind = m.group(1).lower()
                if node and node.get("type") == kind and node.get("number") == m.group(2):
                    # the caption repeated at the top of a continuation page
                    if page not in node["pages"]:
                        node["pages"].append(page)
                    continue
                start({"type": kind, "number": m.group(2), "title": m.group(3).strip(), "page": page, "printed_page": printed, "y": ln["y"], "pages": [page]})
                continue
            # Attachment 1: references, acronyms, terms
            if cur_container["id"] == "attachment-1":
                if ln["all_bold"] and t in ("References", "Adopted Forms", "Abbreviations and Acronyms", "Terms", "Prescribed Forms"):
                    a1_section = t
                    start({"type": "heading", "title": t, "page": page, "printed_page": printed})
                    continue
                if a1_section in ("Abbreviations and Acronyms", "Terms") and ln["x"] < 80 and ln["bold"] and node and node.get("type") != "table":
                    term = ln["bold"].rstrip("—–- ").strip()
                    rest = t[len(ln["bold"]):].lstrip("—–- ").strip() if t.startswith(ln["bold"]) else t
                    if "—" in t[: len(ln["bold"]) + 3] or "–" in t[: len(ln["bold"]) + 3] or t[len(ln["bold"]):].lstrip().startswith(("—", "–", "-")):
                        start({"type": "acronym" if a1_section.startswith("Abbrev") else "definition", "term": term, "page": page, "printed_page": printed, "lines": [rest]})
                        continue
                if a1_section in ("References", "Adopted Forms", "Prescribed Forms") and ln["x"] < 80 and node and node.get("type") in ("heading", "reference", "form"):
                    start({"type": "reference" if a1_section == "References" else "form", "page": page, "printed_page": printed, "lines": [t]})
                    continue
            # Attachment 29: subject index entries
            if cur_container["id"] == "attachment-29":
                if re.fullmatch(r"-\s*[A-Z]\s*-", t):
                    continue
                if ln["x"] < 80:
                    start({"type": "index", "page": page, "printed_page": printed, "lines": [t]})
                    continue
            # numbered paragraph
            m = PARA_RE.match(t)
            if m and cur_container["kind"] in ("chapter", "attachment"):
                number = m.group(1)
                prefix_ok = (cur_container["kind"] == "attachment" and m.group(2) == str(cur_container["number"])) or (
                    cur_container["kind"] == "chapter" and not m.group(2) and number.split(".")[0] == str(cur_container["number"])
                )
                parts = number.lstrip("A").split(".")
                parent = ".".join(parts[:-1])
                parent = ("A" + parent if number.startswith("A") else parent) if parent else ""
                root = f"A{cur_container['number']}" if cur_container["kind"] == "attachment" else str(cur_container["number"])
                rest_raw = t[len(number):]  # from just after the number, spaces kept (".  Text")
                rest_txt = rest_raw.strip(" .")
                # a wrapped cross-reference ("…Use Figure / A3.4. for filling density…") continues a
                # sentence: it starts lowercase, or is just a number in a table cell
                next_in_line = last_para is not None and len(parts) >= len(key(last_para)) and is_next(number, last_para)
                # lowercase starts ("added:", "ensure the ends…") occur in the source, but only on the
                # very next paragraph at the same depth; elsewhere a lowercase start is a wrapped reference
                # "added:" is an editing marker left in the source at the start of a few paragraphs
                editorial = rest_txt.startswith("added:") and last_para is not None and near(number, last_para)
                looks_like_start = bool(rest_txt) and (not rest_txt[:1].islower() or next_in_line or editorial) and ln["x"] <= 160
                if looks_like_start and rest_txt[:1].islower():
                    rejected.append({"number": number, "page": page, "why": "accepted, but the paragraph text starts lowercase in the source", "text": t[:120], "accepted": True})
                # "A11.4. The values…" one space after the number, indented like a continuation line
                # and shallower than the paragraph it sits in: a wrapped reference, not a heading
                if looks_like_start and not rest_raw.startswith(("  ", ".  ")) and last_x is not None and ln["x"] > last_x + 1 and last_para and len(parts) < len(key(last_para)):
                    looks_like_start = False
                if prefix_ok and len(parts) >= 2 and looks_like_start:
                    in_order = (last_para is None or key(number) > key(last_para)) and near(number, last_para)
                    if (parent in seen or parent == root) and number not in seen and in_order:
                        rest = t[m.end():].strip()
                        title = ""
                        bold = ln["bold"]
                        if bold.startswith(number):
                            title = bold[len(number):].strip(" .")
                        elif bold and rest.startswith(bold):
                            title = bold.strip(" .")
                        start({"type": "para", "number": number, "parent": parent if parent != root else "", "level": len(parts) - 1, "title": title, "page": page, "printed_page": printed, "x": ln["x"], "lines": [rest]})
                        seen.add(number)
                        last_para = number
                        last_x = ln["x"]
                        continue
                    if prefix_ok and (parent in seen or parent == root) and not in_order and node and node.get("type") == "para":
                        rejected.append({"number": number, "page": page, "why": "out of document order (kept as text of the paragraph above)", "text": t[:120]})
            # continuation
            if node is None:
                start({"type": "text", "page": page, "printed_page": printed})
            if node["type"] in ("table", "figure"):
                node["lines"].append(table_line(ln))
                if page not in node["pages"]:
                    node["pages"].append(page)
                node["end"] = (page, ln["y"] + 14)
            else:
                node["lines"].append(t)
                node.setdefault("page_end", page)
                node["page_end"] = page

    for n in nodes:
        if n["type"] in ("table", "figure"):
            n["text"] = "\n".join(l for l in n["lines"] if l)
        else:
            n["text"] = join_lines(n["lines"])
        if n["type"] == "para":
            n["tiers"] = sorted(set(TIER_RE.findall(n["text"])))
    return containers, nodes, rejected, printed_pages


def join_lines(lines):
    out = ""
    for l in lines:
        l = l.strip()
        if not l:
            continue
        if not out:
            out = l
        elif out.endswith("-") and not out.endswith(" -") and l[:1].islower():
            out = out[:-1] + l  # hyphenated word across lines
        elif re.match(r"^(Note|NOTE|WARNING|CAUTION)\b", l) or re.match(r"^(\d{1,2}\.|[a-z]\.)\s", l):
            out += "\n" + l
        else:
            out += " " + l
    return out
