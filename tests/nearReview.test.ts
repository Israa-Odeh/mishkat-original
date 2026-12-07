// Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createQuran, compareAyah } from "../lib/quran/quran";
import type { AyahRef, RawQuranData } from "../lib/quran/types";
import { splitMemorization, collectUnits } from "../lib/plan/splitMemorization";
import {
  buildNearReview,
  verifyNearReview,
  NEAR_REVIEW_WINDOW_PAGES,
  type NearReviewEntry,
} from "../lib/plan/nearReview";
import { buildPlan } from "../lib/plan/buildPlan";
import type { MemorizationLevel } from "../lib/plan/levels";

const raw = JSON.parse(
  readFileSync(
    new URL("../data/quran/quran-data.json", import.meta.url),
    "utf8",
  ),
) as RawQuranData;
const q = createQuran(raw);
const LEVELS: MemorizationLevel[] = ["half", "one", "two", "four"];
const near = (a: number, b: number, tol = 1e-6) => Math.abs(a - b) < tol;

function build(startPage: number, endPage: number, level: MemorizationLevel) {
  const s = splitMemorization(q, {
    startPage,
    endPage,
    level,
    meetingsPerWeek: 3,
  });
  assert.ok(s.ok, JSON.stringify(s));
  const r = buildNearReview(q, s.value);
  assert.ok(r.ok, JSON.stringify(r));
  return { plan: s.value, review: r.value as (NearReviewEntry | null)[] };
}
const at = (
  r: (NearReviewEntry | null)[],
  meeting: number,
): NearReviewEntry => {
  const e = r[meeting - 1];
  assert.ok(e, `meeting ${meeting} has a review`);
  return e;
};
const same = (a: AyahRef, b: AyahRef) => compareAyah(a, b) === 0;

// ---- the basic rules ---------------------------------------------------------
test("meeting 1 has no review; meeting 2 reviews exactly meeting 1", () => {
  for (const level of LEVELS) {
    const { plan, review } = build(100, 120, level);
    assert.equal(review[0], null);
    const m2 = at(review, 2);
    assert.ok(same(m2.start, plan.segments[0].start));
    assert.ok(same(m2.end, plan.segments[0].end));
    assert.equal(m2.windowSlid, false);
  }
});

test("before 10 pages the review grows from the start of the memorization", () => {
  const { plan, review } = build(100, 120, "one");
  for (let k = 2; k <= 10; k++) {
    const e = at(review, k);
    assert.ok(
      same(e.start, plan.segments[0].start),
      `meeting ${k} starts at the beginning`,
    );
    assert.ok(
      same(e.end, plan.segments[k - 2].end),
      `meeting ${k} ends where meeting ${k - 1} ends`,
    );
    assert.ok(near(e.length, k - 1), `length ${e.length}`);
  }
});

// ---- exactly 10 pages ---------------------------------------------------------
test("exactly 10 pages: the review is pages 1-10 and the window has not moved", () => {
  const { plan, review } = build(100, 120, "one");
  const e = at(review, 11); // after 10 one-page meetings
  assert.ok(near(e.length, 10));
  assert.equal(e.windowSlid, false);
  assert.ok(same(e.start, plan.segments[0].start));
  assert.ok(same(e.end, plan.segments[9].end));
});

// ---- slightly more than 10 pages ----------------------------------------------
test("11 pages: the review is pages 2-11", () => {
  const { plan, review } = build(100, 120, "one");
  const e = at(review, 12);
  assert.equal(e.windowSlid, true);
  assert.ok(same(e.start, plan.segments[1].start));
  assert.ok(same(e.end, plan.segments[10].end));
  assert.ok(near(e.length, 10));
  assert.ok(near(e.overshoot, 0));
});

test("12 and 15 pages: pages 3-12 and 6-15", () => {
  const { plan, review } = build(100, 125, "one");
  const e12 = at(review, 13);
  assert.ok(
    same(e12.start, plan.segments[2].start) &&
      same(e12.end, plan.segments[11].end),
  );
  const e15 = at(review, 16);
  assert.ok(
    same(e15.start, plan.segments[5].start) &&
      same(e15.end, plan.segments[14].end),
  );
});

// ---- exceeding 10 pages by a half page (level: half) ----------------------------
test("half-page level: exceeding 10 pages by about half a page moves the window by about half a page", () => {
  const { plan, review } = build(300, 340, "half");
  const S = plan.startPosition;
  const e = at(review, 22);
  assert.equal(e.windowSlid, true);
  const exactStart = e.endPosition - NEAR_REVIEW_WINDOW_PAGES;
  assert.ok(near(exactStart - S, 0.489, 0.01), "total is about 10.49 pages");
  // start moved back to the beginning of the ayah it cut (Kahf 57), never forward
  assert.ok(e.startPosition <= exactStart + 1e-9);
  assert.deepEqual(e.start, { surah: 18, ayah: 57 });
  assert.ok(near(e.overshoot, 0.089, 0.002));
  assert.ok(e.length >= NEAR_REVIEW_WINDOW_PAGES);
});

test("half-page level: when the exact start is an ayah start the window is exactly 10 pages", () => {
  const { review } = build(300, 340, "half");
  for (const m of [23, 25]) {
    const e = at(review, m);
    assert.ok(near(e.overshoot, 0), `meeting ${m}`);
    assert.ok(near(e.length, 10), `meeting ${m}`);
  }
  assert.deepEqual(at(review, 23).start, { surah: 18, ayah: 62 });
  assert.deepEqual(at(review, 25).start, { surah: 18, ayah: 75 });
});

