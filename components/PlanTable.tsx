import type { PlanRow, VerseRange } from "@/lib/planTypes";

function SubColumn({ children }: { children: React.ReactNode }) {
  return (
    <th
      scope="col"
      className="min-w-[5.5rem] border border-[var(--lv-base)]/50 px-3 py-2 text-center font-bold print:min-w-0 print:px-1 print:py-0.5"
    >
      {children}
    </th>
  );
}

const CELL =
  "border border-[var(--lv-base)]/40 px-3 py-3 print:px-1 print:py-[1.5pt]";

function RangeCells({
  range,
  emptyText = "—",
}: {
  range: VerseRange | null;
  emptyText?: string;
}) {
  if (range === null) {
    return (
      <td colSpan={4} className={CELL}>
        {emptyText}
      </td>
    );
  }
  return (
    <>
      <td className={CELL}>{range.start.surah}</td>
      <td className={CELL}>{range.start.ayah}</td>
      <td className={CELL}>{range.end.surah}</td>
      <td className={CELL}>{range.end.ayah}</td>
    </>
  );
}

export function PlanTable({
  rows,
  showRemote,
}: {
  rows: PlanRow[];
  showRemote: boolean;
}) {
  const dataColumns = showRemote ? 15 : 11;

  return (
    <div className="overflow-x-auto rounded-2xl border-2 border-[var(--lv-base)] bg-white/60 print:overflow-visible print:rounded-none print:border print:bg-transparent">
      <table className="w-full min-w-[1120px] border-collapse text-center print:min-w-0 print:text-[8.5pt] print:leading-tight">
        <caption className="sr-only">جدول خطة الحفظ والمراجعة</caption>

        <thead>
          <tr className="bg-[var(--lv-dark)] text-white">
            <th
              scope="col"
              rowSpan={2}
              className="min-w-16 border border-white/20 px-3 py-3 font-bold print:px-1 print:py-0.5"
            >
              اللقاء
            </th>

            <th
              scope="col"
              rowSpan={2}
              className="min-w-16 border border-white/20 px-3 py-3 font-bold print:px-1 print:py-0.5"
            >
              الأسبوع
            </th>

            <th
              scope="colgroup"
              colSpan={5}
              className="border border-white/20 px-3 py-3 font-bold print:px-1 print:py-0.5"
            >
              الحفظ
            </th>

            <th
              scope="colgroup"
              colSpan={4}
              className="border border-white/20 px-3 py-3 font-bold print:px-1 print:py-0.5"
            >
              المراجعة القريبة
            </th>

            {showRemote && (
              <th
                scope="colgroup"
                colSpan={4}
                className="border border-white/20 px-3 py-3 font-bold print:px-1 print:py-0.5"
              >
                المراجعة البعيدة
              </th>
            )}
          </tr>

          <tr className="bg-[var(--lv-dark)] text-white">
            <th
              scope="colgroup"
              colSpan={2}
              className="border border-white/20 px-3 py-2 font-bold print:px-1 print:py-0.5"
            >
              بداية الحفظ
            </th>

            <th
              scope="colgroup"
              colSpan={2}
              className="border border-white/20 px-3 py-2 font-bold print:px-1 print:py-0.5"
            >
              نهاية الحفظ
            </th>

            <th
              scope="col"
              className="min-w-20 border border-white/20 px-3 py-2 font-bold print:px-1 print:py-0.5"
            >
              الصفحة
            </th>

            <th
              scope="colgroup"
              colSpan={2}
              className="border border-white/20 px-3 py-2 font-bold print:px-1 print:py-0.5"
            >
              بداية المراجعة
            </th>

            <th
              scope="colgroup"
              colSpan={2}
              className="border border-white/20 px-3 py-2 font-bold print:px-1 print:py-0.5"
            >
              نهاية المراجعة
            </th>

            {showRemote && (
              <>
                <th
                  scope="colgroup"
                  colSpan={2}
                  className="border border-white/20 px-3 py-2 font-bold print:px-1 print:py-0.5"
                >
                  بداية المراجعة
                </th>

                <th
                  scope="colgroup"
                  colSpan={2}
                  className="border border-white/20 px-3 py-2 font-bold print:px-1 print:py-0.5"
                >
                  نهاية المراجعة
                </th>
              </>
            )}
          </tr>

          <tr className="bg-[var(--lv-tint)] text-[var(--lv-dark)]">
            {/* خليتان فارغتان أسفل اللقاء والأسبوع */}
            <th
              aria-hidden="true"
              className="border border-[var(--lv-base)]/50 px-3 py-2 print:px-1 print:py-0.5"
            />

            <th
              aria-hidden="true"
              className="border border-[var(--lv-base)]/50 px-3 py-2 print:px-1 print:py-0.5"
            />

            <SubColumn>السورة</SubColumn>
            <SubColumn>الآية</SubColumn>
            <SubColumn>السورة</SubColumn>
            <SubColumn>الآية</SubColumn>

            <th
              aria-hidden="true"
              className="border border-[var(--lv-base)]/50 px-3 py-2 print:px-1 print:py-0.5"
            />

            <SubColumn>السورة</SubColumn>
            <SubColumn>الآية</SubColumn>
            <SubColumn>السورة</SubColumn>
            <SubColumn>الآية</SubColumn>

            {showRemote && (
              <>
                <SubColumn>السورة</SubColumn>
                <SubColumn>الآية</SubColumn>
                <SubColumn>السورة</SubColumn>
                <SubColumn>الآية</SubColumn>
              </>
            )}
          </tr>
        </thead>

        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td
                colSpan={dataColumns}
                className="px-4 py-10 text-center text-ink/75"
              >
                لم يتم توليد الخطة بعد
              </td>
            </tr>
          ) : (
            rows.map((row) =>
              row.kind === "exam" ? (
                <tr
                  key={row.meetingNumber}
                  className="border-y-2 border-dashed border-[var(--lv-base)] bg-[color-mix(in_srgb,var(--lv-base)_30%,white)]"
                >
                  <td className="border border-[var(--lv-base)]/40 px-3 py-3 font-bold print:px-1 print:py-0.5">
                    {row.meetingNumber}
                  </td>

                  <td className={CELL}>{row.weekNumber}</td>

                  {/* مادة الاختبار تشغل خانات الحفظ والمراجعة القريبة (9 أعمدة) */}
                  <td
                    colSpan={9}
                    className="border border-[var(--lv-base)]/40 px-3 py-3 font-bold print:px-1 print:py-0.5 text-[var(--lv-dark)]"
                  >
                    {row.examMaterial}
                  </td>

                  {showRemote && <RangeCells range={row.remoteReview} />}
                </tr>
              ) : (
                <tr
                  key={row.meetingNumber}
                  className="even:bg-[var(--lv-tint)]"
                >
                  <td className={`${CELL} font-bold`}>{row.meetingNumber}</td>
                  <td className={CELL}>{row.weekNumber}</td>

                  <RangeCells range={row.memorization} />
                  <td className={`${CELL} whitespace-nowrap`}>
                    {row.pages ?? "—"}
                  </td>

                  <RangeCells range={row.nearReview} />
                  {showRemote && <RangeCells range={row.remoteReview} />}
                </tr>
              ),
            )
          )}
        </tbody>
      </table>
    </div>
  );
}
