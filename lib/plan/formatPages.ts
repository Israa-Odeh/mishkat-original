import type { PagePart } from "./types";

const PART_LABELS: Record<string, string> = {
  "0-1": "الربع الأول",
  "1-2": "الربع الثاني",
  "2-3": "الربع الثالث",
  "3-4": "الربع الرابع",
  "0-2": "النصف الأول",
  "2-4": "النصف الثاني",
  "1-3": "النصف الأوسط",
  "0-3": "الأرباع الثلاثة الأولى",
  "1-4": "الأرباع الثلاثة الأخيرة",
};

/** Label of a partial page, or null when the whole page is covered. */
export function partLabel(part: PagePart): string | null {
  if (part.fromQuarter === 0 && part.toQuarter === 4) return null;
  return PART_LABELS[`${part.fromQuarter}-${part.toQuarter}`] ?? null;
}

/**
 * Text for the "page" column, e.g. "404 (النصف الثاني) و405 (النصف الأول)" or "12 - 14".
 * Consecutive whole pages are shown as a range.
 */
export function formatPages(parts: readonly PagePart[]): string {
  const out: string[] = [];
  let i = 0;
  while (i < parts.length) {
    const label = partLabel(parts[i]);
    if (label !== null) {
      out.push(`${parts[i].page} (${label})`);
      i++;
      continue;
    }
    let j = i;
    while (
      j + 1 < parts.length &&
      partLabel(parts[j + 1]) === null &&
      parts[j + 1].page === parts[j].page + 1
    )
      j++;
    out.push(
      j > i ? `${parts[i].page} - ${parts[j].page}` : String(parts[i].page),
    );
    i = j + 1;
  }
  return out.join(" و");
}
