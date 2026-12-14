// Run: npm test
// Juz Amma (pages 582-604): half-page memorization follows a fixed table; remote review never cuts a short surah.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createQuran } from "../lib/quran/quran";
import type { RawQuranData } from "../lib/quran/types";
import { splitMemorization } from "../lib/plan/splitMemorization";
import { buildRemoteReview } from "../lib/plan/remoteReview";
import { distributeRemote } from "../lib/plan/remoteDistribution";
import { collectUnits } from "../lib/plan/splitMemorization";
import { JUZ_AMMA_HALF_ENDS, UNSPLITTABLE_SURAHS } from "../lib/plan/juzAmma";
import type { MemorizationLevel } from "../lib/plan/levels";

const raw = JSON.parse(
  readFileSync(
    new URL("../data/quran/quran-data.json", import.meta.url),
    "utf8",
  ),
) as RawQuranData;
const q = createQuran(raw);

const verses = (surah: number) => {
  const s = q.getSurah(surah);
  assert.ok(s.ok);
  return s.value.versesCount;
};

function memorization(a: number, b: number, level: MemorizationLevel = "half") {
  const r = splitMemorization(q, {
    startPage: a,
    endPage: b,
    level,
    meetingsPerWeek: 3,
  });
  assert.ok(r.ok, JSON.stringify(r));
  return r.value;
}

// start, end, load in pages (the approved table)
const APPROVED: ReadonlyArray<readonly [string, string, number]> = [
  ["78:1", "78:16", 0.47],
  ["78:17", "78:30", 0.53],
  ["78:31", "78:40", 0.54],
  ["79:1", "79:16", 0.46],
  ["79:17", "79:33", 0.53],
  ["79:34", "79:46", 0.47],
  ["80:1", "80:23", 0.54],
  ["80:24", "80:42", 0.54],
  ["81:1", "81:14", 0.43],
  ["81:15", "81:29", 0.49],
  ["82:1", "82:19", 0.82],
  ["83:1", "83:13", 0.45],
  ["83:14", "83:26", 0.45],
  ["83:27", "83:36", 0.44],
  ["84:1", "84:13", 0.46],
  ["84:14", "84:25", 0.46],
  ["85:1", "85:10", 0.49],
  ["85:11", "85:22", 0.44],
  ["86:1", "86:17", 0.64],
  ["87:1", "87:19", 0.67],
  ["88:1", "88:26", 0.85],
  ["89:1", "89:16", 0.59],
  ["89:17", "89:30", 0.64],
  ["90:1", "90:20", 0.71],
  ["91:1", "91:15", 0.64],
  ["92:1", "92:21", 0.73],
  ["93:1", "93:11", 0.45],
  ["94:1", "95:8", 0.64],
  ["96:1", "96:19", 0.73],
  ["97:1", "97:5", 0.27],
  ["98:1", "98:8", 0.91],
  ["99:1", "99:8", 0.36],
  ["100:1", "100:11", 0.45],
  ["101:1", "102:8", 0.73],
  ["103:1", "104:9", 0.67],
  ["105:1", "106:4", 0.67],
  ["107:1", "108:3", 0.67],
  ["109:1", "111:5", 1.0],
  ["112:1", "114:6", 1.0],
];

test("Juz Amma at the half-page level: 39 meetings exactly as in the approved table", () => {
  const p = memorization(582, 604);
  assert.equal(p.segments.length, 39);
  assert.equal(APPROVED.length, 39);
  p.segments.forEach((s, i) => {
    const [from, to, load] = APPROVED[i];
    assert.equal(`${s.start.surah}:${s.start.ayah}`, from, `meeting ${i + 1}`);
    assert.equal(`${s.end.surah}:${s.end.ayah}`, to, `meeting ${i + 1}`);
    assert.equal(s.length.toFixed(2), load.toFixed(2), `load ${i + 1}`);
  });
  assert.equal(JUZ_AMMA_HALF_ENDS.length, 39);
});

test("Juz Amma: pages 603 and 604 are one whole meeting each", () => {
  const p = memorization(582, 604).segments;
  const last2 = p.slice(-2);
  assert.deepEqual(
    last2.map((s) => s.pageParts),
    [
      [{ page: 603, fromQuarter: 0, toQuarter: 4 }],
      [{ page: 604, fromQuarter: 0, toQuarter: 4 }],
    ],
  );
});

test("whole Quran at the half-page level: 1199 meetings, 39 of them in Juz Amma", () => {
  const p = memorization(1, 604);
  assert.equal(p.segments.length, 1199);
  assert.equal(
    p.segments.filter((s) => s.startPosition >= 581 - 1e-9).length,
    39,
  );
  assert.equal(
    p.segments.reduce((n, s) => n + s.ayahCount, 0),
    6236,
  );
});

