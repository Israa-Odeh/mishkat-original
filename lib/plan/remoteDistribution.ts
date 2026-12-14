import type { AyahRef } from "../quran/types";
import type { Unit } from "./splitMemorization";
import type { PlanResult } from "./types";

/**
 * Remote-review distribution algorithm. Kept apart from every other engine so it can be tuned
 * or replaced without touching memorization or near review.
 */
export interface RemoteDistributionConfig {
  /**
   * Smallest portion worth reviewing in one meeting, in pages. When the range is too small for the
   * number of meetings, the portions stay this size and the cycle repeats. 0 = no minimum.
   */
  minPortionPages: number;
}

export const DEFAULT_REMOTE_CONFIG: RemoteDistributionConfig = {
  minPortionPages: 0.5,
};

const EPS = 1e-9;

/** One piece of the remote-review range. One full pass over all portions covers the range exactly once. */
export interface RemotePortion {
  readonly index: number; // 1-based
  readonly start: AyahRef;
  readonly end: AyahRef;
  readonly startPosition: number;
  readonly endPosition: number;
  readonly length: number;
  readonly ayahCount: number;
}

const fail = (message: string): PlanResult<never> => ({
  ok: false,
  error: { code: "INTERNAL_CHECK_FAILED", message },
});

/** The ayah end nearest to `target` among [lo, hi] that passes `allow` (the earlier one on a tie); -1 when none does. */
function pickNearest(
  units: readonly Unit[],
  lo: number,
  hi: number,
  target: number,
  allow: ((unit: Unit) => boolean) | undefined,
): number {
  let best = -1;
  for (let i = lo; i <= hi; i++) {
    if (allow && !allow(units[i])) continue;
    if (
      best < 0 ||
      Math.abs(units[i].endPosition - target) <
        Math.abs(units[best].endPosition - target) - EPS
    )
      best = i;
  }
  return best;
}

/**
 * The `portions - 1` cuts that end the next `portions - 1` portions, after the ayah at index `prevCut`, chosen
 * together: only allowed ayat, portions as close as possible to `ideal` pages (least sum of squared differences,
 * the earlier cut on a tie). Null when there are not enough allowed ayat.
 */
function balancedCuts(
  units: readonly Unit[],
  prevCut: number,
  portions: number,
  ideal: number,
  allow: (unit: Unit) => boolean,
): number[] | null {
  if (portions <= 1) return [];
  const last = units.length - 1;
  const cand: number[] = [];
  for (let i = prevCut + 1; i < last; i++) if (allow(units[i])) cand.push(i);
  const m = cand.length;
  if (m < portions - 1) return null;
  const cost = (fromIdx: number, toIdx: number) => {
    const len = units[toIdx].endPosition - units[fromIdx].startPosition;
    return (len - ideal) * (len - ideal);
  };
  const INF = Number.POSITIVE_INFINITY;
  // f[j][c]: least cost of j portions ending at candidate c
  const f: number[][] = [];
  const from: number[][] = [];
  f[1] = cand.map((c) => cost(prevCut + 1, c));
  from[1] = cand.map(() => -1);
  for (let j = 2; j <= portions - 1; j++) {
    f[j] = new Array<number>(m).fill(INF);
    from[j] = new Array<number>(m).fill(-1);
    for (let c = j - 1; c < m; c++) {
      for (let p = j - 2; p < c; p++) {
        if (f[j - 1][p] === INF) continue;
        const v = f[j - 1][p] + cost(cand[p] + 1, cand[c]);
        if (v < f[j][c] - EPS) {
          f[j][c] = v;
          from[j][c] = p;
        }
      }
    }
  }
  // the final portion runs to the end of the range
  let bestC = -1;
  let bestV = INF;
  for (let c = portions - 2; c < m; c++) {
    if (f[portions - 1][c] === INF) continue;
    const v = f[portions - 1][c] + cost(cand[c] + 1, last);
    if (v < bestV - EPS) {
      bestV = v;
      bestC = c;
    }
  }
  if (bestC < 0) return null;
  const out: number[] = [];
  let c = bestC;
  for (let j = portions - 1; j >= 1; j--) {
    out.unshift(cand[c]);
    c = from[j][c];
  }
  return out;
}

/**
 * Splits the ayat of the range into balanced portions, cutting only at ayah ends
 * (the cut nearest to the equal-length target; the earlier one on a tie).
 * `units` must be the contiguous ayat of the range.
 */
export function distributeRemote(
  units: readonly Unit[],
  meetingsCount: number,
  config: RemoteDistributionConfig = DEFAULT_REMOTE_CONFIG,
  /**
   * Optional: tells whether a portion may end at this ayah. The cut goes to the nearest ayah end that is allowed
   * (the plain nearest one when none is).
   */
  canCutAfter?: (unit: Unit) => boolean,
): PlanResult<RemotePortion[]> {
  if (units.length === 0) return fail("لا توجد آيات في نطاق المراجعة البعيدة.");
  if (!Number.isInteger(meetingsCount) || meetingsCount < 1)
    return fail("عدد اللقاءات غير صالح.");
  if (!Number.isFinite(config.minPortionPages) || config.minPortionPages < 0)
    return fail("إعداد الحد الأدنى للمقطع غير صالح.");

  const S = units[0].startPosition;
  const E = units[units.length - 1].endPosition;
  const L = E - S;
  const byMinimum =
    config.minPortionPages > 0
      ? Math.max(1, Math.floor(L / config.minPortionPages + EPS))
      : Infinity;
  const count = Math.max(1, Math.min(meetingsCount, byMinimum, units.length));

  const cuts: number[] = []; // index of the last ayah of every portion but the final one
  let prevCut = -1;
  // Where some ayat may not end a portion, the cuts from the first such ayah on are chosen together
  // (balancedCuts) so that a cut pushed away from its equal-length target cannot leave a tiny portion behind it.
  let firstRestricted = units.length;
  if (canCutAfter) {
    for (let i = 0; i < units.length; i++) {
      if (!canCutAfter(units[i])) {
        firstRestricted = i;
        break;
      }
    }
  }
  let triedBalanced = false;
  for (let k = 1; k < count; k++) {
    const target = S + (k * L) / count;
    const lo = prevCut + 1;
    const hi = units.length - 1 - (count - k);
    let best = pickNearest(units, lo, hi, target, canCutAfter);
    if (best < 0) best = pickNearest(units, lo, hi, target, undefined);
    if (canCutAfter && !triedBalanced && best >= firstRestricted) {
      triedBalanced = true;
      const rest = balancedCuts(
        units,
        prevCut,
        count - k + 1,
        L / count,
        canCutAfter,
      );
      if (rest) {
        cuts.push(...rest);
        break;
      }
    }
    cuts.push(best);
    prevCut = best;
  }
  cuts.push(units.length - 1);

  const portions: RemotePortion[] = [];
  let from = 0;
  cuts.forEach((to, i) => {
    portions.push({
      index: i + 1,
      start: units[from].ayah,
      end: units[to].ayah,
      startPosition: units[from].startPosition,
      endPosition: units[to].endPosition,
      length: units[to].endPosition - units[from].startPosition,
      ayahCount: to - from + 1,
    });
    from = to + 1;
  });
  return { ok: true, value: portions };
}
