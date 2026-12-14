// Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createQuran } from "../lib/quran/quran";
import type { RawQuranData } from "../lib/quran/types";
import { validateQuranData } from "../lib/quran/validate";
import { generatePlan, FIELD_LABELS } from "../lib/plan/generatePlan";
import { readFormValues } from "../lib/planInputs";
import type { PlanFormValues } from "../lib/planFormValidation";

const raw = JSON.parse(
  readFileSync(
    new URL("../data/quran/quran-data.json", import.meta.url),
    "utf8",
  ),
) as RawQuranData;
const q = createQuran(raw);

const good: PlanFormValues = {
  studentName: "أحمد علي",
  level: "one",
  meetings: 3,
  newStart: "1",
  newEnd: "40",
  remoteEnabled: false,
  remoteStart: "",
  remoteEnd: "",
  examMaterial: "جزء عمّ",
};
const gen = (over: Partial<PlanFormValues>, data: string[] = []) =>
  generatePlan(q, { ...good, ...over }, data);

function errorsOf(over: Partial<PlanFormValues>): string[] {
  const r = gen(over);
  assert.equal(r.ok, false, JSON.stringify(over));
  return r.ok ? [] : r.errors;
}

test("valid input gives a complete plan", () => {
  const r = gen({});
  assert.ok(r.ok);
  if (!r.ok) return;
  assert.equal(r.value.built.rows[0].meetingNumber, 1);
  assert.equal(r.value.built.rows.at(-1)!.kind, "exam");
  assert.ok(r.value.exam.text.startsWith("جزء عمّ + ("));
});

test("every invalid input is rejected with a message, never a plan", () => {
  const cases: Partial<PlanFormValues>[] = [
    { level: null },
    { meetings: null },
    { meetings: 0 },
    { meetings: 8 },
    { meetings: 1.5 },
    { meetings: -2 },
    { newStart: "" },
    { newStart: "0" },
    { newStart: "605" },
    { newStart: "1.5" },
    { newStart: "abc" },
    { newStart: "-3" },
    { newStart: "٣abc" },
    { newEnd: "" },
    { newEnd: "0" },
    { newEnd: "605" },
    { newEnd: "9999" },
    { newEnd: "12e1" },
    { newStart: "50", newEnd: "40" },
    { examMaterial: "ا".repeat(121) },
    { studentName: "" },
    { studentName: "أحمد 123" },
    { remoteEnabled: true, remoteStart: "", remoteEnd: "" },
    { remoteEnabled: true, remoteStart: "0", remoteEnd: "10" },
    { remoteEnabled: true, remoteStart: "5", remoteEnd: "700" },
    { remoteEnabled: true, remoteStart: "20", remoteEnd: "10" },
  ];
  for (const c of cases) assert.ok(errorsOf(c).length >= 1, JSON.stringify(c));
});

test("all input errors are reported together", () => {
  const e = errorsOf({
    level: null,
    meetings: 9,
    newStart: "x",
    newEnd: "",
    studentName: "",
  });
  assert.ok(e.length >= 5, e.join(" | "));
  assert.equal(new Set(e).size, e.length);
});

test("remote fields are ignored when remote review is off", () => {
  assert.ok(
    gen({ remoteEnabled: false, remoteStart: "zzz", remoteEnd: "" }).ok,
  );
});

test("a one-page plan is accepted at every level (start = end)", () => {
  for (const level of ["half", "one", "two", "four"] as const) {
    for (const remote of [false, true]) {
      const r = gen({
        level,
        newStart: "300",
        newEnd: "300",
        remoteEnabled: remote,
        remoteStart: "300",
        remoteEnd: "300",
      });
      assert.ok(r.ok, `${level} remote=${remote}`);
    }
  }
  assert.ok(
    errorsOf({ newStart: "301", newEnd: "300" })[0].includes("يجب ألا تتجاوز"),
  );
});

test("no limit on the number of meetings", () => {
  const r = gen({ level: "half", meetings: 1, newStart: "1", newEnd: "604" });
  assert.ok(r.ok);
  if (r.ok) assert.ok(r.value.built.rows.length > 60);
});

