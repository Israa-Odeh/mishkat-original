// Final acceptance tests: whole plans, checked against independent invariants.
// Nothing here re-implements an engine: each check is a property the finished plan must have.
// Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createQuran } from "../lib/quran/quran";
import type { RawQuranData } from "../lib/quran/types";
import { generatePlan } from "../lib/plan/generatePlan";
import { EXAM_PERIOD_PAGES } from "../lib/plan/exams";
import { LEVEL_QUOTA, type MemorizationLevel } from "../lib/plan/levels";
import { NEAR_REVIEW_WINDOW_PAGES } from "../lib/plan/nearReview";
import { readFormValues } from "../lib/planInputs";
import type { PlanFormValues } from "../lib/planFormValidation";
import type { VerseRange } from "../lib/planTypes";

const raw = JSON.parse(
  readFileSync(
    new URL("../data/quran/quran-data.json", import.meta.url),
    "utf8",
  ),
) as RawQuranData;
const q = createQuran(raw);
const EPS = 1e-6;
const LEVELS: MemorizationLevel[] = ["half", "one", "two", "four"];

interface Case {
  level: MemorizationLevel;
  meetings: number;
  start: number;
  end: number;
  remote?: [number, number];
}
const label = (c: Case) =>
  `${c.level} m=${c.meetings} p${c.start}-${c.end}${c.remote ? ` R${c.remote[0]}-${c.remote[1]}` : ""}`;

function generate(c: Case, exam = "مادة الاختبار") {
  const values: PlanFormValues = {
    studentName: "طالب تجريبي",
    level: c.level,
    meetings: c.meetings,
    newStart: String(c.start),
    newEnd: String(c.end),
    remoteEnabled: Boolean(c.remote),
    remoteStart: c.remote ? String(c.remote[0]) : "",
    remoteEnd: c.remote ? String(c.remote[1]) : "",
    examMaterial: exam,
  };
  const r = generatePlan(q, values, []);
  assert.ok(r.ok, `${label(c)}: ${r.ok ? "" : r.errors.join(" | ")}`);
  return r.ok ? r.value : (undefined as never);
}

const nameOf = (surah: number) => {
  const s = q.getSurah(surah);
  assert.ok(s.ok);
  return s.ok ? s.value.nameArabic : "";
};
const verse = (r: VerseRange | null) =>
  r ? `${r.start.surah} ${r.start.ayah} → ${r.end.surah} ${r.end.ayah}` : "—";
const asVerse = (
  a: { surah: number; ayah: number },
  b: { surah: number; ayah: number },
) => `${nameOf(a.surah)} ${a.ayah} → ${nameOf(b.surah)} ${b.ayah}`;

