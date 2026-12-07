// Run: node --test tests/quran.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createQuran } from "../lib/quran/quran";
import { validateQuranData } from "../lib/quran/validate";
import type { RawQuranData } from "../lib/quran/types";

const raw = JSON.parse(
  readFileSync(
    new URL("../data/quran/quran-data.json", import.meta.url),
    "utf8",
  ),
) as RawQuranData;
const q = createQuran(raw);
const val = <T>(r: { ok: boolean; value?: T; error?: unknown }): T => {
  assert.ok(r.ok, JSON.stringify(r));
  return r.value as T;
};

test("data integrity (604 pages, 114 surahs, 6236 ayat, 30 juz)", () => {
  assert.deepEqual(validateQuranData(raw), []);
});

// Manual checks against the user's printed mushaf
test("page 1: Fatiha 1 -> 7", () => {
  const p = val(q.getPage(1));
  assert.deepEqual(
    [p.start, p.end],
    [
      { surah: 1, ayah: 1 },
      { surah: 1, ayah: 7 },
    ],
  );
});
test("page 121: 5:78 -> 5:83", () => {
  const p = val(q.getPage(121));
  assert.deepEqual(
    [p.start, p.end],
    [
      { surah: 5, ayah: 78 },
      { surah: 5, ayah: 83 },
    ],
  );
});
test("page 300: Kahf 54 -> 61", () => {
  const p = val(q.getPage(300));
  assert.deepEqual(
    [p.start, p.end],
    [
      { surah: 18, ayah: 54 },
      { surah: 18, ayah: 61 },
    ],
  );
});
test("page 604: Ikhlas 1 -> Nas 6", () => {
  const p = val(q.getPage(604));
  assert.deepEqual(
    [p.start, p.end],
    [
      { surah: 112, ayah: 1 },
      { surah: 114, ayah: 6 },
    ],
  );
});

test("juz boundaries match the user's mushaf", () => {
  const expected: Record<
    number,
    [number, number, number, number, number, number]
  > = {
    // juz: startPage, endPage, start surah, start ayah, end surah, end ayah
    1: [1, 21, 1, 1, 2, 141],
    4: [62, 81, 3, 92, 4, 23],
    7: [122, 141, 5, 84, 6, 110],
    11: [202, 221, 9, 94, 11, 5],
    26: [502, 521, 45, 33, 51, 30],
    30: [582, 604, 78, 1, 114, 6],
  };
  for (const [j, [sp, ep, ss, sa, es, ea]] of Object.entries(expected)) {
    const r = val(q.getJuz(Number(j)));
    assert.deepEqual(
      [
        r.startPage,
        r.endPage,
        r.start.surah,
        r.start.ayah,
        r.end.surah,
        r.end.ayah,
      ],
      [sp, ep, ss, sa, es, ea],
      `juz ${j}`,
    );
  }
});

test("juz partition: every page belongs to exactly one juz, in order", () => {
  let expectedStart = 1;
  for (let j = 1; j <= 30; j++) {
    const r = val(q.getJuz(j));
    assert.equal(r.startPage, expectedStart);
    for (let p = r.startPage; p <= r.endPage; p++)
      assert.equal(val(q.getJuzOfPage(p)), j);
    expectedStart = r.endPage + 1;
  }
  assert.equal(expectedStart, 605);
});

test("ayah -> pages", () => {
  assert.deepEqual(val(q.getAyahPages(1, 1)), { firstPage: 1, lastPage: 1 });
  assert.deepEqual(val(q.getAyahPages(114, 6)), {
    firstPage: 604,
    lastPage: 604,
  });
  const a = val(q.getAyahPages(18, 54));
  assert.ok(a.firstPage <= 300 && 300 <= a.lastPage);
  // 2:282 is the longest ayah and spans more than one page
  const long = val(q.getAyahPages(2, 282));
  assert.ok(long.lastPage >= long.firstPage);
});

test("ayat of a page are in order and include page boundaries", () => {
  const list = val(q.getAyatOfPage(300));
  assert.deepEqual(list[0], { surah: 18, ayah: 54 });
  assert.deepEqual(list[list.length - 1], { surah: 18, ayah: 61 });
  assert.equal(list.length, 8);
  const p604 = val(q.getAyatOfPage(604));
  // 112:1-4 + 113:1-5 + 114:1-6 = 15
  assert.equal(p604.length, 15);
});

test("range between pages", () => {
  const r = val(q.getRangeBetweenPages(300, 302));
  assert.deepEqual(r.start, { surah: 18, ayah: 54 });
  assert.equal(r.fromPage, 300);
  assert.equal(r.toPage, 302);
  assert.deepEqual(
    val(q.getRangeBetweenPages(5, 5)).start,
    val(q.getPage(5)).start,
  );
});

