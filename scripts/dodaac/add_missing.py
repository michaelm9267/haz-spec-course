"""Add to a DoDAAC database the DoDAACs another one has and it lacks, without redundant or
incomplete records.

    python3 scripts/dodaac/add_missing.py public/data/DODAACs.sqlite <other.sqlite>

A DoDAAC from the other database is added when
  - the target doesn't have it, or has it only without a usable address (name, street, city);
  - it isn't a generic code shared by many organizations (5 or more unit names);
  - its unit and address aren't already in the target under another code (redundant).
Of its rows, only complete ones are added, one per address (the row with the most
information: a real phone, DSN, ports): organization name, street, city, and a US state with
a real 5-digit ZIP (not 99999) or a foreign country. Only the columns both databases have are
copied; the rest stay blank. The target keeps everything it had; the run is recorded in its
merge_metadata table.
"""
import sqlite3
import sys
from datetime import date

COMPLETE = """trim(s.ORGN_NAME) <> '' AND trim(s.ORGN_ADDRESS_1) <> '' AND trim(s.ORGN_CITY) <> ''
  AND s.ADDRESS_TYPE IN ('D', 'M', '')
  AND length(s.DODAAC_ID) = 6
  AND ((s.ORGN_COUNTRY IN ('US', '') AND trim(s.ORGN_STATE) <> ''
        AND trim(s.ORGN_ZIP) GLOB '[0-9][0-9][0-9][0-9][0-9]*' AND trim(s.ORGN_ZIP) NOT GLOB '99999*')
       OR s.ORGN_COUNTRY NOT IN ('US', ''))"""


def main(target, source):
    con = sqlite3.connect(target)
    con.execute("ATTACH ? AS src", (source,))
    tcols = {r[1] for r in con.execute("PRAGMA main.table_info(dodaacs)")}
    scols = [r[1] for r in con.execute("PRAGMA src.table_info(dodaacs)") if r[1] != "RECORD_ID"]
    cols = [c for c in scols if c in tcols]
    names = ", ".join(f'"{c}"' for c in cols)
    picked = ", ".join(f's."{c}"' for c in cols)

    con.executescript(f"""
      CREATE TEMP TABLE have_address AS
        SELECT DISTINCT upper(DODAAC_ID) AS c FROM main.dodaacs
         WHERE trim(ORGN_NAME) <> '' AND trim(ORGN_ADDRESS_1) <> '' AND trim(ORGN_CITY) <> '';
      CREATE TEMP TABLE generic AS
        SELECT upper(DODAAC_ID) AS c FROM src.dodaacs GROUP BY 1 HAVING count(DISTINCT upper(trim(ORGN_NAME))) >= 5;
      CREATE TEMP TABLE known_address AS
        SELECT DISTINCT upper(DODAAC_ID) AS c, upper(trim(ORGN_NAME)) AS n, upper(trim(ORGN_ADDRESS_1)) AS a, upper(trim(ORGN_CITY)) AS city
          FROM main.dodaacs WHERE trim(ORGN_ADDRESS_1) <> '';
    """)
    before = con.execute("SELECT count(*), count(DISTINCT upper(DODAAC_ID)) FROM main.dodaacs").fetchone()
    # a code's name often repeats the code ("FA5030 773 LRS"): compare the unit without it
    unit = "upper(trim(CASE WHEN upper(s.ORGN_NAME) LIKE upper(s.DODAAC_ID) || '%' THEN substr(trim(s.ORGN_NAME), 7) ELSE s.ORGN_NAME END))"
    known_unit = "upper(trim(CASE WHEN k.n LIKE k.c || '%' THEN substr(k.n, 7) ELSE k.n END))"
    # one row per DoDAAC and address: the one with the most information (a real phone, DSN, ports)
    addr = "upper(s.DODAAC_ID), " + ", ".join(f"upper(trim(s.{c}))" for c in ["ORGN_NAME", "ORGN_ADDRESS_1", "ORGN_ADDRESS_2", "ORGN_CITY", "ORGN_STATE", "ORGN_ZIP", "ORGN_COUNTRY"])
    info = """(s.DODAAC_PHONE_NBR NOT IN ('', '999-999-9999', '000-000-0000') AND s.DODAAC_PHONE_NBR NOT GLOB '9999999999*')
              + (trim(s.AUTOVON_NBR) <> '') + (trim(s.APOE) <> '') + (trim(s.APOD) <> '') + (trim(s.ICAO) <> '')
              + (s.ADDRESS_TYPE <> '')"""
    con.execute(f"""
      INSERT OR IGNORE INTO main.dodaacs ({names})
      SELECT {names} FROM (
        SELECT {picked}, row_number() OVER (PARTITION BY {addr} ORDER BY {info} DESC, s.RECORD_ID) AS pick
          FROM src.dodaacs s
         WHERE {COMPLETE}
         AND upper(s.DODAAC_ID) NOT IN (SELECT c FROM have_address)
         AND upper(s.DODAAC_ID) NOT IN (SELECT c FROM generic)
         AND NOT EXISTS (SELECT 1 FROM known_address k
                          WHERE k.c <> upper(s.DODAAC_ID) AND k.a = upper(trim(s.ORGN_ADDRESS_1))
                            AND k.city = upper(trim(s.ORGN_CITY)) AND trim({known_unit}) = trim({unit}))
      ) WHERE pick = 1
    """)
    after = con.execute("SELECT count(*), count(DISTINCT upper(DODAAC_ID)) FROM main.dodaacs").fetchone()
    note = (f"{date.today().isoformat()}: added {after[0] - before[0]} complete addresses (one row each), {after[1] - before[1]} DoDAACs "
            f"(missing here or here without an address; not generic or redundant) from {source.split('/')[-1]} "
            "by scripts/dodaac/add_missing.py")
    con.execute("INSERT OR REPLACE INTO main.merge_metadata (KEY, VALUE) VALUES ('added_missing', ?)", (note,))
    con.commit()
    con.execute("DETACH src")
    con.execute("VACUUM")
    con.close()
    print(f"before: {before[0]} rows, {before[1]} DoDAACs; after: {after[0]} rows, {after[1]} DoDAACs")
    print(note)


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
