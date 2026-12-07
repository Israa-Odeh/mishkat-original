import type { AyahRef } from "../quran/types";
import type { MemorizationLevel } from "./levels";
import type { MemorizationPlan } from "./types";

/**
 * Trial exams for the four levels.
 * A periodic exam follows every `period` pages of completed memorization (cumulative, counted from the
 * start of the memorization); the last meeting of the plan is always an exam.
 * Half page: every 10 pages. Page, two pages and four pages: every 20 pages (a juz).
 * With two- and four-page meetings the 20-page mark always falls exactly on the end of a meeting.
 */
export const EXAM_PERIOD_PAGES: Record<MemorizationLevel, number> = {
  half: 10,
  one: 20,
  two: 20,
  four: 20,
};

const EPS = 1e-9;

export interface ExamPlacement {
  /** The exam is placed right after this memorization segment (0-based). */
  readonly afterSegmentIndex: number;
  /** 1 for the first exam of the plan, 2 for the second, ... */
  readonly ordinal: number;
  /** "periodic" = reached a multiple of the period; "final" = the last meeting of the plan. */
  readonly kind: "periodic" | "final";
  /** Cumulative material: from the start of the memorization to the end of the segment before the exam. */
  readonly start: AyahRef;
  readonly end: AyahRef;
  readonly startPosition: number;
  readonly endPosition: number;
  /** Memorized pages covered by the material. */
  readonly pages: number;
}

const UNITS = [
  "الأول",
  "الثاني",
  "الثالث",
  "الرابع",
  "الخامس",
  "السادس",
  "السابع",
  "الثامن",
  "التاسع",
  "العاشر",
];
/** 11..19: "الحادي عشر" ... "التاسع عشر" */
const TEENS = [
  "الحادي",
  "الثاني",
  "الثالث",
  "الرابع",
  "الخامس",
  "السادس",
  "السابع",
  "الثامن",
  "التاسع",
];
/** 20, 30 ... 90 */
const TENS = [
  "العشرون",
  "الثلاثون",
  "الأربعون",
  "الخمسون",
  "الستون",
  "السبعون",
  "الثمانون",
  "التسعون",
];
/** The unit part of a compound ordinal: 21 = "الحادي والعشرون" */
const COMPOUND_UNITS = [
  "الحادي",
  "الثاني",
  "الثالث",
  "الرابع",
  "الخامس",
  "السادس",
  "السابع",
  "الثامن",
  "التاسع",
];

/** Arabic ordinal in words for 1..99 ("الحادي والعشرون"); null outside that range. */
export function ordinalWord(n: number): string | null {
  if (!Number.isInteger(n) || n < 1 || n > 99) return null;
  if (n <= 10) return UNITS[n - 1];
  if (n <= 19) return `${TEENS[n - 11]} عشر`;
  const tens = TENS[Math.floor(n / 10) - 2];
  const unit = n % 10;
  return unit === 0 ? tens : `${COMPOUND_UNITS[unit - 1]} و${tens}`;
}

/** "الاختبار التجريبي الأول" */
export function examTitle(ordinal: number): string {
  return `الاختبار التجريبي ${ordinalWord(ordinal) ?? `رقم ${ordinal}`}`;
}

/**
 * Where the trial exams go. Rules:
 *  - after the first segment that brings the memorized total to 1 x period, 2 x period, ... pages;
 *  - the last meeting of the plan is an exam. When the last periodic exam already falls right after the
 *    final segment (the total is an exact multiple of the period) it is that final exam: no second,
 *    identical exam is added.
 */