test("damaged Quran data gives an error instead of a crash or a plan", () => {
  const r = gen({}, ["صفحة 5 ناقصة"]);
  assert.equal(r.ok, false);
  if (!r.ok)
    assert.deepEqual(r.errors, [
      "بيانات المصحف غير مكتملة، تعذّر إنشاء الخطة.",
    ]);
  // the real data check really detects damage
  const broken = JSON.parse(JSON.stringify(raw)) as RawQuranData;
  broken.pages.pop();
  assert.ok(validateQuranData(broken).length > 0);
  assert.equal(validateQuranData(raw).length, 0);
});

test("an engine that throws is turned into an error message", () => {
  const evil = {
    ...q,
    getSurah: () => {
      throw new Error("boom");
    },
  } as unknown as typeof q;
  const r = generatePlan(evil, good, []);
  assert.equal(r.ok, false);
});

test("full path: URL parameters -> validated plan", () => {
  const url = new URLSearchParams({
    studentName: "سارة",
    level: "half",
    meetings: "2",
    newStart: "10",
    newEnd: "30",
    remote: "1",
    remoteStart: "1",
    remoteEnd: "9",
    exam: "البقرة",
  });
  const params = Object.fromEntries(url.entries());
  const r = generatePlan(q, readFormValues(params), []);
  assert.ok(r.ok);
  if (!r.ok) return;
  const { rows, summary } = r.value.built;
  assert.equal(summary.meetingsCount, rows.length);
  assert.ok(rows.every((row, i) => row.meetingNumber === i + 1));
  assert.ok(rows.every((row) => row.remoteReview !== null));
  assert.equal(r.value.built.rows.at(-1)!.kind, "exam");

  // tampered URL: same entry point refuses it
  const bad = generatePlan(
    q,
    readFormValues({ ...params, newEnd: "9999", level: "ten" }),
    [],
  );
  assert.equal(bad.ok, false);
  const repeated = readFormValues({ ...params, level: ["one", "half"] });
  assert.equal(repeated.level, "one");
});

test("page fields are prefixed with their name; self-explanatory messages are not", () => {
  const e = errorsOf({
    studentName: "",
    level: null,
    meetings: null,
    newStart: "",
    newEnd: "",
    remoteEnabled: true,
    remoteStart: "",
    remoteEnd: "",
    examMaterial: "ا".repeat(121),
  });
  assert.equal(e.length, FIELD_LABELS.length);
  FIELD_LABELS.forEach(([, label], i) => {
    if (label) assert.ok(e[i].startsWith(`${label}: `), e[i]);
    else assert.ok(!e[i].includes(": "), e[i]);
  });
  assert.equal(e[0], "يرجى إدخال اسم الطالب أو الطالبة.");
  assert.ok(e[7].includes("120"), e[7]);
  const remote = errorsOf({
    remoteEnabled: true,
    remoteStart: "20",
    remoteEnd: "10",
  });
  assert.ok(remote[0].startsWith("صفحة بداية المراجعة البعيدة: "), remote[0]);
});

test("an empty exam material is accepted: the exam shows the memorized range alone", () => {
  for (const examMaterial of ["", "   "]) {
    const r = gen({ examMaterial });
    assert.ok(r.ok, JSON.stringify(r));
    if (!r.ok) return;
    assert.equal(r.value.exam.material, "");
    assert.ok(r.value.exam.text.startsWith("(من "), r.value.exam.text);
    assert.ok(!r.value.exam.text.includes("+"), r.value.exam.text);
    assert.equal(r.value.built.rows.at(-1)!.kind, "exam");
  }
});

test("the plan itself does not depend on the exam material", () => {
  const withText = gen({ examMaterial: "جزء عمّ" });
  const without = gen({ examMaterial: "" });
  assert.ok(withText.ok && without.ok);
  if (withText.ok && without.ok)
    assert.deepEqual(withText.value.built.rows, without.value.built.rows);
});
