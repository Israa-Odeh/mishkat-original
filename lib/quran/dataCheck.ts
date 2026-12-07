import rawData from "../../data/quran/quran-data.json";
import type { RawQuranData } from "./types";
import { validateQuranData } from "./validate";

let cached: string[] | null = null;

/**
 * Integrity problems of the bundled Quran data (empty = fine). Computed once per server process:
 * the data is a static file, so it cannot change while the server runs.
 */
export function getQuranDataProblems(): string[] {
  if (cached === null) {
    try {
      cached = validateQuranData(rawData as RawQuranData);
    } catch (e) {
      cached = [
        `تعذّر فحص بيانات المصحف: ${e instanceof Error ? e.message : String(e)}`,
      ];
    }
  }
  return cached;
}
