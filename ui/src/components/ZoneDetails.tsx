import { useCallback, useEffect, useState } from "react";
import { useBindizrToken } from "@/contexts/BindizrTokenContext";
import { useToast } from "@/contexts/ToastContext";
import { getDnssecStatus, updateZone } from "@/lib/api";
import { getErrorMessage } from "@/lib/errors";
import { toCommaSeparatedList } from "@/lib/form";
import { Action, ZoneResponse } from "@/lib/types";
import { ModalContent } from "./Modal";
import TabBar from "./TabBar";
import Notice from "./Notice";
import ZoneDnssecTab from "./ZoneDnssecTab";
import ZoneForm from "./ZoneForm";
import ZoneSyncTab from "./ZoneSyncTab";
import ZoneVersions from "./ZoneVersions";

interface ZoneDetailsProps {
  zone: ZoneResponse;
  /** The tab a link opens on; the zone's own unless it names a visible one. */
  initialTab?: string | null;
  onZoneChanged: (zone: ZoneResponse) => void;
  onSerialChanged: (serial: number) => void;
  onDnssecChanged?: (zoneName: string, enabled: boolean) => void;
}

const TABS = [
  { id: "zone", label: "Zone" },
  { id: "history", label: "History" },
  { id: "dnssec", label: "DNSSEC" },
  { id: "sync", label: "Sync" },
] as const;

type TabId = (typeof TABS)[number]["id"];

/** The actions any one of which opens a tab; the Zone tab needs none beyond
 * seeing the zone. Sync shows status to zone:read and NOTIFY to zone:update. */
const TAB_ACTIONS: Partial<Record<TabId, Action[]>> = {
  history: ["zone:read"],
  dnssec: ["dnssec:read"],
  sync: ["zone:read", "zone:update"],
};

