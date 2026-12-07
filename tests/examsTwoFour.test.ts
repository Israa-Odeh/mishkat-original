// Run: npm test
// Trial exams for the two-page and four-page levels: after every 20 pages, and the last meeting is an exam.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createQuran } from "../lib/quran/quran";
import type { RawQuranData } from "../lib/quran/types";
import { buildPlan, type BuiltPlan } from "../lib/plan/buildPlan";
import { EXAM_PERIOD_PAGES, verifyExams } from "../lib/plan/exams";
import { verifyTimeline } from "../lib/plan/timeline";
import type { MemorizationLevel } from "../lib/plan/levels";

const raw = JSON.parse(
  readFileSync(
    new URL("../data/quran/quran-data.json", import.meta.url),
    "utf8",
  ),
) as RawQuranData;
const q = createQuran(raw);
const near = (a: number, b: number, tol = 1e-6) => Math.abs(a - b) < tol;
type Lv = Extract<MemorizationLevel, "two" | "four">;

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

test("the period is 20 pages for the page, two-page and four-page levels, 10 for half a page", () => {
  assert.deepEqual(EXAM_PERIOD_PAGES, { half: 10, one: 20, two: 20, four: 20 });
});

// pages memorized -> expected number of exams (periodic ones + the final one)
const CASES: [Lv, number, number][] = [
  ["two", 5, 1], // under 20 pages: only the final exam
  ["two", 20, 1], // exactly 20: the periodic exam is the final one
  ["two", 24, 2],
  ["two", 29, 2],
  ["two", 40, 2],
  ["two", 45, 3],
  ["two", 60, 3],
  ["four", 8, 1],
  ["four", 20, 1],
  ["four", 21, 2],
  ["four", 40, 2],
  ["four", 41, 3],
  ["four", 100, 5],
];
for (const [level, pages, expected] of CASES) {
  for (const start of [1, 30, 300, 560]) {
    if (start + pages - 1 > 604) continue;
    test(`${level}: ${pages} pages from page ${start} -> ${expected} exam(s)`, () => {
      const plan = build(level, start, pages);
      assert.equal(plan.exams.length, expected);
      assert.equal(plan.summary.examsCount, expected);
      assert.equal(plan.rows.filter((r) => r.kind === "exam").length, expected);
      // the last meeting is an exam, and it covers everything memorized
      const lastRow = plan.rows[plan.rows.length - 1];
      assert.equal(lastRow.kind, "exam");
      assert.ok(near(plan.exams[plan.exams.length - 1].pages, pages));
      // periodic exams fall exactly at 20, 40, ... pages (a meeting ends exactly there): no extra pages
      plan.exams.forEach((e, i) => {
        if (e.kind === "periodic")
          assert.ok(near(e.pages, (i + 1) * 20), `exam ${i + 1}: ${e.pages}`);
      });
      // never two exams in a row
      for (let i = 1; i < plan.rows.length; i++)
        assert.ok(
          !(plan.rows[i].kind === "exam" && plan.rows[i - 1].kind === "exam"),
        );
      // internal checks
      assert.deepEqual(verifyExams(level, plan.memorization, plan.exams), []);
      assert.deepEqual(
        verifyTimeline(
          plan.timeline,
          plan.memorization.segments.length,
          plan.exams,
          3,
        ),
        [],
      );
    });
  }
}

test("four pages, 41 pages: exams after 5 meetings x 4 = 20 pages, 40 pages, and the end", () => {
  const plan = build("four", 1, 41);
  const idx = plan.rows
    .map((r, i) => (r.kind === "exam" ? i : -1))
    .filter((i) => i >= 0);
  assert.deepEqual(idx, [5, 11, 13]); // 5 meetings, exam, 5 meetings, exam, 1 meeting (1 page), exam
  assert.deepEqual(
    plan.rows.map((r) => r.meetingNumber),
    plan.rows.map((_, i) => i + 1),
  );
});

test("two pages, 45 pages: exams after 10 meetings, 20 meetings and the end", () => {
  const plan = build("two", 1, 45);
  const idx = plan.rows
    .map((r, i) => (r.kind === "exam" ? i : -1))
    .filter((i) => i >= 0);
  assert.deepEqual(idx, [10, 21, 25]); // 10 meetings, exam, 10, exam, 3 meetings (2+2+1 pages), exam
});

test("exam text and cumulative material for the two- and four-page levels", () => {
  for (const level of ["two", "four"] as const) {
    const plan = build(level, 100, 45);
    const memRows = plan.rows.filter((r) => r.kind === "memorization");
    const first = memRows[0].memorization!.start;
    plan.rows.forEach((row, i) => {
      if (row.kind !== "exam") return;
      const before = plan.rows
        .slice(0, i)
        .filter((r) => r.kind === "memorization");
      const last = before[before.length - 1].memorization!.end;
      assert.match(
        row.examMaterial!,
        /^الاختبار التجريبي (الأول|الثاني|الثالث) \(من .+ \d+ إلى .+ \d+\)$/,
      );
      assert.ok(
        row.examMaterial!.endsWith(
          `(من ${first.surah} ${first.ayah} إلى ${last.surah} ${last.ayah})`,
        ),
        row.examMaterial!,
      );
    });
    const names = plan.rows
      .filter((r) => r.kind === "exam")
      .map((r) => r.examMaterial!.split(" (")[0]);
    assert.deepEqual(names, [
      "الاختبار التجريبي الأول",
      "الاختبار التجريبي الثاني",
      "الاختبار التجريبي الثالث",
    ]);
  }
});

test("exam meetings have no memorization or near review; nothing memorized is dropped", () => {
  for (const level of ["two", "four"] as const) {
    const plan = build(level, 100, 45);
    for (const r of plan.rows.filter((x) => x.kind === "exam")) {
      assert.equal(r.memorization, null);
      assert.equal(r.nearReview, null);
      assert.equal(r.pages, null);
    }
    assert.equal(
      plan.rows.filter((r) => r.kind === "memorization").length,
      plan.memorization.segments.length,
    );
  }
});

for (let perWeek = 1; perWeek <= 7; perWeek++) {
  test(`numbering with exams, two-page level, ${perWeek} per week`, () => {
    const plan = build("two", 1, 45, perWeek);
    assert.equal(plan.rows.length, 23 + 3);
    plan.rows.forEach((r, i) => {
      assert.equal(r.meetingNumber, i + 1);
      assert.equal(r.weekNumber, Math.ceil((i + 1) / perWeek));
    });
  });
}

test("remote review continues in the exam meetings (two- and four-page levels)", () => {
  for (const level of ["two", "four"] as const) {
    const plan = build(level, 100, 45, 3, { startPage: 1, endPage: 80 });
    assert.equal(plan.remoteReview?.entries.length, plan.rows.length);
    for (const r of plan.rows) assert.ok(r.remoteReview);
    const without = build(level, 100, 45, 3);
    without.rows.forEach((r, i) => {
      assert.deepEqual(plan.rows[i].memorization, r.memorization);
      assert.deepEqual(plan.rows[i].nearReview, r.nearReview);
      assert.equal(plan.rows[i].examMaterial, r.examMaterial);
    });
  }
});

test("the half-page and one-page levels are unchanged", () => {
  assert.equal(build("half", 100, 29).exams.length, 3);
  assert.equal(build("one", 100, 29).exams.length, 2);
});
