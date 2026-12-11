import { useEffect, useState } from "react";
import { createZone, importZone, updateZone } from "@/lib/api";
import { getErrorMessage } from "@/lib/errors";
import {
  toCommaSeparatedList,
  toOptionalNumber,
  toRequiredNumber,
} from "@/lib/form";
import { MAX_TTL, ZoneResponse, CreateZoneRequest } from "@/lib/types";
import { useBindizrToken } from "@/contexts/BindizrTokenContext";
import { useToast } from "@/contexts/ToastContext";

interface ZoneFormProps {
  zone: ZoneResponse | null;
  onSuccess: (zone: ZoneResponse) => void;
  onCancel: () => void;
}

interface ZoneFormData {
  name: string;
  mname: string;
  rname: string;
  default_ttl: string;
  serial: string;
  refresh: string;
  retry: string;
  expire: string;
  minimum_ttl: string;
  description: string;
  /** Edit only; a new zone is always served. */
  enabled: boolean;
}

const defaultFormData: ZoneFormData = {
  name: "",
  mname: "",
  rname: "",
  default_ttl: "3600",
  serial: "",
  refresh: "7200",
  retry: "3600",
  expire: "604800",
  minimum_ttl: "3600",
  description: "",
  enabled: true,
};

const toFormString = (value: unknown, fallback: string) =>
  value === null || value === undefined ? fallback : String(value);

