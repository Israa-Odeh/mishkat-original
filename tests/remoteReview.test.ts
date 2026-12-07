// Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createQuran, compareAyah } from "../lib/quran/quran";
import type { AyahRef, RawQuranData } from "../lib/quran/types";
import { collectUnits } from "../lib/plan/splitMemorization";
import {
  buildRemoteReview,
  verifyRemoteReview,
} from "../lib/plan/remoteReview";
import {
  distributeRemote,
  DEFAULT_REMOTE_CONFIG,
} from "../lib/plan/remoteDistribution";
import { buildPlan } from "../lib/plan/buildPlan";
import { buildPlanFromForm } from "../lib/plan/buildPlanFromForm";
import type { MemorizationLevel } from "../lib/plan/levels";
import type { PlanFormValues } from "../lib/planFormValidation";

const raw = JSON.parse(
  readFileSync(
    new URL("../data/quran/quran-data.json", import.meta.url),
    "utf8",
  ),
) as RawQuranData;
const q = createQuran(raw);
const same = (a: AyahRef, b: AyahRef) => compareAyah(a, b) === 0;
const near = (a: number, b: number, tol = 1e-6) => Math.abs(a - b) < tol;

function ayatOfPages(from: number, to: number): AyahRef[] {
  const list: AyahRef[] = [];
  for (let p = from; p <= to; p++) {
    const r = q.getPageAyahEnds(p);
    assert.ok(r.ok);
    list.push(...r.value.map((x) => x.ayah));
  }
  return list;
}

function remote(
  startPage: number,
  endPage: number,
  meetings: number,
  config?: { minPortionPages: number },
) {
  const r = buildRemoteReview(q, { startPage, endPage }, meetings, config);
  assert.ok(r.ok, JSON.stringify(r));
  return r.value;
}

/** One pass over the portions covers the range with no loss and no repeat, using the page data only. */
function assertFirstPassCoversRange(
  startPage: number,
  endPage: number,
  meetings: number,
  config?: { minPortionPages: number },
) {
  const plan = remote(startPage, endPage, meetings, config);
  const all = ayatOfPages(startPage, endPage);
  const covered: AyahRef[] = [];
  for (const p of plan.portions) {
    const i = all.findIndex((a) => same(a, p.start));
    const j = all.findIndex((a) => same(a, p.end));
    assert.ok(i >= 0 && j >= i);
    covered.push(...all.slice(i, j + 1));
  }
  assert.deepEqual(covered, all);
  assert.ok(
    near(
      plan.portions.reduce((n, p) => n + p.length, 0),
      endPage - startPage + 1,
    ),
  );
  return plan;
}

// ---- small range ------------------------------------------------------------------
test("small range: 2 pages over 60 meetings keeps portions meaningful and repeats whole cycles", () => {
  const plan = assertFirstPassCoversRange(100, 101, 60);
  assert.equal(plan.portions.length, 4); // 2 pages / 0.5 page minimum
  assert.equal(plan.entries.length, 60);
  assert.equal(plan.cycles, 15);
  plan.entries.forEach((e, i) => {
    assert.equal(e.portionIndex, (i % 4) + 1);
    assert.equal(e.cycle, Math.floor(i / 4) + 1);
  });
  // meetings 1-4 hit every portion exactly once
  assert.deepEqual(
    plan.entries.slice(0, 4).map((e) => e.portionIndex),
    [1, 2, 3, 4],
  );
});

// ---- large range ----------------------------------------------------------------------
test("large range: 100 pages over 20 meetings is a single pass, about 5 pages each", () => {
  const plan = assertFirstPassCoversRange(100, 199, 20);
  assert.equal(plan.portions.length, 20);
  assert.equal(plan.cycles, 1);
  for (const p of plan.portions)
    assert.ok(Math.abs(p.length - 5) < 0.6, `length ${p.length}`);
  assert.ok(plan.entries.every((e) => e.cycle === 1));
  assert.equal(new Set(plan.entries.map((e) => e.portionIndex)).size, 20); // no repeated portion
});

