import { test } from "node:test";
import assert from "node:assert/strict";
import {
  MAX_EXAM_LENGTH,
  MAX_NAME_LENGTH,
  validatePlanForm,
  validateStudentName,
  type PlanFormValues,
} from "../lib/planFormValidation";
import { generatePlan } from "../lib/plan/generatePlan";
import { quran } from "../lib/quran";

const valid: PlanFormValues = {
  studentName: "سلمى عودة",
  level: "one",
  meetings: 3,
  newStart: "1",
  newEnd: "14",
  remoteEnabled: false,
  remoteStart: "",
  remoteEnd: "",
  examMaterial: "جزء عمّ",
};
const words = (n: number) => "ا".repeat(n);

test("limits are 60 for the name and 120 for the exam material", () => {
  assert.equal(MAX_NAME_LENGTH, 60);
  assert.equal(MAX_EXAM_LENGTH, 120);
});

test("a name of exactly the maximum length is accepted", () => {
  assert.equal(validateStudentName(words(MAX_NAME_LENGTH)), null);
});

test("a name one character over the maximum is rejected with a clear message", () => {
  const message = validateStudentName(words(MAX_NAME_LENGTH + 1));
  assert.ok(message && message.includes("60"));
});

test("surrounding spaces do not count towards the name limit", () => {
  assert.equal(validateStudentName(`  ${words(MAX_NAME_LENGTH)}  `), null);
});

test("exam material at the maximum length is accepted, one over is rejected", () => {
  const at = validatePlanForm({
    ...valid,
    examMaterial: words(MAX_EXAM_LENGTH),
  });
  assert.equal(at.examMaterial, undefined);
  const over = validatePlanForm({
    ...valid,
    examMaterial: words(MAX_EXAM_LENGTH + 1),
  });
  assert.ok(over.examMaterial && over.examMaterial.includes("120"));
});

test("the server entry point rejects over-long values (hand-edited URL)", () => {
  const result = generatePlan(
    quran,
    {
      ...valid,
      studentName: words(MAX_NAME_LENGTH + 1),
      examMaterial: words(MAX_EXAM_LENGTH + 1),
    },
    [],
  );
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.equal(
      result.errors.filter((e) => e.includes("60") || e.includes("120")).length,
      2,
    );
  }
});

test("normal values still produce a plan", () => {
  assert.equal(generatePlan(quran, valid, []).ok, true);
});
