import type { AyahRef } from "../quran/types";

export type PlanErrorCode =
  | "INVALID_INPUT"
  | "RANGE_OUT_OF_BOUNDS"
  | "EMPTY_RANGE"
  | "INTERNAL_CHECK_FAILED";

export interface PlanError {
  code: PlanErrorCode;
  message: string;
}

export type PlanResult<T> =
  | { ok: true; value: T }
  | { ok: false; error: PlanError };

/** Part of one page covered by a segment, in quarters (0..4) counted from the top of the page. */
export interface PagePart {
  page: number;
  fromQuarter: number;
  toQuarter: number;
}

/**
 * One memorization meeting. This record is the "memorization log": later engines
 * (near/remote review) read it and must never modify it.
 */
export interface MemorizedSegment {
  readonly meetingNumber: number;
  readonly weekNumber: number;
  readonly start: AyahRef;
  readonly end: AyahRef;
  /** Page units: (page - 1) + fraction of the page. */
  readonly startPosition: number;
  readonly endPosition: number;
  readonly length: number;
  readonly ayahCount: number;
  readonly pageParts: readonly PagePart[];
  /** A single ayah that is longer than the meeting quota (it is never split). */
  readonly exceedsQuota: boolean;
}

export interface MemorizationPlan {
  readonly quota: number;
  readonly meetingsPerWeek: number;
  readonly startPosition: number;
  readonly endPosition: number;
  readonly segments: readonly MemorizedSegment[];
  /** True when the requested range had to be moved to the nearest ayah boundary. */
  readonly rangeSnapped: boolean;
  /** True when there were fewer ayat than the planned number of meetings. */
  readonly meetingsReduced: boolean;
}
