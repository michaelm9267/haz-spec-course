-- Search index for the DoDAAC service's copy of the database (Turso). The app's searches look for
-- text anywhere in a field ("hill" in "HILL AFB", "LRS" in "773 LRS"), which an ordinary index
-- can't answer, so without this every search reads the whole table (twice: count, then rank).
--
-- dodaac_grams lists, for every 2- and 3-character piece of a record's searchable fields, the
-- records that contain it. A search looks up the rarest pieces of what was typed, reads only
-- those records, and checks them with the usual WHERE clause, so the answers are the same.
-- dodaac_gram_counts says how many records have each piece (to pick the rarest);
-- dodaac_code_counts is the number of records per DoDAAC (for the "most used" list).
--
-- Run on the copy that goes to Turso (scripts/dodaac/turso_publish.sh does), not on
-- public/data/DODAACs.sqlite: the browser's copy doesn't need it, and it would make the download
-- bigger. The searched fields and the rule for a usable row must match src/utils/dodaacQueries.js
-- (GRAM_FIELDS and VALID).

DROP TABLE IF EXISTS dodaac_grams;
DROP TABLE IF EXISTS dodaac_gram_counts;
DROP TABLE IF EXISTS dodaac_code_counts;

CREATE TABLE dodaac_grams (gram TEXT NOT NULL, RECORD_ID INTEGER NOT NULL, PRIMARY KEY (gram, RECORD_ID)) WITHOUT ROWID;

WITH RECURSIVE
  pos(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM pos WHERE i < 400),
  usable AS (
    SELECT * FROM dodaacs
     WHERE length(DODAAC_ID) = 6
       AND upper(DODAAC_ID) GLOB '[A-Z0-9][A-Z0-9][A-Z0-9][A-Z0-9][A-Z0-9][A-Z0-9]'
       AND ADDRESS_TYPE IN ('D', 'M', '')
       AND ORGN_NAME <> ''
  ),
  field(id, v) AS (
              SELECT RECORD_ID, upper(DODAAC_ID) FROM usable
    UNION ALL SELECT RECORD_ID, upper(ORGN_NAME) FROM usable
    UNION ALL SELECT RECORD_ID, upper(ORGN_CITY) FROM usable
    UNION ALL SELECT RECORD_ID, upper(ORGN_STATE) FROM usable
    UNION ALL SELECT RECORD_ID, upper(ORGN_ZIP) FROM usable
    UNION ALL SELECT RECORD_ID, upper(ORGN_COUNTRY) FROM usable
    UNION ALL SELECT RECORD_ID, upper(APOE) FROM usable
    UNION ALL SELECT RECORD_ID, upper(APOD) FROM usable
    UNION ALL SELECT RECORD_ID, upper(ICAO) FROM usable
    UNION ALL SELECT RECORD_ID, upper(ORGN_ADDRESS_1) FROM usable
    UNION ALL SELECT RECORD_ID, upper(ORGN_ADDRESS_2) FROM usable
  )
INSERT OR IGNORE INTO dodaac_grams (gram, RECORD_ID)
SELECT substr(v, i, 3), id FROM field JOIN pos ON i <= length(v) - 2
UNION ALL
SELECT substr(v, i, 2), id FROM field JOIN pos ON i <= length(v) - 1;

CREATE TABLE dodaac_gram_counts (gram TEXT PRIMARY KEY, n INTEGER NOT NULL) WITHOUT ROWID;
INSERT INTO dodaac_gram_counts SELECT gram, count(*) FROM dodaac_grams GROUP BY gram;

CREATE TABLE dodaac_code_counts (code TEXT PRIMARY KEY, n INTEGER NOT NULL) WITHOUT ROWID;
INSERT INTO dodaac_code_counts
SELECT upper(DODAAC_ID), count(*) FROM dodaacs
 WHERE length(DODAAC_ID) = 6
   AND upper(DODAAC_ID) GLOB '[A-Z0-9][A-Z0-9][A-Z0-9][A-Z0-9][A-Z0-9][A-Z0-9]'
   AND ADDRESS_TYPE IN ('D', 'M', '')
   AND ORGN_NAME <> ''
 GROUP BY upper(DODAAC_ID);
CREATE INDEX idx_code_counts_n ON dodaac_code_counts (n DESC, code);
