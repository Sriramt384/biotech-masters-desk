import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import {
  applicationCsv, COUNTRIES, dailyPick, englishResult, FIELDS, isOpen,
  windowStatus, windowText, writeBriefing,
} from "../src/lib/desk.ts";

const entries = JSON.parse(await readFile(new URL("../src/data/opportunities.json", import.meta.url)));
const asOf = new Date("2026-12-08T16:00:00Z");
const find = (id) => entries.find((entry) => entry.id === id);

test("catalogue has unique IDs, official HTTPS sources, and valid dates", () => {
  assert.equal(new Set(entries.map(({ id }) => id)).size, entries.length);
  const checkDay = (day) => {
    assert.match(day, /^\d{4}-\d{2}-\d{2}$/);
    assert.equal(new Date(day).toISOString().slice(0, 10), day);
  };
  for (const entry of entries) {
    assert.ok(COUNTRIES.includes(entry.country));
    assert.ok(FIELDS.includes(entry.field));
    assert.ok(entry.fit >= 0 && entry.fit <= 100);
    checkDay(entry.verifiedOn);
    for (const source of entry.sources) {
      assert.equal(new URL(source.url).protocol, "https:");
    }
    assert.ok(entry.sources.length >= 1);
    const { admission } = entry;
    if (admission.opens) checkDay(admission.opens);
    if (admission.kind === "dated") {
      checkDay(admission.closes);
      assert.ok(!admission.opens || admission.opens < admission.closes, entry.id);
      assert.ok(!entry.intakeMonth || admission.closes < `${entry.intakeMonth}-01`, entry.id);
    }
    if (entry.intakeMonth) checkDay(`${entry.intakeMonth}-01`);
  }
});

test("a published Canadian deadline remains open on its campus-local date", () => {
  const entry = find("toronto-mbiotech-pharma-2027");
  assert.equal(windowStatus(entry, new Date("2026-09-15T03:59:00Z")), "upcoming");
  assert.match(windowText(entry, new Date("2026-09-15T03:59:00Z")), /^Opens 15 Sep(?:t)? 2026$/);
  assert.equal(windowStatus(entry, new Date("2026-09-15T04:00:00Z")), "open");
  assert.equal(windowStatus(entry, new Date("2027-01-16T04:59:00Z")), "open");
  assert.equal(windowStatus(entry, new Date("2027-01-16T05:00:00Z")), "closed");
});

test("rolling admissions, open-at-check rounds, and uncertain dates stay distinct", () => {
  const setu = find("setu-pharma-regulatory-2027");
  assert.equal(windowStatus(setu, asOf), "announced");
  assert.equal(isOpen(setu, asOf), true);
  assert.equal(windowStatus(setu, new Date("2027-09-10T00:00:00Z")), "closed");
  assert.equal(windowStatus(find("usm-clinical-sciences"), asOf), "rolling");
  assert.equal(isOpen(find("windsor-medical-biotech-2027"), asOf), false);
  assert.equal(windowStatus(find("monash-my-biotech-jul-2027"), asOf), "watch");
});

test("daily picks prioritise near deadlines, never repeat an entry, and handle no open rounds", () => {
  const priorities = dailyPick(entries, asOf);
  assert.equal(priorities[0].id, "monash-my-biotech-feb-2027");
  assert.equal(priorities[1].id, "mcmaster-health-research-2027");
  assert.equal(priorities.length, 5);
  assert.equal(new Set(priorities.map(({ id }) => id)).size, 5);
  assert.equal(new Set(dailyPick(priorities.slice(1, 4), asOf).map(({ id }) => id)).size, 3);
  assert.deepEqual(dailyPick(entries.filter((entry) => !isOpen(entry, asOf)), asOf), []);
  assert.match(writeBriefing(priorities, asOf), /Monash University Malaysia.*18 Dec 2026/);
});

test("IELTS comparison combines overall, per-band, and programme-specific thresholds", () => {
  const galway = find("galway-biotechnology-2027").english;
  const windsor = find("windsor-medical-biotech-2027").english;
  const scores = { overall: 7.5, listening: 8, reading: 7, writing: 6.5, speaking: 8 };
  assert.equal(englishResult(galway, scores), true);
  assert.equal(englishResult(galway, { ...scores, writing: 6 }), false);
  assert.equal(englishResult(galway, { overall: 8 }), null);
  assert.equal(englishResult(windsor, { ...scores, reading: 6, writing: 6 }), false);
  assert.equal(englishResult(windsor, { ...scores, reading: 6 }), true);
  assert.equal(englishResult({ overall: 6 }, { overall: 7 }), true);
});

test("CSV includes the official link and formula-safe application notes", () => {
  const entry = find("toronto-mbiotech-pharma-2027");
  const output = applicationCsv([entry], { [entry.id]: "drafting" },
    { [entry.id]: '=SUM("1", 2)' }, asOf);
  assert.match(output, /"Drafting","Master of Biotechnology \(Biopharma\)"/);
  assert.match(output, /"Open","2027-01-15"/);
  assert.ok(output.includes(entry.sources[0].url));
  assert.ok(output.endsWith(`"'=SUM(""1"", 2)"`));
});
