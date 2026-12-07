import type { Quran } from "../quran/quran";
import { validatePlanForm, type PlanFormValues } from "../planFormValidation";
import { buildPlanFromForm } from "./buildPlanFromForm";
import type { BuiltPlan } from "./buildPlan";
import { buildSemesterExam, type SemesterExam } from "./semesterExam";

export interface GeneratedPlan {
  built: BuiltPlan;
  exam: SemesterExam;
}

/** Either a complete valid plan, or a list of messages to show (never a partial plan). */
export type GenerateResult =
  | { ok: true; value: GeneratedPlan }
  | { ok: false; errors: string[] };

const fail = (...errors: string[]): GenerateResult => ({ ok: false, errors });

/**
 * Order in which input errors are listed. `label` is shown before the message only for the page fields,
 * whose messages are generic ("هذا الحقل مطلوب."); the other messages already name their field.
 */
export const FIELD_LABELS: readonly (readonly [
  keyof PlanFormValues,
  string | null,
])[] = [
  ["studentName", null],
  ["level", null],
  ["meetings", null],
  ["newStart", "صفحة بداية الحفظ"],
  ["newEnd", "صفحة نهاية الحفظ"],
  ["remoteStart", "صفحة بداية المراجعة البعيدة"],
  ["remoteEnd", "صفحة نهاية المراجعة البعيدة"],
  ["examMaterial", null],
];

/** Final structural check of the finished rows: nothing missing, numbers consecutive. */
function checkRows(built: BuiltPlan): string[] {
  const problems: string[] = [];
  if (built.rows.length !== built.timeline.length)
    problems.push("عدد صفوف الجدول لا يطابق عدد اللقاءات.");
  built.rows.forEach((r, i) => {
    if (r.meetingNumber !== i + 1)
      problems.push(`ترقيم اللقاءات مضطرب عند الصف ${i + 1}.`);
    if (r.kind === "exam" && !r.examMaterial)
      problems.push(`لقاء الاختبار ${r.meetingNumber} بلا مادة.`);
    if (r.kind === "memorization" && (!r.memorization || !r.pages))
      problems.push(`لقاء الحفظ ${r.meetingNumber} بلا مقطع.`);
  });
  if (
    built.rows.length > 0 &&
    built.rows[built.rows.length - 1].kind !== "exam"
  )
    problems.push("اللقاء الأخير ليس اختبارًا.");
  return problems;
}

/**
 * The single server-side entry point: validates the inputs (the form is never trusted alone),
 * the Quran data, then builds and re-checks the plan. No limit on the number of meetings.
 *
 * @param dataProblems result of the Quran data integrity check (empty = valid)
 */
export function generatePlan(
  quran: Quran,
  values: PlanFormValues,
  dataProblems: readonly string[],
): GenerateResult {
  try {
    const inputErrors = validatePlanForm(values);
    const messages = FIELD_LABELS.flatMap(([key, label]) => {
      const message = inputErrors[key];
      return message ? [label ? `${label}: ${message}` : message] : [];
    });
    if (messages.length > 0) return { ok: false, errors: messages };

    if (dataProblems.length > 0)
      return fail("بيانات المصحف غير مكتملة، تعذّر إنشاء الخطة.");

    const built = buildPlanFromForm(quran, values);
    if (!built.ok) return fail(built.error.message);

    const rowProblems = checkRows(built.value);
    if (rowProblems.length > 0)
      return fail("فشل التحقق النهائي من الخطة: " + rowProblems.join("؛ "));

    const exam = buildSemesterExam(
      values.examMaterial,
      built.value.memorizedRangeText,
    );
    if (!exam.ok) return fail(exam.error.message);

    return { ok: true, value: { built: built.value, exam: exam.value } };
  } catch {
    return fail("حدث خطأ غير متوقع أثناء إنشاء الخطة. يرجى المحاولة مرة أخرى.");
  }
}
