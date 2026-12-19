// The parts that must not be wrong: the dice, the ledger lookup, what the
// Keeper remembers, and what a photograph is allowed to become.

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), "lantern-unit-"));
process.env.LANTERN_DATA_DIR = TMP;
process.env.NODE_ENV = "test";

const { rollCheck, readLedger } = await import("../lib/tools.js");
const memory = await import("../lib/memory.js");
const { normaliseSheet, sheetBlock } = await import("../lib/sheet.js");
const { parseSheetJson } = await import("../lib/model.js");
const { systemPrompt } = await import("../lib/prompt.js");

test("the dice stay inside the game's own range", () => {
  for (let i = 0; i < 400; i++) {
    const r = rollCheck({ description: "force the third door" });
    assert.ok(r.dice[0] >= 1 && r.dice[0] <= 6);
    assert.ok(r.dice[1] >= 1 && r.dice[1] <= 6);
    assert.equal(r.total, r.dice[0] + r.dice[1]);
    assert.equal(r.outcome, r.total <= 6 ? "the sea takes something" : r.total <= 9 ? "you get it, at a price" : "you get it clean");
  }
});

test("a modifier moves the total but never past -2..+2", () => {
  const plus = rollCheck({ modifier: 9 });
  assert.equal(plus.modifier, 2);
  const minus = rollCheck({ modifier: -9 });
  assert.equal(minus.modifier, -2);
});

test("the ledger finds an entry by what someone actually says", () => {
  const door = readLedger({ query: "what about the third door" });
  assert.equal(door.found, true);
  assert.equal(door.entries[0].id, "third-door");
  const tide = readLedger({ query: "when does the tide come back" });
  assert.equal(tide.found, true);
  assert.ok(tide.entries.some((e) => e.id === "tides"));
});

test("the ledger says so when it has nothing", () => {
  const nothing = readLedger({ query: "quantum chromodynamics" });
  assert.equal(nothing.found, false);
});

test("what she remembers about a visitor survives a reload", () => {
  const id = "a".repeat(48);
  memory.touchSession(id);
  memory.rememberVisitor(id, { name: "Yassine", note: "has a hook" });
  memory.setDebt(id, { what: "a night of the tide", dueDay: 9 });

  const summary = memory.summaryFor(id);
  assert.match(summary.text, /Yassine/);
  assert.match(summary.text, /due day|day 9/i);

  const settled = memory.settleDebt(id, { what: "tide" });
  assert.equal(settled.settled, true);
  assert.equal(memory.ledgerFor(id).debts.filter((d) => !d.settled).length, 0);
});

test("a letter is kept and handed to the page", () => {
  const id = "b".repeat(48);
  memory.touchSession(id);
  const letter = memory.logLetter(id, "Day nine, Keeper.");
  assert.equal(letter.body, "Day nine, Keeper.");
  assert.equal(memory.ledgerFor(id).letters, 1);
});

test("a readable sheet keeps exactly what was read", () => {
  const sheet = normaliseSheet({
    kind: "character_sheet",
    description: "a pencil sheet, folded twice",
    name: "Yassine",
    marks: "three marks left",
    items: ["a hook", "a lamp"],
    debts: ["one night of the tide"],
    unreadable_parts: []
  });
  assert.equal(sheet.kind, "character_sheet");
  assert.equal(sheet.name, "Yassine");
  assert.deepEqual(sheet.items, ["a hook", "a lamp"]);
});

test("a partly read sheet keeps its gaps instead of filling them", () => {
  const sheet = normaliseSheet({
    kind: "character_sheet",
    description: "a sheet under a thumb",
    name: "Yassine",
    marks: null,
    items: [],
    debts: [],
    unreadable_parts: ["the marks, under their thumb"]
  });
  assert.equal(sheet.kind, "character_sheet");
  assert.equal(sheet.marks, null);
  const block = sheetBlock(sheet);
  assert.match(block, /could not read/i);
  assert.match(block, /thumb/);
  assert.doesNotMatch(block, /marks or wounds written on it: \d/);
});

test("a sheet with nothing legible on it is not a sheet", () => {
  const sheet = normaliseSheet({ kind: "character_sheet", description: "too dark", name: null, marks: null, items: [], debts: [] });
  assert.equal(sheet.kind, "unreadable");
});

test("something that is not a sheet stays what it is", () => {
  const sheet = normaliseSheet({ kind: "other", description: "a receipt from the harbourmaster" });
  assert.equal(sheet.kind, "other");
  assert.match(sheetBlock(sheet), /not a character sheet/i);
});

test("a garbled reading never becomes a sheet", () => {
  assert.equal(parseSheetJson("I am sorry, I cannot help with that.").kind, "unreadable");
  assert.equal(parseSheetJson("").kind, "unreadable");
  const fenced = parseSheetJson('```json\n{"kind":"other","description":"a cat"}\n```');
  assert.equal(fenced.kind, "other");
});

test("the prompt carries the photograph and forbids guessing", () => {
  const prompt = systemPrompt({
    sessionId: "c".repeat(48),
    summary: { known: false, text: "This visitor has not been here before. You do not know them." },
    sheetText: sheetBlock(normaliseSheet({ kind: "other", description: "a receipt" }))
  });
  assert.match(prompt, /not a character sheet/i);
  assert.match(prompt, /Never invent anything from a photograph/i);
  assert.match(prompt, /Never break character/i);
});
