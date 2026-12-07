// Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createQuran } from "../lib/quran/quran";
import type { RawQuranData } from "../lib/quran/types";
import { buildPlan, type BuiltPlan } from "../lib/plan/buildPlan";
import {
  examTitle,
  ordinalWord,
  verifyExams,
  EXAM_PERIOD_PAGES,
} from "../lib/plan/exams";
import { buildTimeline, verifyTimeline } from "../lib/plan/timeline";
import { buildNearReview } from "../lib/plan/nearReview";
import type { MemorizationLevel } from "../lib/plan/levels";

const raw = JSON.parse(
  readFileSync(
    new URL("../data/quran/quran-data.json", import.meta.url),
    "utf8",
  ),
) as RawQuranData;
const q = createQuran(raw);
const near = (a: number, b: number, tol = 1e-6) => Math.abs(a - b) < tol;

function build(
  level: MemorizationLevel,
  startPage: number,
  pages: number,
  meetingsPerWeek = 3,
  remote?: { startPage: number; endPage: number },
): BuiltPlan {
  const r = buildPlan(q, {
    startPage,
    endPage: startPage + pages - 1,
    level,
    meetingsPerWeek,
    remote,
  });
  assert.ok(r.ok, JSON.stringify(r));
  return r.value;
}
const examRows = (p: BuiltPlan) => p.rows.filter((r) => r.kind === "exam");

// ---- how many exams, and where (the rules given by the project owner) ---------------------------
const CASES: [MemorizationLevel, number, number][] = [
  // level, pages memorized, expected number of exams
  ["half", 7, 1], // under 10 pages: only the final exam
  ["half", 10, 1], // exactly 10: the periodic exam is the final one, no duplicate
  ["half", 18, 2], // after 10, then the end
  ["half", 19, 2],
  ["half", 20, 2], // after 10, and the end (20) is the final one
  ["half", 29, 3], // after 10 and 20, then the end
  ["half", 30, 3],
  ["half", 36, 4], // after 10, 20, 30, then the end
  ["one", 12, 1], // under 20 pages: only the final exam
  ["one", 20, 1],
  ["one", 29, 2], // after the first juz (20), then the end
  ["one", 40, 2],
  ["one", 50, 3], // after 20 and 40, then the end
];
for (const [level, pages, expected] of CASES) {
  test(`${level}: ${pages} pages -> ${expected} exam(s)`, () => {
    const plan = build(level, 100, pages);
    assert.equal(plan.exams.length, expected);
    assert.equal(examRows(plan).length, expected);
    assert.equal(plan.summary.examsCount, expected);
    // the last meeting of the plan is always an exam
    assert.equal(plan.rows[plan.rows.length - 1].kind, "exam");
    // never two exams in a row with the same material
    for (let i = 1; i < plan.rows.length; i++)
      assert.ok(
        !(plan.rows[i].kind === "exam" && plan.rows[i - 1].kind === "exam"),
        `two exams in a row at ${i + 1}`,
      );
    // the periodic exams come after exactly period, 2 x period, ... pages
    const period = EXAM_PERIOD_PAGES[level]!;
    plan.exams.forEach((e, i) => {
      if (e.kind === "periodic")
        assert.ok(
          e.pages >= (i + 1) * period - 1e-6 && e.pages < (i + 1) * period + 1,
          `exam ${i + 1}: ${e.pages} pages`,
        );
    });
    assert.equal(plan.exams[plan.exams.length - 1].kind, "final");
    assert.ok(
      near(plan.exams[plan.exams.length - 1].pages, pages),
      "the last exam covers everything memorized",
    );
  });
}

test("half, 18 pages: the first exam comes right after the first 10 pages", () => {
  const plan = build("half", 300, 18);
  const e1 = plan.exams[0];
  assert.ok(near(e1.pages, 10));
  // 20 memorization meetings (half page each) come before it
  const idx = plan.rows.findIndex((r) => r.kind === "exam");
  assert.equal(idx, 20);
  assert.equal(plan.rows[idx].meetingNumber, 21);
});

test("one page, 29 pages: exam right after the 20th page, then the end", () => {
  const plan = build("one", 100, 29);
  const idx = plan.rows.findIndex((r) => r.kind === "exam");
  assert.equal(idx, 20);
  assert.ok(near(plan.exams[0].pages, 20));
  assert.ok(near(plan.exams[1].pages, 29));
});

