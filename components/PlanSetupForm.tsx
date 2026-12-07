"use client";
import { useId, useState } from "react";
import {
  LEVELS,
  MAX_PAGE,
  MIN_PAGE,
  MAX_NAME_LENGTH,
  MAX_EXAM_LENGTH,
  validatePlanForm,
  type PlanFormErrors,
  type PlanFormValues,
} from "@/lib/planFormValidation";
import { useRouter, useSearchParams } from "next/navigation";
import { serializePlanInputs } from "@/lib/planInputs";
import { LEVEL_THEMES } from "@/lib/levelTheme";

const INITIAL: PlanFormValues = {
  studentName: "",
  level: null,
  meetings: null,
  newStart: "",
  newEnd: "",
  remoteEnabled: false,
  remoteStart: "",
  remoteEnd: "",
  examMaterial: "",
};

function Field({
  label,
  hint,
  error,
  children,
  id,
}: {
  label: string;
  hint: string;
  error?: string;
  children: React.ReactNode;
  id: string;
}) {
  return (
    <div className="mt-6">
      <label htmlFor={id} className="block font-bold text-forest">
        {label}
      </label>
      <p id={`${id}-hint`} className="text-sm text-ink/75">
        {hint}
      </p>
      <div className="mt-2">{children}</div>
      {error && (
        <p
          id={`${id}-err`}
          role="alert"
          className="mt-1 w-0 min-w-full text-sm font-medium text-red-800"
        >
          {error}
        </p>
      )}
    </div>
  );
}

function PageInput({
  id,
  value,
  onChange,
  error,
}: {
  id: string;
  value: string;
  onChange: (page: string) => void;
  error?: string;
}) {
  return (
    <input
      id={id}
      type="text"
      inputMode="numeric"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      aria-invalid={!!error}
      aria-describedby={`${id}-hint ${id}-err`}
      className={`w-40 rounded-xl border-2 bg-white px-4 py-3 text-base md:text-lg ${error ? "border-red-700" : "border-sand2"}`}
    />
  );
}

