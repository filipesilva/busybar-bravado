import assert from "node:assert/strict";
import type { TestContext } from "node:test";

/**
 * Mock timers, and a clock that goes with them. The bar takes `clearTimeout(undefined)` for timer 0, so here only a timeout that is still to come can be cleared.
 * @returns The timeouts that are still to come.
 */
export function mockTimers(t: TestContext): Set<unknown> {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const { setTimeout, clearTimeout } = globalThis;
  const pending = new Set<unknown>();
  t.mock.method(globalThis, "setTimeout", (run: () => void, ms: number) => {
    const id = setTimeout(() => (pending.delete(id), run()), ms);
    pending.add(id);
    return id;
  });
  t.mock.method(globalThis, "clearTimeout", (id: NodeJS.Timeout) => {
    assert.ok(pending.delete(id), "clears a timeout that is not pending");
    clearTimeout(id);
  });
  return pending;
}
