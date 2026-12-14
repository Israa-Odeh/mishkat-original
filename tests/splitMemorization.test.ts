// Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createQuran, compareAyah } from "../lib/quran/quran";
import type { RawQuranData } from "../lib/quran/types";
import { splitMemorization, splitRange } from "../lib/plan/splitMemorization";
import { formatPages, partLabel } from "../lib/plan/formatPages";
import { buildPlan } from "../lib/plan/buildPlan";
import { buildPlanFromForm } from "../lib/plan/buildPlanFromForm";
import { LEVEL_QUOTA, type MemorizationLevel } from "../lib/plan/levels";
import type { MemorizationPlan } from "../lib/plan/types";
import type { PlanFormValues } from "../lib/planFormValidation";

const raw = JSON.parse(
  readFileSync(
    new URL("../data/quran/quran-data.json", import.meta.url),
    "utf8",
  ),
) as RawQuranData;
const q = createQuran(raw);
const LEVELS: MemorizationLevel[] = ["half", "one", "two", "four"];

function plan(
  startPage: number,
  endPage: number,
  level: MemorizationLevel,
  meetingsPerWeek = 3,
): MemorizationPlan {
  const r = splitMemorization(q, {
    startPage,
    endPage,
    level,
    meetingsPerWeek,
  });
  assert.ok(r.ok, JSON.stringify(r));
  return r.value;
}

/** Every ayah of [from,to] pages, in order, from the page data (independent of the engine). */
function ayatOfPages(from: number, to: number) {
  const list = [];
  for (let p = from; p <= to; p++) {
    const r = q.getPageAyahEnds(p);
    assert.ok(r.ok);
    list.push(...r.value.map((e) => e.ayah));
  }
  return list;
}

/** Segments cover the range exactly: no loss, no repeat, no overrun, whole ayat only. */
function assertExactCover(p: MemorizationPlan, from: number, to: number) {
  const expected = ayatOfPages(from, to);
  const covered: { surah: number; ayah: number }[] = [];
  for (const s of p.segments) {
    // walk from s.start to s.end through the expected list
    const i = expected.findIndex((a) => compareAyah(a, s.start) === 0);
    const j = expected.findIndex((a) => compareAyah(a, s.end) === 0);
    assert.ok(i >= 0 && j >= i, `segment ${s.meetingNumber} outside the range`);
    covered.push(...expected.slice(i, j + 1));
  }
  assert.deepEqual(covered, expected);
  assert.ok(
    Math.abs(p.segments.reduce((n, s) => n + s.length, 0) - (to - from + 1)) <
      1e-6,
  );
}

// ---- the four levels ------------------------------------------------------
for (const level of LEVELS) {
  test(`level ${level}: exact cover of pages 10-24`, () => {
    const p = plan(10, 24, level);
    assertExactCover(p, 10, 24);
    assert.equal(p.rangeSnapped, false);
    // the number of meetings is ceil(range / quota)
    assert.equal(p.segments.length, Math.ceil(15 / LEVEL_QUOTA[level] - 1e-7));
  });
}

test("level one: 5 whole pages = 5 meetings, each one page (ayah-aligned)", () => {
  const p = plan(300, 304, "one");
  assert.equal(p.segments.length, 5);
  for (const s of p.segments)
    assert.ok(Math.abs(s.length - 1) < 0.2, `length ${s.length}`);
});

test("level four: first meeting covers about four pages", () => {
  const p = plan(50, 61, "four");
  assert.equal(p.segments.length, 3);
  assert.ok(Math.abs(p.segments[0].length - 4) < 0.3);
});

// ---- the user's worked examples (half page) --------------------------------
const key = (s: {
  start: { surah: number; ayah: number };
  end: { surah: number; ayah: number };
}) => `${s.start.surah}:${s.start.ayah}-${s.end.surah}:${s.end.ayah}`;
for (const [page, expected, cutQuarter] of [
  [400, ["29:31-29:34", "29:35-29:38"], 2],
  [404, ["29:64-29:67", "29:68-30:5"], 2],
  [600, ["100:6-100:11", "101:1-102:8"], 1],
  [502, ["45:33-45:37", "46:1-46:5"], 2],
  [235, ["11:118-11:123", "12:1-12:4"], 2],
  [591, ["86:1-86:17", "87:1-87:10"], 3],
] as const) {
  test(`half page: page ${page} splits as shown to the user`, () => {
    const p = plan(page, page, "half");
    assert.deepEqual(p.segments.map(key), expected);
    assert.deepEqual(p.segments[0].pageParts, [
      { page, fromQuarter: 0, toQuarter: cutQuarter },
    ]);
    assert.deepEqual(p.segments[1].pageParts, [
      { page, fromQuarter: cutQuarter, toQuarter: 4 },
    ]);
  });
}