export function PlanSetupForm({
  initialValues,
}: {
  initialValues?: PlanFormValues;
}) {
  const uid = useId();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [values, setValues] = useState<PlanFormValues>(
    initialValues ?? INITIAL,
  );
  const [errors, setErrors] = useState<PlanFormErrors>({});
  const set = <K extends keyof PlanFormValues>(
    field: K,
    value: PlanFormValues[K],
  ) => {
    setValues((prev) => ({ ...prev, [field]: value }));
  };

  function onSubmit(e: React.SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    const validationErrors = validatePlanForm(values);
    setErrors(validationErrors);
    if (Object.keys(validationErrors).length === 0) {
      router.push(`/plan?${serializePlanInputs(values)}`);
    }
  }

  // true as soon as any field has something in it
  const hasData = Object.values(values).some(
    (v) => v !== null && v !== "" && v !== false,
  );

  // empties every field, clears the errors, and removes the old data from the address bar
  // empties every field and clears the errors; the address bar is cleaned only if it holds old data
  function startOver() {
    setValues(INITIAL);
    setErrors({});
    if (searchParams.toString() !== "") router.replace("/plan/new");
  }

  const range = `من ${MIN_PAGE} إلى ${MAX_PAGE}`;
  return (
    <form
      onSubmit={onSubmit}
      noValidate
      className="mt-4 rounded-3xl border border-gold/40 bg-white/60 p-6 md:p-8"
    >
      <div className="[&>div]:mt-0">
        <Field
          id={`${uid}-student-name`}
          label="اسم الطالب أو الطالبة"
          hint="الاسم الذي ستُعدّ له الخطة."
          error={errors.studentName}
        >
          <input
            id={`${uid}-student-name`}
            type="text"
            autoComplete="name"
            maxLength={MAX_NAME_LENGTH}
            value={values.studentName}
            onChange={(e) => set("studentName", e.target.value)}
            aria-invalid={!!errors.studentName}
            aria-describedby={`${uid}-student-name-hint ${uid}-student-name-err`}
            className={`w-full max-w-sm rounded-xl border-2 bg-white px-4 py-3 text-base md:text-lg ${errors.studentName ? "border-red-700" : "border-sand2"}`}
          />
        </Field>
      </div>
      <fieldset className="mt-6">
        <legend className="font-bold text-forest">مستوى الحفظ</legend>
        <p className="text-sm text-ink/75">
          كمية الحفظ الجديد في اللقاء الواحد.
        </p>
        <div
          className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-4"
          role="radiogroup"
        >
          {LEVELS.map((level) => (
            <label
              key={level}
              className={`cursor-pointer flex items-center justify-center rounded-2xl border-2 p-4 text-center font-medium text-sm md:text-base transition ${
                values.level === level
                  ? "border-emerald bg-emerald text-white"
                  : "border-sand2 bg-white"
              }`}
            >
              <input
                type="radio"
                name={`${uid}-level`}
                className="sr-only"
                checked={values.level === level}
                onChange={() => set("level", level)}
              />
              {LEVEL_THEMES[level].label}
            </label>
          ))}
        </div>
        {errors.level && (
          <p role="alert" className="mt-1 text-sm font-medium text-red-800">
            {errors.level}
          </p>
        )}
      </fieldset>

      <fieldset className="mt-8">
        <legend className="font-bold text-forest">
          عدد اللقاءات الأسبوعية
        </legend>
        <p className="text-sm text-ink/75">كم لقاءً في الأسبوع؟ من 1 إلى 7.</p>
        <div className="mt-3 flex flex-wrap gap-2" role="radiogroup">
          {[1, 2, 3, 4, 5, 6, 7].map((meeting) => (
            <label
              key={meeting}
              className={`flex h-12 w-12 cursor-pointer items-center justify-center rounded-full border-2 md:font-medium ${values.meetings === meeting ? "border-gold bg-forest text-white" : "border-sand2 bg-white"}`}
            >
              <input
                type="radio"
                name={`${uid}-meetings`}
                className="sr-only"
                checked={values.meetings === meeting}
                onChange={() => set("meetings", meeting)}
              />
              {meeting}
            </label>
          ))}
        </div>
        {errors.meetings && (
          <p role="alert" className="mt-1 text-sm font-medium text-red-800">
            {errors.meetings}
          </p>
        )}
      </fieldset>

      <div className="mt-4 flex flex-wrap gap-x-6">
        <Field
          id={`${uid}-new-start`}
          label="صفحة بداية الحفظ"
          hint={`الحد الأدنى ${MIN_PAGE} والأقصى ${MAX_PAGE}.`}
          error={errors.newStart}
        >
          <PageInput
            id={`${uid}-new-start`}
            value={values.newStart}
            onChange={(page) => set("newStart", page)}
            error={errors.newStart}
          />
        </Field>
        <Field
          id={`${uid}-new-end`}
          label="صفحة نهاية الحفظ"
          hint={`${range}، ولا تقل عن البداية.`}
          error={errors.newEnd}
        >
          <PageInput
            id={`${uid}-new-end`}
            value={values.newEnd}
            onChange={(page) => set("newEnd", page)}
            error={errors.newEnd}
          />
        </Field>
      </div>

      <div className="mt-8 border-t border-gold/30 pt-6">
        <label className="flex cursor-pointer items-start gap-3">
          <input
            type="checkbox"
            role="switch"
            checked={values.remoteEnabled}
            onChange={(e) => set("remoteEnabled", e.target.checked)}
            className="mt-1 h-6 w-6 accent-emerald"
          />
          <span>
            <span className="block font-bold text-forest">
              تفعيل المراجعة البعيدة (اختياري)
            </span>
            <span className="text-sm text-ink/75">
              مراجعة محفوظ قديم؛ تظهر حقول النطاق عند التفعيل.
            </span>
          </span>
        </label>
        {values.remoteEnabled && (
          <div className="flex flex-wrap gap-x-6">
            <Field
              id={`${uid}-remote-start`}
              label="صفحة بداية المراجعة"
              hint={range + "."}
              error={errors.remoteStart}
            >
              <PageInput
                id={`${uid}-remote-start`}
                value={values.remoteStart}
                onChange={(page) => set("remoteStart", page)}
                error={errors.remoteStart}
              />
            </Field>
            <Field
              id={`${uid}-remote-end`}
              label="صفحة نهاية المراجعة"
              hint={range + "."}
              error={errors.remoteEnd}
            >
              <PageInput
                id={`${uid}-remote-end`}
                value={values.remoteEnd}
                onChange={(page) => set("remoteEnd", page)}
                error={errors.remoteEnd}
              />
            </Field>
          </div>
        )}
      </div>

      <div className="mt-8 border-t border-gold/30">
        <Field
          id={`${uid}-exam-material`}
          label="مادة الاختبار الفصلي"
          hint="السور أو الأجزاء المقررة للاختبار الفصلي. يُترك فارغًا إن لم يوجد محفوظ سابق."
          error={errors.examMaterial}
        >
          <textarea
            id={`${uid}-exam-material`}
            rows={3}
            maxLength={MAX_EXAM_LENGTH}
            placeholder="مثال: جزء عمّ"
            value={values.examMaterial}
            onChange={(e) => set("examMaterial", e.target.value)}
            aria-invalid={!!errors.examMaterial}
            aria-describedby={`${uid}-exam-material-hint ${uid}-exam-material-note ${uid}-exam-material-err`}
            className={`w-full rounded-xl border-2 bg-white px-4 py-3 text-base md:text-lg ${errors.examMaterial ? "border-red-700" : "border-sand2"}`}
          />
          <p
            id={`${uid}-exam-material-note`}
            className="mt-1 text-sm text-ink/75"
          >
            يُضاف تلقائيًا إلى هذه المادة ما سيُحفظ خلال الخطة.
          </p>
        </Field>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-center gap-3 md:justify-start">
        <button
          type="submit"
          className="rounded-2xl bg-emerald px-6 py-3 text-base font-medium text-white transition hover:bg-forest md:px-8 md:py-4 md:text-lg"
        >
          إنشاء الخطة
        </button>
        {hasData && (
          <button
            type="button"
            onClick={startOver}
            className="rounded-2xl px-6 py-3 text-base font-medium text-emerald ring-2 ring-inset ring-emerald transition hover:bg-emerald hover:text-white md:px-8 md:py-4 md:text-lg"
          >
            مسح الحقول
          </button>
        )}
      </div>
    </form>
  );
}
