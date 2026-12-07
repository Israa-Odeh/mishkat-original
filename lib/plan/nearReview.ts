import type { Quran } from "../quran/quran";
import type { AyahRef } from "../quran/types";
import { collectUnits, type Unit } from "./splitMemorization";
import type { MemorizationPlan, PlanResult } from "./types";

/** Once the previous memorization exceeds this many pages, the review becomes a sliding window. */
export const NEAR_REVIEW_WINDOW_PAGES = 10;
const EPS = 1e-9;

/**
 * Near review of one meeting. Part of the review log read by later engines; never modified.
 */
export interface NearReviewEntry {
  readonly meetingNumber: number;
  readonly start: AyahRef;
  readonly end: AyahRef;
  /** Page units, same scale as the memorization log. */
  readonly startPosition: number;
  readonly endPosition: number;
  readonly length: number;
  /** True once the previous memorization exceeded the window and the window started to slide. */
  readonly windowSlid: boolean;
  /**
   * How much longer than the exact window the review is, because the window start was moved
   * back to the beginning of the ayah it cut (an ayah is never split). 0 when it fell on an ayah start.
   */
  readonly overshoot: number;
}

const fail = (message: string): PlanResult<never> => ({
  ok: false,
  error: { code: "INTERNAL_CHECK_FAILED", message },
});
const same = (a: AyahRef, b: AyahRef) =>
  a.surah === b.surah && a.ayah === b.ayah;

/**
 * Builds the near review for every meeting (index 0 = meeting 1, always null).
 *
 * Meeting k reviews what was memorized in meetings 1..k-1:
 *  - while that is at most 10 pages: all of it, from the start of the memorization;
 *  - beyond 10 pages: the last 10 pages, starting at the beginning of the ayah that contains the exact
 *    start point, so the window is never shorter than 10 pages and no ayah is split.
 */
export function buildNearReview(
  quran: Quran,
  plan: MemorizationPlan,
): PlanResult<(NearReviewEntry | null)[]> {
  const segs = plan.segments;
  if (segs.length === 0) return fail("لا توجد حصص حفظ لبناء المراجعة القريبة.");
  const collected = collectUnits(quran, plan.startPosition, plan.endPosition);
  if (!collected.ok) return collected;
  const units = collected.value;

  const firstIdx = units.findIndex((u) => same(u.ayah, segs[0].start));
  if (firstIdx < 0) return fail("بداية الحفظ غير موجودة في بيانات الآيات.");
  const indexOfEnd = new Map<string, number>();
  units.forEach((u, i) => indexOfEnd.set(`${u.ayah.surah}:${u.ayah.ayah}`, i));

  const S = plan.startPosition;
  const entries: (NearReviewEntry | null)[] = [null];
  let startIdx = firstIdx; // never moves backwards
  for (let k = 2; k <= segs.length; k++) {
    const prev = segs[k - 2];
    const endIdx = indexOfEnd.get(`${prev.end.surah}:${prev.end.ayah}`);
    if (endIdx === undefined)
      return fail(`نهاية حصة اللقاء ${k - 1} غير موجودة في بيانات الآيات.`);
    const total = prev.endPosition - S;
    const slid = total > NEAR_REVIEW_WINDOW_PAGES + EPS;
    if (slid) {
      const target = prev.endPosition - NEAR_REVIEW_WINDOW_PAGES;
      // the last ayah that starts at or before the exact window start
      while (
        startIdx + 1 <= endIdx &&
        units[startIdx + 1].startPosition <= target + EPS
      )
        startIdx++;
    }
    const first: Unit = units[startIdx];
    const length = prev.endPosition - first.startPosition;
    entries.push({
      meetingNumber: k,
      start: first.ayah,
      end: prev.end,
      startPosition: first.startPosition,
      endPosition: prev.endPosition,
      length,
      windowSlid: slid,
      overshoot: slid ? Math.max(0, length - NEAR_REVIEW_WINDOW_PAGES) : 0,
    });
  }

  const problems = verifyNearReview(plan, entries, units);
  if (problems.length)
    return fail(
      "فشل التحقق الداخلي من المراجعة القريبة: " + problems.join("؛ "),
    );
  return { ok: true, value: entries };
}

/**
 * Internal check: the review of a meeting ends exactly where the previous meeting's memorization ends,
 * never includes the meeting's own new memorization, never starts before the memorization began,
 * never drops material inside the window, and its start never moves backwards.
 */
export function verifyNearReview(
  plan: MemorizationPlan,
  entries: readonly (NearReviewEntry | null)[],
  units: readonly Unit[],
): string[] {
  const problems: string[] = [];
  const segs = plan.segments;
  if (entries.length !== segs.length)
    return ["عدد المراجعات لا يساوي عدد اللقاءات"];
  if (entries[0] !== null) problems.push("اللقاء الأول يجب ألا يحوي مراجعة");
  let lastStart = -Infinity;
  for (let k = 2; k <= segs.length; k++) {
    const e = entries[k - 1];
    const prev = segs[k - 2];
    const cur = segs[k - 1];
    if (!e) {
      problems.push(`لا مراجعة قريبة في اللقاء ${k}`);
      continue;
    }
    if (e.meetingNumber !== k) problems.push(`ترقيم مراجعة اللقاء ${k} خاطئ`);
    if (
      !same(e.end, prev.end) ||
      Math.abs(e.endPosition - prev.endPosition) > 1e-6
    )
      problems.push(
        `نهاية مراجعة اللقاء ${k} لا تساوي نهاية حفظ اللقاء ${k - 1}`,
      );
    if (e.endPosition > cur.startPosition + 1e-6)
      problems.push(`مراجعة اللقاء ${k} تتداخل مع حفظه الجديد`);
    if (e.startPosition < plan.startPosition - 1e-6)
      problems.push(`مراجعة اللقاء ${k} تبدأ قبل بداية الحفظ`);
    if (e.startPosition > e.endPosition - 1e-9)
      problems.push(`مراجعة اللقاء ${k} فارغة`);
    if (e.startPosition < lastStart - 1e-9)
      problems.push(`بداية المراجعة تراجعت عند اللقاء ${k}`);
    lastStart = e.startPosition;
    const total = prev.endPosition - plan.startPosition;
    if (!e.windowSlid) {
      if (!same(e.start, segs[0].start))
        problems.push(`مراجعة اللقاء ${k} لا تبدأ من بداية الحفظ`);
    } else {
      if (e.length < NEAR_REVIEW_WINDOW_PAGES - 1e-6)
        problems.push(
          `نافذة اللقاء ${k} أقصر من ${NEAR_REVIEW_WINDOW_PAGES} صفحات`,
        );
      const u = units.find((x) => same(x.ayah, e.start));
      if (!u || Math.abs(u.startPosition - e.startPosition) > 1e-6)
        problems.push(`بداية نافذة اللقاء ${k} ليست بداية آية`);
      else if (e.overshoot > u.endPosition - u.startPosition + 1e-6)
        problems.push(`زيادة نافذة اللقاء ${k} أكبر من آية`);
      if (total <= NEAR_REVIEW_WINDOW_PAGES)
        problems.push(
          `نافذة منزلقة قبل تجاوز ${NEAR_REVIEW_WINDOW_PAGES} صفحات عند اللقاء ${k}`,
        );
    }
  }
  return problems;
}
