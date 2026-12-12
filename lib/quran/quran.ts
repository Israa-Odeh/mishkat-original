import type {
  AyahEndPosition,
  AyahLineSegment,
  AyahPages,
  AyahRef,
  JuzInfo,
  PageInfo,
  PageRange,
  QuranError,
  QuranErrorCode,
  RawLine,
  RawQuranData,
  RawSurah,
  Result,
} from "./types";

export const TOTAL_PAGES = 604;
export const TOTAL_SURAHS = 114;
export const TOTAL_JUZ = 30;
const PAGES_PER_JUZ = 20;

const ok = <T>(value: T): Result<T> => ({ ok: true, value });
const fail = (code: QuranErrorCode, message: string): Result<never> => ({
  ok: false,
  error: { code, message },
});
const isInt = (n: unknown): n is number =>
  typeof n === "number" && Number.isInteger(n);

/** Orders two ayah references: negative if a precedes b. */
export function compareAyah(a: AyahRef, b: AyahRef): number {
  return a.surah - b.surah || a.ayah - b.ayah;
}

/** Page-aligned juz: juz 1 = pages 1-21, juz n = 2+20(n-1) .. 21+20(n-1), juz 30 = 582-604. */
export function juzPageBounds(juz: number): {
  startPage: number;
  endPage: number;
} {
  if (juz === 1) return { startPage: 1, endPage: 21 };
  if (juz === TOTAL_JUZ)
    return { startPage: 2 + PAGES_PER_JUZ * (juz - 1), endPage: TOTAL_PAGES };
  return {
    startPage: 2 + PAGES_PER_JUZ * (juz - 1),
    endPage: 21 + PAGES_PER_JUZ * (juz - 1),
  };
}

export interface Quran {
  getPage(page: number): Result<PageInfo>;
  /** Every ayah that has at least one word on the page, in order. */
  getAyatOfPage(page: number): Result<AyahRef[]>;
  /** First and last page on which the ayah appears. */
  getAyahPages(surah: number, ayah: number): Result<AyahPages>;
  getJuz(juz: number): Result<JuzInfo>;
  getJuzOfPage(page: number): Result<number>;
  /** Ayah span from the start of fromPage to the end of toPage (both inclusive). */
  getRangeBetweenPages(fromPage: number, toPage: number): Result<PageRange>;
  getSurah(surah: number): Result<RawSurah>;
  /** Ayat that end on this page with the position of each end, in page units (see AyahEndPosition). */
  getPageAyahEnds(page: number): Result<AyahEndPosition[]>;
  /** The physical lines of a page (ayah, surah-name and basmallah lines). */
  getPageLines(page: number): Result<RawLine[]>;
  /** Where an ayah sits among the page lines, one segment per page it touches. */
  getAyahLines(surah: number, ayah: number): Result<AyahLineSegment[]>;
}

