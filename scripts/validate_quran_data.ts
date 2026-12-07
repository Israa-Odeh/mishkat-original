// Run: node scripts/validate_quran_data.ts   (Node >= 22.18, or --experimental-strip-types)
import { readFileSync } from "node:fs";
import { validateQuranData } from "../lib/quran/validate";
import type { RawQuranData } from "../lib/quran/types";

const raw = JSON.parse(
  readFileSync(
    new URL("../data/quran/quran-data.json", import.meta.url),
    "utf8",
  ),
) as RawQuranData;
const errors = validateQuranData(raw);
if (errors.length) {
  console.error("فشل التحقق:\n- " + errors.join("\n- "));
  process.exit(1);
}
console.log(
  "نجح التحقق: 604 صفحات، 114 سورة، 6236 آية، 30 جزءًا، بلا فجوات ولا تكرار.",
);
