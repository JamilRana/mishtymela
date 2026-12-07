// Run with: node scripts/test-sync.mjs   (Node 22.18+ runs the .ts imports directly)
import assert from "node:assert/strict";
import { toBnDigits, formatMoney, formatQty, generateIdempotencyKey } from "../src/utils/format.ts";
import { mergeById, stripActive, byName, pullCursorParam } from "../src/services/snapshotMerge.ts";

// ---- number and quantity formatting
assert.equal(toBnDigits("2026-12-05"), "২০২৬-১২-০৫");
assert.equal(toBnDigits(1234.5), "১২৩৪.৫");
assert.equal(formatMoney(1234.4), "৳ ১,২৩৪");
assert.equal(formatMoney(1234.6, false), "৳ 1,235");
assert.equal(formatMoney(NaN), "৳ ০");
assert.equal(formatQty(0.25, "kg"), "২৫০ গ্রাম");
assert.equal(formatQty(0.25, "kg", false), "250g");
assert.equal(formatQty(2, "pcs"), "২ pcs");
assert.equal(formatQty(1.5, "kg", false), "1.50 kg");

// ---- idempotency keys must be unique and carry the prefix
const keys = new Set(Array.from({ length: 2000 }, () => generateIdempotencyKey("sale")));
assert.equal(keys.size, 2000);
assert.ok([...keys].every((k) => k.startsWith("sale-")));

// ---- delta merge
const cur = [{ id: "a", name: "সন্দেশ", qty: 5 }, { id: "b", name: "রসগোল্লা", qty: 9 }];
const merged = mergeById(
  cur,
  [
    { id: "a", name: "সন্দেশ", qty: 4, active: true },   // edited
    { id: "b", name: "রসগোল্লা", qty: 9, active: false }, // deactivated: must disappear
    { id: "c", name: "জিলাপি", qty: 3, active: true },    // new
  ],
  byName
);
assert.deepEqual(merged.map((m) => m.id).sort(), ["a", "c"]);
assert.equal(merged.find((m) => m.id === "a").qty, 4);
assert.ok(merged.every((m) => !("active" in m)), "the server flag is never stored");
assert.deepEqual(stripActive([{ id: "x", active: true, name: "n" }]), [{ id: "x", name: "n" }]);
assert.deepEqual(mergeById([], []), []);

// ---- when to ask for a delta and when for everything
const now = Date.parse("2026-12-05T10:00:00.000Z");
assert.equal(pullCursorParam({}, now), null); // never pulled: full
assert.equal(pullCursorParam({ pullCursor: "2026-12-05T09:00:00.000Z" }, now), null); // no full pull on record: full
assert.equal(
  pullCursorParam({ pullCursor: "2026-12-05T09:30:00.000Z", lastFullPullAt: "2026-12-05T08:00:00.000Z" }, now),
  "2026-12-05T09:29:00.000Z" // cursor minus a one-minute safety overlap
);
assert.equal(
  pullCursorParam({ pullCursor: "2026-12-05T09:30:00.000Z", lastFullPullAt: "2026-12-03T08:00:00.000Z" }, now),
  null // last full pull is over a day old: full again
);
assert.equal(pullCursorParam({ pullCursor: "not a date", lastFullPullAt: "2026-12-05T08:00:00.000Z" }, now), null);

console.log("sync and format tests passed");
