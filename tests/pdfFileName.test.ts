import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPdfTitle } from "../lib/pdfFileName";

test("name and page range", () => {
  assert.equal(buildPdfTitle("سارة أحمد", "20", "40"), "سارة أحمد - ص 20-40");
});

test("Arabic-Indic page numbers are written as 0-9", () => {
  assert.equal(buildPdfTitle("سارة", "٢٠", "٤٠"), "سارة - ص 20-40");
});

test("forbidden and invisible characters are removed, spaces collapsed", () => {
  assert.equal(
    buildPdfTitle("  سارة/أحمد:  ‏ علي? ", "1", "5"),
    "سارة أحمد علي - ص 1-5",
  );
});

test("a long name is shortened", () => {
  const t = buildPdfTitle("ا".repeat(100), "1", "5");
  assert.equal(t, `${"ا".repeat(40)} - ص 1-5`);
});

test("fallbacks when the name or pages are missing", () => {
  assert.equal(buildPdfTitle("", "1", "5"), "خطة حفظ - ص 1-5");
  assert.equal(buildPdfTitle("سارة", "", ""), "سارة");
});
