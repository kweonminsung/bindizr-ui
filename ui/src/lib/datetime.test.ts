import assert from "node:assert/strict";
import test from "node:test";

import { toUtcDateRange } from "./datetime.ts";

test("date range includes the selected leap day and crosses the year boundary in UTC", () => {
  assert.deepEqual(
    toUtcDateRange({ since: "2028-02-29", until: "2028-02-29" }),
    {
      since: "2028-02-29T00:00:00.000Z",
      until: "2028-03-01T00:00:00.000Z",
    },
  );
  assert.equal(
    toUtcDateRange({ until: "2026-12-31" }).until,
    "2027-01-01T00:00:00.000Z",
  );
});

test("date range preserves open bounds and the last representable start and end days", () => {
  assert.deepEqual(toUtcDateRange({ since: "", until: "" }), {
    since: undefined,
    until: undefined,
  });
  assert.deepEqual(toUtcDateRange({ since: "9999-12-31" }), {
    since: "9999-12-31T00:00:00.000Z",
    until: undefined,
  });
  assert.deepEqual(toUtcDateRange({ until: "9999-12-30" }), {
    since: undefined,
    until: "9999-12-31T00:00:00.000Z",
  });
});

test("date range rejects an end day whose next midnight exceeds four UTC year digits", () => {
  assert.throws(
    () => toUtcDateRange({ until: "9999-12-31" }),
    /December 30, 9999/,
  );
});

test("date range rejects nonexistent days, extended years, and reversed bounds", () => {
  for (const value of ["2025-02-29", "10000-01-01", "-000001-01-01"]) {
    assert.throws(() => toUtcDateRange({ since: value }), /valid UTC date/);
    assert.throws(() => toUtcDateRange({ until: value }), /valid UTC date/);
  }
  assert.throws(
    () => toUtcDateRange({ since: "2026-12-31", until: "2026-12-30" }),
    /on or before/,
  );
});
