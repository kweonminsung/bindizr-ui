import { formatDateTime, toUtcDateRange } from "@/lib/datetime";
import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useBindizrToken } from "@/contexts/BindizrTokenContext";
import { useToast } from "@/contexts/ToastContext";
import { getSyncLogPage, notify } from "@/lib/api";
import { getErrorMessage } from "@/lib/errors";
import { toFilterChoice } from "@/lib/form";
import {
  SECONDARY_STATUS_LABELS,
  SECONDARY_STATUSES,
  type SyncLog,
} from "@/lib/types";
import {
  getPageFromSearchParams,
  getPageSizeFromSearchParams,
  updatePageSearchParam,
  updatePageSizeSearchParam,
} from "@/lib/pageQuery";
import PaginationControls from "@/components/PaginationControls";
import Notice from "@/components/Notice";
import {
  ListCard,
  LIST_FIELD_CLASS,
  TABLE_CELL_CLASS,
  TABLE_HEADER_CLASS,
} from "@/components/ListLayout";

type Page = Awaited<ReturnType<typeof getSyncLogPage>>;

const time = (value: string | null) => (value ? formatDateTime(value) : "—");

export default function SyncLogList() {
  const [params, setParams] = useSearchParams();
  const { allows } = useBindizrToken();
  const toast = useToast();
  const zone = params.get("zone_name") ?? "";
  const secondary = params.get("secondary_name") ?? "";
  const since = params.get("since") ?? "";
  const until = params.get("until") ?? "";
  const statusFilter = params.get("status")?.trim() ?? "";
  const status = toFilterChoice(SECONDARY_STATUSES, statusFilter);
  const invalidStatus = status ? "" : statusFilter;
  const page = getPageFromSearchParams(params);
  const pageSize = getPageSizeFromSearchParams(params);
  const [refresh, setRefresh] = useState(0);
  const [pending, setPending] = useState<number | null>(null);
  const request = useMemo(
    () => ({
      zone,
      secondary,
      status,
      invalidStatus,
      since,
      until,
      page,
      pageSize,
      refresh,
    }),
    [
      zone,
      secondary,
      status,
      invalidStatus,
      since,
      until,
      page,
      pageSize,
      refresh,
    ],
  );
  const [result, setResult] = useState<{
    request: typeof request;
    data?: Page;
    error?: string;
  }>();

  useEffect(() => {
    const controller = new AbortController();
    async function fetchPage() {
      try {
        if (request.invalidStatus) {
          throw new Error("Choose a valid SOA status.");
        }
        const data = await getSyncLogPage(
          {
            zone_name: request.zone,
            secondary_name: request.secondary,
            status: request.status,
            ...toUtcDateRange(request),
            limit: request.pageSize,
            offset: (request.page - 1) * request.pageSize,
          },
          controller.signal,
        );
        if (!controller.signal.aborted) setResult({ request, data });
      } catch (error) {
        if (!controller.signal.aborted) {
          setResult({
            request,
            error: getErrorMessage(error, "Failed to load the sync log"),
          });
        }
      }
    }
    void fetchPage();
    return () => controller.abort();
  }, [request]);

  function filter(name: string, value: string) {
    const next = updatePageSearchParam(params, 1);
    if (value) next.set(name, value);
    else next.delete(name);
    setParams(next, { replace: true });
  }

  async function notifyIncident(row: SyncLog) {
    setPending(row.id);
    try {
      toast.success(
        await notify({
          zone_name: row.zone_name,
          secondary_name: row.secondary_name,
        }),
      );
    } catch (error) {
      toast.error(getErrorMessage(error, "Failed to notify secondary"));
    } finally {
      setPending(null);
      setRefresh((n) => n + 1);
    }
  }

  const current = result?.request === request ? result : undefined;
  useEffect(() => {
    if (!current?.data) return;
    const lastPage = Math.max(
      1,
      Math.ceil(current.data.pagination.total / pageSize),
    );
    if (page > lastPage) {
      setParams(updatePageSearchParam(params, lastPage), { replace: true });
    }
  }, [current, page, pageSize, params, setParams]);

  const rows = current?.data?.items ?? [];
  return (
    <ListCard>
      <div className="flex flex-wrap items-end gap-4 p-4">
        <button type="button" onClick={() => setRefresh((value) => value + 1)}>
          Refresh
        </button>
        <label>
          Zone
          <input
            className={LIST_FIELD_CLASS}
            value={zone}
            onChange={(e) => filter("zone_name", e.target.value)}
          />
        </label>
        <label>
          Secondary
          <input
            className={LIST_FIELD_CLASS}
            value={secondary}
            onChange={(e) => filter("secondary_name", e.target.value)}
          />
        </label>
        <label>
          From (UTC)
          <input
            className={LIST_FIELD_CLASS}
            type="date"
            value={since}
            onChange={(e) => filter("since", e.target.value)}
          />
        </label>
        <label>
          Through (UTC)
          <input
            className={LIST_FIELD_CLASS}
            type="date"
            value={until}
            onChange={(e) => filter("until", e.target.value)}
          />
        </label>
        <div>
          <label htmlFor="sync-log-status">SOA status</label>
          <select
            id="sync-log-status"
            className={LIST_FIELD_CLASS}
            value={status ?? invalidStatus}
            onChange={(event) => filter("status", event.target.value)}
          >
            {invalidStatus && (
              <option value={invalidStatus}>{invalidStatus}</option>
            )}
            <option value="">All</option>
            {SECONDARY_STATUSES.map((value) => (
              <option key={value} value={value}>
                {SECONDARY_STATUS_LABELS[value]}
              </option>
            ))}
          </select>
        </div>
      </div>
      {current?.error ? (
        <Notice tone="error">{current.error}</Notice>
      ) : !current?.data ? (
        <p className="p-4">Loading…</p>
      ) : rows.length === 0 ? (
        <p className="p-4">No matching SOA checks.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr>
                {[
                  "Zone / secondary",
                  "Checked",
                  "SOA status",
                  "Serial (expected / observed)",
                  "Incident",
                  "NOTIFY",
                ].map((h) => (
                  <th className={TABLE_HEADER_CLASS} key={h}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                return (
                  <tr className="border-t" key={row.id}>
                    <td className={TABLE_CELL_CLASS}>
                      {row.zone_name}
                      <br />
                      {row.secondary_name}
                      <div className="text-xs opacity-70">{row.address}</div>
                    </td>
                    <td className={TABLE_CELL_CLASS}>{time(row.checked_at)}</td>
                    <td className={TABLE_CELL_CLASS}>
                      {SECONDARY_STATUS_LABELS[row.status]}
                      {row.error && <div>{row.error}</div>}
                    </td>
                    <td className={TABLE_CELL_CLASS}>
                      {row.expected_serial} / {row.visible_serial ?? "—"}
                    </td>
                    <td className={TABLE_CELL_CLASS}>
                      {row.incident_id === null ? (
                        "—"
                      ) : (
                        <>
                          <div>
                            {row.closed_at === null ? "Open" : "Closed"}
                            {row.close_reason && ` · ${row.close_reason}`}
                          </div>
                          <div>First seen {time(row.first_observed_at)}</div>
                          <div>Opened {time(row.opened_at)}</div>
                          {row.closed_at && (
                            <div>Closed {time(row.closed_at)}</div>
                          )}
                          {row.recovered_serial !== null && (
                            <div>
                              Recovered at serial {row.recovered_serial}
                            </div>
                          )}
                        </>
                      )}
                    </td>
                    <td className={TABLE_CELL_CLASS}>
                      {row.notified_at && (
                        <div>
                          {time(row.notified_at)} · {row.notify_result}
                        </div>
                      )}
                      {row.notify_error && <div>{row.notify_error}</div>}
                      {row.active &&
                        row.incident_id !== null &&
                        row.status === "lagging" &&
                        allows("zone:update", row.zone_name) && (
                          <button
                            type="button"
                            disabled={pending !== null}
                            onClick={() => void notifyIncident(row)}
                          >
                            {pending === row.id ? "Sending…" : "Re-notify"}
                          </button>
                        )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <div className="p-4">
        <PaginationControls
          currentPage={page}
          pageSize={pageSize}
          totalItems={current?.data?.pagination.total ?? 0}
          disabled={!current?.data}
          onPageChange={(nextPage) =>
            setParams(updatePageSearchParam(params, nextPage))
          }
          onPageSizeChange={(size) =>
            setParams(updatePageSizeSearchParam(params, size))
          }
        />
      </div>
    </ListCard>
  );
}
