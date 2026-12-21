import assert from "node:assert/strict";
import test from "node:test";
import {
  motionBudget,
  uploadReady,
} from "../src/components/player/render-budget.ts";

test("normal frame pacing, an isolated hitch and coming back to the tab retain full quality", () => {
  const budget = motionBudget();
  for (const frame of [
    15, 32, 48, 65, 99, 116, 133, 150, 183, 218, 260, 290, 4900, 4935, 4951,
  ])
    assert.equal(budget.sample(frame), 1);
});

test("sustained frame misses lower motion resolution in bounded steps and reset at rest", () => {
  const budget = motionBudget();
  for (let i = 1; i <= 5; i++) assert.equal(budget.sample(i * 33), 1);
  assert.equal(budget.sample(198), 0.8);
  for (let i = 7; i < 40; i++) budget.sample(i * 33);
  assert.equal(budget.sample(1320), 0.6);
  budget.reset();
  assert.equal(budget.sample(1600), 1);
});

test("warmup handles shared scans once and drains newly decoded artwork", async () => {
  const pending = new Set(["front", "back", "front"]);
  const uploaded = [];
  await uploadReady(
    pending,
    (item) => {
      uploaded.push(item);
      if (item === "front") pending.add("tray");
    },
    new AbortController().signal,
  );
  assert.deepEqual(uploaded, ["front", "back", "tray"]);
  assert.equal(pending.size, 0);
});

test("closing a preview stops subsequent texture uploads", async () => {
  const controller = new AbortController();
  const uploaded = [];
  await assert.rejects(
    uploadReady(
      new Set(["first", "second"]),
      (item) => {
        uploaded.push(item);
        controller.abort();
      },
      controller.signal,
    ),
    { name: "AbortError" },
  );
  assert.deepEqual(uploaded, ["first"]);
});