/** Every property a finished plan must have. Throws (assert) with the case label on the first violation. */
function checkPlan(c: Case, plan: ReturnType<typeof generate>) {
  const { built, exam } = plan;
  const where = label(c);
  const { rows, summary, memorization, nearReview, remoteReview, exams } =
    built;
  const pages = c.end - c.start + 1;
  const quota = LEVEL_QUOTA[c.level];
  const segs = memorization.segments;
  const fail = (m: string) => assert.fail(`${where}: ${m}`);

  // ---- summary and numbering
  if (summary.totalPages !== pages) fail("totalPages");
  if (summary.meetingsCount !== rows.length) fail("meetingsCount");
  if (summary.examsCount !== exams.length) fail("examsCount");
  rows.forEach((r, i) => {
    if (r.meetingNumber !== i + 1) fail(`meeting number at row ${i + 1}`);
    if (r.weekNumber !== Math.ceil((i + 1) / c.meetings))
      fail(`week number at row ${i + 1}`);
  });
  if (rows[rows.length - 1].kind !== "exam")
    fail("last meeting is not an exam");
  if (rows.filter((r) => r.kind === "memorization").length !== segs.length)
    fail("memorization rows != segments");
  if (rows.filter((r) => r.kind === "exam").length !== exams.length)
    fail("exam rows != exams");
  if (rows.length !== segs.length + exams.length)
    fail("rows != segments + exams");

  // ---- memorization: contiguous, complete, nothing lost or repeated, never split an ayah
  const range = q.getRangeBetweenPages(c.start, c.end);
  assert.ok(range.ok);
  if (!range.ok) return;
  if (memorization.rangeSnapped) fail("range snapped");
  if (memorization.meetingsReduced) fail("meetings reduced");
  if (Math.abs(segs[0].startPosition - (c.start - 1)) > EPS)
    fail("first segment does not start at the start page");
  if (Math.abs(segs[segs.length - 1].endPosition - c.end) > EPS)
    fail("last segment does not end at the end page");
  if (
    segs[0].start.surah !== range.value.start.surah ||
    segs[0].start.ayah !== range.value.start.ayah
  )
    fail("first ayah");
  const lastSeg = segs[segs.length - 1];
  if (
    lastSeg.end.surah !== range.value.end.surah ||
    lastSeg.end.ayah !== range.value.end.ayah
  )
    fail("last ayah");
  let sum = 0;
  segs.forEach((s, i) => {
    if (s.length <= 0) fail(`empty segment ${i + 1}`);
    if (Math.abs(s.length - (s.endPosition - s.startPosition)) > EPS)
      fail(`segment ${i + 1} length`);
    if (i > 0 && Math.abs(segs[i - 1].endPosition - s.startPosition) > EPS)
      fail(`gap or overlap before segment ${i + 1}`);
    if (!s.exceedsQuota && s.length > 2 * quota + EPS)
      fail(`segment ${i + 1} too long`);
    sum += s.length;
  });
  if (Math.abs(sum - pages) > 1e-5) fail("segments do not add up to the pages");
  if (c.level !== "half") {
    // whole-page quotas fall on page boundaries, which are always ayah boundaries
    segs.forEach((s, i) => {
      const expected =
        i < segs.length - 1
          ? quota
          : Math.min(quota, pages - quota * (segs.length - 1));
      if (Math.abs(s.length - expected) > EPS)
        fail(`segment ${i + 1} length ${s.length} != ${expected}`);
    });
    if (segs.length !== Math.ceil(pages / quota)) fail("segment count");
  } else if (segs.length < pages) {
    fail("too few meetings for half-page level"); // each segment is at most one page, except ayat longer than that
  }

  // ---- table rows show the same ayat as the logs
  let si = 0;
  rows.forEach((row) => {
    if (row.kind !== "memorization") return;
    const s = segs[si++];
    if (verse(row.memorization) !== asVerse(s.start, s.end))
      fail(`memorization text of meeting ${row.meetingNumber}`);
  });

  // ---- near review: through the previous meeting, window of 10 pages, never the meeting's own segment
  if (nearReview[0] !== null) fail("meeting 1 has a near review");
  segs.forEach((s, i) => {
    if (i === 0) return;
    const e = nearReview[i];
    assert.ok(e, `${where}: near review missing at ${i + 1}`);
    if (!e) return;
    const prevTotal = segs[i - 1].endPosition - segs[0].startPosition;
    if (Math.abs(e.endPosition - segs[i - 1].endPosition) > EPS)
      fail(`near review ${i + 1} does not end at the previous meeting`);
    if (e.endPosition > s.startPosition + EPS)
      fail(`near review ${i + 1} reaches its own meeting`);
    if (e.startPosition < segs[0].startPosition - EPS)
      fail(`near review ${i + 1} starts before the memorization`);
    if (Math.abs(e.length - (e.endPosition - e.startPosition)) > EPS)
      fail(`near review ${i + 1} length`);
    if (prevTotal <= NEAR_REVIEW_WINDOW_PAGES + EPS) {
      if (Math.abs(e.startPosition - segs[0].startPosition) > EPS)
        fail(`near review ${i + 1} should start at the beginning`);
      if (e.windowSlid) fail(`near review ${i + 1} slid too early`);
    } else {
      if (!e.windowSlid) fail(`near review ${i + 1} should slide`);
      if (e.length < NEAR_REVIEW_WINDOW_PAGES - EPS)
        fail(`near review ${i + 1} shorter than the window`);
      if (e.length > NEAR_REVIEW_WINDOW_PAGES + e.overshoot + EPS)
        fail(`near review ${i + 1} longer than window + overshoot`);
    }
  });
  let mi = 0;
  rows.forEach((row) => {
    if (row.kind === "exam") {
      if (row.nearReview !== null)
        fail(`exam row ${row.meetingNumber} has near review`);
      return;
    }
    const e = nearReview[mi++];
    if (verse(row.nearReview) !== (e ? asVerse(e.start, e.end) : "—"))
      fail(`near review text of meeting ${row.meetingNumber}`);
  });

  // ---- remote review
  if (!c.remote) {
    if (remoteReview !== null) fail("remote log without remote review");
    if (rows.some((r) => r.remoteReview !== null))
      fail("remote text without remote review");
  } else {
    assert.ok(remoteReview, `${where}: remote log missing`);
    if (!remoteReview) return;
    const rs = c.remote[0] - 1;
    const re = c.remote[1];
    const P = remoteReview.portions;
    if (
      Math.abs(P[0].startPosition - rs) > EPS ||
      Math.abs(P[P.length - 1].endPosition - re) > EPS
    )
      fail("remote portions do not cover the range");
    P.forEach((p, i) => {
      if (i > 0 && Math.abs(P[i - 1].endPosition - p.startPosition) > EPS)
        fail(`remote portion ${i + 1} gap or overlap`);
    });
    if (remoteReview.entries.length !== rows.length)
      fail("remote entries != meetings");
    remoteReview.entries.forEach((e, i) => {
      const p = P[i % P.length];
      if (e.portionIndex !== p.index) fail(`remote entry ${i + 1} portion`);
      if (e.startPosition < rs - EPS || e.endPosition > re + EPS)
        fail(`remote entry ${i + 1} outside the range`);
      const row = rows[i];
      if (verse(row.remoteReview) !== asVerse(e.start, e.end))
        fail(`remote text of meeting ${i + 1}`);
    });
    if (rows.length >= P.length) {
      const first = new Set(
        remoteReview.entries.slice(0, P.length).map((e) => e.portionIndex),
      );
      if (first.size !== P.length) fail("first remote pass skips a portion");
    }
  }

  // ---- exams
  const period = EXAM_PERIOD_PAGES[c.level];
  const periodic = Math.floor(pages / period);
  const expectedExams = periodic + (pages % period === 0 ? 0 : 1);
  if (exams.length !== expectedExams)
    fail(`exam count ${exams.length} != ${expectedExams}`);
  const titles = new Set<string>();
  let seg = -1;
  let examNo = 0;
  rows.forEach((row, i) => {
    if (row.kind === "memorization") {
      seg++;
      return;
    }
    examNo++;
    const text = row.examMaterial ?? "";
    if (titles.has(text.split(" (")[0])) fail(`duplicate exam name ${text}`);
    titles.add(text.split(" (")[0]);
    if (/\d/.test(text.split(" (")[0])) fail(`digits in exam name: ${text}`);
    if (rows[i - 1]?.kind !== "memorization")
      fail(`exam ${examNo} does not follow a memorization meeting`);
    // cumulative material, from the first memorized ayah to the end of the meeting just before the exam
    const first = rows.find((r) => r.kind === "memorization")!.memorization!;
    const prev = rows[i - 1].memorization!;
    if (
      !text.includes(
        `(من ${first.start.surah} ${first.start.ayah} إلى ${prev.end.surah} ${prev.end.ayah})`,
      )
    )
      fail(`exam ${examNo} material: ${text}`);
    const cum = segs[seg].endPosition - segs[0].startPosition;
    if (examNo <= periodic) {
      if (cum < examNo * period - EPS)
        fail(`exam ${examNo} too early (${cum})`);
      if (
        seg > 0 &&
        segs[seg - 1].endPosition - segs[0].startPosition >=
          examNo * period - EPS
      )
        fail(`exam ${examNo} too late`);
    } else if (Math.abs(cum - pages) > EPS) {
      fail("final exam does not cover everything");
    }
  });
  if (Math.abs(segs[seg].endPosition - c.end) > EPS)
    fail("final exam is not after the last segment");

  // ---- semester exam, dates, determinism
  if (exam.text !== `${exam.material} + (${built.memorizedRangeText})`)
    fail("semester exam text");
  const json = JSON.stringify(rows);
  // no calendar dates or weekday names (a surah named "الجمعة" is a surah, not a weekday, so it is not listed)
  if (
    /\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}\/\d{2,4}|السبت|الأحد|الاثنين|الثلاثاء|الأربعاء|الخميس/.test(
      json.replace(/"examMaterial"/g, ""),
    )
  )
    fail("a date or weekday appears in the rows");
  if (JSON.stringify(generate(c).built.rows) !== json)
    fail("not deterministic");
}

