import type { AyahRef } from "../quran/types";
import type { Quran } from "../quran/quran";
import { JUZ_AMMA_FIRST_PAGE, JUZ_AMMA_HALF_ENDS } from "./juzAmma";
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
  /**
   * Half-page level only: cuts also respect surah boundaries (see `chooseCut`). Cuts are still made only at ayah
   * ends, and the surah-name / basmallah lines are never counted (positions already ignore them).
   */
  surahAware?: boolean;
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

/** How far (as a fraction of a page) a surah end may be from the middle of the page and still be used as the cut. */
const SURAH_END_TOLERANCE = 0.15;
/** A surah this short (in pages) or shorter is never split. */
const SHORT_SURAH_PAGES = 0.5;
/**
 * At a page boundary, if the surah that is being recited ends within this many lines of the next page, the meeting
 * is extended to finish it (so a stray line or two of a surah never starts the next meeting).
 */
const MAX_TAIL_LINES = 2;
/** In Juz Amma, a piece of the fixed table that is cut short by the range's edge and is shorter than this (pages) joins its neighbour. */
const MIN_CLIPPED_PIECE = 0.25;

interface SurahInfo {
  verses: number[]; // index = surah number
  short: boolean[]; // index = surah number: length <= SHORT_SURAH_PAGES
  ayahLines: number[]; // index = page: number of ayah lines on the page
}

const surahInfoCache = new WeakMap<Quran, SurahInfo>();

/** Verse counts and "short surah" flags, from the ayah-line positions of the whole mushaf. */
function surahInfo(quran: Quran): SurahInfo | null {
  const cached = surahInfoCache.get(quran);
  if (cached) return cached;
  const verses: number[] = [0];
  for (let n = 1; n <= 114; n++) {
    const s = quran.getSurah(n);
    if (!s.ok) return null;
    verses.push(s.value.versesCount);
  }
  const endOf = new Map<string, number>();
  const ayahLines: number[] = [0];
  for (let page = 1; page <= 604; page++) {
    const r = quran.getPageAyahEnds(page);
    if (!r.ok) return null;
    for (const e of r.value)
      endOf.set(`${e.ayah.surah}:${e.ayah.ayah}`, e.endPosition);
    const lines = quran.getPageLines(page);
    if (!lines.ok) return null;
    ayahLines.push(lines.value.filter((l) => l.kind === "ayah").length);
  }
  const short: boolean[] = [false];
  let prevEnd = 0;
  for (let n = 1; n <= 114; n++) {
    const end = endOf.get(`${n}:${verses[n]}`);
    if (end === undefined) return null;
    short.push(end - prevEnd <= SHORT_SURAH_PAGES + EPS);
    prevEnd = end;
  }
  const info = { verses, short, ayahLines };
  surahInfoCache.set(quran, info);
  return info;
}

/** A meeting may end at this ayah: not inside a short surah, and not at ayah 1 of a new surah. */
function cutAllowed(unit: Unit, info: SurahInfo): boolean {
  const { surah, ayah } = unit.ayah;
  if (ayah < info.verses[surah] && info.short[surah]) return false;
  if (ayah === 1 && info.verses[surah] > 1) return false;
  return true;
}

/**
 * Chooses the ayah (index in `units`, within [lo, hi]) that ends a meeting whose ideal end is `target`.
 * Without `info` it is simply the ayah end nearest to the target (the earlier ayah wins a tie).
 * With `info` (half-page level):
 *  - a cut inside a short surah is not allowed (such a surah is never split);
 *  - a segment never ends with ayah 1 of a new surah;
 *  - at a page boundary, if the surah being recited ends within MAX_TAIL_LINES lines of the next page, the cut is
 *    made at that surah end;
 *  - at the middle of a page, if a surah ends within ±15% of the middle, the cut is made there.
 * If no ayah satisfies the rules inside [lo, hi], the plain nearest ayah end is used.
 */