export function planExams(
  level: MemorizationLevel,
  plan: MemorizationPlan,
): ExamPlacement[] {
  const period = EXAM_PERIOD_PAGES[level];
  const segs = plan.segments;
  if (segs.length === 0) return [];

  const make = (
    afterSegmentIndex: number,
    kind: ExamPlacement["kind"],
  ): ExamPlacement => {
    const last = segs[afterSegmentIndex];
    return {
      afterSegmentIndex,
      ordinal: 0,
      kind,
      start: segs[0].start,
      end: last.end,
      startPosition: plan.startPosition,
      endPosition: last.endPosition,
      pages: last.endPosition - plan.startPosition,
    };
  };

  const placements: ExamPlacement[] = [];
  const lastIndex = segs.length - 1;
  for (let k = 1; ; k++) {
    const threshold = plan.startPosition + k * period;
    const i = segs.findIndex((s) => s.endPosition >= threshold - EPS);
    if (i < 0) break;
    if (
      placements.length === 0 ||
      placements[placements.length - 1].afterSegmentIndex !== i
    )
      placements.push(make(i, i === lastIndex ? "final" : "periodic"));
  }
  if (
    placements.length === 0 ||
    placements[placements.length - 1].afterSegmentIndex !== lastIndex
  )
    placements.push(make(lastIndex, "final"));

  return placements.map((p, i) => ({ ...p, ordinal: i + 1 }));
}

/** Internal check of the exam placements. Returns a list of problems (empty = valid). */
export function verifyExams(
  level: MemorizationLevel,
  plan: MemorizationPlan,
  placements: readonly ExamPlacement[],
): string[] {
  const period = EXAM_PERIOD_PAGES[level];
  const problems: string[] = [];
  const segs = plan.segments;
  if (placements.length === 0) return ["لا توجد اختبارات"];
  const last = placements[placements.length - 1];
  if (last.afterSegmentIndex !== segs.length - 1)
    problems.push("الاختبار الأخير ليس بعد آخر حصة حفظ");
  if (last.kind !== "final")
    problems.push("الاختبار الأخير غير موسوم كاختبار نهائي");
  placements.forEach((p, i) => {
    if (p.ordinal !== i + 1) problems.push(`ترقيم الاختبار ${i + 1} خاطئ`);
    if (i > 0 && p.afterSegmentIndex <= placements[i - 1].afterSegmentIndex)
      problems.push(`اختباران في الموضع نفسه عند ${i + 1}`);
    const seg = segs[p.afterSegmentIndex];
    if (!seg) return problems.push(`اختبار ${i + 1} بعد حصة غير موجودة`);
    if (p.end.surah !== seg.end.surah || p.end.ayah !== seg.end.ayah)
      problems.push(`مادة الاختبار ${i + 1} لا تنتهي عند نهاية الحصة قبله`);
    if (
      p.start.surah !== segs[0].start.surah ||
      p.start.ayah !== segs[0].start.ayah
    )
      problems.push(`مادة الاختبار ${i + 1} لا تبدأ من بداية الحفظ`);
    if (Math.abs(p.pages - (seg.endPosition - plan.startPosition)) > 1e-6)
      problems.push(`عدد صفحات الاختبار ${i + 1} خاطئ`);
    if (p.kind === "periodic") {
      // not before its condition, and exactly at the first segment that satisfies it
      const k = placements
        .slice(0, i + 1)
        .filter((x) => x.kind === "periodic").length;
      const threshold = plan.startPosition + k * period;
      if (seg.endPosition < threshold - EPS)
        problems.push(`الاختبار ${i + 1} قبل إتمام ${k * period} صفحة`);
      if (
        p.afterSegmentIndex > 0 &&
        segs[p.afterSegmentIndex - 1].endPosition >= threshold - EPS
      )
        problems.push(`الاختبار ${i + 1} متأخر عن موضعه`);
    }
  });
  // every full period reached has an exam right after the first segment that completes it
  const total = segs[segs.length - 1].endPosition - plan.startPosition;
  for (let k = 1; k * period <= total + EPS; k++) {
    const i = segs.findIndex(
      (x) => x.endPosition >= plan.startPosition + k * period - EPS,
    );
    if (!placements.some((p) => p.afterSegmentIndex === i))
      problems.push(`لا اختبار بعد ${k * period} صفحة`);
  }
  return problems;
}
