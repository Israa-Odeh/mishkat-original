import type { PlanResult } from "./types";

export interface SemesterExam {
  /** The user's material, as typed (trimmed), without a trailing copy of the automatic part. */
  material: string;
  /** The automatic part: "+ (من الفاتحة 1 إلى البقرة 145)" */
  suffix: string;
  /** material + suffix, ready to display. */
  text: string;
}

const DIACRITICS = /[ً-ٰٟـ]/g;
const norm = (s: string) =>
  s.replace(DIACRITICS, "").replace(/\s+/g, " ").trim();

/** The automatic part as it may come back in pasted text: "+ (من X a إلى Y b)", final period optional. */
const AUTO_TAIL = /\s*\+\s*\(\s*من [^()]*\)\s*\.?\s*$/;

function stripAuto(text: string): string {
  const n = norm(text);
  const m = AUTO_TAIL.exec(n);
  if (!m) return text.trim();
  // cut the same number of normalized characters from the end of the original (diacritics only add chars)
  const cutWords = norm(m[0]).split(" ").length;
  const words = text.trim().split(/\s+/);
  return words
    .slice(0, Math.max(0, words.length - cutWords))
    .join(" ")
    .replace(/\s*\+\s*$/, "")
    .trim();
}

/**
 * @param input        what the user typed in the exam field
 * @param memorizedRange e.g. "من الفاتحة 1 إلى البقرة 145" (from the plan engine)
 */
export function buildSemesterExam(
  input: string,
  memorizedRange: string,
): PlanResult<SemesterExam> {
  const err = (message: string): PlanResult<never> => ({
    ok: false,
    error: { code: "INVALID_INPUT", message },
  });
  if (typeof input !== "string") return err("مادة الاختبار الفصلي غير صالحة.");
  // The material is optional: a student with no earlier memorization leaves it empty.
  const material = input.trim() === "" ? "" : stripAuto(input);
  if (material === "") {
    const suffix = `(${memorizedRange})`;
    return { ok: true, value: { material, suffix, text: suffix } };
  }
  const suffix = `+ (${memorizedRange})`;
  return {
    ok: true,
    value: { material, suffix, text: `${material} ${suffix}` },
  };
}