// ---- not divisible --------------------------------------------------------------------
test("range that does not divide evenly: balanced, ayah-aligned, nothing lost", () => {
  const plan = assertFirstPassCoversRange(100, 106, 4); // 7 pages / 4
  assert.equal(plan.portions.length, 4);
  for (const p of plan.portions)
    assert.ok(Math.abs(p.length - 1.75) < 0.4, `length ${p.length}`);
  const plan2 = assertFirstPassCoversRange(300, 312, 7); // 13 pages / 7
  assert.equal(plan2.portions.length, 7);
  for (const p of plan2.portions) assert.ok(Math.abs(p.length - 13 / 7) < 0.5);
});

test("range of 5 pages over 8 meetings: not divisible, portions stay at least half a page", () => {
  const plan = assertFirstPassCoversRange(50, 54, 8);
  assert.equal(plan.portions.length, 8);
  assert.ok(plan.portions.every((p) => p.length > 0.3));
});

// ---- configuration --------------------------------------------------------------------
test("the minimum portion is configurable", () => {
  const strict = assertFirstPassCoversRange(100, 109, 20, {
    minPortionPages: 2,
  });
  assert.equal(strict.portions.length, 5); // 10 pages / 2
  assert.equal(strict.cycles, 4);
  const none = assertFirstPassCoversRange(100, 109, 20, { minPortionPages: 0 });
  assert.equal(none.portions.length, 20);
  assert.equal(none.cycles, 1);
  assert.equal(DEFAULT_REMOTE_CONFIG.minPortionPages, 0.5);
});

test("fewer ayat than meetings: portions never exceed the number of ayat", () => {
  const plan = assertFirstPassCoversRange(604, 604, 60, { minPortionPages: 0 });
  assert.ok(plan.portions.length <= ayatOfPages(604, 604).length);
  assert.ok(plan.portions.every((p) => p.ayahCount >= 1));
});

// ---- continuing into exam meetings (task 6): any number of meetings works ---------------
test("works for any total number of meetings (exam meetings are added later)", () => {
  for (const n of [1, 2, 7, 30, 41, 60]) {
    const plan = assertFirstPassCoversRange(200, 220, n);
    assert.equal(plan.entries.length, n);
    plan.entries.forEach((e, i) => assert.equal(e.meetingNumber, i + 1));
  }
});

// ---- no ayah is split, all level ranges -------------------------------------------------
test("whole Quran over many meeting counts keeps every ayah whole", () => {
  for (const n of [1, 5, 60, 300]) assertFirstPassCoversRange(1, 604, n);
});

// ---- errors --------------------------------------------------------------------------------
test("invalid inputs return clear errors", () => {
  const code = (r: { ok: boolean; error?: { code: string } }) =>
    r.ok ? "OK" : r.error!.code;
  assert.equal(
    code(buildRemoteReview(q, { startPage: 0, endPage: 5 }, 10)),
    "RANGE_OUT_OF_BOUNDS",
  );
  assert.equal(
    code(buildRemoteReview(q, { startPage: 5, endPage: 605 }, 10)),
    "RANGE_OUT_OF_BOUNDS",
  );
  assert.equal(
    code(buildRemoteReview(q, { startPage: 9, endPage: 5 }, 10)),
    "RANGE_OUT_OF_BOUNDS",
  );
  assert.equal(
    code(buildRemoteReview(q, { startPage: 1.5, endPage: 5 }, 10)),
    "RANGE_OUT_OF_BOUNDS",
  );
  assert.equal(
    code(buildRemoteReview(q, { startPage: 1, endPage: 5 }, 0)),
    "INVALID_INPUT",
  );
  assert.equal(distributeRemote([], 5).ok, false);
  const units = collectUnits(q, 0, 3);
  assert.ok(units.ok);
  assert.equal(
    distributeRemote(units.value, 5, { minPortionPages: -1 }).ok,
    false,
  );
});