// ---- surah-aware cuts at the half-page level (see "تقسيم نصف الصفحة عند التقاء السور") ----
/** For every page where two or more surahs meet: the last ayah of its first half ("surah:ayah"). */
const FIRST_HALF_END: ReadonlyArray<readonly [number, string]> = [
  [106, "4:176"],
  [221, "10:109"],
  [235, "11:123"],
  [255, "14:3"],
  [267, "15:99"],
  [293, "17:110"],
  [312, "20:5"],
  [359, "24:63"],
  [385, "27:93"],
  [396, "28:88"],
  [404, "29:67"],
  [434, "34:54"],
  [440, "36:7"],
  [458, "39:2"],
  [467, "40:5"],
  [489, "43:4"],
  [502, "45:37"],
  [515, "48:29"],
  [520, "50:40"],
  [523, "51:60"],
  [528, "53:58"],
  [531, "55:7"],
  [534, "55:78"],
  [537, "56:89"],
  [545, "58:22"],
  [551, "60:13"],
  [554, "62:11"],
  [564, "67:30"],
  [566, "68:49"],
  [568, "69:52"],
  [570, "71:3"],
  [575, "73:20"],
  [577, "74:56"],
  [578, "75:36"],
  [580, "76:31"],
  [583, "78:40"],
  [586, "81:14"],
];

test("half page: the pages before Juz Amma where surahs meet are cut as in the approved table (Juz Amma has its own table: juzAmma.test.ts)", () => {
  const p = plan(1, 604, "half");
  const ends = new Set(p.segments.map((s) => `${s.end.surah}:${s.end.ayah}`));
  for (const [page, cut] of FIRST_HALF_END)
    assert.ok(ends.has(cut), `page ${page}: expected a cut after ${cut}`);
});

test("half page: no meeting ends with only ayah 1 of a new surah (whole Quran)", () => {
  const p = plan(1, 604, "half");
  for (const s of p.segments)
    if (s.end.ayah === 1) {
      const surah = q.getSurah(s.end.surah);
      assert.ok(surah.ok);
      assert.equal(
        surah.value.versesCount,
        1,
        `meeting ${s.meetingNumber} ends at ${s.end.surah}:1`,
      );
    }
});

test("half page: a short surah (half a page or less) is never split (whole Quran)", () => {
  // the 20 surahs of half a page or less: 93, 94, 95, 97 and 99 to 114
  const SHORT = [
    93, 94, 95, 97, 99, 100, 101, 102, 103, 104, 105, 106, 107, 108, 109, 110,
    111, 112, 113, 114,
  ];
  const p = plan(1, 604, "half");
  for (const s of p.segments) {
    if (!SHORT.includes(s.end.surah)) continue;
    const surah = q.getSurah(s.end.surah);
    assert.ok(surah.ok);
    assert.equal(
      s.end.ayah,
      surah.value.versesCount,
      `meeting ${s.meetingNumber} cuts inside surah ${s.end.surah}`,
    );
  }
});

test("half page: other levels are not affected by the surah rules", () => {
  for (const level of ["one", "two", "four"] as const) {
    const viaLevel = plan(1, 604, level);
    const r = splitRange(q, {
      startPosition: 0,
      endPosition: 604,
      quota: LEVEL_QUOTA[level],
      meetingsPerWeek: 3,
    });
    assert.ok(r.ok);
    assert.deepEqual(viaLevel.segments, r.value.segments, level);
  }
});

// ---- a surah that ends within two lines of the next page is finished by the previous meeting ----
const TAIL_FINISHED: ReadonlyArray<readonly [number, string, string]> = [
  [255, "13:43", "14:1"],
  [467, "39:75", "40:1"],
  [586, "80:42", "81:1"],
  [589, "83:36", "84:1"],
  [590, "84:25", "85:1"],
  [593, "88:26", "89:1"],
  [595, "90:20", "91:1"],
];
for (const [page, endsAt, nextStart] of TAIL_FINISHED) {
  test(`half page: page ${page}: the previous surah is finished before the new one starts`, () => {
    const p = plan(1, 604, "half");
    const i = p.segments.findIndex(
      (s) => `${s.end.surah}:${s.end.ayah}` === endsAt,
    );
    assert.ok(i >= 0, `no meeting ends at ${endsAt}`);
    const next = p.segments[i + 1].start;
    assert.equal(`${next.surah}:${next.ayah}`, nextStart);
  });
}

