import {
  TOTAL_JUZ,
  TOTAL_PAGES,
  TOTAL_SURAHS,
  compareAyah,
  createQuran,
  juzPageBounds,
} from "./quran";
import type { AyahRef, RawQuranData } from "./types";

/** Integrity checks on the Quran data. Returns a list of problems (empty = valid). */
export function validateQuranData(raw: RawQuranData): string[] {
  const errors: string[] = [];
  const err = (m: string) => errors.length < 50 && errors.push(m);

  if (raw.pages.length !== TOTAL_PAGES)
    err(`عدد الصفحات ${raw.pages.length} بدل ${TOTAL_PAGES}`);
  if (raw.surahs.length !== TOTAL_SURAHS)
    err(`عدد السور ${raw.surahs.length} بدل ${TOTAL_SURAHS}`);
  raw.surahs.forEach(
    (s, i) => s.number !== i + 1 && err(`ترتيب السور مضطرب عند ${i + 1}`),
  );
  raw.surahs.forEach(
    (s) =>
      s.ayahWords?.length !== s.versesCount &&
      err(`سورة ${s.number}: عدد عناصر ayahWords لا يساوي عدد الآيات`),
  );
  const totalWords = raw.surahs.reduce(
    (n, s) => n + (s.ayahWords ?? []).reduce((a, b) => a + b, 0),
    0,
  );
  if (totalWords !== 83668) err(`مجموع كلمات الآيات ${totalWords} بدل 83668`);
  const totalAyat = raw.surahs.reduce((n, s) => n + s.versesCount, 0);
  if (totalAyat !== 6236) err(`عدد الآيات ${totalAyat} بدل 6236`);
  if (errors.length) return errors;

  const after = (r: AyahRef): AyahRef | null =>
    r.ayah < raw.surahs[r.surah - 1].versesCount
      ? { surah: r.surah, ayah: r.ayah + 1 }
      : r.surah < TOTAL_SURAHS
        ? { surah: r.surah + 1, ayah: 1 }
        : null;
  const valid = (r: AyahRef) =>
    r.surah >= 1 &&
    r.surah <= TOTAL_SURAHS &&
    r.ayah >= 1 &&
    r.ayah <= raw.surahs[r.surah - 1].versesCount;

  const seen = new Set<number>();
  raw.pages.forEach((p, i) => {
    if (p.page !== i + 1) err(`ترتيب الصفحات مضطرب عند ${i + 1}`);
    if (!valid(p.start) || !valid(p.end))
      return err(`صفحة ${p.page}: آية غير صالحة`);
    if (compareAyah(p.start, p.end) > 0)
      err(`صفحة ${p.page}: البداية بعد النهاية`);
    const next = raw.pages[i + 1];
    if (next) {
      if (p.endsMidAyah) {
        if (compareAyah(next.start, p.end) !== 0 || !next.startsMidAyah)
          err(
            `صفحة ${p.page}: آية تنتهي في منتصفها لكن الصفحة التالية لا تكملها`,
          );
      } else {
        const exp = after(p.end);
        if (!exp || compareAyah(next.start, exp) !== 0 || next.startsMidAyah)
          err(`فجوة أو تكرار بين الصفحتين ${p.page} و${next.page}`);
      }
    }
    for (
      let c: AyahRef | null = p.start;
      c && compareAyah(c, p.end) <= 0;
      c = after(c)
    )
      seen.add(c.surah * 1000 + c.ayah);
  });
  if (
    raw.pages[0].start.surah !== 1 ||
    raw.pages[0].start.ayah !== 1 ||
    raw.pages[0].startsMidAyah
  )
    err("الصفحة 1 لا تبدأ بالفاتحة 1");
  const lastP = raw.pages[TOTAL_PAGES - 1];
  if (lastP.end.surah !== 114 || lastP.end.ayah !== 6 || lastP.endsMidAyah)
    err("الصفحة 604 لا تنتهي بالناس 6");
  if (seen.size !== 6236) err(`الآيات المغطاة ${seen.size} بدل 6236`);

  // Line data: every word of the text appears exactly once, in order, with sane line numbers.
  if (raw.meta.lineData !== "available") err("بيانات الأسطر غير متوفرة");
  const coveredByLines = new Set<number>();
  let prev: { surah: number; ayah: number; word: number } | null = null;
  const surahHeaders = new Set<number>();
  for (const p of raw.pages) {
    let prevLine = 0;
    for (const ln of p.lines) {
      if (ln.line <= prevLine || ln.line > raw.meta.layout.linesPerPage)
        err(`صفحة ${p.page}: ترقيم الأسطر مضطرب عند السطر ${ln.line}`);
      prevLine = ln.line;
      if (ln.kind !== "ayah") {
        if (ln.kind === "surah_name") surahHeaders.add(ln.surah ?? 0);
        continue;
      }
      if (!ln.start || !ln.end) {
        err(`صفحة ${p.page} سطر ${ln.line}: حدود الكلمات ناقصة`);
        continue;
      }
      if (!valid(ln.start) || !valid(ln.end)) {
        err(`صفحة ${p.page} سطر ${ln.line}: آية غير صالحة`);
        continue;
      }
      if (!prev) {
        if (ln.start.surah !== 1 || ln.start.ayah !== 1 || ln.start.word !== 1)
          err("أول سطر لا يبدأ بالفاتحة 1 كلمة 1");
      } else if (ln.start.surah === prev.surah && ln.start.ayah === prev.ayah) {
        if (ln.start.word !== prev.word + 1)
          err(`صفحة ${p.page} سطر ${ln.line}: فجوة أو تكرار في كلمات الآية`);
      } else {
        const exp = after(prev);
        if (
          !exp ||
          exp.surah !== ln.start.surah ||
          exp.ayah !== ln.start.ayah ||
          ln.start.word !== 1
        )
          err(`صفحة ${p.page} سطر ${ln.line}: فجوة أو تكرار بين الآيات`);
      }
      // inside one line: move through ayat, requiring each full ayah to be consistent with its recorded length
      if (
        compareAyah(ln.start, ln.end) > 0 ||
        (compareAyah(ln.start, ln.end) === 0 && ln.start.word > ln.end.word)
      )
        err(`صفحة ${p.page} سطر ${ln.line}: نهاية السطر قبل بدايته`);
      else
        for (
          let c: AyahRef | null = ln.start;
          c && compareAyah(c, ln.end) <= 0;
          c = after(c)
        )
          coveredByLines.add(c.surah * 1000 + c.ayah);
      const wc = (r: AyahRef) => raw.surahs[r.surah - 1].ayahWords[r.ayah - 1];
      if (
        ln.start.word < 1 ||
        ln.start.word > wc(ln.start) ||
        ln.end.word < 1 ||
        ln.end.word > wc(ln.end)
      )
        err(`صفحة ${p.page} سطر ${ln.line}: رقم كلمة خارج حدود الآية`);
      if (
        prev &&
        (ln.start.surah !== prev.surah || ln.start.ayah !== prev.ayah) &&
        prev.word !== wc(prev)
      )
        err(`صفحة ${p.page} سطر ${ln.line}: آية سابقة لم تكتمل كلماتها`);
      prev = { ...ln.end };
      const first = raw.pages[p.page - 1].lines.find((l) => l.kind === "ayah");
      if (
        first === ln &&
        (ln.start.surah !== p.start.surah || ln.start.ayah !== p.start.ayah)
      )
        err(`صفحة ${p.page}: أول سطر لا يوافق بداية الصفحة`);
    }
    const lastAyahLine = [...p.lines].reverse().find((l) => l.kind === "ayah");
    if (
      !lastAyahLine?.end ||
      lastAyahLine.end.surah !== p.end.surah ||
      lastAyahLine.end.ayah !== p.end.ayah
    )
      err(`صفحة ${p.page}: آخر سطر لا يوافق نهاية الصفحة`);
  }
  if (surahHeaders.size !== TOTAL_SURAHS || surahHeaders.has(0))
    err(`عناوين السور ${surahHeaders.size} بدل ${TOTAL_SURAHS}`);
  if (coveredByLines.size !== 6236)
    err(`الآيات ذات بيانات الأسطر ${coveredByLines.size} بدل 6236`);
  if (!prev || prev.surah !== 114 || prev.ayah !== 6)
    err("آخر سطر لا ينتهي بالناس 6");

  const q = createQuran(raw);
  let prevEndPage = 0;
  for (let j = 1; j <= TOTAL_JUZ; j++) {
    const { startPage, endPage } = juzPageBounds(j);
    if (startPage !== prevEndPage + 1) err(`فجوة بين الأجزاء عند الجزء ${j}`);
    prevEndPage = endPage;
    const r = q.getJuz(j);
    if (!r.ok) err(`الجزء ${j}: ${r.error.message}`);
  }
  if (prevEndPage !== TOTAL_PAGES)
    err(`الأجزاء تنتهي عند الصفحة ${prevEndPage} بدل ${TOTAL_PAGES}`);
  return errors;
}