// ---- the text: type clear, material in brackets, cumulative ------------------------------------------
test("exam text: 'الاختبار التجريبي الأول (من ... إلى ...)'", () => {
  const plan = build("half", 300, 18);
  const [first, second] = examRows(plan);
  assert.match(
    first.examMaterial!,
    /^الاختبار التجريبي الأول \(من .+ \d+ إلى .+ \d+\)$/,
  );
  assert.match(
    second.examMaterial!,
    /^الاختبار التجريبي الثاني \(من .+ \d+ إلى .+ \d+\)$/,
  );
  assert.equal(examTitle(3), "الاختبار التجريبي الثالث");
  assert.equal(examTitle(4), "الاختبار التجريبي الرابع");
  assert.equal(examTitle(25), "الاختبار التجريبي الخامس والعشرون");
  assert.equal(examTitle(100), "الاختبار التجريبي رقم 100");
});

test("material is cumulative: always from the start of the memorization to what has been memorized so far", () => {
  const plan = build("half", 300, 29);
  const memRows = plan.rows.filter((r) => r.kind === "memorization");
  const firstStart = memRows[0].memorization!.start;
  plan.rows.forEach((row, i) => {
    if (row.kind !== "exam") return;
    const before = plan.rows
      .slice(0, i)
      .filter((r) => r.kind === "memorization");
    const lastBefore = before[before.length - 1].memorization!;
    const expected = `(من ${firstStart.surah} ${firstStart.ayah} إلى ${lastBefore.end.surah} ${lastBefore.end.ayah})`;
    assert.ok(
      row.examMaterial!.endsWith(expected),
      `${row.examMaterial} / ${expected}`,
    );
  });
  // the first exam starts where the memorization starts (not at page 11)
  assert.ok(
    plan.exams.every(
      (e) =>
        e.start.surah === plan.memorization.segments[0].start.surah &&
        e.start.ayah === plan.memorization.segments[0].start.ayah,
    ),
  );
});

test("material never includes ayat that have not been memorized yet", () => {
  const plan = build("half", 300, 29);
  plan.exams.forEach((e) => {
    const seg = plan.memorization.segments[e.afterSegmentIndex];
    assert.ok(e.endPosition <= seg.endPosition + 1e-9);
    assert.ok(
      e.endPosition <=
        plan.memorization.segments[plan.memorization.segments.length - 1]
          .endPosition,
    );
  });
});

// ---- exam rows: no new memorization, no near review ------------------------------------------------------
test("exam meetings have no new memorization, no pages and no near review", () => {
  const plan = build("one", 100, 29);
  for (const r of examRows(plan)) {
    assert.equal(r.memorization, null);
    assert.equal(r.pages, null);
    assert.equal(r.nearReview, null);
    assert.ok(r.examMaterial);
  }
});

test("no memorization meeting is dropped because of an exam", () => {
  for (const [level, pages] of [
    ["half", 36],
    ["one", 50],
  ] as const) {
    const plan = build(level, 100, pages);
    const mem = plan.rows.filter((r) => r.kind === "memorization");
    assert.equal(mem.length, plan.memorization.segments.length);
    mem.forEach((r, i) => {
      const s = plan.memorization.segments[i];
      assert.equal(r.memorization!.start.ayah, s.start.ayah);
      assert.equal(r.memorization!.end.ayah, s.end.ayah);
    });
  }
});

test("near review is unaffected by exams (it follows the memorization only)", () => {
  const plan = build("half", 300, 29);
  const ref = buildNearReview(q, plan.memorization);
  assert.ok(ref.ok);
  plan.timeline.forEach((item, i) => {
    if (item.kind !== "memorization") return;
    const row = plan.rows[i];
    const e = ref.value[item.segmentIndex!];
    if (!e) return assert.equal(row.nearReview, null);
    assert.equal(row.nearReview?.start.ayah, e.start.ayah);
    assert.equal(row.nearReview?.end.ayah, e.end.ayah);
  });
});

// ---- numbering of meetings and weeks, with the exams counted -------------------------------------------------
for (let perWeek = 1; perWeek <= 7; perWeek++) {
  test(`numbering with exams, ${perWeek} meeting(s) per week`, () => {
    const plan = build("half", 300, 29, perWeek);
    assert.equal(plan.rows.length, 58 + 3); // 58 memorization meetings + 3 exams
    plan.rows.forEach((r, i) => {
      assert.equal(r.meetingNumber, i + 1);
      assert.equal(r.weekNumber, Math.ceil((i + 1) / perWeek));
    });
    assert.equal(plan.summary.meetingsCount, plan.rows.length);
  });
}