// after the tail of a surah moves a cut past the page boundary, the next two meetings share what is left evenly
const REBALANCED: ReadonlyArray<readonly [string, string, string, string]> = [
  ["13:43", "14:1-14:3", "14:4-14:5", "0.45 / 0.39"],
  ["39:75", "40:1-40:5", "40:6-40:7", "0.49 / 0.36"],
];
for (const [tail, first, second, loads] of REBALANCED) {
  test(`half page: after ${tail} the next two meetings are ${first} and ${second} (${loads})`, () => {
    const p = plan(1, 604, "half");
    const i = p.segments.findIndex(
      (s) => `${s.end.surah}:${s.end.ayah}` === tail,
    );
    assert.ok(i >= 0);
    const label = (n: number) => {
      const s = p.segments[i + n];
      return `${s.start.surah}:${s.start.ayah}-${s.end.surah}:${s.end.ayah}`;
    };
    assert.equal(label(1), first);
    assert.equal(label(2), second);
    assert.equal(
      `${p.segments[i + 1].length.toFixed(2)} / ${p.segments[i + 2].length.toFixed(2)}`,
      loads,
    );
  });
}

test("half page: no page opens a meeting with one or two stray lines of the previous surah (whole Quran)", () => {
  const SHORT = [
    93, 94, 95, 97, 99, 100, 101, 102, 103, 104, 105, 106, 107, 108, 109, 110,
    111, 112, 113, 114,
  ];
  const p = plan(1, 604, "half");
  const ends = new Set(p.segments.map((s) => `${s.end.surah}:${s.end.ayah}`));
  // found independently from the page lines
  const lastSurahOf = (page: number) => {
    const lines = q.getPageLines(page);
    assert.ok(lines.ok);
    const ay = lines.value.filter((l) => l.kind === "ayah");
    return ay[ay.length - 1].end!.surah;
  };
  let checked = 0;
  for (let page = 2; page <= 604; page++) {
    const r = q.getPageLines(page);
    assert.ok(r.ok);
    const ay = r.value.filter((l) => l.kind === "ayah");
    const surah = ay[0].start!.surah;
    if (surah !== lastSurahOf(page - 1) || SHORT.includes(surah)) continue;
    let n = 0;
    while (n < ay.length && ay[n].start!.surah === surah) n++;
    if (n === ay.length || n > 2) continue;
    checked++;
    const tailEnd = ay[n - 1].end!;
    assert.ok(
      ends.has(`${tailEnd.surah}:${tailEnd.ayah}`),
      `page ${page}: a meeting should end at ${tailEnd.surah}:${tailEnd.ayah}`,
    );
  }
  assert.equal(checked, 7);
});

// ---- a range ending at half a page -----------------------------------------
test("range that ends at half a page (end position 3.5)", () => {
  const r = splitRange(q, {
    startPosition: 2,
    endPosition: 3.5,
    quota: 1,
    meetingsPerWeek: 2,
  });
  assert.ok(r.ok);
  const p = r.value;
  assert.equal(p.segments.length, 2); // 1.5 pages at 1 page per meeting
  assert.ok(
    Math.abs(p.endPosition - 3.5) < 0.1,
    "snapped to the nearest ayah end",
  );
  const last = p.segments[p.segments.length - 1];
  assert.ok(last.length < 1, "last meeting is shorter");
  // contiguous ayat
  const all = ayatOfPages(3, 4);
  const lastIdx = all.findIndex((a) => compareAyah(a, last.end) === 0);
  assert.ok(
    lastIdx >= 0 && lastIdx < all.length - 1,
    "ends before the end of page 4",
  );
});

// ---- a range not divisible by the quota ------------------------------------
test("range not divisible by the quota: last meeting is smaller", () => {
  const p = plan(100, 106, "two"); // 7 pages / 2 -> 4 meetings
  assert.equal(p.segments.length, 4);
  assert.ok(p.segments[3].length < p.segments[0].length);
  assertExactCover(p, 100, 106);
});

test("range shorter than the quota gives one meeting", () => {
  const p = plan(100, 101, "four");
  assert.equal(p.segments.length, 1);
  assert.ok(Math.abs(p.segments[0].length - 2) < 1e-6);
});

// ---- no ayah is ever split --------------------------------------------------
test("no ayah is split, for every level over a wide range", () => {
  for (const level of LEVELS) {
    for (const [a, b] of [
      [1, 604],
      [2, 50],
      [77, 78],
      [200, 233],
      [585, 604],
    ] as const) {
      const p = plan(a, b, level, 5);
      assertExactCover(p, a, b);
      for (const s of p.segments) assert.ok(s.ayahCount >= 1);
    }
  }
});

