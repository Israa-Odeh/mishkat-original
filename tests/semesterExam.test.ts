// Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createQuran } from "../lib/quran/quran";
import type { RawQuranData } from "../lib/quran/types";
import { buildPlan } from "../lib/plan/buildPlan";
import { buildSemesterExam } from "../lib/plan/semesterExam";

const raw = JSON.parse(
  readFileSync(
    new URL("../data/quran/quran-data.json", import.meta.url),
    "utf8",
  ),
) as RawQuranData;
const q = createQuran(raw);

const RANGE = "من الفاتحة 1 إلى البقرة 145";
const SUFFIX = `+ (${RANGE})`;

function ok(s: string, range = RANGE) {
  const r = buildSemesterExam(s, range);
  assert.ok(r.ok, JSON.stringify(r));
  return r.value;
}

test("appends the phrase once", () => {
  const e = ok("من الفاتحة إلى البقرة");
  assert.equal(e.material, "من الفاتحة إلى البقرة");
  assert.equal(e.text, `من الفاتحة إلى البقرة ${SUFFIX}`);
});

test("keeps the user's text as is (inner spacing, trimmed edges)", () => {
  assert.equal(ok("  جزء عمّ  وتبارك ").material, "جزء عمّ  وتبارك");
});

test("idempotent after repeated edits", () => {
  const first = ok("جزء عمّ");
  const second = ok(first.text);
  const third = ok(second.text);
  assert.equal(second.text, first.text);
  assert.equal(third.text, first.text);
});

test("tolerates variants of the phrase", () => {
  const variants = [
    "جزء عمّ + (من الفاتحة 1 إلى الناس 6)",
    "جزء عمّ + (من الفاتحة 1 إلى الناس 6).",
  ];
  for (const v of variants) {
    const e = ok(v);
    assert.equal(e.material, "جزء عمّ", v);
    assert.equal(e.text, `جزء عمّ ${SUFFIX}`);
  }
});

test("does not strip the phrase when it is in the middle", () => {
  const e = ok("كل ما تم حفظه خلال هذا الفصل الدراسي ثم جزء عمّ");
  assert.equal(e.material, "كل ما تم حفظه خلال هذا الفصل الدراسي ثم جزء عمّ");
});

test("empty, whitespace-only and phrase-only input give the range alone (nothing memorized before)", () => {
  for (const s of ["", "   ", "\n", SUFFIX, "+ (من الفاتحة 1 إلى الناس 6)"]) {
    const e = ok(s);
    assert.equal(e.material, "", JSON.stringify(s));
    assert.equal(e.suffix, `(${RANGE})`);
    assert.equal(e.text, `(${RANGE})`);
    assert.ok(!e.text.includes("+"), e.text);
  }
});

test("a non-string input is still rejected", () => {
  const r = buildSemesterExam(undefined as unknown as string, RANGE);
  assert.equal(r.ok, false);
});

test("the automatic part follows the plan's real memorized range", () => {
  const r = buildPlan(q, {
    startPage: 1,
    endPage: 3,
    level: "one",
    meetingsPerWeek: 3,
  });
  assert.ok(r.ok);
  if (!r.ok) return;
  const first = r.value.memorization.segments[0].start;
  const last = r.value.memorization.segments.at(-1)!.end;
  const nameOf = (n: number) => {
    const s = q.getSurah(n);
    assert.ok(s.ok);
    return s.ok ? s.value.nameArabic : "";
  };
  assert.equal(
    r.value.memorizedRangeText,
    `من ${nameOf(first.surah)} ${first.ayah} إلى ${nameOf(last.surah)} ${last.ayah}`,
  );
  assert.equal(first.surah, 1);
  const e = ok("مادة", r.value.memorizedRangeText);
  assert.ok(e.text.endsWith(`(${r.value.memorizedRangeText})`));
});

test("the semester exam does not affect the plan", () => {
  const a = buildPlan(q, {
    startPage: 1,
    endPage: 60,
    level: "one",
    meetingsPerWeek: 3,
  });
  buildSemesterExam("مادة أولى", RANGE);
  const b = buildPlan(q, {
    startPage: 1,
    endPage: 60,
    level: "one",
    meetingsPerWeek: 3,
  });
  assert.ok(a.ok && b.ok);
  if (a.ok && b.ok) {
    assert.deepEqual(a.value.rows, b.value.rows);
    assert.deepEqual(a.value.summary, b.value.summary);
  }
});

test("no cap on meetings: half level over the whole Quran", () => {
  const r = buildPlan(q, {
    startPage: 1,
    endPage: 604,
    level: "half",
    meetingsPerWeek: 3,
  });
  assert.ok(r.ok, JSON.stringify(r));
  if (r.ok) {
    assert.ok((r.value.summary.meetingsCount ?? 0) > 60);
    assert.equal(r.value.rows.length, r.value.summary.meetingsCount);
  }
});

test("a user's own parenthesis without '+' is kept", () => {
  const e = ok("سورة البقرة (من الآية 1 إلى 50)");
  assert.equal(e.material, "سورة البقرة (من الآية 1 إلى 50)");
});