test("the plan splits exactly at the end of page 581 when it crosses into Juz Amma", () => {
  for (const [a, b] of [
    [570, 590],
    [580, 583],
    [1, 604],
  ]) {
    const p = memorization(a, b);
    assert.ok(
      p.segments.some((s) => s.end.surah === 77 && s.end.ayah === 50),
      `${a}-${b}: no meeting ends at 77:50`,
    );
  }
});

test("every range inside or touching Juz Amma: exact cover, no cut inside a surah that is never cut", () => {
  for (let a = 570; a <= 604; a++) {
    for (let b = a; b <= 604; b++) {
      const p = memorization(a, b);
      const covered = p.segments.reduce((n, s) => n + s.ayahCount, 0);
      const units = collectUnits(q, a - 1, b);
      assert.ok(units.ok);
      assert.equal(covered, units.value.length, `${a}-${b}`);
      p.segments.forEach((s, i) => {
        if (i === p.segments.length - 1) return; // the range's own end
        if (s.end.surah < 78) return;
        if (!UNSPLITTABLE_SURAHS.has(s.end.surah)) return;
        assert.equal(
          s.end.ayah,
          verses(s.end.surah),
          `${a}-${b}: meeting ${s.meetingNumber} cuts inside surah ${s.end.surah}`,
        );
      });
      // a clipped meeting is never a tiny fragment
      for (const s of p.segments)
        if (s.startPosition >= 581 - 1e-9)
          assert.ok(s.length >= 0.25 - 1e-9, `${a}-${b}: ${s.length}`);
    }
  }
});

test("other levels do not change in Juz Amma", () => {
  for (const level of ["one", "two", "four"] as const) {
    const p = memorization(582, 604, level);
    const total = p.segments.reduce((n, s) => n + s.length, 0);
    assert.ok(Math.abs(total - 23) < 1e-6, level);
  }
  assert.equal(memorization(582, 604, "one").segments.length, 23);
});

// ---- remote review ----------------------------------------------------------
test("remote review of Juz Amma: no portion ends inside a surah that is never cut, for any number of meetings", () => {
  for (const [a, b] of [
    [582, 604],
    [570, 604],
    [500, 604],
    [590, 604],
    [595, 600],
  ]) {
    for (let m = 1; m <= 60; m++) {
      const r = buildRemoteReview(q, { startPage: a, endPage: b }, m);
      assert.ok(r.ok, `${a}-${b} x${m}`);
      if (!r.ok) continue;
      r.value.portions.forEach((p, i) => {
        if (i === r.value.portions.length - 1) return;
        if (p.end.surah < 78 || !UNSPLITTABLE_SURAHS.has(p.end.surah)) return;
        assert.equal(
          p.end.ayah,
          verses(p.end.surah),
          `${a}-${b} x${m}: portion ${p.index} cuts inside surah ${p.end.surah}`,
        );
      });
    }
  }
});

test("remote review of Juz Amma: no portion is a tiny leftover (at least 60% of an equal share)", () => {
  for (let m = 2; m <= 20; m++) {
    const r = buildRemoteReview(q, { startPage: 582, endPage: 604 }, m);
    assert.ok(r.ok);
    if (!r.ok) continue;
    const ideal = 23 / r.value.portions.length;
    for (const p of r.value.portions)
      assert.ok(
        p.length >= 0.6 * ideal - 1e-9,
        `x${m}: portion ${p.index} is ${p.length.toFixed(2)} pages (equal share ${ideal.toFixed(2)})`,
      );
  }
});

test("remote review: example of 20 meetings over Juz Amma", () => {
  const r = buildRemoteReview(q, { startPage: 582, endPage: 604 }, 20);
  assert.ok(r.ok);
  if (!r.ok) return;
  const at = (i: number) =>
    `${r.value.portions[i].end.surah}:${r.value.portions[i].end.ayah}`;
  assert.equal(r.value.portions.length, 20);
  assert.equal(at(4), "82:19"); // portion 5 finishes Al-Infitar
  assert.equal(at(8), "87:19"); // portion 9 finishes Al-A'la
  assert.equal(at(12), "93:11"); // portion 13 finishes Ad-Duha
  assert.equal(at(13), "96:19"); // portion 14 finishes Al-Alaq
});

test("remote review outside Juz Amma is unchanged", () => {
  for (const [a, b] of [
    [1, 100],
    [300, 581],
    [20, 400],
  ]) {
    for (const m of [1, 3, 10, 25, 77]) {
      const r = buildRemoteReview(q, { startPage: a, endPage: b }, m);
      assert.ok(r.ok);
      const units = collectUnits(q, a - 1, b);
      assert.ok(units.ok);
      const plain = distributeRemote(units.value, m);
      assert.ok(plain.ok);
      if (!r.ok || !plain.ok) continue;
      assert.deepEqual(
        r.value.portions.map((p) => `${p.end.surah}:${p.end.ayah}`),
        plain.value.map((p) => `${p.end.surah}:${p.end.ayah}`),
        `${a}-${b} x${m}`,
      );
    }
  }
});