test("a very long ayah (2:282) is kept whole and flagged when it exceeds the quota", () => {
  const pages = q.getAyahPages(2, 282);
  assert.ok(pages.ok);
  const p = plan(pages.value.firstPage, pages.value.lastPage, "half");
  assertExactCover(p, pages.value.firstPage, pages.value.lastPage);
  const seg = p.segments.find(
    (s) =>
      compareAyah(s.start, { surah: 2, ayah: 282 }) === 0 &&
      compareAyah(s.end, { surah: 2, ayah: 282 }) === 0,
  );
  assert.ok(seg, "2:282 sits alone in its meeting");
  assert.equal(seg.exceedsQuota, seg.length > 0.5);
});

// ---- numbering of meetings and weeks (1..7 meetings per week) ---------------
for (let perWeek = 1; perWeek <= 7; perWeek++) {
  test(`numbering with ${perWeek} meetings per week`, () => {
    const p = plan(10, 24, "half", perWeek); // 30 meetings
    assert.equal(p.segments.length, 30);
    p.segments.forEach((s, i) => {
      assert.equal(s.meetingNumber, i + 1);
      assert.equal(s.weekNumber, Math.floor(i / perWeek) + 1);
    });
    assert.equal(p.segments[0].weekNumber, 1);
    assert.equal(p.segments[perWeek - 1].weekNumber, 1);
    assert.equal(p.segments[perWeek].weekNumber, 2);
  });
}

// ---- input errors -----------------------------------------------------------
test("invalid inputs return clear errors", () => {
  const code = (r: { ok: boolean; error?: { code: string } }) =>
    r.ok ? "OK" : r.error!.code;
  assert.equal(
    code(
      splitMemorization(q, {
        startPage: 0,
        endPage: 5,
        level: "one",
        meetingsPerWeek: 3,
      }),
    ),
    "RANGE_OUT_OF_BOUNDS",
  );
  assert.equal(
    code(
      splitMemorization(q, {
        startPage: 5,
        endPage: 605,
        level: "one",
        meetingsPerWeek: 3,
      }),
    ),
    "RANGE_OUT_OF_BOUNDS",
  );
  assert.equal(
    code(
      splitMemorization(q, {
        startPage: 9,
        endPage: 5,
        level: "one",
        meetingsPerWeek: 3,
      }),
    ),
    "RANGE_OUT_OF_BOUNDS",
  );
  assert.equal(
    code(
      splitMemorization(q, {
        startPage: 1.5,
        endPage: 5,
        level: "one",
        meetingsPerWeek: 3,
      }),
    ),
    "RANGE_OUT_OF_BOUNDS",
  );
  assert.equal(
    code(
      splitMemorization(q, {
        startPage: 1,
        endPage: 5,
        level: "one",
        meetingsPerWeek: 0,
      }),
    ),
    "INVALID_INPUT",
  );
  assert.equal(
    code(
      splitMemorization(q, {
        startPage: 1,
        endPage: 5,
        level: "one",
        meetingsPerWeek: 8,
      }),
    ),
    "INVALID_INPUT",
  );
  assert.equal(
    code(
      splitMemorization(q, {
        startPage: 1,
        endPage: 5,
        level: "nope" as MemorizationLevel,
        meetingsPerWeek: 3,
      }),
    ),
    "INVALID_INPUT",
  );
  assert.equal(
    code(
      splitRange(q, {
        startPosition: 0,
        endPosition: 1,
        quota: 0,
        meetingsPerWeek: 3,
      }),
    ),
    "INVALID_INPUT",
  );
});

// ---- the full Quran and the whole table -------------------------------------
test("whole Quran at every level is consistent", () => {
  for (const level of LEVELS) {
    const p = plan(1, 604, level, 7);
    assertExactCover(p, 1, 604);
  }
});

test("pages 1-2 (8-line pages) are handled", () => {
  const p = plan(1, 2, "half");
  assertExactCover(p, 1, 2);
  assert.equal(p.segments[0].start.surah, 1);
});

