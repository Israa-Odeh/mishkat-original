import type { PlanSummaryData } from "@/lib/planTypes";

export interface PlanSummaryProps {
  studentName: string;
  levelLabel: string;
  weeklyMeetings: number;
  newRange: string;
  remoteRange: string | null;
  summary: PlanSummaryData;
}

const PENDING = "لم يُحسب بعد";
const show = (number: number | null) =>
  number === null ? PENDING : String(number);

export function PlanSummary(planData: PlanSummaryProps) {
  const items: [string, string][] = [
    ["اسم الطالب أو الطالبة", planData.studentName],
    ["مستوى الحفظ", planData.levelLabel],
    ["اللقاءات الأسبوعية", String(planData.weeklyMeetings)],
    ["نطاق الحفظ", planData.newRange],
    ...(planData.remoteRange
      ? ([["نطاق المراجعة البعيدة", planData.remoteRange]] as [
          string,
          string,
        ][])
      : []),
    ["إجمالي الصفحات", show(planData.summary.totalPages)],
    ["عدد اللقاءات", show(planData.summary.meetingsCount)],
    ["عدد الاختبارات", show(planData.summary.examsCount)],
  ];
  return (
    <section
      aria-label="ملخص الخطة"
      className="rounded-3xl border-2 border-[var(--lv-base)] bg-[var(--lv-tint)] p-4 md:p-6 print:rounded-lg print:border print:p-2"
    >
      <dl className="grid grid-cols-2 gap-x-4 gap-y-4 md:grid-cols-4 print:grid-cols-4 print:gap-y-1 print:text-[9pt]">
        {items.map(([label, value]) => (
          <div key={label} className="min-w-0">
            <dt className="text-sm font-bold text-[var(--lv-dark)]">{label}</dt>
            <dd className="text-ink/75 [overflow-wrap:anywhere]">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