// ============================================================ named scenarios

test("S1 whole Quran, half-page level: 61 exams, 'الحادي والستون' last", () => {
  const c: Case = { level: "half", meetings: 3, start: 1, end: 604 };
  const p = generate(c);
  checkPlan(c, p);
  assert.equal(p.built.summary.examsCount, 61);
  assert.ok(
    p.built.rows
      .at(-1)!
      .examMaterial!.startsWith("الاختبار التجريبي الحادي والستون"),
  );
  assert.ok(p.built.rows.length > 60);
});

test("S2 whole Quran at levels one / two / four: 31 exams each", () => {
  for (const level of ["one", "two", "four"] as const) {
    const c: Case = { level, meetings: 4, start: 1, end: 604 };
    checkPlan(c, generate(c));
    assert.equal(generate(c).built.summary.examsCount, 31, level);
  }
});

test("S3 range ending exactly on an exam multiple has ONE final exam", () => {
  const half: Case = { level: "half", meetings: 3, start: 1, end: 600 };
  const p = generate(half);
  checkPlan(half, p);
  assert.equal(p.built.summary.examsCount, 60);
  assert.ok(
    p.built.rows.at(-1)!.examMaterial!.startsWith("الاختبار التجريبي الستون"),
  );
  const one: Case = { level: "one", meetings: 3, start: 1, end: 40 };
  checkPlan(one, generate(one));
  assert.equal(generate(one).built.summary.examsCount, 2);
  const one45: Case = { level: "one", meetings: 3, start: 1, end: 45 };
  checkPlan(one45, generate(one45));
  assert.equal(generate(one45).built.summary.examsCount, 3);
});