function chooseCut(
  units: Unit[],
  lo: number,
  hi: number,
  target: number,
  info: SurahInfo | null,
): { index: number; tail: boolean } {
  const end = (u: Unit) => u.endPosition;
  if (!info) return { index: nearest(units, lo, hi, target, end), tail: false };

  const allowed: number[] = [];
  for (let i = lo; i <= hi; i++)
    if (cutAllowed(units[i], info)) allowed.push(i);
  if (allowed.length === 0)
    return { index: nearest(units, lo, hi, target, end), tail: false };

  const frac = target - Math.floor(target + EPS);
  const atPageBoundary = frac < 1e-7 || frac > 1 - 1e-7;
  if (atPageBoundary) {
    const page = Math.round(target) + 1; // the page that follows the boundary
    const lines = info.ayahLines[page];
    if (lines) {
      const window = MAX_TAIL_LINES / lines;
      // the ayah that ends exactly at the boundary: the surah being recited
      let before = -1;
      for (let i = lo - 1; i <= hi; i++)
        if (i >= 0 && units[i].endPosition <= target + EPS) before = i;
      // a short surah is never split anyway, so the rule is only for longer surahs
      if (before >= 0 && !info.short[units[before].ayah.surah]) {
        for (const i of allowed) {
          const u = units[i];
          if (u.endPosition <= target + EPS) continue;
          if (u.endPosition - target > window + EPS) break;
          if (u.ayah.surah !== units[before].ayah.surah) break;
          if (u.ayah.ayah === info.verses[u.ayah.surah])
            return { index: i, tail: true };
        }
      }
    }
  }
  const atPageMiddle = Math.abs(frac - 0.5) < 1e-7;
  if (atPageMiddle) {
    let best = -1;
    for (const i of allowed) {
      const { surah, ayah } = units[i].ayah;
      if (ayah !== info.verses[surah]) continue; // not the end of a surah
      const d = Math.abs(units[i].endPosition - target);
      if (d > SURAH_END_TOLERANCE + EPS) continue;
      if (best < 0 || d < Math.abs(units[best].endPosition - target) - EPS)
        best = i;
    }
    if (best >= 0) return { index: best, tail: false };
  }

  let best = allowed[0];
  for (const i of allowed) {
    if (
      Math.abs(units[i].endPosition - target) <
      Math.abs(units[best].endPosition - target) - EPS
    )
      best = i;
  }
  return { index: best, tail: false };
}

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

  const info = input.surahAware ? surahInfo(quran) : null;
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

  // 2. the rest. At the half-page level the part that lies in Juz Amma (pages 582-604) follows a fixed table of
  // meetings (see juzAmma.ts); everything before it is split into meetings of about `quota`.
  let planned = 0;
  let meetings = 0;
  if (prevCut < last) {
    const juzStart = JUZ_AMMA_FIRST_PAGE - 1;
    let juzFrom = -1; // index of the first ayah that lies in Juz Amma
    if (info) {
      for (let i = prevCut + 1; i <= last; i++) {
        if (units[i].startPosition >= juzStart - EPS) {
          juzFrom = i;
          break;
        }
      }
    }
    const lastBefore = juzFrom >= 0 ? juzFrom - 1 : last;

    // 2a. before Juz Amma: the ayah end nearest to S' + k * quota
    if (lastBefore > prevCut) {
      const tailFirst = prevCut + 1;
      const tailStart = units[tailFirst].startPosition;
      const tailEnd = units[lastBefore].endPosition;
      planned = Math.max(1, Math.ceil((tailEnd - tailStart) / quota - 1e-7));
      meetings = Math.min(planned, lastBefore - tailFirst + 1);
      const forced = new Map<number, number>(); // meeting number -> its last ayah, set by the rebalancing below
      for (let k = 1; k < meetings; k++) {
        const lo = prevCut + 1;
        const hi = lastBefore - (meetings - k);
        const fixed = forced.get(k);
        const pick =
          fixed !== undefined
            ? { index: fixed, tail: false }
            : chooseCut(units, lo, hi, tailStart + k * quota, info);
        const idx = pick.index;
        cuts.push(idx);
        prevCut = idx;
        // The previous meeting went past the page boundary to finish a surah, so the next one starts later than
        // planned. Share what is left of the two following meetings evenly instead of leaving one of them short.
        if (info && pick.tail && k + 1 < meetings) {
          const e2 =
            k + 2 < meetings
              ? chooseCut(
                  units,
                  idx + 2,
                  lastBefore - (meetings - (k + 2)),
                  tailStart + (k + 2) * quota,
                  info,
                ).index
              : lastBefore;
          let best = -1;
          let bestGap = Infinity;
          for (let m = idx + 1; m < e2; m++) {
            if (!cutAllowed(units[m], info)) continue;
            const a = units[m].endPosition - units[idx].endPosition;
            const b = units[e2].endPosition - units[m].endPosition;
            const gap = Math.abs(a - b);
            if (gap < bestGap - EPS) {
              bestGap = gap;
              best = m;
            }
          }
          if (best >= 0) forced.set(k + 1, best);
        }
      }
      cuts.push(lastBefore);
      prevCut = lastBefore;
    }

    // 2b. Juz Amma: the fixed meetings of the table, clipped to the range
    if (juzFrom >= 0) {
      const tableCuts: number[] = [];
      for (const [surah, ayah] of JUZ_AMMA_HALF_ENDS) {
        for (let i = juzFrom; i < last; i++) {
          const a = units[i].ayah;
          if (a.surah === surah && a.ayah === ayah) {
            tableCuts.push(i);
            break;
          }
        }
      }
      const regionStart = units[juzFrom].startPosition;
      // a piece shorter than this at either end of the range joins its neighbour
      if (
        tableCuts.length > 0 &&
        units[tableCuts[0]].endPosition - regionStart < MIN_CLIPPED_PIECE - EPS
      )
        tableCuts.shift();
      if (
        tableCuts.length > 0 &&
        units[last].endPosition -
          units[tableCuts[tableCuts.length - 1]].endPosition <
          MIN_CLIPPED_PIECE - EPS
      )
        tableCuts.pop();
      cuts.push(...tableCuts);
      cuts.push(last);
      prevCut = last;
    }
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
    surahAware: level === "half",
  });
}
