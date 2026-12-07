import Link from "next/link";

/** Shown at /plan when no inputs were given (nothing to generate yet). */
export function EmptyPlanState() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-8 md:px-5 md:py-12">
      <h1 className="font-display text-xl font-bold text-forest md:text-2xl">
        نتائج الخطة
      </h1>
      <section
        aria-label="لم يتم توليد الخطة بعد"
        className="pattern mt-6 flex flex-col items-center rounded-3xl border-2 border-dashed border-gold/50 bg-white/50 px-5 py-10 text-center md:py-14"
      >
        <span
          aria-hidden="true"
          className="flex h-16 w-16 items-center justify-center rounded-2xl bg-forest text-gold"
        >
          <svg
            viewBox="0 0 24 24"
            className="h-8 w-8"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M6 3h9l4 4v14H6z" />
            <path d="M15 3v4h4" />
            <path d="M9 12h7M9 16h7" />
          </svg>
        </span>
        <h2 className="mt-5 font-display text-lg font-bold text-forest md:text-xl">
          لم يتم توليد الخطة بعد
        </h2>
        <p className="mt-2 max-w-md leading-8 text-ink/75">
          ستظهر الخطة هنا بعد إدخال بيانات الحفظ.
        </p>
        <Link
          href="/plan/new"
          className="mt-6 inline-block rounded-2xl bg-emerald px-6 py-3 text-base font-medium text-white shadow-md transition hover:bg-forest md:px-8 md:py-4 md:text-lg"
        >
          إنشاء خطة جديدة
        </Link>
      </section>
    </div>
  );
}
