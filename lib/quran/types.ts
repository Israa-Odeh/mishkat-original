/** Shapes of data/quran/quran-data.json and of the access layer results. */

export interface AyahRef {
  surah: number;
  ayah: number;
}

/** A word position: ayah plus the 1-based index of the word inside it (the end-of-ayah marker counts as a word). */
export interface WordPoint extends AyahRef {
  word: number;
}

/** One physical line of the page. Ayah lines carry text; the others are surah-name / basmallah lines. */
export interface RawLine {
  line: number;
  kind: "ayah" | "surah_name" | "basmallah";
  start?: WordPoint;
  end?: WordPoint;
  surah?: number | null;
}

export interface RawPage {
  page: number;
  start: AyahRef;
  end: AyahRef;
  /** The first ayah on the page began on the previous page. */
  startsMidAyah: boolean;
  /** The last ayah on the page continues on the next page. */
  endsMidAyah: boolean;
  lines: RawLine[];
}

export interface RawSurah {
  number: number;
  nameArabic: string;
  versesCount: number;
  /** Words per ayah (index 0 = ayah 1); the end-of-ayah marker counts as a word. */
  ayahWords: number[];
}

export interface RawQuranData {
  meta: {
    schemaVersion: number;
    layout: { name: string; pages: number; linesPerPage: number; font: string };
    sources: { role: string; file: string; provider: string }[];
    juzRule: string;
    verification: { date: string; method: string };
    lineData: "available" | "unavailable";
    licenseNote: string;
  };
  surahs: RawSurah[];
  pages: RawPage[];
}

export type QuranErrorCode =
  | "PAGE_OUT_OF_RANGE"
  | "JUZ_OUT_OF_RANGE"
  | "SURAH_OUT_OF_RANGE"
  | "AYAH_OUT_OF_RANGE"
  | "INVALID_PAGE_ORDER"
  | "INVALID_DATA";

export interface QuranError {
  code: QuranErrorCode;
  message: string;
}

export type Result<T> =
  | { ok: true; value: T }
  | { ok: false; error: QuranError };

/** Lines an ayah occupies on one page (an ayah that shares its first/last line counts that whole line). */
export interface AyahLineSegment {
  page: number;
  firstLine: number;
  lastLine: number;
  /** Number of physical lines touched: lastLine - firstLine + 1. */
  lineSpan: number;
}

export interface PageInfo extends RawPage {
  juz: number;
}

export interface JuzInfo {
  juz: number;
  startPage: number;
  endPage: number;
  /** Ayah at the top of the first page (may continue from the previous page). */
  start: AyahRef;
  startsMidAyah: boolean;
  /** Ayah at the bottom of the last page (may continue on the next page). */
  end: AyahRef;
  endsMidAyah: boolean;
}

/** Where an ayah ends, in page units: (page - 1) + fraction of the page's ayah lines (surah-name and basmallah lines are never counted). */
export interface AyahEndPosition {
  ayah: AyahRef;
  endPosition: number;
}

export interface AyahPages {
  firstPage: number;
  lastPage: number;
}

export interface PageRange {
  fromPage: number;
  toPage: number;
  start: AyahRef;
  startsMidAyah: boolean;
  end: AyahRef;
  endsMidAyah: boolean;
}
