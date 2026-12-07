import { PlanSetupForm } from "@/components/PlanSetupForm";
import { readFormValues, SearchParams } from "@/lib/planInputs";

export default async function NewPlanPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const initialValues = readFormValues(await searchParams);
  return (
    <main className="mx-auto max-w-3xl px-5 py-6">
      <h1 className="mt-2 font-display text-xl font-bold text-forest md:text-2xl">
        إعداد الخطة
      </h1>
      <p className="mt-2 leading-7">
        تنظيم رحلة حفظ القرآن الكريم ومراجعته وفق خطة واضحة ومتوازنة.
      </p>
      <PlanSetupForm initialValues={initialValues} />
    </main>
  );
}
