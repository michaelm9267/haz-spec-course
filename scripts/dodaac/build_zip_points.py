"""Build src/data-file/dodaac-zip-points.json: the location of every US ZIP code used in the
DoDAAC database, so the shipper's declaration can suggest nearby DoDAACs from the browser's
location without sending it anywhere.

Source: U.S. Census Bureau Gazetteer, ZIP Code Tabulation Areas (public domain), e.g.
https://www2.census.gov/geo/docs/maps-data/data/gazetteer/2023_Gazetteer/2023_Gaz_zcta_national.zip

Usage: python3 scripts/dodaac/build_zip_points.py path/to/2023_Gaz_zcta_national.txt
"""
import json
import sqlite3
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
DB = ROOT / "public/data/DODAACs.sqlite"
OUT = ROOT / "src/data-file/dodaac-zip-points.json"


def main(gazetteer):
    con = sqlite3.connect(DB)
    zips = {
        z
        for (z,) in con.execute(
            "SELECT DISTINCT substr(ORGN_ZIP, 1, 5) FROM dodaacs "
            "WHERE ADDRESS_TYPE IN ('D', 'M') AND ORGN_ZIP GLOB '[0-9][0-9][0-9][0-9][0-9]*'"
        )
    }
    points = {}
    with open(gazetteer, encoding="utf-8") as f:
        next(f)
        for line in f:
            cols = line.split("\t")
            z = cols[0].strip()
            if z in zips:
                points[z] = [round(float(cols[5]), 3), round(float(cols[6]), 3)]
    OUT.write_text(json.dumps(dict(sorted(points.items())), separators=(",", ":")) + "\n")
    print(f"{len(points)} of {len(zips)} DoDAAC ZIP codes located -> {OUT.relative_to(ROOT)}")


if __name__ == "__main__":
    main(sys.argv[1])