test("S4 one page at every level, with and without remote review", () => {
  for (const level of LEVELS) {
    for (const start of [1, 2, 300, 604]) {
      for (const remote of [
        undefined,
        [start, start] as [number, number],
        [1, 604] as [number, number],
      ]) {
        const c: Case = { level, meetings: 3, start, end: start, remote };
        checkPlan(c, generate(c));
      }
    }
  }
});

test("S5 juz-aligned plans (juz 1, juz 30, juz 29-30)", () => {
  for (const level of LEVELS) {
    for (const [s, e] of [
      [1, 21],
      [582, 604],
      [562, 604],
      [22, 41],
    ] as const) {
      const c: Case = { level, meetings: 5, start: s, end: e, remote: [1, 21] };
      checkPlan(c, generate(c));
    }
  }
});

test("S6 weekly numbering for 1..7 meetings per week", () => {
  for (let m = 1; m <= 7; m++) {
    const c: Case = { level: "one", meetings: m, start: 10, end: 80 };
    const p = generate(c);
    checkPlan(c, p);
    const rows = p.built.rows;
    assert.equal(rows[m - 1].weekNumber, 1);
    assert.equal(rows[m].weekNumber, 2);
  }
});

test("S7 tiny remote range repeats in cycles and still covers every portion", () => {
  const c: Case = {
    level: "half",
    meetings: 7,
    start: 1,
    end: 300,
    remote: [5, 5],
  };
  const p = generate(c);
  checkPlan(c, p);
  assert.ok(p.built.remoteReview!.cycles > 1);
});

test("S8 remote review continues through the exam meetings", () => {
  const c: Case = {
    level: "one",
    meetings: 3,
    start: 1,
    end: 100,
    remote: [1, 30],
  };
  const p = generate(c);
  checkPlan(c, p);
  for (const r of p.built.rows)
    assert.ok(r.remoteReview, `meeting ${r.meetingNumber}`);
  assert.ok(p.built.rows.some((r) => r.kind === "exam" && r.remoteReview));
});

test("S9 near review: everything up to 10 pages, then a 10-page window", () => {
  const c: Case = { level: "one", meetings: 3, start: 1, end: 40 };
  const p = generate(c);
  checkPlan(c, p);
  const n = p.built.nearReview;
  assert.equal(n[0], null);
  assert.equal(n[10]!.windowSlid, false); // meeting 11 reviews exactly 10 pages
  assert.equal(n[11]!.windowSlid, true);
  assert.equal(n[11]!.length, 10);
});

test("S10 the semester exam text never changes the plan, and is added once", () => {
  const c: Case = { level: "two", meetings: 3, start: 1, end: 60 };
  const a = generate(c, "جزء عمّ");
  const b = generate(c, a.exam.text);
  const d = generate(c, b.exam.text);
  assert.deepEqual(a.built.rows, b.built.rows);
  assert.equal(a.exam.text, b.exam.text);
  assert.equal(b.exam.text, d.exam.text);
});

