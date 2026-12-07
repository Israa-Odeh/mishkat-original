import type { AyahRef } from "../quran/types";
import type { Quran } from "../quran/quran";
import { LEVEL_QUOTA, type MemorizationLevel } from "./levels";
import type {
  MemorizationPlan,
  MemorizedSegment,
  PagePart,
  PlanError,
  PlanResult,
} from "./types";

const EPS = 1e-9;
const fail = (code: PlanError["code"], message: string): PlanResult<never> => ({
  ok: false,
  error: { code, message },
});

export interface Unit {
  ayah: AyahRef;
  startPosition: number;
  endPosition: number;
}

/** All ayat that end on the pages touched by [startPosition, endPosition], with their start/end positions. */
export function collectUnits(
  quran: Quran,
  startPosition: number,
  endPosition: number,
): PlanResult<Unit[]> {
  const units: Unit[] = [];
  let prevEnd = Math.floor(startPosition + EPS);
  for (
    let page = Math.floor(startPosition + EPS) + 1;
    page <= Math.ceil(endPosition - EPS);
    page++
  ) {
    const r = quran.getPageAyahEnds(page);
    if (!r.ok) return fail("RANGE_OUT_OF_BOUNDS", r.error.message);
    for (const e of r.value) {
      units.push({
        ayah: e.ayah,
        startPosition: prevEnd,
        endPosition: e.endPosition,
      });
      prevEnd = e.endPosition;
    }
  }
  return { ok: true, value: units };
}

export interface SplitInput {
  /** Page units: top of page p is p - 1, bottom is p. */
  startPosition: number;
  endPosition: number;
  /** Pages per meeting (0.5, 1, 2, 4). */
  quota: number;
  meetingsPerWeek: number;
  /**
   * Pages 1 and 2 of the mushaf have only 8 lines, so each one counts as a half page: when true, each of them
   * (the part of it inside the range) is ONE meeting and is never split. The rest is split by `quota` as usual.
   */
  wholeLeadingPages?: boolean;
}

/** The pages (1 and 2) that are kept whole at the half-page level. */
const LEADING_WHOLE_PAGES = [1, 2];

const nearest = (
  units: Unit[],
  from: number,
  to: number,
  target: number,
  pick: (u: Unit) => number,
): number => {
  let best = from;
  for (let i = from; i <= to; i++) {
    // strict "<" keeps the earlier ayah on a tie
    if (
      Math.abs(pick(units[i]) - target) <
      Math.abs(pick(units[best]) - target) - EPS
    )
      best = i;
  }
  return best;
};

function toParts(startPos: number, endPos: number): PagePart[] {
  const parts: PagePart[] = [];
  for (
    let page = Math.floor(startPos + EPS) + 1;
    page <= Math.ceil(endPos - EPS);
    page++
  ) {
    const from = Math.max(startPos - (page - 1), 0);
    const to = Math.min(endPos - (page - 1), 1);
    parts.push({
      page,
      fromQuarter: Math.round(from * 4),
      toQuarter: Math.round(to * 4),
    });
  }
  const kept = parts.filter((p) => p.toQuarter > p.fromQuarter);
  if (kept.length > 0) return kept;
  // a very small piece inside one quarter: show the quarter it touches
  const p = parts[0];
  const q = Math.min(Math.floor((startPos - (p.page - 1)) * 4 + EPS), 3);
  return [{ page: p.page, fromQuarter: q, toQuarter: q + 1 }];
}

