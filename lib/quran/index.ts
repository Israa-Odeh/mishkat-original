import rawData from "../../data/quran/quran-data.json";
import { createQuran } from "./quran";
import type { RawQuranData } from "./types";

export * from "./quran";
export type * from "./types";

/** Ready-to-use access layer over the bundled Quran data. */
export const quran = createQuran(rawData as RawQuranData);