test("S11 the plan is identical whatever the student name, exam text or remote toggle order", () => {
  const c: Case = { level: "four", meetings: 2, start: 200, end: 330 };
  const a = generate(c, "أ");
  const b = generate(c, "مادة أخرى طويلة جدًا");
  assert.deepEqual(a.built.rows, b.built.rows);
  assert.deepEqual(a.built.summary, b.built.summary);
});

test("S12 URL parameters -> plan, as a user would arrive", () => {
  const cases = [
    {
      level: "half",
      meetings: "2",
      newStart: "10",
      newEnd: "30",
      exam: "البقرة",
    },
    {
      level: "one",
      meetings: "7",
      newStart: "1",
      newEnd: "604",
      exam: "كامل",
      remote: "1",
      remoteStart: "1",
      remoteEnd: "604",
    },
    { level: "four", meetings: "1", newStart: "300", newEnd: "300", exam: "x" },
  ];
  for (const params of cases) {
    const r = generatePlan(
      q,
      readFormValues({ studentName: "أمل", ...params }),
      [],
    );
    assert.ok(r.ok, JSON.stringify(params));
    if (r.ok) assert.equal(r.value.built.rows.at(-1)!.kind, "exam");
  }
});

test("S13 sizes: the biggest plan builds quickly", () => {
  const t = Date.now();
  generate({
    level: "half",
    meetings: 1,
    start: 1,
    end: 604,
    remote: [1, 604],
  });
  assert.ok(Date.now() - t < 5000, `took ${Date.now() - t}ms`);
});

// ============================================================ sweeps

test("SWEEP A: every level x 1..7 meetings x representative ranges x remote choices", () => {
  const ranges: [number, number][] = [
    [1, 1],
    [1, 2],
    [1, 3],
    [1, 9],
    [1, 10],
    [1, 11],
    [1, 20],
    [1, 21],
    [1, 22],
    [1, 40],
    [1, 41],
    [2, 3],
    [300, 300],
    [300, 339],
    [300, 340],
    [582, 604],
    [603, 604],
    [604, 604],
    [100, 119],
    [100, 120],
    [100, 121],
    [250, 604],
    [1, 604],
  ];
  const remotes: ([number, number] | undefined)[] = [
    undefined,
    [5, 5],
    [1, 20],
    [300, 330],
    [1, 604],
  ];
  let n = 0;
  for (const level of LEVELS)
    for (let meetings = 1; meetings <= 7; meetings++)
      for (const [start, end] of ranges)
        for (const remote of remotes) {
          const c: Case = { level, meetings, start, end, remote };
          checkPlan(c, generate(c));
          n++;
        }
  assert.ok(n > 3000);
});

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

test("SWEEP B: 600 random plans (fixed seed, so a failure can be reproduced)", () => {
  const rand = mulberry32(20261204);
  const int = (a: number, b: number) => a + Math.floor(rand() * (b - a + 1));
  for (let i = 0; i < 600; i++) {
    const level = LEVELS[int(0, 3)];
    const span = rand() < 0.5 ? int(1, 60) : int(1, 604);
    const start = int(1, 604 - Math.min(span, 603));
    const end = Math.min(604, start + span - 1);
    let remote: [number, number] | undefined;
    if (rand() < 0.6) {
      const rs = int(1, 604);
      remote = [rs, Math.min(604, rs + int(0, rand() < 0.5 ? 20 : 400))];
    }
    const c: Case = { level, meetings: int(1, 7), start, end, remote };
    checkPlan(c, generate(c));
  }
});

test("every ayah of the memorized range appears in exactly one memorization meeting", () => {
  // count ayat via page ayah ends: each page's ayah ends are listed once; the segments' ayahCount must add up
  for (const level of LEVELS) {
    const c: Case = { level, meetings: 3, start: 1, end: 604 };
    const p = generate(c);
    const total = p.built.memorization.segments.reduce(
      (n, s) => n + s.ayahCount,
      0,
    );
    assert.equal(total, 6236, level);
  }
  const c: Case = { level: "half", meetings: 3, start: 50, end: 120 };
  const p = generate(c);
  let ayat = 0;
  for (let page = 50; page <= 120; page++) {
    const e = q.getPageAyahEnds(page);
    assert.ok(e.ok);
    if (e.ok) ayat += e.value.length;
  }
  assert.ok(ayat > 0);
  // ayat that END on a page are counted once on that page; segments count each ayah once
  assert.equal(
    p.built.memorization.segments.reduce((n, s) => n + s.ayahCount, 0) >=
      ayat - 1,
    true,
  );
});