/** Builds the access layer over already-loaded data. Pure; no I/O. */
export function createQuran(raw: RawQuranData): Quran {
  const pages = raw.pages;
  const surahs = raw.surahs;

  // ayah key -> pages it appears on
  const ayahPages = new Map<number, AyahPages>();
  const key = (s: number, a: number) => s * 1000 + a;
  const ayahAfter = (r: AyahRef): AyahRef | null => {
    const sur = surahs[r.surah - 1];
    if (r.ayah < sur.versesCount) return { surah: r.surah, ayah: r.ayah + 1 };
    return r.surah < surahs.length ? { surah: r.surah + 1, ayah: 1 } : null;
  };
  const expand = (from: AyahRef, to: AyahRef): AyahRef[] => {
    const list: AyahRef[] = [];
    let cur: AyahRef | null = { surah: from.surah, ayah: from.ayah }; // copy: never leak a word index
    while (cur && compareAyah(cur, to) <= 0) {
      list.push(cur);
      cur = ayahAfter(cur);
    }
    return list;
  };
  for (const p of pages) {
    for (const a of expand(p.start, p.end)) {
      const k = key(a.surah, a.ayah);
      const prev = ayahPages.get(k);
      ayahPages.set(
        k,
        prev
          ? { firstPage: prev.firstPage, lastPage: p.page }
          : { firstPage: p.page, lastPage: p.page },
      );
    }
  }

  // ayah key -> line segments per page
  const ayahLines = new Map<number, AyahLineSegment[]>();
  for (const p of pages) {
    for (const ln of p.lines) {
      if (ln.kind !== "ayah" || !ln.start || !ln.end) continue;
      for (const a of expand(ln.start, ln.end)) {
        const k = key(a.surah, a.ayah);
        const segs = ayahLines.get(k) ?? [];
        const last = segs[segs.length - 1];
        if (last && last.page === p.page) {
          last.lastLine = ln.line;
          last.lineSpan = last.lastLine - last.firstLine + 1;
        } else
          segs.push({
            page: p.page,
            firstLine: ln.line,
            lastLine: ln.line,
            lineSpan: 1,
          });
        ayahLines.set(k, segs);
      }
    }
  }

  // page -> ayat ending on it, with end positions in page units
  const pageEnds: AyahEndPosition[][] = pages.map((p) => {
    const out: AyahEndPosition[] = [];
    // Only ayah lines are counted: the surah-name and basmallah lines are never part of the measure.
    // (The basmallah of al-Fatiha is ayah 1, so it is an ayah line and is counted.)
    const ayahLineNo = new Map<number, number>();
    for (const ln of p.lines)
      if (ln.kind === "ayah") ayahLineNo.set(ln.line, ayahLineNo.size + 1);
    const lineCount = ayahLineNo.size;
    for (const ln of p.lines) {
      if (ln.kind !== "ayah" || !ln.start || !ln.end) continue;
      const list = expand(ln.start, ln.end);
      const wordsIn = list.map((a, i) => {
        const total = surahs[a.surah - 1].ayahWords[a.ayah - 1];
        const from = i === 0 ? ln.start!.word : 1;
        const to = i === list.length - 1 ? ln.end!.word : total;
        return to - from + 1;
      });
      const lineWords = wordsIn.reduce((x, y) => x + y, 0);
      let used = 0;
      list.forEach((a, i) => {
        used += wordsIn[i];
        const lastWordOfAyah = surahs[a.surah - 1].ayahWords[a.ayah - 1];
        const endsHere = i < list.length - 1 || ln.end!.word === lastWordOfAyah;
        if (endsHere)
          out.push({
            ayah: a,
            endPosition:
              p.page -
              1 +
              (ayahLineNo.get(ln.line)! - 1 + used / lineWords) / lineCount,
          });
      });
    }
    return out;
  });

  const checkAyah = (surah: number, ayah: number): QuranError | null => {
    if (!isInt(surah) || surah < 1 || surah > surahs.length)
      return {
        code: "SURAH_OUT_OF_RANGE",
        message: `رقم السورة يجب أن يكون من 1 إلى ${surahs.length}.`,
      };
    const count = surahs[surah - 1].versesCount;
    if (!isInt(ayah) || ayah < 1 || ayah > count)
      return {
        code: "AYAH_OUT_OF_RANGE",
        message: `سورة ${surahs[surah - 1].nameArabic} فيها ${count} آية؛ رقم الآية يجب أن يكون من 1 إلى ${count}.`,
      };
    return null;
  };

  const checkPage = (page: number): QuranError | null =>
    isInt(page) && page >= 1 && page <= pages.length
      ? null
      : {
          code: "PAGE_OUT_OF_RANGE",
          message: `رقم الصفحة يجب أن يكون عددًا صحيحًا من 1 إلى ${pages.length}.`,
        };

  const juzOfPage = (page: number) =>
    page <= 21
      ? 1
      : Math.min(TOTAL_JUZ, Math.floor((page - 2) / PAGES_PER_JUZ) + 1);

  return {
    getPage(page) {
      const e = checkPage(page);
      if (e) return { ok: false, error: e };
      return ok({ ...pages[page - 1], juz: juzOfPage(page) });
    },
    getAyatOfPage(page) {
      const e = checkPage(page);
      if (e) return { ok: false, error: e };
      const p = pages[page - 1];
      return ok(expand(p.start, p.end));
    },
    getAyahPages(surah, ayah) {
      if (!isInt(surah) || surah < 1 || surah > surahs.length)
        return fail(
          "SURAH_OUT_OF_RANGE",
          `رقم السورة يجب أن يكون من 1 إلى ${surahs.length}.`,
        );
      const count = surahs[surah - 1].versesCount;
      if (!isInt(ayah) || ayah < 1 || ayah > count)
        return fail(
          "AYAH_OUT_OF_RANGE",
          `سورة ${surahs[surah - 1].nameArabic} فيها ${count} آية؛ رقم الآية يجب أن يكون من 1 إلى ${count}.`,
        );
      const r = ayahPages.get(key(surah, ayah));
      return r
        ? ok(r)
        : fail("INVALID_DATA", "الآية غير موجودة في بيانات الصفحات.");
    },
    getJuz(juz) {
      if (!isInt(juz) || juz < 1 || juz > TOTAL_JUZ)
        return fail(
          "JUZ_OUT_OF_RANGE",
          `رقم الجزء يجب أن يكون من 1 إلى ${TOTAL_JUZ}.`,
        );
      const { startPage, endPage } = juzPageBounds(juz);
      const first = pages[startPage - 1];
      const last = pages[endPage - 1];
      if (!first || !last) return fail("INVALID_DATA", "بيانات الصفحات ناقصة.");
      return ok({
        juz,
        startPage,
        endPage,
        start: first.start,
        startsMidAyah: first.startsMidAyah,
        end: last.end,
        endsMidAyah: last.endsMidAyah,
      });
    },
    getJuzOfPage(page) {
      const e = checkPage(page);
      return e ? { ok: false, error: e } : ok(juzOfPage(page));
    },
    getRangeBetweenPages(fromPage, toPage) {
      const e = checkPage(fromPage) ?? checkPage(toPage);
      if (e) return { ok: false, error: e };
      if (fromPage > toPage)
        return fail(
          "INVALID_PAGE_ORDER",
          "صفحة البداية يجب ألا تكون بعد صفحة النهاية.",
        );
      const a = pages[fromPage - 1];
      const b = pages[toPage - 1];
      return ok({
        fromPage,
        toPage,
        start: a.start,
        startsMidAyah: a.startsMidAyah,
        end: b.end,
        endsMidAyah: b.endsMidAyah,
      });
    },
    getPageAyahEnds(page) {
      const e = checkPage(page);
      return e ? { ok: false, error: e } : ok(pageEnds[page - 1]);
    },
    getPageLines(page) {
      const e = checkPage(page);
      return e ? { ok: false, error: e } : ok(pages[page - 1].lines);
    },
    getAyahLines(surah, ayah) {
      const e = checkAyah(surah, ayah);
      if (e) return { ok: false, error: e };
      const r = ayahLines.get(key(surah, ayah));
      return r
        ? ok(r)
        : fail("INVALID_DATA", "الآية غير موجودة في بيانات الأسطر.");
    },
    getSurah(surah) {
      if (!isInt(surah) || surah < 1 || surah > surahs.length)
        return fail(
          "SURAH_OUT_OF_RANGE",
          `رقم السورة يجب أن يكون من 1 إلى ${surahs.length}.`,
        );
      return ok(surahs[surah - 1]);
    },
  };
}
