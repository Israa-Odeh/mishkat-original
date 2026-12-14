export const MIN_PAGE = 1;
export const MAX_PAGE = 604;
export const MAX_NAME_LENGTH = 60;
export const MAX_EXAM_LENGTH = 120;
export const LEVELS = ["half", "one", "two", "four"] as const;
export type Level = (typeof LEVELS)[number];

export interface PlanFormValues {
  studentName: string;
  level: Level | null;
  meetings: number | null; // 1..7
  newStart: string;
  newEnd: string;
  remoteEnabled: boolean;
  remoteStart: string;
  remoteEnd: string;
  examMaterial: string;
}
export type PlanFormErrors = Partial<Record<keyof PlanFormValues, string>>;

type Parsed = { ok: true; value: number } | { ok: false; error: string };

/**
 * Arabic-Indic (٠-٩) and Persian (۰-۹) digits become 0-9, and invisible
 * characters (direction marks, zero-width characters, no-break spaces) are
 * removed, so a page number typed on any keyboard is read the same way.
 */
export function normalizeDigits(raw: string): string {
  return raw
    .replace(/[\u0660-\u0669]/g, (c) => String(c.charCodeAt(0) - 0x0660))
    .replace(/[\u06f0-\u06f9]/g, (c) => String(c.charCodeAt(0) - 0x06f0))
    .replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff\u00a0]/g, "");
}

export function parsePageField(raw: string): Parsed {
  const t = normalizeDigits(raw).trim();
  if (t === "") return { ok: false, error: "هذا الحقل مطلوب." };
  if (!/^\d+$/.test(t))
    return { ok: false, error: "أدخل رقمًا صحيحًا بالأرقام فقط." };
  const n = Number(t);
  if (n < MIN_PAGE || n > MAX_PAGE)
    return {
      ok: false,
      error: `الرقم يجب أن يكون بين ${MIN_PAGE} و${MAX_PAGE}.`,
    };
  return { ok: true, value: n };
}

function checkRange(
  start: string,
  end: string,
  kStart: keyof PlanFormValues,
  kEnd: keyof PlanFormValues,
  errors: PlanFormErrors,
) {
  const s = parsePageField(start);
  const e = parsePageField(end);
  if (!s.ok) errors[kStart] = s.error;
  if (!e.ok) errors[kEnd] = e.error;
  if (s.ok && e.ok && s.value > e.value)
    errors[kStart] = "صفحة البداية يجب ألا تتجاوز صفحة النهاية.";
}

/** At least one letter (a field made only of digits or symbols is not a subject). */
const HAS_LETTER = /\p{L}/u;

const NAME_PATTERN = /^[\p{L}\p{M}]+(?:\s+[\p{L}\p{M}]+)*$/u;

export function validateStudentName(raw: string): string | null {
  const name = raw.trim();
  if (name === "") return "يرجى إدخال اسم الطالب أو الطالبة.";
  if (name.length > MAX_NAME_LENGTH)
    return `يجب ألا يزيد الاسم على ${MAX_NAME_LENGTH} حرفًا.`;
  if (!NAME_PATTERN.test(name))
    return "يجب أن يتكون الاسم من كلمات فقط، دون أرقام أو رموز.";
  return null;
}

export function validatePlanForm(v: PlanFormValues): PlanFormErrors {
  const errors: PlanFormErrors = {};
  const nameError = validateStudentName(v.studentName);
  if (nameError) errors.studentName = nameError;
  if (v.level === null) errors.level = "يرجى اختيار مستوى الحفظ.";
  if (
    v.meetings === null ||
    !Number.isInteger(v.meetings) ||
    v.meetings < 1 ||
    v.meetings > 7
  )
    errors.meetings = "يرجى اختيار عدد اللقاءات من 1 إلى 7.";
  checkRange(v.newStart, v.newEnd, "newStart", "newEnd", errors);
  if (v.remoteEnabled)
    checkRange(v.remoteStart, v.remoteEnd, "remoteStart", "remoteEnd", errors);
  const exam = v.examMaterial.trim();
  if (exam.length > MAX_EXAM_LENGTH)
    errors.examMaterial = `يجب ألا تزيد مادة الاختبار الفصلي على ${MAX_EXAM_LENGTH} حرفًا.`;
  else if (exam !== "" && !HAS_LETTER.test(exam))
    errors.examMaterial =
      "يجب أن تحتوي مادة الاختبار الفصلي على كلمات، لا أرقام فقط.";
  return errors;
}
