import { test } from "node:test";
import assert from "node:assert/strict";
import { parsePageField } from "../lib/planFormValidation";

const ok = (raw: string, value: number) =>
  assert.deepEqual(parsePageField(raw), { ok: true, value });
const bad = (raw: string) => assert.equal(parsePageField(raw).ok, false);

test("Arabic-Indic digits are accepted", () => {
  ok("٢٠", 20);
  ok("٤٠", 40);
  ok("٦٠٤", 604);
});

test("Persian digits and mixed digits are accepted", () => {
  ok("۲۰", 20);
  ok("٢0", 20);
});

test("invisible characters are ignored", () => {
  ok("‏20", 20);
  ok("20‎", 20);
  ok("‏٤٠‏", 40);
  ok("  20 ", 20);
});

test("invalid input is still rejected", () => {
  bad("");
  bad("٢٠abc");
  bad("٢.٥");
  bad("٢،٥");
  bad("-٣");
  bad("٠");
  bad("٦٠٥");
  bad("‏");
});