export default function ZoneDetails({
  zone,
  initialTab,
  onZoneChanged,
  onSerialChanged,
  onDnssecChanged,
}: ZoneDetailsProps) {
  const { allows } = useBindizrToken();
  const toast = useToast();
  const tabs = TABS.filter((tab) => {
    const actions = TAB_ACTIONS[tab.id];
    return !actions || actions.some((action) => allows(action, zone.name));
  });
  const [activeTab, setActiveTab] = useState<TabId>(
    () => tabs.find((tab) => tab.id === initialTab)?.id ?? "zone",
  );
  const [isEditing, setIsEditing] = useState(false);
  const [dnssecEnabled, setDnssecEnabled] = useState(false);
  const canReadDnssec = allows("dnssec:read", zone.name);
  const canManageDnssec = allows("dnssec:manage", zone.name);
  const [savedParentNsAddrs, setSavedParentNsAddrs] = useState<string[] | null>(
    null,
  );
  const [parentNsDraft, setParentNsDraft] = useState<string | null>(null);
  const [savingParentNs, setSavingParentNs] = useState(false);
  const [parentNsLoadError, setParentNsLoadError] = useState<string | null>(
    null,
  );
  const [parentNsRefresh, setParentNsRefresh] = useState(0);
  const parentNsAddrs = parentNsDraft ?? savedParentNsAddrs?.join(", ") ?? "";
  const parentNameservers = toCommaSeparatedList(parentNsAddrs);
  const loadingParentNs = canReadDnssec && savedParentNsAddrs === null;

  // Stable identity: the DNSSEC tab keys an effect on this callback.
  const updateDnssecEnabled = useCallback(
    (enabled: boolean) => {
      setDnssecEnabled(enabled);
      onDnssecChanged?.(zone.name, enabled);
    },
    [onDnssecChanged, zone.name],
  );

  useEffect(() => {
    let active = true;

    setDnssecEnabled(false);
    setSavedParentNsAddrs(null);
    setParentNsDraft(null);
    setParentNsLoadError(null);
    if (!canReadDnssec) {
      return;
    }
    getDnssecStatus(zone.name)
      .then((status) => {
        if (active) {
          setDnssecEnabled(status.enabled);
          setSavedParentNsAddrs(status.parent_ns_addrs ?? []);
        }
      })
      .catch((error) => {
        if (active) {
          setParentNsLoadError(
            getErrorMessage(error, "Failed to load parent nameservers"),
          );
        }
      });

    return () => {
      active = false;
    };
  }, [zone.name, canReadDnssec, parentNsRefresh]);

  const saveParentNameservers = async () => {
    setSavingParentNs(true);
    try {
      await updateZone(zone.name, { parent_ns_addrs: parentNameservers });
      setSavedParentNsAddrs(parentNameservers);
      setParentNsDraft(null);
      toast.success("Parent nameservers saved.");
    } catch (error) {
      toast.error(getErrorMessage(error, "Failed to save parent nameservers"));
    } finally {
      setSavingParentNs(false);
    }
  };

  const handleTabChange = (tab: TabId) => {
    setIsEditing(false);
    setActiveTab(tab);
  };

  return (
    <ModalContent
      scrollKey={activeTab}
      header={
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-xl font-bold text-gray-800 sm:text-2xl">
              Zone details
            </h2>
            {dnssecEnabled && (
              <span className="rounded-full bg-green-100 px-2 py-0.5 text-xs font-medium text-green-700">
                DNSSEC
              </span>
            )}
          </div>
          <TabBar tabs={tabs} active={activeTab} onChange={handleTabChange} />
        </div>
      }
    >
      <div className="min-w-0 space-y-4">
        <p className="text-sm font-medium text-gray-700 wrap-anywhere">
          {zone.name}
        </p>
        {activeTab === "zone" && isEditing && (
          <ZoneForm
            zone={zone}
            onSuccess={(updatedZone) => {
              setIsEditing(false);
              onZoneChanged(updatedZone);
            }}
            onCancel={() => setIsEditing(false)}
          />
        )}

        {activeTab === "zone" && !isEditing && (
          <div className="space-y-4">
            <div className="space-y-2">
              {!zone.enabled && (
                <div className="p-2.5 bg-amber-50 rounded-md border border-amber-200">
                  <p className="text-sm font-medium text-amber-800">Disabled</p>
                  <p className="text-sm text-amber-700">
                    Bindizr removes this zone from its catalog. Its records stay
                    here, editable.
                  </p>
                </div>
              )}
              {zone.description && (
                <div className="p-2.5 bg-gray-50 rounded-md border border-gray-200">
                  <p className="text-sm text-gray-500">Description</p>
                  <p className="text-base text-gray-900 wrap-anywhere">
                    {zone.description}
                  </p>
                </div>
              )}
              <div className="p-2.5 bg-gray-50 rounded-md border border-gray-200">
                <p className="text-sm text-gray-500">Admin Email</p>
                <p className="text-base text-gray-900 wrap-anywhere">
                  {zone.rname}
                </p>
              </div>
              <div className="p-2.5 bg-gray-50 rounded-md border border-gray-200">
                <p className="text-sm text-gray-500">Primary NS</p>
                <p className="text-base text-gray-900 wrap-anywhere">
                  {zone.mname}
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="p-2.5 bg-gray-50 rounded-md border border-gray-200">
                  <p className="text-sm text-gray-500">Default TTL</p>
                  <p className="text-base text-gray-900">{zone.default_ttl}</p>
                </div>
                <div className="p-2.5 bg-gray-50 rounded-md border border-gray-200">
                  <p className="text-sm text-gray-500">Serial</p>
                  <p className="text-base text-gray-900">{zone.serial}</p>
                </div>
                <div className="p-2.5 bg-gray-50 rounded-md border border-gray-200">
                  <p className="text-sm text-gray-500">Refresh</p>
                  <p className="text-base text-gray-900">{zone.refresh}</p>
                </div>
                <div className="p-2.5 bg-gray-50 rounded-md border border-gray-200">
                  <p className="text-sm text-gray-500">Retry</p>
                  <p className="text-base text-gray-900">{zone.retry}</p>
                </div>
                <div className="p-2.5 bg-gray-50 rounded-md border border-gray-200">
                  <p className="text-sm text-gray-500">Expire</p>
                  <p className="text-base text-gray-900">{zone.expire}</p>
                </div>
                <div className="p-2.5 bg-gray-50 rounded-md border border-gray-200">
                  <p className="text-sm text-gray-500">Minimum TTL</p>
                  <p className="text-base text-gray-900">{zone.minimum_ttl}</p>
                </div>
              </div>
            </div>
            {(canManageDnssec ||
              Boolean(savedParentNsAddrs?.length) ||
              parentNsLoadError) && (
              <div className="space-y-2 rounded-md border border-gray-200 p-2.5">
                <p
                  id="zone_parent_ns_addrs_label"
                  className="block text-sm font-medium text-gray-600"
                >
                  Parent Nameservers
                </p>
                {parentNsLoadError && (
                  <Notice tone="error">
                    <p>{parentNsLoadError}</p>
                    <button
                      type="button"
                      onClick={() => setParentNsRefresh((value) => value + 1)}
                      className="btn-secondary mt-2"
                    >
                      Retry
                    </button>
                  </Notice>
                )}
                {canManageDnssec ? (
                  <>
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                      <input
                        id="zone_parent_ns_addrs"
                        aria-labelledby="zone_parent_ns_addrs_label"
                        type="text"
                        value={parentNsAddrs}
                        onChange={(event) =>
                          setParentNsDraft(event.target.value)
                        }
                        placeholder="a.gtld-servers.net, b.gtld-servers.net"
                        disabled={loadingParentNs || savingParentNs}
                        className="min-w-0 flex-1"
                      />
                      <button
                        type="button"
                        onClick={saveParentNameservers}
                        disabled={
                          loadingParentNs ||
                          savingParentNs ||
                          parentNameservers.length === 0 ||
                          parentNameservers.join(",") ===
                            savedParentNsAddrs?.join(",")
                        }
                        className="btn-secondary whitespace-nowrap"
                      >
                        {savingParentNs
                          ? "Saving..."
                          : "Save Parent Nameservers"}
                      </button>
                    </div>
                    <p className="text-sm text-gray-500">
                      Comma-separated host[:port] entries for DNSSEC DS checks.
                    </p>
                  </>
                ) : (
                  <p className="text-sm text-gray-900 wrap-anywhere">
                    {savedParentNsAddrs?.join(", ")}
                  </p>
                )}
              </div>
            )}
            {allows("zone:update", zone.name) && (
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setIsEditing(true)}
                  className="btn-primary"
                >
                  Edit Zone
                </button>
              </div>
            )}
          </div>
        )}

        {activeTab === "history" && (
          <ZoneVersions
            zone={zone}
            // A rollback advances the serial, dropping the zone out of a filter.
            onRolledBack={(result) => onSerialChanged(result.new_serial)}
          />
        )}

        {activeTab === "dnssec" && (
          <ZoneDnssecTab
            zone={zone}
            onEnabledChanged={updateDnssecEnabled}
            canManage={canManageDnssec}
          />
        )}

        {activeTab === "sync" && (
          <ZoneSyncTab zone={zone} onSerialChanged={onSerialChanged} />
        )}
      </div>
    </ModalContent>
  );
}
