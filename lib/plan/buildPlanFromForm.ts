import type { Quran } from "../quran/quran";
import { parsePageField, type PlanFormValues } from "../planFormValidation";
import { buildPlan, type BuiltPlan } from "./buildPlan";
import type { PlanResult } from "./types";

/** Entry point used by the plan page: validated form values in, rows + summary out. */
export function buildPlanFromForm(
  quran: Quran,
  values: PlanFormValues,
): PlanResult<BuiltPlan> {
  const start = parsePageField(values.newStart);
  const end = parsePageField(values.newEnd);
  if (!start.ok || !end.ok || values.level === null || values.meetings === null)
    return {
      ok: false,
      error: {
        code: "INVALID_INPUT",
        message: "مدخلات الخطة ناقصة أو غير صالحة.",
      },
    };
  let remote: { startPage: number; endPage: number } | undefined;
  if (values.remoteEnabled) {
    const rs = parsePageField(values.remoteStart);
    const re = parsePageField(values.remoteEnd);
    if (!rs.ok || !re.ok)
      return {
        ok: false,
        error: {
          code: "INVALID_INPUT",
          message: "نطاق المراجعة البعيدة ناقص أو غير صالح.",
        },
      };
    remote = { startPage: rs.value, endPage: re.value };
  }
  return buildPlan(quran, {
    startPage: start.value,
    endPage: end.value,
    level: values.level,
    meetingsPerWeek: values.meetings,
    remote,
  });
}
