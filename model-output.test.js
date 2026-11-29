import test from "node:test";
import assert from "node:assert/strict";
import { validateModelAssignments } from "./model-output.js";
import { assignCategoriesWithClaude, generateCategorySummariesWithClaude,
  categorizeWithFallback, summarizeWithFallback, buildReport, renderHtml } from "./server.js";

const reply = (values) => ({ stop_reason: "end_turn", content: [{ type: "text", text: JSON.stringify(values) }] });
const category = (index, value = "Rules") => ({ index, category: value });
const summary = (index, value = "Synthetic summary") => ({ index, summary: value });
const item = (index) => ({ title: `Synthetic ${index}`, summary: "Synthetic regulation", category: "Original",
  source: "Synthetic", link: `https://news.example/${index}`, publishedAt: new Date() });
const fakeClient = (...responses) => {
  const calls = [];
  return { calls, messages: { create: async (request) => {
    calls.push(request);
    if (!responses.length) throw new Error("No further synthetic response expected");
    const result = responses.shift();
    if (result instanceof Error) throw result;
    return result;
  } } };
};

test("complete model response uses all typed text blocks and exact expected indexes", () => {
  const result = reply([category(8, null), category(7)]);
  const text = result.content[0].text;
  result.content = [{ type: "text", text: text.slice(0, 12) }, { type: "text", text: text.slice(12) }];
  const values = validateModelAssignments(result, [7, 8], "category", ["Rules"]);
  assert.equal(values.get(7), "Rules");
  assert.equal(values.get(8), null);
});

test("truncated, missing or mixed content cannot be treated as completed JSON", () => {
  const valid = reply([category(0)]);
  for (const response of [null, {}, { ...valid, stop_reason: "max_tokens" },
    { ...valid, stop_reason: "stop_sequence" }, { ...valid, content: [] },
    { ...valid, content: [{ type: "text", text: 123 }] },
    { ...valid, content: [...valid.content, { type: "tool_use", name: "synthetic" }] },
    { ...valid, content: [...valid.content, { type: "text", text: " extra text" }] },
    { ...valid, content: [...valid.content, { type: "text", text: "[]" }] },
    { ...valid, content: [{ type: "text", text: "```json\n[]\n```" }] }]) {
    assert.throws(() => validateModelAssignments(response, [0], "category", ["Rules"]));
  }
});

test("classification requires a unique complete in-batch mapping and typed known categories", () => {
  for (const values of [[], [category(0)], [category(0), category(0)], [category(0), category(2)],
    [category(-1), category(1)], [category(0.5), category(1)], [category("0"), category(1)],
    [category(0, 123), category(1)], [category(0, "invented"), category(1)],
    [{ ...category(0), extra: true }, category(1)], [null, category(1)], [[], category(1)]]) {
    assert.throws(() => validateModelAssignments(reply(values), [0, 1], "category", ["Rules"]));
  }
});

test("summary mapping rejects incomplete, duplicate, non-string and blank values", () => {
  for (const values of [[], [summary(0)], [summary(0), summary(0)], [summary(0), summary(2)],
    [summary(0, 123), summary(1)], [summary(0, "  "), summary(1)],
    [summary(0, null), summary(1)], [{ index: 0 }, summary(1)]]) {
    assert.throws(() => validateModelAssignments(reply(values), [0, 1], "summary"));
  }
});

test("classification retains the original model and maps reordered global indexes across batches", async () => {
  const items = Array.from({length:51}, (_, index) => item(index));
  const client = fakeClient(reply(Array.from({length:50}, (_, index) => category(49-index))), reply([category(50, null)]));
  const values = await assignCategoriesWithClaude(items, ["Rules"], client);
  assert.deepEqual(values, [...Array(50).fill("Rules"), "Overig"]);
  assert.equal(client.calls.length, 2);
  for (const request of client.calls) assert.equal(request.model, "claude-haiku-4-5-20251001");
  assert.ok(items.every((entry) => entry.category === "Original"));
});

test("a later batch failure preserves every original keyword category and displays a warning", async () => {
  const items = Array.from({length:51}, (_, index) => item(index));
  const client = fakeClient(reply(Array.from({length:50}, (_, index) => category(index))), reply([category(0)]));
  const outcome = await categorizeWithFallback(items, ["Rules"], client);
  assert.equal(outcome.categorizedByClaude, false);
  assert.ok(items.every((entry) => entry.category === "Original"));
  const report = buildReport([{feed:{label:"Synthetic"},items,error:null}], { ...outcome, modelWarnings:[outcome.warning] });
  assert.equal(report.totalItems, 51);
  assert.match(renderHtml(report), /Modelverwerking niet voltooid/);
  assert.match(renderHtml(report), /Categorisatie: trefwoorden/);
});

test("truncated empty classification no longer hides an article behind a successful AI label", async () => {
  const items = [item(0)];
  const client = fakeClient({ ...reply([]), stop_reason: "max_tokens" });
  const outcome = await categorizeWithFallback(items, ["Rules"], client);
  assert.equal(outcome.categorizedByClaude, false);
  assert.equal(items[0].category, "Original");
  assert.ok(outcome.warning);
});

test("provider errors and unavailable categorization preserve the original result", async () => {
  for (const client of [null, fakeClient(new Error("synthetic provider failure"))]) {
    const items=[item(0)];
    const outcome=await categorizeWithFallback(items,["Rules"],client);
    assert.equal(outcome.categorizedByClaude,false);
    assert.equal(items[0].category,"Original");
    assert.ok(outcome.warning);
  }
});

test("successful categorization applies complete assignments atomically including explicit null", async () => {
  const items = [item(0),item(1)];
  const outcome = await categorizeWithFallback(items,["Rules"],fakeClient(reply([category(1,null),category(0)])));
  assert.equal(outcome.categorizedByClaude,true);
  assert.equal(outcome.warning,null);
  assert.deepEqual(items.map((entry)=>entry.category),["Rules","Overig"]);
});

test("empty classification makes no model call and does not claim one", async () => {
  const client=fakeClient();
  assert.deepEqual(await categorizeWithFallback([], ["Rules"],client), {categorizedByClaude:false,warning:null});
  assert.equal(client.calls.length,0);
});

test("complete summary preserves model and category identity without accepting partial output", async () => {
  const client=fakeClient(reply([summary(1,"Second"),summary(0,"First")]));
  const values=await generateCategorySummariesWithClaude([["A",[item(0)]],["B",[item(1)]]],"nl",client);
  assert.equal(values.get("A"),"First");assert.equal(values.get("B"),"Second");
  assert.equal(client.calls[0].model,"claude-haiku-4-5-20251001");
});

test("invalid numeric summary and provider failure fall back to articles without render failure", async () => {
  for (const response of [reply([summary(0,123)]), {...reply([summary(0)]),stop_reason:"max_tokens"},new Error("synthetic failure")]) {
    const entry=item(0);
    const outcome=await summarizeWithFallback([["Original",[entry]]],"nl",fakeClient(response));
    assert.equal(outcome.summaries.size,0);assert.ok(outcome.warning);
    const report=buildReport([{feed:{label:"Synthetic"},items:[entry],error:null}], {modelWarnings:[outcome.warning]});
    report.displayMode="summary";report.summaries=outcome.summaries;
    const html=renderHtml(report);
    assert.match(html,/Modelverwerking niet voltooid/);assert.match(html,/Synthetic 0/);
  }
});
