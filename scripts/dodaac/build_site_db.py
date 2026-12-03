"""Build the DoDAAC database the site downloads (public/data/DODAACs.sqlite) from the full one.

The full database (dodaacs, dodaac_access, dodaac_master, dodaacs_review, merge_metadata) is
about 75 MB, and most of its rows are codes with no name or address. The browser downloads this
file on the first DoDAAC lookup, so the site copy keeps only what the app reads: the `dodaacs`
rows with a valid six-character code, an organization name and an address type of D, M or blank,
and the columns src/utils/dodaac.js queries, with the indexes its searches use, plus each
DoDAAC's phone and aerial port from dodaac_master.

Usage: python3 scripts/dodaac/build_site_db.py data-raw/DODAACs-full.sqlite [output path]
Then rebuild the ZIP locations: python3 scripts/dodaac/build_zip_points.py <Census gazetteer>
"""
import sqlite3
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "public/data/DODAACs.sqlite"

COLUMNS = [
    "ADDRESS_TYPE", "DODAAC_ID",
    "ORGN_NAME", "ORGN_ADDRESS_1", "ORGN_ADDRESS_2", "ORGN_CITY", "ORGN_STATE", "ORGN_ZIP", "ORGN_COUNTRY",
    "APOD", "APOE", "SPOD", "SPOE", "ICAO", "DODAAC_PHONE_NBR", "AUTOVON_NBR", "OVERSEAS_IND",
]
KEEP = """length(DODAAC_ID) = 6
  AND upper(DODAAC_ID) GLOB '[A-Z0-9][A-Z0-9][A-Z0-9][A-Z0-9][A-Z0-9][A-Z0-9]'
  AND ADDRESS_TYPE IN ('D', 'M', '')
  AND trim(ORGN_NAME) <> ''"""


def main(source, out=None):
    global OUT
    if out:
        OUT = Path(out).resolve()
    source = Path(source).resolve()
    if source == OUT.resolve():
        sys.exit("Give the full database, not the site copy it replaces.")
    tmp = OUT.with_suffix(".tmp")
    tmp.unlink(missing_ok=True)
    con = sqlite3.connect(tmp)
    con.execute("ATTACH ? AS src", (str(source),))
    cols = ", ".join(f'"{c}" TEXT NOT NULL DEFAULT \'\'' for c in COLUMNS)
    con.execute(f"CREATE TABLE dodaacs ({cols}, RECORD_ID INTEGER PRIMARY KEY)")
    names = ", ".join(COLUMNS)
    # identical rows (same values in every kept column) are stored once
    con.execute(
        f"INSERT INTO dodaacs ({names}) SELECT {names} FROM src.dodaacs WHERE {KEEP} GROUP BY {names} ORDER BY min(RECORD_ID)"
    )
    for c in ["DODAAC_ID", "ORGN_NAME", "ORGN_CITY", "ORGN_ZIP"]:
        con.execute(f"CREATE INDEX idx_{c.lower()} ON dodaacs ({c} COLLATE NOCASE)")
    # From dodaac_master, the registry fields the address rows often lack: the DoDAAC's own
    # phone and its aerial port (the APOE when the address rows have none).
    has_master = con.execute("SELECT 1 FROM src.sqlite_master WHERE name = 'dodaac_master'").fetchone()
    con.execute("CREATE TABLE dodaac_master (DODAAC_ID TEXT PRIMARY KEY COLLATE NOCASE, PHONE TEXT NOT NULL, AERIAL_PORT TEXT NOT NULL) WITHOUT ROWID")
    if has_master:
        con.execute(
            """INSERT INTO dodaac_master
               SELECT upper(DD_ACTVTY_ADRS_ID), max(trim(DODAAC_OWN_PHONENBR_TX)), max(trim(AERIAL_PORT_CD)) FROM src.dodaac_master
                WHERE upper(DD_ACTVTY_ADRS_ID) IN (SELECT upper(DODAAC_ID) FROM dodaacs)
                  AND (trim(DODAAC_OWN_PHONENBR_TX) <> '' OR trim(AERIAL_PORT_CD) <> '')
                GROUP BY upper(DD_ACTVTY_ADRS_ID)"""
        )
    con.execute("CREATE TABLE merge_metadata (KEY TEXT PRIMARY KEY, VALUE TEXT NOT NULL)")
    has_meta = con.execute("SELECT 1 FROM src.sqlite_master WHERE name = 'merge_metadata'").fetchone()
    if has_meta:
        con.execute("INSERT INTO merge_metadata SELECT KEY, VALUE FROM src.merge_metadata")
    rows, codes = con.execute("SELECT count(*), count(DISTINCT upper(DODAAC_ID)) FROM dodaacs").fetchone()
    con.execute(
        "INSERT OR REPLACE INTO merge_metadata VALUES ('site_copy', ?)",
        (f"Built by scripts/dodaac/build_site_db.py from {source.name}: {rows} rows, {codes} DoDAACs "
         "(named rows with address type D, M or blank; app columns only).",),
    )
    con.commit()
    con.execute("DETACH src")
    con.execute("VACUUM")
    con.close()
    tmp.replace(OUT)
    shown = OUT.relative_to(ROOT) if OUT.is_relative_to(ROOT) else OUT
    print(f"{rows} rows, {codes} DoDAACs -> {shown} ({OUT.stat().st_size / 1048576:.1f} MB)")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else None)