// ---- exceeding 10 pages by two pages (level: two) --------------------------------
test("two-page level: exceeding 10 pages by two pages moves the window by two pages", () => {
  const { plan, review } = build(100, 130, "two");
  const e5 = at(review, 6); // after 5 meetings = 10 pages
  assert.equal(e5.windowSlid, false);
  assert.ok(near(e5.length, 10));
  const e = at(review, 7); // after 6 meetings = 12 pages
  assert.equal(e.windowSlid, true);
  assert.ok(near(e.startPosition, plan.startPosition + 2));
  assert.ok(same(e.start, plan.segments[1].start));
  assert.ok(near(e.length, 10));
});

// ---- four-page level: the window cuts inside a meeting ------------------------------
test("four-page level: the exact window start falls inside meeting 1 and is moved back to an ayah start", () => {
  const { plan, review } = build(100, 140, "four");
  const e3 = at(review, 3); // after 8 pages
  assert.equal(e3.windowSlid, false);
  const e4 = at(review, 4); // after 12 pages: exact start = S + 2, inside meeting 1
  assert.equal(e4.windowSlid, true);
  assert.ok(e4.startPosition <= plan.startPosition + 2 + 1e-9);
  assert.ok(e4.startPosition >= plan.startPosition);
  assert.ok(e4.length >= NEAR_REVIEW_WINDOW_PAGES);
  assert.ok(e4.overshoot < 1);
});

// ---- invariants over every level and several ranges --------------------------------
function ayatOfPages(from: number, to: number): AyahRef[] {
  const list: AyahRef[] = [];
  for (let p = from; p <= to; p++) {
    const r = q.getPageAyahEnds(p);
    assert.ok(r.ok);
    list.push(...r.value.map((x) => x.ayah));
  }
  return list;
}
const idx = (list: AyahRef[], a: AyahRef) => list.findIndex((x) => same(x, a));

test("no gaps, no repeats, no review of the meeting's own memorization (all levels, several ranges)", () => {
  for (const level of LEVELS) {
    for (const [a, b] of [
      [1, 40],
      [100, 140],
      [300, 330],
      [570, 604],
      [2, 3],
    ] as const) {
      const { plan, review } = build(a, b, level);
      const all = ayatOfPages(a, b);
      let lastStart = -1;
      review.forEach((e, i) => {
        if (i === 0) return assert.equal(e, null);
        assert.ok(e);
        const prev = plan.segments[i - 1];
        const cur = plan.segments[i];
        const from = idx(all, e.start);
        const to = idx(all, e.end);
        assert.ok(from >= 0 && to >= from);
        // ends exactly where the previous meeting ends
        assert.ok(same(e.end, prev.end));
        // never reaches the meeting's own new memorization
        assert.ok(
          compareAyah(e.end, cur.start) < 0,
          `meeting ${i + 1} reviews its own memorization`,
        );
        // only ayat that were memorized before this meeting
        assert.ok(from >= idx(all, plan.segments[0].start));
        // the window never moves backwards
        assert.ok(from >= lastStart);
        lastStart = from;
        // never shorter than min(10 pages, everything memorized so far)
        const memorized = prev.endPosition - plan.startPosition;
        assert.ok(
          e.length >= Math.min(memorized, NEAR_REVIEW_WINDOW_PAGES) - 1e-6,
        );
        if (!e.windowSlid) assert.ok(same(e.start, plan.segments[0].start));
      });
    }
  }
});

test("whole Quran at every level builds without internal errors", () => {
  for (const level of LEVELS) {
    const { review } = build(1, 604, level);
    assert.equal(review[0], null);
    assert.ok(review.slice(1).every((e) => e !== null));
  }
});

// ---- internal verification -----------------------------------------------------------
test("the internal check catches corrupted reviews", () => {
  const { plan, review } = build(100, 125, "one");
  const units = collectUnits(q, plan.startPosition, plan.endPosition);
  assert.ok(units.ok);
  assert.deepEqual(verifyNearReview(plan, review, units.value), []);

  const bad = review.map((e) => (e ? { ...e } : null));
  bad[4] = {
    ...at(bad, 5),
    end: plan.segments[4].end,
    endPosition: plan.segments[4].endPosition,
  }; // reviews its own meeting
  assert.notDeepEqual(verifyNearReview(plan, bad, units.value), []);

  const lost = review.map((e) => (e ? { ...e } : null));
  lost[13] = {
    ...at(lost, 14),
    start: plan.segments[10].start,
    startPosition: plan.segments[10].startPosition,
    length: 3,
  }; // window too short
  assert.notDeepEqual(verifyNearReview(plan, lost, units.value), []);

  assert.notDeepEqual(verifyNearReview(plan, review.slice(1), units.value), []);
});

// ---- the plan table rows ------------------------------------------------------------------
test("table rows: meeting 1 empty, later meetings filled with surah names and ayat", () => {
  const r = buildPlan(q, {
    startPage: 400,
    endPage: 402,
    level: "one",
    meetingsPerWeek: 3,
  });
  assert.ok(r.ok);
  const [m1, m2, m3] = r.value.rows;
  assert.equal(m1.nearReview, null);
  assert.deepEqual(m2.nearReview, m1.memorization);
  assert.deepEqual(m3.nearReview?.start, m1.memorization?.start);
  assert.deepEqual(m3.nearReview?.end, m2.memorization?.end);
  assert.equal(m1.remoteReview, null);
  assert.equal(r.value.nearReview.length, 3);
});

test("rows keep working for a single meeting", () => {
  const r = buildPlan(q, {
    startPage: 5,
    endPage: 5,
    level: "four",
    meetingsPerWeek: 1,
  });
  assert.ok(r.ok);
  assert.equal(r.value.rows.length, 2); // the meeting and the final trial exam
  assert.equal(r.value.rows[0].nearReview, null);
  assert.equal(r.value.rows[1].kind, "exam");
});
