import assert from "node:assert/strict";
import test from "node:test";

import { buildOxygenCurve } from "../src/canvas/profileRenderer.js";

test("builds an oxygen curve without duplicating connected segment endpoints", () => {
  const curve = buildOxygenCurve([
    { ruta: [[0, 0], [1, 0], [2, 0]], o2_restante_pct: 90 },
    { ruta: [[2, 0], [2, 1], [2, 2]], o2_restante_pct: 80 },
  ]);

  assert.deepEqual(curve, [100, 95, 90, 85, 80]);
});
