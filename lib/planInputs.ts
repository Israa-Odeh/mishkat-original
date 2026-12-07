import { LEVELS, type PlanFormValues } from "@/lib/planFormValidation";

export type SearchParams = Record<string, string | string[] | undefined>;

const first = (value: string | string[] | undefined): string | undefined =>
  Array.isArray(value) ? value[0] : value;

export function serializePlanInputs(formValues: PlanFormValues): string {
  const searchParams = new URLSearchParams();
  searchParams.set("studentName", formValues.studentName.trim());
  if (formValues.level) searchParams.set("level", formValues.level);
  if (formValues.meetings !== null)
    searchParams.set("meetings", String(formValues.meetings));
  searchParams.set("newStart", formValues.newStart.trim());
  searchParams.set("newEnd", formValues.newEnd.trim());
  if (formValues.remoteEnabled) {
    searchParams.set("remote", "1");
    searchParams.set("remoteStart", formValues.remoteStart.trim());
    searchParams.set("remoteEnd", formValues.remoteEnd.trim());
  }
  searchParams.set("exam", formValues.examMaterial.trim());
  return searchParams.toString();
}

// يقرأ ما هو موجود في الرابط دون تحقق (لتعبئة النموذج عند التعديل).
export function readFormValues(params: SearchParams): PlanFormValues {
  const studentLevel = first(params.level);
  const meetings = first(params.meetings);
  return {
    studentName: first(params.studentName) ?? "",
    level: LEVELS.find((formLevel) => formLevel === studentLevel) ?? null,
    meetings: meetings && /^\d+$/.test(meetings) ? Number(meetings) : null,
    newStart: first(params.newStart) ?? "",
    newEnd: first(params.newEnd) ?? "",
    remoteEnabled: first(params.remote) === "1",
    remoteStart: first(params.remoteStart) ?? "",
    remoteEnd: first(params.remoteEnd) ?? "",
    examMaterial: first(params.exam) ?? "",
  };
}