test("surah names", () => {
  assert.equal(val(q.getSurah(18)).nameArabic, "الكهف");
  assert.equal(val(q.getSurah(114)).versesCount, 6);
});

test("clear errors instead of crashes", () => {
  const code = (r: { ok: boolean; error?: { code: string } }) =>
    r.ok ? "OK" : r.error!.code;
  assert.equal(code(q.getPage(0)), "PAGE_OUT_OF_RANGE");
  assert.equal(code(q.getPage(605)), "PAGE_OUT_OF_RANGE");
  assert.equal(code(q.getPage(1.5)), "PAGE_OUT_OF_RANGE");
  assert.equal(code(q.getPage(NaN)), "PAGE_OUT_OF_RANGE");
  assert.equal(code(q.getAyatOfPage(-1)), "PAGE_OUT_OF_RANGE");
  assert.equal(code(q.getJuz(0)), "JUZ_OUT_OF_RANGE");
  assert.equal(code(q.getJuz(31)), "JUZ_OUT_OF_RANGE");
  assert.equal(code(q.getSurah(115)), "SURAH_OUT_OF_RANGE");
  assert.equal(code(q.getAyahPages(0, 1)), "SURAH_OUT_OF_RANGE");
  assert.equal(code(q.getAyahPages(1, 8)), "AYAH_OUT_OF_RANGE");
  assert.equal(code(q.getAyahPages(1, 0)), "AYAH_OUT_OF_RANGE");
  assert.equal(code(q.getRangeBetweenPages(10, 9)), "INVALID_PAGE_ORDER");
  assert.equal(code(q.getRangeBetweenPages(0, 9)), "PAGE_OUT_OF_RANGE");
});

test("line data is reported as available", () => {
  assert.equal(raw.meta.lineData, "available");
});

test("page lines: layout of pages 1, 2 and 300", () => {
  const l1 = val(q.getPageLines(1));
  assert.equal(l1.length, 8); // surah-name line + 7 ayah lines
  assert.equal(l1[0].kind, "surah_name");
  assert.equal(l1.filter((l) => l.kind === "ayah").length, 7);
  const l2 = val(q.getPageLines(2));
  assert.deepEqual(
    l2.slice(0, 2).map((l) => l.kind),
    ["surah_name", "basmallah"],
  );
  const l300 = val(q.getPageLines(300));
  assert.equal(l300.length, 15);
  assert.equal(l300.filter((l) => l.kind === "ayah").length, 15);
});

test("ayah lines: Fatiha and a multi-line ayah", () => {
  const a = val(q.getAyahLines(1, 1));
  assert.deepEqual(a, [{ page: 1, firstLine: 2, lastLine: 2, lineSpan: 1 }]);
  // every ayah has at least one segment; segment pages match getAyahPages
  for (const [s, c] of [
    [2, 282],
    [18, 54],
    [114, 6],
  ] as const) {
    const segs = val(q.getAyahLines(s, c));
    const pg = val(q.getAyahPages(s, c));
    assert.equal(segs[0].page, pg.firstPage);
    assert.equal(segs[segs.length - 1].page, pg.lastPage);
    for (const g of segs)
      assert.ok(g.lineSpan >= 1 && g.firstLine <= g.lastLine);
  }
  assert.ok(
    val(q.getAyahLines(2, 282)).reduce((n, g) => n + g.lineSpan, 0) >= 5,
  );
});

test("line errors", () => {
  assert.equal(q.getPageLines(0).ok, false);
  assert.equal(q.getAyahLines(1, 8).ok, false);
});

test("validator detects corrupted data", () => {
  const bad = structuredClone(raw);
  bad.pages[99].start.ayah += 1; // creates a gap
  assert.notDeepEqual(validateQuranData(bad), []);
  const short = structuredClone(raw);
  short.pages.pop();
  assert.notDeepEqual(validateQuranData(short), []);
  const badLine = structuredClone(raw);
  badLine.pages[299].lines[3].start!.word += 2; // a skipped word
  assert.notDeepEqual(validateQuranData(badLine), []);
});

test("ayah references contain only surah and ayah (no leaked word index)", () => {
  const list = val(q.getAyatOfPage(300));
  for (const a of list)
    assert.deepEqual(Object.keys(a).sort(), ["ayah", "surah"]);
  for (const e of val(q.getPageAyahEnds(300)))
    assert.deepEqual(Object.keys(e.ayah).sort(), ["ayah", "surah"]);
});
