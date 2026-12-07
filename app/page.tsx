import Link from "next/link";

const features = [
  { t: "مستويات حفظ واضحة", d: "من نصف صفحة إلى أربع صفحات في اللقاء الواحد." },
  {
    t: "مراجعة بعيدة اختيارية",
    d: "يتم تفعيلها عند الحاجة وتحديد نطاقها بالصفحات.",
  },
  { t: "اختبار فصلي شامل", d: "يتم تحديد مادة الاختبار المطلوبة نهاية الفصل." },
];

export default function Home() {
  return (
    <main>
      <section className="pattern border-y border-gold/30">
        <div className="mx-auto grid max-w-5xl gap-6 px-4 py-8 md:grid-cols-2 md:items-center md:gap-8 md:px-5 md:py-14">
          <div>
            <h1 className="font-display text-xl font-bold leading-[1.7] text-forest md:text-2xl">
              خـطـة حـفـظـك، آيةٌ تُحفَظ وأثرٌ يبقى
            </h1>
            <p className="mt-5 max-w-[380px] text-lg leading-8">
              أداة لمراكز التحفيظ لإعداد خطط حفظ ومراجعة القرآن الكريم بخطوات
              بسيطة.
            </p>
            <Link
              href="/plan/new"
              className="mt-8 inline-block rounded-2xl bg-emerald px-6 py-3 text-base font-medium text-white shadow-md transition hover:bg-forest md:px-8 md:py-4 md:text-lg"
            >
              إنشاء خطة جديدة
            </Link>
          </div>
          <div className="rounded-[2rem] rounded-tl-none bg-forest p-8 text-sand">
            <p className="font-display text-xl text-gold md:text-2xl">
              أهلًا بكم
            </p>
            <p className="mt-3 leading-8">
              هيا نبدأ بتحديد المستوى وعدد اللقاءات ونطاق الحفظ، وسنتولى ترتيب
              الواجهة لكم خطوة بخطوة.
            </p>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-5xl px-4 py-8 md:px-5 md:py-12">
        <h2 className="font-display text-xl font-bold text-forest md:text-2xl">
          ما الذي ستجدونه هنا؟
        </h2>
        <ul className="mt-6 grid gap-3 md:grid-cols-3 md:gap-5">
          {features.map((f, i) => (
            <li
              key={f.t}
              className={`border-gold/40 bg-white/60 p-6 ${i === 1 ? "rounded-3xl border-2" : "rounded-xl border"}`}
            >
              <h3 className="font-bold text-emerald">{f.t}</h3>
              <p className="mt-2 leading-7">{f.d}</p>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
