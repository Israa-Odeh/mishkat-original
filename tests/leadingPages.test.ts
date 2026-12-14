// Half-page level: pages 1 and 2 (8 lines each) are one meeting each. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createQuran } from "../lib/quran/quran";
import type { RawQuranData } from "../lib/quran/types";
import { splitMemorization, splitRange } from "../lib/plan/splitMemorization";
import { buildPlan } from "../lib/plan/buildPlan";
import { LEVEL_QUOTA, type MemorizationLevel } from "../lib/plan/levels";

const raw = JSON.parse(
  readFileSync(
    new URL("../data/quran/quran-data.json", import.meta.url),
    "utf8",
  ),
) as RawQuranData;
const q = createQuran(raw);
const EPS = 1e-6;
const key = (s: {
  start: { surah: number; ayah: number };
  end: { surah: number; ayah: number };
}) => `${s.start.surah}:${s.start.ayah}-${s.end.surah}:${s.end.ayah}`;

function split(
  startPage: number,
  endPage: number,
  level: MemorizationLevel,
  perWeek = 3,
) {
  const r = splitMemorization(q, {
    startPage,
    endPage,
    level,
    meetingsPerWeek: perWeek,
  });
  assert.ok(r.ok, JSON.stringify(r));
  return r.ok ? r.value : (undefined as never);
}

test("page 1 alone is one meeting (Al-Fatiha 1-7)", () => {
  const p = split(1, 1, "half");
  assert.deepEqual(p.segments.map(key), ["1:1-1:7"]);
  assert.deepEqual(p.segments[0].pageParts, [
    { page: 1, fromQuarter: 0, toQuarter: 4 },
  ]);
});

test("page 2 alone is one meeting (Al-Baqarah 1-5)", () => {
  const p = split(2, 2, "half");
  assert.deepEqual(p.segments.map(key), ["2:1-2:5"]);
  assert.deepEqual(p.segments[0].pageParts, [
    { page: 2, fromQuarter: 0, toQuarter: 4 },
  ]);
});

test("pages 1-2 are two meetings, one per page", () => {
  const p = split(1, 2, "half");
  assert.deepEqual(p.segments.map(key), ["1:1-1:7", "2:1-2:5"]);
  assert.equal(p.segments[0].endPosition, 1);
  assert.equal(p.segments[1].endPosition, 2);
});

test("pages 1-5: pages 1 and 2 whole, then half pages from page 3", () => {
  const p = split(1, 5, "half");
  assert.deepEqual(p.segments.slice(0, 2).map(key), ["1:1-1:7", "2:1-2:5"]);
  assert.ok(
    Math.abs(p.segments[2].startPosition - 2) < EPS,
    "meeting 3 starts at the top of page 3",
  );
  assert.equal(p.segments.length, 2 + split(3, 5, "half").segments.length);
});

test("a range starting at page 2 keeps page 2 whole", () => {
  const p = split(2, 6, "half");
  assert.equal(key(p.segments[0]), "2:1-2:5");
  assert.equal(p.segments.length, 1 + split(3, 6, "half").segments.length);
});

test("from page 3 on, nothing changes: the rest of the plan equals the plan that starts at page 3", () => {
  for (const end of [3, 4, 5, 10, 40, 100, 300, 604]) {
    const whole = split(1, end, "half").segments.slice(2).map(key);
    assert.deepEqual(
      whole,
      split(3, end, "half").segments.map(key),
      `1-${end}`,
    );
    if (end >= 2)
      assert.deepEqual(
        split(2, end, "half").segments.slice(1).map(key),
        split(3, end, "half").segments.map(key),
        `2-${end}`,
      );
  }
});

test("ranges that do not touch pages 1-2 are identical to the plain split", () => {
  for (const [s, e] of [
    [3, 40],
    [10, 24],
    [400, 400],
    [600, 604],
    [100, 350],
  ] as const) {
    const withRule = split(s, e, "half");
    const plain = splitRange(q, {
      startPosition: s - 1,
      endPosition: e,
      quota: LEVEL_QUOTA.half,
      meetingsPerWeek: 3,
      surahAware: true, // the half level also follows the surah rules; only pages 1-2 are being compared here
    });
    assert.ok(plain.ok);
    if (plain.ok) assert.deepEqual(withRule.segments, plain.value.segments);
  }
});

test("other levels are untouched: pages 1 and 2 follow the plain split", () => {
  for (const level of ["one", "two", "four"] as const) {
    for (const [s, e] of [
      [1, 5],
      [1, 2],
      [2, 9],
      [1, 40],
    ] as const) {
      const viaLevel = split(s, e, level);
      const plain = splitRange(q, {
        startPosition: s - 1,
        endPosition: e,
        quota: LEVEL_QUOTA[level],
        meetingsPerWeek: 3,
      });
      assert.ok(plain.ok);
      if (plain.ok)
        assert.deepEqual(
          viaLevel.segments,
          plain.value.segments,
          `${level} ${s}-${e}`,
        );
    }
  }
});

test("the whole Quran: still an exact cover; two meetings fewer than the plain split for pages 1-2 and seven fewer in Juz Amma", () => {
  const withRule = split(1, 604, "half");
  const plain = splitRange(q, {
    startPosition: 0,
    endPosition: 604,
    quota: 0.5,
    meetingsPerWeek: 3,
  });
  assert.ok(plain.ok);
  if (!plain.ok) return;
  assert.equal(withRule.segments.length, plain.value.segments.length - 9);
  assert.equal(
    withRule.segments.reduce((n, s) => n + s.ayahCount, 0),
    6236,
  );
  assert.ok(
    Math.abs(withRule.segments.reduce((n, s) => n + s.length, 0) - 604) < 1e-5,
  );
});

test("the table shows pages 1 and 2 as whole pages", () => {
  const r = buildPlan(q, {
    startPage: 1,
    endPage: 5,
    level: "half",
    meetingsPerWeek: 3,
  });
  assert.ok(r.ok);
  if (!r.ok) return;
  const [a, b] = r.value.rows;
  assert.deepEqual(a.memorization, {
    start: { surah: "الفاتحة", ayah: 1 },
    end: { surah: "الفاتحة", ayah: 7 },
  });
  assert.equal(a.pages, "1");
  assert.deepEqual(b.memorization, {
    start: { surah: "البقرة", ayah: 1 },
    end: { surah: "البقرة", ayah: 5 },
  });
  assert.equal(b.pages, "2");
});

test("exams and near review still count pages 1 and 2 as whole pages", () => {
  const r = buildPlan(q, {
    startPage: 1,
    endPage: 30,
    level: "half",
    meetingsPerWeek: 3,
  });
  assert.ok(r.ok);
  if (!r.ok) return;
  const segs = r.value.memorization.segments;
  const rows = r.value.rows;
  const i = rows.findIndex((row) => row.kind === "exam");
  const k =
    rows.slice(0, i).filter((row) => row.kind === "memorization").length - 1; // segment just before the exam
  assert.ok(
    segs[k].endPosition >= 10 - EPS,
    "first exam is after the first 10 pages",
  );
  assert.ok(segs[k - 1].endPosition < 10 - EPS, "and not earlier");
  // near review of meeting 3 covers pages 1-2 in full (everything up to the previous meeting)
  assert.equal(r.value.nearReview[2]!.startPosition, 0);
  assert.equal(r.value.nearReview[2]!.endPosition, segs[1].endPosition);
});
