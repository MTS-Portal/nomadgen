import assert from "node:assert/strict";
import test from "node:test";
import { settlePlanRequest } from "./planning.ts";

test("a rejected plan request becomes an error result instead of remaining pending", async () => {
  const result = await settlePlanRequest(async () => {
    throw new Error("Planning service is unreachable.");
  });

  assert.deepEqual(result, { ok: false, error: "Planning service is unreachable." });
});
