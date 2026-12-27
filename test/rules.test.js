import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { inOrder, sameName, asText, bullets, entries, asEntry } from "../public/rules.js";

const item = (name, more = {}) => ({ name, rare: 0, qty: 0, taken: 0, ...more });

test("the sample catalogue has no product twice", () => {
  const names = [...readFileSync(new URL("../sample.sql", import.meta.url), "utf8").matchAll(/^  \('([^']+)', [01], \d\)/gm)].map(r => r[1].toLowerCase());
  assert.ok(names.length > 50);
  assert.equal(new Set(names).size, names.length);
});

test("names are compared without accents or case", () => assert.ok(sameName("creme fraiche ", "Crème fraîche")));

test("on screen: alphabetical, whatever is bought often or now and then, without regard to accents or case", () => {
  const all = [item("Vinegar", { rare: 1 }), item("Eggs"), item("Batteries", { rare: 1 }), item("apples"), item("Éclairs")];
  assert.deepEqual(inOrder(all).map(x => x.name), ["apples", "Batteries", "Éclairs", "Eggs", "Vinegar"]);
});

test("the copied text has a title for list and notes, and leaves out what is taken", () => {
  const all = [item("Pears", { qty: 1 }), item("Garlic", { qty: 2 }), item("Bread", { qty: 1, taken: 1 }), item("Salt")];
  assert.equal(asText(all), "List\n- Garlic ×2\n- Pears");
  assert.equal(asText(all, "• call the baker\n• \n• bags"), "List\n- Garlic ×2\n- Pears\n\nNotes\n- call the baker\n- bags");
  assert.equal(asText([], "• a"), "Notes\n- a");
});

test("notes keep one bullet per line while typing, pasting and deleting", () => {
  assert.equal(bullets("a"), "• a");
  assert.equal(bullets("• a\n"), "• a\n• ");             // Enter
  assert.equal(bullets("- a\n* b\nc"), "• a\n• b\n• c");  // paste
  assert.equal(bullets("• a\n•", true), "• a");           // backspace on an empty bullet
  assert.equal(bullets("• a\n•b", true), "• ab");         // backspace at the start of a line
  assert.equal(bullets("• a• b", true), "• ab");          // forward delete at the end of a line
  assert.equal(bullets("•", true), "");
});

test("many products at once: commas, pasted lists, quantities", () => {
  const list = text => entries(text).map(asEntry);
  assert.deepEqual(list("milk, eggs x6 ,tofu,, 2x bread"), ["milk", "eggs x6", "tofu", "bread x2"]);
  assert.deepEqual(list("- milk\n• eggs ×6\n[ ] tofu\n\n1. bread\n"), ["milk", "eggs x6", "tofu", "bread"]);
  assert.deepEqual(list("water 1,5 l, salad / rocket, beer x2,peas"), ["water 1,5 l", "salad / rocket", "beer x2", "peas"]);
  assert.deepEqual(list("4 cheese mix, xylitol, box 12, eggs x0, salt x500"), ["4 cheese mix", "xylitol", "box 12", "eggs x1", "salt x99"]);
  assert.deepEqual(list(" , ;"), []);
  assert.deepEqual(list("notes, list"), ["notes", "list"]);
  assert.deepEqual(list(asText([item("Garlic", { qty: 2 }), item("Pears", { qty: 1 })], "• call the baker")), ["Garlic x2", "Pears"]);
});
