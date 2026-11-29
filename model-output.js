// Deterministic response boundary only; this does not assess model accuracy.
export function validateModelAssignments(message, expectedIndexes, field, categories = []) {
  const invalid = () => { throw new Error("Incomplete or invalid model assignments"); };
  if (message?.stop_reason !== "end_turn" || !Array.isArray(message.content) || !message.content.length) invalid();
  if (message.content.some((block) => block?.type !== "text" || typeof block.text !== "string")) invalid();
  const text = message.content.map((block) => block.text).join("").trim();
  let assignments;
  try { assignments = JSON.parse(text); } catch { invalid(); }
  const expected = new Set(expectedIndexes);
  if (!Array.isArray(assignments) || assignments.length !== expected.size) invalid();
  const results = new Map();
  for (const assignment of assignments) {
    if (!assignment || typeof assignment !== "object" || Array.isArray(assignment)) invalid();
    const keys = Object.keys(assignment);
    if (keys.length !== 2 || !keys.includes("index") || !keys.includes(field)) invalid();
    const { index } = assignment;
    if (!Number.isSafeInteger(index) || !expected.has(index) || results.has(index)) invalid();
    const value = assignment[field];
    if (field === "category") {
      if (value !== null && (typeof value !== "string" || !categories.includes(value))) invalid();
    } else if (field === "summary") {
      if (typeof value !== "string" || !value.trim()) invalid();
    } else { invalid(); }
    results.set(index, value);
  }
  return results;
}
