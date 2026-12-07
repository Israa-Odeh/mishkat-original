#!/usr/bin/env python3
"""Builds data/quran/quran-data.json from the QUL SQLite files.
Usage: python3 -I scripts/build_quran_data.py <dir-with-unzipped-QUL-folders> <output.json>
No value is guessed: every page range comes from the layout table + words table."""
import json, sqlite3, sys
src, out = sys.argv[1], sys.argv[2]
L = sqlite3.connect(f"{src}/qpc-v4-tajweed-15-lines_db/qpc-v4-tajweed-15-lines.db")
W = sqlite3.connect(f"{src}/qpc-hafs-word-by-word_db/qpc-hafs-word-by-word.db")
C = sqlite3.connect(f"{src}/quran-metadata-surah-name_sqlite/quran-metadata-surah-name.sqlite")

words = {r[0]: (r[1], r[2], r[3]) for r in W.execute("select id,surah,ayah,word from words")}
last_word = {}  # (surah, ayah) -> highest word id of that ayah (the end-of-ayah marker)
for wid, (s, a, _) in words.items():
    last_word[(s, a)] = max(last_word.get((s, a), 0), wid)

ayah_words = {}  # surah -> {ayah: number of words, the end-of-ayah marker counted as a word}
for (s_, a_), top in last_word.items():
    ayah_words.setdefault(s_, {})[a_] = words[top][2]

surahs = []
for num, name, count in C.execute("select id,name_arabic,verses_count from chapters order by id"):
    per = ayah_words[num]
    assert sorted(per) == list(range(1, count + 1)), f"surah {num}: ayat mismatch"
    surahs.append({"number": num, "nameArabic": name, "versesCount": count, "ayahWords": [per[a] for a in range(1, count + 1)]})

def wp(wid):
    s_, a_, w_ = words[int(wid)]
    return {"surah": s_, "ayah": a_, "word": w_}

pages = []
for (pn,) in L.execute("select distinct page_number from pages order by 1").fetchall():
    rows = L.execute(
        "select first_word_id,last_word_id from pages where page_number=? and line_type='ayah' order by line_number",
        (pn,),
    ).fetchall()
    first, last = int(rows[0][0]), int(rows[-1][1])
    lines = []
    for ln, lt, fw, lw, sn in L.execute(
        "select line_number,line_type,first_word_id,last_word_id,surah_number from pages where page_number=? order by line_number", (pn,)
    ):
        if lt == "ayah":
            lines.append({"line": ln, "kind": "ayah", "start": wp(fw), "end": wp(lw)})
        else:
            lines.append({"line": ln, "kind": lt, "surah": int(sn) if sn != "" else None})
    fs, fa, fw = words[first]
    ls, la, _ = words[last]
    pages.append({
        "page": pn,
        "start": {"surah": fs, "ayah": fa},
        "end": {"surah": ls, "ayah": la},
        "startsMidAyah": fw != 1,
        "endsMidAyah": last != last_word[(ls, la)],
        "lines": lines,
    })

info = L.execute("select name,number_of_pages,lines_per_page,font_name from info").fetchone()
data = {
    "meta": {
        "schemaVersion": 1,
        "layout": {"name": info[0], "pages": info[1], "linesPerPage": info[2], "font": info[3]},
        "sources": [
            {"role": "page layout", "file": "qpc-v4-tajweed-15-lines.db", "provider": "QUL (Tarteel)"},
            {"role": "words / ayah boundaries", "file": "qpc-hafs-word-by-word.db", "provider": "QUL (Tarteel)"},
            {"role": "surah names", "file": "quran-metadata-surah-name.sqlite", "provider": "QUL (Tarteel)"},
        ],
        "juzRule": "Page-aligned, as in the user's mushaf: juz 1 = pages 1-21; juz n (2..29) = pages 2+20(n-1) to 21+20(n-1); juz 30 = pages 582-604.",
        "verification": {
            "date": "2026-12-03",
            "method": "Manual comparison by the project owner against a printed mushaf: pages 1, 121, 300, 604 (start/end ayah) and juz 4, 7, 11, 26 (start/end).",
        },
        "lineData": "available",
        "licenseNote": "License of the page layout not yet confirmed with the provider.",
    },
    "surahs": surahs,
    "pages": pages,
}
with open(out, "w", encoding="utf-8") as f:
    json.dump(data, f, ensure_ascii=False, separators=(",", ":"))
print("pages", len(pages), "surahs", len(surahs))