export default function ZoneForm({ zone, onSuccess, onCancel }: ZoneFormProps) {
  const toast = useToast();
  const { allows, allowsWholeZone } = useBindizrToken();
  // A new zone has only the all-zones grants, which the import needs whole;
  // an unlisted name reads as them.
  const canImportFile = allowsWholeZone("record:create", "");
  // A new name is zone:create's to give, which only an all-zones grant holds.
  const canRename = zone === null || allows("zone:create");
  const [formData, setFormData] = useState<ZoneFormData>(defaultFormData);
  const [zoneFileContent, setZoneFileContent] = useState("");
  const [apexNs, setApexNs] = useState(true);
  const [parentNsAddrs, setParentNsAddrs] = useState("");
  const canSetParentNs = zone === null && allows("dnssec:manage");

  useEffect(() => {
    if (zone) {
      setFormData({
        name: toFormString(zone.name, defaultFormData.name),
        mname: toFormString(zone.mname, defaultFormData.mname),
        rname: toFormString(zone.rname, defaultFormData.rname),
        default_ttl: toFormString(
          zone.default_ttl,
          defaultFormData.default_ttl,
        ),
        serial: toFormString(zone.serial, defaultFormData.serial),
        refresh: toFormString(zone.refresh, defaultFormData.refresh),
        retry: toFormString(zone.retry, defaultFormData.retry),
        expire: toFormString(zone.expire, defaultFormData.expire),
        minimum_ttl: toFormString(
          zone.minimum_ttl,
          defaultFormData.minimum_ttl,
        ),
        description: zone.description ?? "",
        enabled: zone.enabled,
      });
      return;
    }

    setFormData(defaultFormData);
  }, [zone]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    try {
      const payload: CreateZoneRequest = {
        name: formData.name,
        mname: formData.mname,
        rname: formData.rname,
        default_ttl: toRequiredNumber(formData.default_ttl, "Default TTL"),
        // Only settable at creation.
        serial: zone ? undefined : toOptionalNumber(formData.serial, "Serial"),
        refresh: toOptionalNumber(formData.refresh, "Refresh"),
        retry: toOptionalNumber(formData.retry, "Retry"),
        expire: toOptionalNumber(formData.expire, "Expire"),
        minimum_ttl: toOptionalNumber(formData.minimum_ttl, "Minimum TTL"),
        description: formData.description.trim(),
      };

      let savedZone: ZoneResponse;

      if (zone) {
        savedZone = await updateZone(zone.name, {
          ...payload,
          enabled: formData.enabled,
        });
      } else {
        // Create only: the update payload has no such field.
        const nameservers = toCommaSeparatedList(parentNsAddrs);
        savedZone = await createZone({
          ...payload,
          apex_ns: apexNs,
          parent_ns_addrs:
            canSetParentNs && nameservers.length > 0 ? nameservers : undefined,
        });

        const content = canImportFile ? zoneFileContent.trim() : "";
        if (content) {
          try {
            const result = await importZone(payload.name, {
              content,
              mode: "append",
            });
            if (result.errors.length > 0) {
              toast.warning(
                `Zone created, but no records were imported:\n${result.errors.join("\n")}`,
              );
            }
          } catch (error) {
            toast.warning(
              `Zone created, but importing the zone file failed: ${getErrorMessage(error, "unknown error")}`,
            );
          }
        }
      }
      onSuccess(savedZone);
    } catch (error) {
      toast.error(getErrorMessage(error, "Failed to save zone"));
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <h2 className="text-2xl font-bold text-gray-800 mb-6">
        {zone ? "Edit Zone" : "Create Zone"}
      </h2>

      <div className="space-y-4">
        <h3 className="text-lg font-semibold text-gray-700 border-b border-gray-200 pb-2">
          General
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="name"
              className="block text-sm font-medium text-gray-600 mb-1"
            >
              Name
            </label>
            <input
              type="text"
              id="name"
              name="name"
              value={formData.name}
              onChange={handleChange}
              required
              readOnly={!canRename}
              placeholder="example.com"
              className="w-full"
            />
            {!canRename && (
              <p className="text-xs text-gray-500 mt-1">
                Renaming a zone also needs zone:create in all zones.
              </p>
            )}
          </div>
          {canSetParentNs && (
            <div>
              <label
                htmlFor="create_zone_parent_ns_addrs"
                className="block text-sm font-medium text-gray-600 mb-1"
              >
                Parent Nameservers
              </label>
              <input
                id="create_zone_parent_ns_addrs"
                type="text"
                value={parentNsAddrs}
                onChange={(event) => setParentNsAddrs(event.target.value)}
                placeholder="a.gtld-servers.net, b.gtld-servers.net"
                className="w-full"
              />
              <p className="text-xs text-gray-500 mt-1">
                Comma-separated host[:port] entries for DNSSEC DS checks.
              </p>
            </div>
          )}
          <div>
            <label
              htmlFor="rname"
              className="block text-sm font-medium text-gray-600 mb-1"
            >
              Admin Email
            </label>
            <input
              type="email"
              id="rname"
              name="rname"
              value={formData.rname}
              onChange={handleChange}
              required
              placeholder="admin@example.com"
              className="w-full"
            />
          </div>
          <div className="md:col-span-2">
            <label
              htmlFor="mname"
              className="block text-sm font-medium text-gray-600 mb-1"
            >
              Primary NS
            </label>
            <input
              type="text"
              id="mname"
              name="mname"
              value={formData.mname}
              onChange={handleChange}
              required
              placeholder="ns1.example.com."
              className="w-full"
            />
          </div>
        </div>
      </div>

      <div className="space-y-4">
        <h3 className="text-lg font-semibold text-gray-700 border-b border-gray-200 pb-2">
          Timing
        </h3>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
          <div>
            <label
              htmlFor="default_ttl"
              className="block text-sm font-medium text-gray-600 mb-1"
            >
              Default TTL
            </label>
            <input
              type="number"
              min={60}
              max={604800}
              step={1}
              id="default_ttl"
              name="default_ttl"
              value={formData.default_ttl}
              onChange={handleChange}
              required
              className="w-full"
            />
          </div>
          <div>
            <label
              htmlFor="refresh"
              className="block text-sm font-medium text-gray-600 mb-1"
            >
              Refresh
            </label>
            <input
              type="number"
              id="refresh"
              name="refresh"
              value={formData.refresh}
              onChange={handleChange}
              className="w-full"
            />
          </div>
          <div>
            <label
              htmlFor="retry"
              className="block text-sm font-medium text-gray-600 mb-1"
            >
              Retry
            </label>
            <input
              type="number"
              id="retry"
              name="retry"
              value={formData.retry}
              onChange={handleChange}
              className="w-full"
            />
          </div>
          <div>
            <label
              htmlFor="expire"
              className="block text-sm font-medium text-gray-600 mb-1"
            >
              Expire
            </label>
            <input
              type="number"
              id="expire"
              name="expire"
              value={formData.expire}
              onChange={handleChange}
              className="w-full"
            />
          </div>
          <div>
            <label
              htmlFor="minimum_ttl"
              className="block text-sm font-medium text-gray-600 mb-1"
            >
              Minimum TTL
            </label>
            <input
              type="number"
              min={0}
              max={MAX_TTL}
              step={1}
              id="minimum_ttl"
              name="minimum_ttl"
              value={formData.minimum_ttl}
              onChange={handleChange}
              className="w-full"
            />
          </div>
          <div>
            <label
              htmlFor="serial"
              className="block text-sm font-medium text-gray-600 mb-1"
            >
              Serial
            </label>
            <input
              type="number"
              id="serial"
              name="serial"
              value={formData.serial}
              onChange={handleChange}
              placeholder="Automatic"
              disabled={zone !== null}
              title={
                zone ? "The serial can only be set at creation" : undefined
              }
              className="w-full"
            />
          </div>
        </div>
      </div>

      <div className="space-y-4">
        <div>
          <label
            htmlFor="description"
            className="block text-sm font-medium text-gray-600 mb-1"
          >
            Description
          </label>
          <input
            type="text"
            id="description"
            name="description"
            value={formData.description}
            onChange={handleChange}
            maxLength={255}
            placeholder="Free-text note for operators"
            className="w-full"
          />
        </div>
        {zone && (
          <label className="flex items-start gap-2">
            <input
              type="checkbox"
              name="enabled"
              checked={formData.enabled}
              onChange={(e) =>
                setFormData((previous) => ({
                  ...previous,
                  enabled: e.target.checked,
                }))
              }
              className="mt-1"
            />
            <span>
              <span className="block text-sm font-medium text-gray-600">
                Enabled
              </span>
              <span className="block text-sm text-gray-500">
                Disabling the zone removes it from the catalog. Its records stay
                editable.
              </span>
            </span>
          </label>
        )}
        {!zone && (
          <label className="flex items-start gap-2">
            <input
              type="checkbox"
              name="apex_ns"
              checked={apexNs}
              onChange={(e) => setApexNs(e.target.checked)}
              className="mt-1"
            />
            <span>
              <span className="block text-sm font-medium text-gray-600">
                Apex NS record
              </span>
              <span className="block text-sm text-gray-500">
                Start the zone with an NS record naming the Primary NS. Clear it
                to create a disabled zone. Add apex NS records, then enable the
                zone.
              </span>
            </span>
          </label>
        )}
      </div>

      {!zone && canImportFile && (
        <div className="space-y-4">
          <h3 className="text-lg font-semibold text-gray-700 border-b border-gray-200 pb-2">
            Zone File (optional)
          </h3>
          <div>
            <textarea
              id="zone_file_content"
              name="zone_file_content"
              value={zoneFileContent}
              onChange={(e) => setZoneFileContent(e.target.value)}
              rows={6}
              placeholder={"www IN A 192.0.2.1\nmail IN A 192.0.2.2"}
              className="w-full font-mono text-sm"
            />
            <p className="text-sm text-gray-500 mt-1">
              Paste BIND zone file text to import records into the new zone.
            </p>
          </div>
        </div>
      )}

      <div className="flex justify-end space-x-2 pt-4">
        <button type="button" onClick={onCancel} className="btn-secondary">
          Cancel
        </button>
        <button type="submit" className="btn-primary">
          {zone ? "Update Zone" : "Create Zone"}
        </button>
      </div>
    </form>
  );
}
