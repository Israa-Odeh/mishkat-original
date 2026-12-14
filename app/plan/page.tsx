import Link from "next/link";
import { Alert } from "@/components/Alert";
import { EmptyPlanState } from "@/components/EmptyPlanState";
import { ExamSection } from "@/components/ExamSection";
import { PlanActions } from "@/components/PlanActions";
import { PrintBrandHeader } from "@/components/PrintBrandHeader";
import { PlanSummary } from "@/components/PlanSummary";
import { PlanTable } from "@/components/PlanTable";
import { LEVEL_THEMES, themeStyle } from "@/lib/levelTheme";
import {
  readFormValues,
  serializePlanInputs,
  type SearchParams,
} from "@/lib/planInputs";
import { generatePlan } from "@/lib/plan/generatePlan";
import { buildPdfTitle } from "@/lib/pdfFileName";
import { quran } from "@/lib/quran";
import { getQuranDataProblems } from "@/lib/quran/dataCheck";

export default async function PlanPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;

  if (Object.keys(params).length === 0) return <EmptyPlanState />;

  const values = readFormValues(params);
  const result = generatePlan(quran, values, getQuranDataProblems());

  if (!result.ok) {
    return (
      <div className="mx-auto max-w-3xl space-y-4 px-4 py-8 md:px-5">
        <h1 className="font-display text-xl font-bold text-forest md:text-2xl">
          نتائج الخطة
        </h1>
        <Alert type="error">
          {result.errors.map((message) => (
            <span key={message} className="block">
              {message}
            </span>
          ))}
        </Alert>
        <Link
          href={`/plan/new?${serializePlanInputs(values)}`}
          className="inline-block rounded-xl bg-emerald px-5 py-3 text-white transition hover:bg-forest"
        >
          تعديل المدخلات
        </Link>
      </div>
    );
  }

  const { built, exam } = result.value;
  const theme = LEVEL_THEMES[values.level!];
  return (
    <div
      style={themeStyle(theme)}
      className="mx-auto max-w-5xl space-y-6 px-4 py-6 md:px-5 md:py-8 print:max-w-none print:space-y-2 print:p-0"
    >
      <PrintBrandHeader />
      <h1 className="font-display text-xl font-bold text-[var(--lv-dark)] md:text-2xl print:hidden">
        نتائج الخطة
      </h1>
      <PlanSummary
        studentName={values.studentName.trim()}
        levelLabel={theme.label}
        weeklyMeetings={values.meetings!}
        newRange={`صفحة ${values.newStart} - صفحة ${values.newEnd}`}
        remoteRange={
          values.remoteEnabled
            ? `صفحة ${values.remoteStart} - صفحة ${values.remoteEnd}`
            : null
        }
        summary={built.summary}
      />
      <PlanTable rows={built.rows} showRemote={values.remoteEnabled} />
      <ExamSection material={exam.material} suffix={exam.suffix} />
      <PlanActions
        editHref={`/plan/new?${serializePlanInputs(values)}`}
        documentTitle={buildPdfTitle(
          values.studentName,
          values.newStart,
          values.newEnd,
        )}
      />
    </div>
  );
}