/** Core engine: splits [startPosition, endPosition] into meetings of about `quota` pages, cutting only at ayah ends. */
export function splitRange(
  quran: Quran,
  input: SplitInput,
): PlanResult<MemorizationPlan> {
  const { startPosition, endPosition, quota, meetingsPerWeek } = input;
  if (![startPosition, endPosition, quota].every(Number.isFinite) || quota <= 0)
    return fail("INVALID_INPUT", "مقدار الحصة أو حدود النطاق غير صالحة.");
  if (
    !Number.isInteger(meetingsPerWeek) ||
    meetingsPerWeek < 1 ||
    meetingsPerWeek > 7
  )
    return fail(
      "INVALID_INPUT",
      "عدد اللقاءات الأسبوعية يجب أن يكون من 1 إلى 7.",
    );
  if (startPosition < 0 || endPosition > 604 || startPosition >= endPosition)
    return fail(
      "RANGE_OUT_OF_BOUNDS",
      "نطاق الحفظ يجب أن يقع بين الصفحة 1 والصفحة 604، وبدايته قبل نهايته.",
    );

  const collected = collectUnits(quran, startPosition, endPosition);
  if (!collected.ok) return collected;
  const units = collected.value;
  if (units.length === 0)
    return fail("EMPTY_RANGE", "لا توجد آيات في هذا النطاق.");

  const first = nearest(
    units,
    0,
    units.length - 1,
    startPosition,
    (u) => u.startPosition,
  );
  const last = nearest(
    units,
    first,
    units.length - 1,
    endPosition,
    (u) => u.endPosition,
  );
  const S = units[first].startPosition;
  const E = units[last].endPosition;
  const rangeSnapped =
    Math.abs(S - startPosition) > EPS || Math.abs(E - endPosition) > EPS;

  const cuts: number[] = []; // index of the last ayah of every meeting except the final one
  let prevCut = first - 1;

  // 1. leading pages kept whole: pages 1 and 2, only the part that lies inside the range
  if (input.wholeLeadingPages) {
    for (const page of LEADING_WHOLE_PAGES) {
      if (S >= page - EPS || E <= page - 1 + EPS) continue; // this page is not in the range
      if (page >= E - EPS) {
        // the range ends inside or at the end of this page: what is left of it is the final meeting
        cuts.push(last);
        prevCut = last;
        break;
      }
      const idx = nearest(units, prevCut + 1, last, page, (u) => u.endPosition);
      if (Math.abs(units[idx].endPosition - page) > EPS)
        return fail(
          "INTERNAL_CHECK_FAILED",
          `الصفحة ${page} لا تنتهي عند نهاية آية.`,
        );
      cuts.push(idx);
      prevCut = idx;
    }
  }

  // 2. the rest: meetings of about `quota`, cut at the ayah end nearest to S' + k * quota
  let planned = 0;
  let meetings = 0;
  if (prevCut < last) {
    const tailFirst = prevCut + 1;
    const tailStart = units[tailFirst].startPosition;
    planned = Math.max(1, Math.ceil((E - tailStart) / quota - 1e-7));
    meetings = Math.min(planned, last - tailFirst + 1);
    for (let k = 1; k < meetings; k++) {
      const lo = prevCut + 1;
      const hi = last - (meetings - k);
      const idx = nearest(
        units,
        lo,
        hi,
        tailStart + k * quota,
        (u) => u.endPosition,
      );
      cuts.push(idx);
      prevCut = idx;
    }
    cuts.push(last);
  }

  const segments: MemorizedSegment[] = [];
  let from = first;
  cuts.forEach((to, i) => {
    const startPos = units[from].startPosition;
    const endPos = units[to].endPosition;
    const ayahCount = to - from + 1;
    const length = endPos - startPos;
    segments.push({
      meetingNumber: i + 1,
      weekNumber: Math.ceil((i + 1) / meetingsPerWeek),
      start: units[from].ayah,
      end: units[to].ayah,
      startPosition: startPos,
      endPosition: endPos,
      length,
      ayahCount,
      pageParts: toParts(startPos, endPos),
      exceedsQuota: ayahCount === 1 && length > quota + EPS,
    });
    from = to + 1;
  });

  const plan: MemorizationPlan = {
    quota,
    meetingsPerWeek,
    startPosition: S,
    endPosition: E,
    segments,
    rangeSnapped,
    meetingsReduced: meetings < planned,
  };
  const problems = verifySplit(plan, units.slice(first, last + 1));
  if (problems.length)
    return fail(
      "INTERNAL_CHECK_FAILED",
      "فشل التحقق الداخلي من التقسيم: " + problems.join("؛ "),
    );
  return { ok: true, value: plan };
}

/**
 * Internal check: the segments cover the range exactly, with no loss, no repeat, no overrun,
 * and every segment starts and ends on a whole ayah (an ayah is never split).
 */
export function verifySplit(
  plan: MemorizationPlan,
  rangeUnits: readonly Unit[],
): string[] {
  const problems: string[] = [];
  const segs = plan.segments;
  if (segs.length === 0) return ["لا توجد حصص"];
  let cursor = 0;
  segs.forEach((s, i) => {
    if (s.meetingNumber !== i + 1) problems.push(`ترقيم اللقاء ${i + 1} خاطئ`);
    if (s.weekNumber !== Math.ceil((i + 1) / plan.meetingsPerWeek))
      problems.push(`رقم الأسبوع للقاء ${i + 1} خاطئ`);
    if (s.ayahCount < 1) problems.push(`حصة فارغة عند اللقاء ${i + 1}`);
    const a = rangeUnits[cursor];
    const b = rangeUnits[cursor + s.ayahCount - 1];
    if (!a || !b) return problems.push(`حصة تتجاوز النطاق عند اللقاء ${i + 1}`);
    if (a.ayah.surah !== s.start.surah || a.ayah.ayah !== s.start.ayah)
      problems.push(`بداية اللقاء ${i + 1} لا تتصل بما قبلها`);
    if (b.ayah.surah !== s.end.surah || b.ayah.ayah !== s.end.ayah)
      problems.push(`نهاية اللقاء ${i + 1} غير صحيحة`);
    cursor += s.ayahCount;
  });
  if (cursor !== rangeUnits.length)
    problems.push("مجموع آيات الحصص لا يساوي آيات النطاق");
  const total = segs.reduce((n, s) => n + s.length, 0);
  if (Math.abs(total - (plan.endPosition - plan.startPosition)) > 1e-6)
    problems.push("مجموع أطوال الحصص لا يساوي طول النطاق");
  return problems;
}

/** Whole-page entry point: range = from the top of startPage to the bottom of endPage (inclusive). */
export function splitMemorization(
  quran: Quran,
  input: {
    startPage: number;
    endPage: number;
    level: MemorizationLevel;
    meetingsPerWeek: number;
  },
): PlanResult<MemorizationPlan> {
  const { startPage, endPage, level, meetingsPerWeek } = input;
  if (
    !Number.isInteger(startPage) ||
    !Number.isInteger(endPage) ||
    startPage < 1 ||
    endPage > 604 ||
    startPage > endPage
  )
    return fail(
      "RANGE_OUT_OF_BOUNDS",
      "صفحتا البداية والنهاية يجب أن تكونا عددين صحيحين بين 1 و604، والبداية لا تتجاوز النهاية.",
    );
  const quota = LEVEL_QUOTA[level];
  if (quota === undefined)
    return fail("INVALID_INPUT", "مستوى الحفظ غير معروف.");
  return splitRange(quran, {
    startPosition: startPage - 1,
    endPosition: endPage,
    quota,
    meetingsPerWeek,
    wholeLeadingPages: level === "half",
  });
}
