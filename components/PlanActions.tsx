import Link from "next/link";
import { PrintButton } from "./PrintButton";

const base =
  "rounded-xl border-2 border-emerald px-5 py-3 text-base font-medium transition md:text-lg";
const primary = `${base} bg-emerald text-white hover:bg-forest hover:border-forest`;
const secondary = `${base} text-emerald hover:bg-emerald hover:text-white`;

export function PlanActions({
  editHref,
  documentTitle,
}: {
  editHref: string;
  documentTitle: string;
}) {
  return (
    <div className="flex flex-wrap gap-3 print:hidden">
      <PrintButton
        label="طباعة / حفظ PDF"
        hint="لحفظ الخطة كملف PDF، اختاري «حفظ كـ PDF» في نافذة الطباعة"
        documentTitle={documentTitle}
        className={primary}
      />
      <Link href={editHref} className={secondary}>
        تعديل المدخلات
      </Link>
      <Link href="/plan/new" className={secondary}>
        خطة جديدة
      </Link>
    </div>
  );
}
