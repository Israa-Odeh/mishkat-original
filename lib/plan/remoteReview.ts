import type { Quran } from "../quran/quran";
import type { AyahRef } from "../quran/types";
import {
  DEFAULT_REMOTE_CONFIG,
  distributeRemote,
  type RemoteDistributionConfig,
  type RemotePortion,
} from "./remoteDistribution";
import { isAllowedJuzAmmaCut } from "./juzAmma";
import { collectUnits, type Unit } from "./splitMemorization";
import type { PlanResult } from "./types";

/** Remote review of one meeting. Part of the review log; never modified by other engines. */
export interface RemoteReviewEntry {
  readonly meetingNumber: number;
  readonly start: AyahRef;
  readonly end: AyahRef;
  readonly startPosition: number;
  readonly endPosition: number;
  readonly length: number;
  /** Which portion of the range this is (1-based). */
  readonly portionIndex: number;
  /** 1 for the first pass over the range; higher when the range is repeated (range small for the meetings). */
  readonly cycle: number;
}

export interface RemoteReviewPlan {
  readonly startPage: number;
  readonly endPage: number;
  readonly portions: readonly RemotePortion[];
  /** One entry per meeting, index 0 = meeting 1. */
  readonly entries: readonly RemoteReviewEntry[];
  /** How many passes over the range the meetings make (the last one may be partial). */
  readonly cycles: number;
}

const fail = (
  code: "INVALID_INPUT" | "RANGE_OUT_OF_BOUNDS" | "INTERNAL_CHECK_FAILED",
  message: string,
): PlanResult<never> => ({
  ok: false,
  error: { code, message },
});
const same = (a: AyahRef, b: AyahRef) =>
  a.surah === b.surah && a.ayah === b.ayah;

/**
 * Remote review for `totalMeetings` meetings (all meetings of the plan, exam meetings included once task 6
 * adds them). Meeting m gets portion ((m - 1) mod P) + 1; the first P meetings cover the whole range exactly once.
 */
export function buildRemoteReview(
  quran: Quran,
  range: { startPage: number; endPage: number },
  totalMeetings: number,
  config: RemoteDistributionConfig = DEFAULT_REMOTE_CONFIG,
): PlanResult<RemoteReviewPlan> {
  const { startPage, endPage } = range;
  if (
    !Number.isInteger(startPage) ||
    !Number.isInteger(endPage) ||
    startPage < 1 ||
    endPage > 604 ||
    startPage > endPage
  )
    return fail(
      "RANGE_OUT_OF_BOUNDS",
      "نطاق المراجعة البعيدة يجب أن يكون بين الصفحتين 1 و604، وبدايته لا تتجاوز نهايته.",
    );
  if (!Number.isInteger(totalMeetings) || totalMeetings < 1)
    return fail("INVALID_INPUT", "عدد اللقاءات غير صالح.");

  const collected = collectUnits(quran, startPage - 1, endPage);
  if (!collected.ok) return collected;
  const units = collected.value;

  // In Juz Amma a portion never ends inside a surah that is not cut (see juzAmma.ts), at any level.
  const verses = new Map<number, number>();
  const versesOf = (surah: number): number => {
    let v = verses.get(surah);
    if (v === undefined) {
      const r = quran.getSurah(surah);
      v = r.ok ? r.value.versesCount : 0;
      verses.set(surah, v);
    }
    return v;
  };
  const distributed = distributeRemote(units, totalMeetings, config, (u) =>
    isAllowedJuzAmmaCut(u.ayah, versesOf(u.ayah.surah)),
  );
  if (!distributed.ok) return distributed;
  const portions = distributed.value;

  const entries: RemoteReviewEntry[] = [];
  for (let m = 1; m <= totalMeetings; m++) {
    const p = portions[(m - 1) % portions.length];
    entries.push({
      meetingNumber: m,
      start: p.start,
      end: p.end,
      startPosition: p.startPosition,
      endPosition: p.endPosition,
      length: p.length,
      portionIndex: p.index,
      cycle: Math.floor((m - 1) / portions.length) + 1,
    });
  }

  const plan: RemoteReviewPlan = {
    startPage,
    endPage,
    portions,
    entries,
    cycles: Math.ceil(totalMeetings / portions.length),
  };
  const problems = verifyRemoteReview(plan, units, totalMeetings);
  if (problems.length)
    return fail(
      "INTERNAL_CHECK_FAILED",
      "فشل التحقق الداخلي من المراجعة البعيدة: " + problems.join("؛ "),
    );
  return { ok: true, value: plan };
}

/**
 * Internal check: one pass over the portions covers the range exactly (no gap, no repeat, no loss),
 * no portion is empty or splits an ayah, and every meeting has exactly one portion;
 * repetition happens only as whole later cycles.
 */
export function verifyRemoteReview(
  plan: RemoteReviewPlan,
  units: readonly Unit[],
  totalMeetings: number,
): string[] {
  const problems: string[] = [];
  const { portions, entries } = plan;
  if (portions.length === 0) return ["لا توجد مقاطع"];
  let cursor = 0;
  portions.forEach((p, i) => {
    if (p.index !== i + 1) problems.push(`ترقيم المقطع ${i + 1} خاطئ`);
    if (p.ayahCount < 1) problems.push(`مقطع فارغ ${i + 1}`);
    const a = units[cursor];
    const b = units[cursor + p.ayahCount - 1];
    if (!a || !b) return problems.push(`مقطع يتجاوز النطاق ${i + 1}`);
    if (!same(a.ayah, p.start))
      problems.push(`بداية المقطع ${i + 1} لا تتصل بما قبله`);
    if (!same(b.ayah, p.end)) problems.push(`نهاية المقطع ${i + 1} غير صحيحة`);
    cursor += p.ayahCount;
  });
  if (cursor !== units.length)
    problems.push("مقاطع الدورة الأولى لا تغطي النطاق كاملًا");
  const total = portions.reduce((n, p) => n + p.length, 0);
  const range = units[units.length - 1].endPosition - units[0].startPosition;
  if (Math.abs(total - range) > 1e-6)
    problems.push("مجموع أطوال المقاطع لا يساوي طول النطاق");
  if (entries.length !== totalMeetings)
    problems.push("عدد المراجعات لا يساوي عدد اللقاءات");
  if (totalMeetings >= portions.length) {
    const firstPass = new Set(
      entries.slice(0, portions.length).map((e) => e.portionIndex),
    );
    if (firstPass.size !== portions.length)
      problems.push("الدورة الأولى لا تمر بكل المقاطع مرة واحدة");
  }
  entries.forEach((e, i) => {
    const p = portions[i % portions.length];
    if (
      e.meetingNumber !== i + 1 ||
      e.portionIndex !== p.index ||
      e.cycle !== Math.floor(i / portions.length) + 1
    )
      problems.push(`مراجعة اللقاء ${i + 1} لا تطابق مقطعها`);
  });
  return problems;
}
