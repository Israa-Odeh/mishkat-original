import type { AyahRef } from "../quran/types";

/**
 * Juz Amma (pages 582-604) rules, shared by the half-page memorization split and the remote review.
 * Short surahs are never cut, so a student never has to stop in the middle of one.
 */

/** First page of Juz Amma (An-Naba). */
export const JUZ_AMMA_FIRST_PAGE = 582;
/** First surah of Juz Amma. */
export const JUZ_AMMA_FIRST_SURAH = 78;

/**
 * Surahs of Juz Amma that are never cut: every surah up to 0.91 page long (Al-Infitar, At-Tariq, Al-A'la,
 * Al-Ghashiyah, Al-Balad, Ash-Shams, Al-Layl, then Ad-Duha to An-Nas). The longer ones (An-Naba, An-Nazi'at,
 * Abasa, At-Takwir, Al-Mutaffifin, Al-Inshiqaq, Al-Buruj, Al-Fajr) may be cut.
 */
export const UNSPLITTABLE_SURAHS: ReadonlySet<number> = new Set([
  82, 86, 87, 88, 90, 91, 92, 93, 94, 95, 96, 97, 98, 99, 100, 101, 102, 103,
  104, 105, 106, 107, 108, 109, 110, 111, 112, 113, 114,
]);

/**
 * Half-page level: the last ayah of every memorization meeting of Juz Amma (39 meetings, pages 582-604).
 * Pages 603 and 604 are one whole meeting each.
 */
export const JUZ_AMMA_HALF_ENDS: readonly (readonly [number, number])[] = [
  [78, 16],
  [78, 30],
  [78, 40], // An-Naba
  [79, 16],
  [79, 33],
  [79, 46], // An-Nazi'at
  [80, 23],
  [80, 42], // Abasa
  [81, 14],
  [81, 29], // At-Takwir
  [82, 19], // Al-Infitar
  [83, 13],
  [83, 26],
  [83, 36], // Al-Mutaffifin
  [84, 13],
  [84, 25], // Al-Inshiqaq
  [85, 10],
  [85, 22], // Al-Buruj
  [86, 17],
  [87, 19],
  [88, 26], // At-Tariq, Al-A'la, Al-Ghashiyah
  [89, 16],
  [89, 30], // Al-Fajr
  [90, 20],
  [91, 15],
  [92, 21], // Al-Balad, Ash-Shams, Al-Layl
  [93, 11],
  [95, 8], // Ad-Duha; Ash-Sharh with At-Tin
  [96, 19],
  [97, 5],
  [98, 8],
  [99, 8],
  [100, 11], // Al-Alaq .. Al-Adiyat
  [102, 8],
  [104, 9],
  [106, 4],
  [108, 3], // Al-Qari'ah-At-Takathur .. Al-Ma'un-Al-Kawthar
  [111, 5],
  [114, 6], // pages 603 and 604
];

/** True when a meeting or portion may end at this ayah (never inside an unsplittable surah, never at ayah 1 of a new surah). */
export function isAllowedJuzAmmaCut(
  ayah: AyahRef,
  versesOfSurah: number,
): boolean {
  if (ayah.surah < JUZ_AMMA_FIRST_SURAH) return true;
  if (ayah.ayah < versesOfSurah && UNSPLITTABLE_SURAHS.has(ayah.surah))
    return false;
  if (ayah.ayah === 1 && versesOfSurah > 1) return false;
  return true;
}
