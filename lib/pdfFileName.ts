import { normalizeDigits } from "./planFormValidation";

const MAX_NAME = 40;

/** Characters that cannot appear in file names, plus control and invisible characters. */
const FORBIDDEN = /[\\/:*?"<>|\u0000-\u001f​-‏‪-‮⁦-⁩﻿]/g;

/**
 * Suggested PDF file name (without extension): "<student> - ص <start>-<end>".
 * The browser uses the page title as the file name when saving as PDF.
 */
export function buildPdfTitle(
  studentName: string,
  newStart: string,
  newEnd: string,
): string {
  const name = studentName
    .replace(FORBIDDEN, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_NAME)
    .trim()
    .replace(/^\.+|\.+$/g, "")
    .trim();
  const start = normalizeDigits(newStart).trim();
  const end = normalizeDigits(newEnd).trim();
  const pages = start && end ? `ص ${start}-${end}` : "";
  return [name || "خطة حفظ", pages].filter(Boolean).join(" - ");
}
