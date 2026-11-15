import assert from "node:assert/strict";
import test from "node:test";

import { eventToGridPoint, getGridDimensions } from "../src/canvas/coordinates.js";


test("reads rectangular dimensions from the API contract", () => {
  assert.deepEqual(getGridDimensions({ width: 300, height: 120 }), { rows: 120, columns: 300 });
});


test("converts the center of a rectangular grid without a global grid size", () => {
  const currentTarget = { getBoundingClientRect: () => ({ left: 0, top: 0, width: 400, height: 400 }) };
  const selection = eventToGridPoint(
    { currentTarget, clientX: 200, clientY: 200 },
    { width: 300, height: 120 },
    1
  );
  assert.deepEqual(selection.point, [60, 150]);
});


test("rejects pointer positions outside the visible map", () => {
  const currentTarget = { getBoundingClientRect: () => ({ left: 0, top: 0, width: 600, height: 400 }) };
  const selection = eventToGridPoint(
    { currentTarget, clientX: 20, clientY: 200 },
    { width: 200, height: 200 },
    1
  );
  assert.equal(selection, null);
});
