import Link from "next/link";
import { PrintButton } from "./PrintButton";

const base =
  "rounded-xl border-2 border-emerald px-3 py-3 text-center text-base font-medium transition sm:px-5 md:text-lg";
const primary = `${base} col-span-2 bg-emerald text-white hover:bg-forest hover:border-forest sm:col-auto`;
const secondary = `${base} text-emerald hover:bg-emerald hover:text-white`;

export function PlanActions({
  editHref,
  documentTitle,
}: {
  editHref: string;
  documentTitle: string;
}) {
  return (
    <div className="grid grid-cols-2 gap-3 print:hidden sm:flex sm:flex-wrap">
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
