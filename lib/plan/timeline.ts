import type { ExamPlacement } from "./exams";

/** One meeting of the final plan, in order. The meeting and week numbers of the plan come from here. */
export interface TimelineItem {
  readonly meetingNumber: number;
  readonly weekNumber: number;
  readonly kind: "memorization" | "exam";
  /** Index into the memorization segments (kind = memorization). */
  readonly segmentIndex?: number;
  /** Index into the exam placements (kind = exam). */
  readonly examIndex?: number;
}

/**
 * Interleaves the memorization segments with the exams (each exam goes right after its segment, in its
 * own meeting) and numbers meetings and weeks over the whole sequence.
 */
export function buildTimeline(
  segmentCount: number,
  exams: readonly ExamPlacement[],
  meetingsPerWeek: number,
): TimelineItem[] {
  const items: TimelineItem[] = [];
  const add = (kind: "memorization" | "exam", index: number) => {
    const meetingNumber = items.length + 1;
    items.push({
      meetingNumber,
      weekNumber: Math.ceil(meetingNumber / meetingsPerWeek),
      kind,
      ...(kind === "memorization"
        ? { segmentIndex: index }
        : { examIndex: index }),
    });
  };
  let examIdx = 0;
  for (let s = 0; s < segmentCount; s++) {
    add("memorization", s);
    while (examIdx < exams.length && exams[examIdx].afterSegmentIndex === s)
      add("exam", examIdx++);
  }
  return items;
}

/** Internal check: no segment lost or repeated, no exam lost, exams never before their segment, numbering continuous. */
export function verifyTimeline(
  items: readonly TimelineItem[],
  segmentCount: number,
  exams: readonly ExamPlacement[],
  meetingsPerWeek: number,
): string[] {
  const problems: string[] = [];
  if (items.length !== segmentCount + exams.length)
    problems.push("عدد اللقاءات لا يساوي الحصص والاختبارات معًا");
  const segs = items
    .filter((i) => i.kind === "memorization")
    .map((i) => i.segmentIndex);
  if (segs.length !== segmentCount || segs.some((s, i) => s !== i))
    problems.push("حصص الحفظ ناقصة أو مكررة أو غير مرتبة");
  const ex = items.filter((i) => i.kind === "exam").map((i) => i.examIndex);
  if (ex.length !== exams.length || ex.some((e, i) => e !== i))
    problems.push("الاختبارات ناقصة أو مكررة أو غير مرتبة");
  items.forEach((it, i) => {
    if (it.meetingNumber !== i + 1) problems.push(`ترقيم اللقاء ${i + 1} خاطئ`);
    if (it.weekNumber !== Math.ceil((i + 1) / meetingsPerWeek))
      problems.push(`رقم الأسبوع للقاء ${i + 1} خاطئ`);
    if (it.kind === "exam") {
      const prev = items[i - 1];
      if (
        !prev ||
        prev.kind !== "memorization" ||
        prev.segmentIndex !== exams[it.examIndex!].afterSegmentIndex
      )
        if (!(prev && prev.kind === "exam"))
          problems.push(`الاختبار في اللقاء ${i + 1} ليس بعد حصته`);
    }
  });
  return problems;
}