test("the memorization meeting after an exam is numbered one higher", () => {
  const plan = build("half", 300, 18);
  const examIdx = plan.rows.findIndex((r) => r.kind === "exam");
  assert.equal(plan.rows[examIdx - 1].meetingNumber, 20);
  assert.equal(plan.rows[examIdx].meetingNumber, 21);
  assert.equal(plan.rows[examIdx + 1].meetingNumber, 22);
  assert.equal(plan.rows[examIdx + 1].kind, "memorization");
});

// ---- remote review continues through the exam meetings ---------------------------------------------------------------
test("remote review continues in the exam meetings", () => {
  const plan = build("half", 300, 29, 3, { startPage: 1, endPage: 60 });
  assert.equal(plan.remoteReview?.entries.length, plan.rows.length);
  for (const r of plan.rows)
    assert.ok(r.remoteReview, `meeting ${r.meetingNumber} has remote review`);
  const without = build("half", 300, 29, 3);
  without.rows.forEach((r, i) => {
    assert.equal(r.remoteReview, null);
    assert.deepEqual(plan.rows[i].memorization, r.memorization);
    assert.deepEqual(plan.rows[i].nearReview, r.nearReview);
    assert.equal(plan.rows[i].kind, r.kind);
    assert.equal(plan.rows[i].examMaterial, r.examMaterial);
  });
});

// ---- internal checks ----------------------------------------------------------------------------------------------------------------
test("internal checks catch corrupted exams and timelines", () => {
  const plan = build("half", 300, 29);
  assert.deepEqual(verifyExams("half", plan.memorization, plan.exams), []);
  assert.deepEqual(
    verifyTimeline(
      plan.timeline,
      plan.memorization.segments.length,
      plan.exams,
      3,
    ),
    [],
  );

  const early = plan.exams.map((e, i) =>
    i === 0 ? { ...e, afterSegmentIndex: e.afterSegmentIndex - 2 } : e,
  );
  assert.notDeepEqual(verifyExams("half", plan.memorization, early), []);
  assert.notDeepEqual(
    verifyExams("half", plan.memorization, plan.exams.slice(0, -1)),
    [],
  ); // no final exam
  assert.notDeepEqual(
    verifyExams(
      "half",
      plan.memorization,
      plan.exams.filter((_, i) => i !== 1),
    ),
    [],
  ); // a period without exam

  const items = buildTimeline(plan.memorization.segments.length, plan.exams, 3);
  assert.notDeepEqual(
    verifyTimeline(
      items.slice(1),
      plan.memorization.segments.length,
      plan.exams,
      3,
    ),
    [],
  );
  assert.notDeepEqual(
    verifyTimeline(items, plan.memorization.segments.length, plan.exams, 4),
    [],
  );
});

test("a very large range stays consistent (half level, 100 pages)", () => {
  const plan = build("half", 100, 100, 5);
  assert.equal(plan.exams.length, 10); // every 10 pages; the last periodic one is the final exam
  assert.ok(near(plan.exams[9].pages, 100));
  assert.equal(plan.rows.length, 200 + 10);
});

test("ordinals in words for 1..99", () => {
  const expected: Record<number, string> = {
    1: "الأول",
    10: "العاشر",
    11: "الحادي عشر",
    12: "الثاني عشر",
    19: "التاسع عشر",
    20: "العشرون",
    21: "الحادي والعشرون",
    22: "الثاني والعشرون",
    30: "الثلاثون",
    31: "الحادي والثلاثون",
    45: "الخامس والأربعون",
    59: "التاسع والخمسون",
    60: "الستون",
    61: "الحادي والستون",
    70: "السبعون",
    88: "الثامن والثمانون",
    90: "التسعون",
    99: "التاسع والتسعون",
  };
  for (const [n, w] of Object.entries(expected))
    assert.equal(ordinalWord(Number(n)), w, n);
  const all = new Set<string>();
  for (let n = 1; n <= 99; n++) {
    const w = ordinalWord(n);
    assert.ok(w && !/\d/.test(w), String(n));
    all.add(w!);
  }
  assert.equal(all.size, 99, "every ordinal is distinct");
  for (const bad of [0, -1, 100, 1.5, NaN])
    assert.equal(ordinalWord(bad), null);
});

test("the largest plan (61 exams) never shows digits in exam names", () => {
  const p = build("half", 1, 601);
  assert.equal(p.exams.length, 61);
  for (const r of p.rows)
    if (r.kind === "exam")
      assert.ok(
        !/الاختبار التجريبي رقم/.test(r.examMaterial!),
        r.examMaterial!,
      );
});
