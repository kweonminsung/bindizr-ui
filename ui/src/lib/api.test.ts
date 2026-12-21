import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import {
  createRecord,
  getRecordsPage,
  getRecordsWithDnssecPage,
  updateRecord,
} from "./api.ts";
import type { RecordListQuery, WriteRecordResponse } from "./types.ts";

function mockStorage(t: TestContext) {
  const descriptor = Object.getOwnPropertyDescriptor(
    globalThis,
    "localStorage",
  );
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: { getItem: () => null },
  });
  t.after(() => {
    if (descriptor)
      Object.defineProperty(globalThis, "localStorage", descriptor);
    else Reflect.deleteProperty(globalThis, "localStorage");
  });
}

test("record writes preserve applied and preview identities", async (t) => {
  mockStorage(t);
  const absentId: Awaited<ReturnType<typeof createRecord>>["id"] = null;
  const stored = {
    id: 42,
    name: "www.example.com.",
    type: "A" as const,
    value: "192.0.2.1",
    zone_id: 1,
    zone_name: "example.com",
    ttl: 300,
    priority: null,
    actions: [],
  };
  const payload = {
    zone_name: "example.com",
    name: "www",
    type: "A" as const,
    value: "192.0.2.1",
  };
  for (const dryRun of [false, true]) {
    for (const method of ["POST", "PUT"]) {
      const record: WriteRecordResponse["record"] = {
        ...stored,
        id: dryRun && method === "POST" ? absentId : stored.id,
      };
      const response: WriteRecordResponse = {
        applied: !dryRun,
        dry_run: dryRun,
        record,
        diff: { entries: [], summary: { added: 0, removed: 0, changed: 0 } },
      };
      const fetch = t.mock.method(
        globalThis,
        "fetch",
        async (url: string | URL | Request, init?: RequestInit) => {
          assert.equal(
            url,
            "/api/bindizr/proxy/records" + (method === "PUT" ? "/42" : ""),
          );
          assert.equal(init?.method, method);
          assert.equal(JSON.parse(String(init?.body)).dry_run, dryRun);
          return Response.json(response);
        },
      );
      try {
        const result =
          method === "POST"
            ? await createRecord({ ...payload, dry_run: dryRun })
            : await updateRecord(42, { value: "192.0.2.1", dry_run: dryRun });
        assert.deepEqual(result, record);
      } finally {
        fetch.mock.restore();
      }
    }
  }
});

test("record listings preserve their user or signed plane for a shared query", async (t) => {
  mockStorage(t);
  for (const includeDnssec of [false, true]) {
    const query: RecordListQuery = {
      zone_name: "example.com",
      include_dnssec: !includeDnssec,
    };
    const fetch = t.mock.method(
      globalThis,
      "fetch",
      async (url: string | URL | Request) => {
        const params = new URL(String(url), "http://localhost").searchParams;
        assert.equal(params.get("zone_name"), "example.com");
        assert.equal(params.get("include_dnssec"), String(includeDnssec));
        return Response.json({
          items: [],
          pagination: { limit: 10, offset: 0, total: 0 },
        });
      },
    );
    try {
      await (includeDnssec ? getRecordsWithDnssecPage : getRecordsPage)(query);
      assert.equal(query.include_dnssec, !includeDnssec);
    } finally {
      fetch.mock.restore();
    }
  }
});