// ---- page-part text ---------------------------------------------------------
test("page text", () => {
  assert.equal(
    formatPages([
      { page: 404, fromQuarter: 2, toQuarter: 4 },
      { page: 405, fromQuarter: 0, toQuarter: 2 },
    ]),
    "404 (النصف الثاني) و405 (النصف الأول)",
  );
  assert.equal(
    formatPages([
      { page: 12, fromQuarter: 0, toQuarter: 4 },
      { page: 13, fromQuarter: 0, toQuarter: 4 },
      { page: 14, fromQuarter: 0, toQuarter: 4 },
    ]),
    "12 - 14",
  );
  assert.equal(formatPages([{ page: 7, fromQuarter: 0, toQuarter: 4 }]), "7");
  assert.equal(
    partLabel({ page: 1, fromQuarter: 1, toQuarter: 3 }),
    "النصف الأوسط",
  );
});

test("buildPlan produces table rows with surah names, pages and empty review columns", () => {
  const r = buildPlan(q, {
    startPage: 400,
    endPage: 400,
    level: "half",
    meetingsPerWeek: 2,
  });
  assert.ok(r.ok);
  const [a, b] = r.value.rows;
  assert.deepEqual(a.memorization, {
    start: { surah: "العنكبوت", ayah: 31 },
    end: { surah: "العنكبوت", ayah: 34 },
  });
  assert.equal(a.pages, "400 (النصف الأول)");
  assert.equal(b.pages, "400 (النصف الثاني)");
  assert.equal(a.nearReview, null);
  assert.equal(a.remoteReview, null);
  assert.equal(a.kind, "memorization");
  // the two memorization meetings plus the final trial exam
  assert.equal(r.value.rows.length, 3);
  assert.equal(r.value.rows[2].kind, "exam");
  assert.deepEqual(r.value.summary, {
    totalPages: 1,
    meetingsCount: 3,
    examsCount: 1,
  });
});

test("buildPlanFromForm reads the form values", () => {
  const values: PlanFormValues = {
    studentName: "سارة",
    level: "one",
    meetings: 3,
    newStart: "300",
    newEnd: "304",
    remoteEnabled: false,
    remoteStart: "",
    remoteEnd: "",
    examMaterial: "x",
  };
  const r = buildPlanFromForm(q, values);
  assert.ok(r.ok);
  assert.equal(r.value.summary.totalPages, 5);
  assert.equal(r.value.rows.length, 6); // 5 memorization meetings + the final trial exam
  assert.equal(
    r.value.rows.filter((row) => row.kind === "memorization").length,
    5,
  );
  assert.equal(buildPlanFromForm(q, { ...values, level: null }).ok, false);
  assert.equal(buildPlanFromForm(q, { ...values, newStart: "abc" }).ok, false);
});

test("end positions agree with the line data (page 400: ayah 34 ends at about 0.53)", () => {
  const r = q.getPageAyahEnds(400);
  assert.ok(r.ok);
  const a34 = r.value.find((e) => e.ayah.ayah === 34)!;
  assert.ok(Math.abs(a34.endPosition - 399 - 0.533) < 0.001);
  assert.equal(r.value[r.value.length - 1].endPosition, 400);
});

test("positions count ayah lines only: surah-name and basmallah lines are not part of the measure", () => {
  // Page 558 opens with the surah-name and basmallah lines of at-Talaq; they must not move any ayah end.
  const page = q.getPageLines(558);
  assert.ok(page.ok);
  const ayahLines = page.value.filter((l) => l.kind === "ayah");
  assert.ok(ayahLines.length < page.value.length); // the page does have header lines
  const r = q.getPageAyahEnds(558);
  assert.ok(r.ok);
  const first = r.value[0];
  // ordinal (among ayah lines only) of the last line of the first ayah
  const ordinal =
    ayahLines.findLastIndex(
      (l) =>
        l.end?.surah === first.ayah.surah && l.end?.ayah === first.ayah.ayah,
    ) + 1;
  assert.ok(ordinal >= 1);
  const pos = (first.endPosition - 557) * ayahLines.length;
  assert.ok(pos > ordinal - 1 - 1e-9 && pos <= ordinal + 1e-9);
  assert.equal(r.value[r.value.length - 1].endPosition, 558);
});

test("al-Fatiha: its basmallah is ayah 1, so it is counted as a line (page 1 has 7 ayah lines)", () => {
  const page = q.getPageLines(1);
  assert.ok(page.ok);
  assert.equal(page.value.filter((l) => l.kind === "ayah").length, 7);
  assert.equal(page.value.filter((l) => l.kind === "basmallah").length, 0);
  const r = q.getPageAyahEnds(1);
  assert.ok(r.ok);
  const a1 = r.value.find((e) => e.ayah.ayah === 1)!;
  assert.ok(Math.abs(a1.endPosition - 1 / 7) < 1e-9); // the first of 7 ayah lines
  assert.equal(r.value[r.value.length - 1].endPosition, 1);
});