test("the internal check catches corruption", () => {
  const plan = remote(100, 120, 10);
  const units = collectUnits(q, 99, 120);
  assert.ok(units.ok);
  assert.deepEqual(verifyRemoteReview(plan, units.value, 10), []);
  const gap = {
    ...plan,
    portions: plan.portions.map((p, i) =>
      i === 3 ? { ...p, ayahCount: p.ayahCount - 1 } : p,
    ),
  };
  assert.notDeepEqual(verifyRemoteReview(gap, units.value, 10), []);
  const wrongEntry = {
    ...plan,
    entries: plan.entries.map((e, i) =>
      i === 2 ? { ...e, portionIndex: 9 } : e,
    ),
  };
  assert.notDeepEqual(verifyRemoteReview(wrongEntry, units.value, 10), []);
});

// ---- independence from the memorization and near-review columns ---------------------------------
for (const level of ["half", "one", "two", "four"] as MemorizationLevel[]) {
  test(`remote review does not change memorization or near review (${level})`, () => {
    const base = { startPage: 300, endPage: 330, level, meetingsPerWeek: 3 };
    const without = buildPlan(q, base);
    const withRemote = buildPlan(q, {
      ...base,
      remote: { startPage: 1, endPage: 40 },
    });
    assert.ok(without.ok && withRemote.ok);
    assert.equal(without.value.rows.length, withRemote.value.rows.length);
    without.value.rows.forEach((row, i) => {
      const other = withRemote.value.rows[i];
      assert.deepEqual(other.memorization, row.memorization);
      assert.deepEqual(other.nearReview, row.nearReview);
      assert.equal(other.pages, row.pages);
      assert.equal(other.meetingNumber, row.meetingNumber);
      assert.equal(other.weekNumber, row.weekNumber);
      assert.equal(row.remoteReview, null);
      assert.ok(other.remoteReview, `meeting ${i + 1} has remote review`);
    });
    assert.deepEqual(without.value.memorization, withRemote.value.memorization);
    assert.deepEqual(without.value.nearReview, withRemote.value.nearReview);
    assert.equal(without.value.remoteReview, null);
    assert.ok(withRemote.value.remoteReview);
  });
}

test("table rows show surah names and ayat for remote review", () => {
  const r = buildPlan(q, {
    startPage: 400,
    endPage: 402,
    level: "one",
    meetingsPerWeek: 3,
    remote: { startPage: 1, endPage: 2 },
  });
  assert.ok(r.ok);
  const first = r.value.rows[0].remoteReview;
  assert.deepEqual(first?.start, { surah: "الفاتحة", ayah: 1 });
  assert.ok(typeof first?.end.surah === "string" && first.end.ayah >= 1);
});

// ---- the form: disabled = no remote review at all --------------------------------------------------
test("form: disabled remote review builds nothing; enabled builds from the entered range", () => {
  const values: PlanFormValues = {
    studentName: "سارة",
    level: "one",
    meetings: 3,
    newStart: "300",
    newEnd: "304",
    remoteEnabled: false,
    remoteStart: "1",
    remoteEnd: "20",
    examMaterial: "x",
  };
  const off = buildPlanFromForm(q, values);
  assert.ok(off.ok);
  assert.equal(off.value.remoteReview, null);
  assert.ok(off.value.rows.every((r) => r.remoteReview === null));

  const on = buildPlanFromForm(q, { ...values, remoteEnabled: true });
  assert.ok(on.ok);
  assert.ok(on.value.remoteReview);
  assert.equal(on.value.remoteReview.startPage, 1);
  assert.equal(on.value.remoteReview.endPage, 20);
  assert.ok(on.value.rows.every((r) => r.remoteReview !== null));

  assert.equal(
    buildPlanFromForm(q, {
      ...values,
      remoteEnabled: true,
      remoteStart: "",
      remoteEnd: "",
    }).ok,
    false,
  );
  assert.equal(
    buildPlanFromForm(q, { ...values, remoteEnabled: true, remoteStart: "x" })
      .ok,
    false,
  );
});
