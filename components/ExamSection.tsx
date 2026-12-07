export function ExamSection({
  material,
  suffix,
}: {
  material: string;
  suffix: string;
}) {
  return (
    <section
      aria-label="الاختبار الفصلي"
      className="rounded-2xl border border-gold/40 bg-white/60 p-4 md:p-6 print:rounded-lg print:p-2 print:text-[9.5pt]"
    >
      <h2 className="font-display text-base font-bold text-forest md:text-lg print:text-[10pt]">
        الاختبار الفصلي الشامل
      </h2>
      <p className="mt-3 leading-8 print:mt-1 print:leading-6">
        {material ? `${material} ` : null}
        <span className="text-ink/75">{suffix}</span>
      </p>
    </section>
  );
}
