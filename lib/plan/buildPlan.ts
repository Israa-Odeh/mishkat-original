import type { Quran } from "../quran/quran";
import type { AyahRef } from "../quran/types";
import type { PlanRow, PlanSummaryData, VerseRange } from "../planTypes";
import { examTitle, planExams, verifyExams, type ExamPlacement } from "./exams";
import { formatPages } from "./formatPages";
import type { MemorizationLevel } from "./levels";
import { buildNearReview, type NearReviewEntry } from "./nearReview";
import { buildRemoteReview, type RemoteReviewPlan } from "./remoteReview";
import { splitMemorization } from "./splitMemorization";
import { buildTimeline, verifyTimeline, type TimelineItem } from "./timeline";
import type { MemorizationPlan, PlanResult } from "./types";

export interface BuildPlanInput {
  startPage: number;
  endPage: number;
  level: MemorizationLevel;
  meetingsPerWeek: number;
  /** Optional remote-review range (whole pages). Without it no remote review is built. */
  remote?: { startPage: number; endPage: number };
}

export interface BuiltPlan {
  rows: PlanRow[];
  summary: PlanSummaryData;
  /**
   * The memorization log consumed by the review engines. Its meeting numbers count the memorization
   * meetings only (before exams are inserted); the final meeting numbers are in `timeline`.
   */
  memorization: MemorizationPlan;
  /** The near-review log, one entry per memorization segment (index 0 = null). */
  nearReview: (NearReviewEntry | null)[];
  /** The remote-review log, one entry per meeting of the timeline, or null when not enabled. */
  remoteReview: RemoteReviewPlan | null;
  /** Trial exams: periodic ones plus the final one. */
  exams: ExamPlacement[];
  /** Every meeting of the plan in order: memorization and exams, with the final numbers. */
  timeline: TimelineItem[];
  /** What was actually memorized in the plan, from its first ayah to its last: "من الفاتحة 1 إلى البقرة 145". */
  memorizedRangeText: string;
}

const internal = (message: string): PlanResult<never> => ({
  ok: false,
  error: { code: "INTERNAL_CHECK_FAILED", message },
});

function verseRange(
  quran: Quran,
  start: AyahRef,
  end: AyahRef,
): VerseRange | null {
  const a = quran.getSurah(start.surah);
  const b = quran.getSurah(end.surah);
  if (!a.ok || !b.ok) return null;
  return {
    start: { surah: a.value.nameArabic, ayah: start.ayah },
    end: { surah: b.value.nameArabic, ayah: end.ayah },
  };
}

/** "الاختبار التجريبي الأول (من الفاتحة 1 إلى البقرة 141)" */
function examText(quran: Quran, exam: ExamPlacement): string | null {
  const range = verseRange(quran, exam.start, exam.end);
  if (!range) return null;
  return `${examTitle(exam.ordinal)} (من ${range.start.surah} ${range.start.ayah} إلى ${range.end.surah} ${range.end.ayah})`;
}

/** Turns the form inputs into table rows and summary figures. No UI code here. */
export function buildPlan(
  quran: Quran,
  input: BuildPlanInput,
): PlanResult<BuiltPlan> {
  const split = splitMemorization(quran, input);
  if (!split.ok) return split;
  const plan = split.value;

  const near = buildNearReview(quran, plan);
  if (!near.ok) return near;

  const exams = planExams(input.level, plan);
  const examProblems = verifyExams(input.level, plan, exams);
  if (examProblems.length)
    return internal(
      "فشل التحقق الداخلي من الاختبارات: " + examProblems.join("؛ "),
    );

  const timeline = buildTimeline(
    plan.segments.length,
    exams,
    input.meetingsPerWeek,
  );
  const timelineProblems = verifyTimeline(
    timeline,
    plan.segments.length,
    exams,
    input.meetingsPerWeek,
  );
  if (timelineProblems.length)
    return internal(
      "فشل التحقق الداخلي من ترقيم اللقاءات: " + timelineProblems.join("؛ "),
    );

  // remote review is independent and continues through the exam meetings: it needs only the meeting count
  const remote = input.remote
    ? buildRemoteReview(quran, input.remote, timeline.length)
    : null;
  if (remote && !remote.ok) return remote;
  const remoteLog = remote ? remote.value : null;

  const rows: PlanRow[] = [];
  for (const item of timeline) {
    const rem = remoteLog ? remoteLog.entries[item.meetingNumber - 1] : null;
    const remoteReview = rem ? verseRange(quran, rem.start, rem.end) : null;
    if (rem && !remoteReview) return internal("تعذّر قراءة اسم السورة.");

    if (item.kind === "exam") {
      const text = examText(quran, exams[item.examIndex!]);
      if (text === null) return internal("تعذّر قراءة اسم السورة.");
      rows.push({
        meetingNumber: item.meetingNumber,
        weekNumber: item.weekNumber,
        kind: "exam",
        memorization: null,
        pages: null,
        nearReview: null,
        remoteReview,
        examMaterial: text,
      });
      continue;
    }

    const seg = plan.segments[item.segmentIndex!];
    const review = near.value[item.segmentIndex!];
    const memorization = verseRange(quran, seg.start, seg.end);
    const nearReview = review
      ? verseRange(quran, review.start, review.end)
      : null;
    if (!memorization || (review && !nearReview))
      return internal("تعذّر قراءة اسم السورة.");
    rows.push({
      meetingNumber: item.meetingNumber,
      weekNumber: item.weekNumber,
      kind: "memorization",
      memorization,
      pages: formatPages(seg.pageParts),
      nearReview,
      remoteReview,
      examMaterial: null,
    });
  }

  const whole = verseRange(
    quran,
    plan.segments[0].start,
    plan.segments[plan.segments.length - 1].end,
  );
  if (!whole) return internal("تعذّر قراءة اسم السورة.");

  return {
    ok: true,
    value: {
      memorizedRangeText: `من ${whole.start.surah} ${whole.start.ayah} إلى ${whole.end.surah} ${whole.end.ayah}`,
      rows,
      memorization: plan,
      nearReview: near.value,
      remoteReview: remoteLog,
      exams,
      timeline,
      summary: {
        totalPages: input.endPage - input.startPage + 1,
        meetingsCount: rows.length,
        examsCount: exams.length,
      },
    },
  };
}
