import { useEffect, useState } from "react";
import { createRecord, updateRecord } from "@/lib/api";
import { getErrorMessage } from "@/lib/errors";
import { toOptionalNumber } from "@/lib/form";
import { inputToRecordValue, recordValueToInput } from "@/lib/recordValue";
import {
  MAX_TTL,
  PRIORITY_RECORD_TYPES,
  Record,
  RECORD_TYPES,
  RecordType,
  ZoneResponse,
} from "@/lib/types";
import { useBindizrToken } from "@/contexts/BindizrTokenContext";
import { useToast } from "@/contexts/ToastContext";

interface RecordFormProps {
  zoneName?: string;
  record: Record | null;
  onSuccess: (record: Record) => void;
  onCancel: () => void;
  /** Zone picker options, only needed when creating without a fixed zone. */
  zones?: ZoneResponse[];
}

interface RecordFormData {
  name: string;
  type: RecordType;
  value: string;
  presentation: boolean;
  ttl: string;
  priority: string;
  zone_name: string;
}

const defaultFormData: RecordFormData = {
  name: "",
  type: "A",
  value: "",
  presentation: false,
  ttl: "3600",
  priority: "",
  zone_name: "",
};

// MX and SRV omit the priority: it has its own field.
const VALUE_PLACEHOLDERS: { [type in RecordType]?: string } = {
  A: "192.0.2.1",
  AAAA: "2001:db8::1",
  CAA: '0 issue "letsencrypt.org"',
  CNAME: "target.example.com.",
  DNAME: "target.example.com.",
  DS: "34217 13 2 4B9B6B073EDD97FE1A7B19871EE93BE250E49B2D9466E661A22C74C426ACE383",
  MX: "mail.example.com.",
  NAPTR: '100 10 "s" "SIP+D2U" "" _sip._udp.example.com.',
  TXT: "v=spf1 include:example.com -all",
  NS: "ns1.example.com.",
  SRV: "0 5060 sip.example.com.",
  PTR: "host.example.com.",
  SSHFP: "4 2 AA50F8A4E37BCBC6A41031183D245CB6B28F701FBE007A08F225C98B2C3103D8",
  WKS: "192.0.2.1 TCP 22 80 443",
  TLSA: "3 1 1 0C72AC70B745AC19998811B131D662C9AC69DBDBE7CB23E5B514B56664C5D3D6",
};

export default function RecordForm({
  zoneName,
  record,
  onSuccess,
  onCancel,
  zones = [],
}: RecordFormProps) {
  const toast = useToast();
  const { canCreateRecords } = useBindizrToken();
  const writableZones = zones.filter((zone) => canCreateRecords(zone.name));
  const [formData, setFormData] = useState<RecordFormData>({
    ...defaultFormData,
    zone_name: zoneName ?? "",
  });

  useEffect(() => {
    if (record) {
      const input = recordValueToInput(record.value);
      setFormData({
        name: record.name,
        type: record.type,
        value: input.value,
        presentation: input.presentation,
        ttl: String(record.ttl),
        priority: record.priority?.toString() ?? "",
        zone_name: record.zone_name,
      });
      return;
    }

    setFormData({
      ...defaultFormData,
      zone_name: zoneName ?? "",
    });
  }, [record, zoneName]);

  const supportsPriority = PRIORITY_RECORD_TYPES.includes(formData.type);

  const handleChange = (
    e: React.ChangeEvent<
      HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
    >,
  ) => {
    const { name } = e.target;
    const value =
      name === "type" ? e.target.value.toUpperCase() : e.target.value;
    setFormData((prev) => ({
      ...prev,
      [name]: value,
      // Drop a priority left over from MX/SRV when switching to a type without one.
      ...(name === "type" &&
      !PRIORITY_RECORD_TYPES.includes(value as RecordType)
        ? { priority: "" }
        : {}),
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const selectedZoneName = zoneName ?? formData.zone_name;
    if (!record && !selectedZoneName) {
      toast.error("Zone is required");
      return;
    }

    try {
      const value = inputToRecordValue(
        formData.value,
        formData.type === "TXT" && formData.presentation,
      );
      if (value === "" && formData.type !== "TXT") {
        throw new Error("Record value is required");
      }

      const payload = {
        name: formData.name,
        type: formData.type,
        value,
        ttl: toOptionalNumber(formData.ttl, "TTL"),
        priority: supportsPriority
          ? toOptionalNumber(formData.priority, "Priority")
          : null,
      };

      const savedRecord = record
        ? await updateRecord(record.id, payload)
        : await createRecord({ ...payload, zone_name: selectedZoneName });

      if (savedRecord.id == null) {
        throw new Error("The record was not saved.");
      }
      onSuccess({ ...savedRecord, id: savedRecord.id });
    } catch (error) {
      toast.error(getErrorMessage(error, "Failed to save record"));
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <h2 className="text-2xl font-bold text-gray-800 mb-6">
        {record ? "Edit Record" : "Create Record"}
      </h2>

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
            placeholder="www"
            className="w-full"
          />
        </div>
        <div>
          <label
            htmlFor="type"
            className="block text-sm font-medium text-gray-600 mb-1"
          >
            Type
          </label>
          <select
            required
            id="type"
            name="type"
            value={formData.type}
            onChange={handleChange}
            className="w-full"
          >
            {RECORD_TYPES.map((type) => (
              <option key={type} value={type}>
                {type}
              </option>
            ))}
          </select>
        </div>
        {record &&
          (record.name !== formData.name || record.type !== formData.type) && (
            <p className="text-xs text-gray-500 md:col-span-2">
              Your role needs permission to update both the current and the new
              name and type.
            </p>
          )}
        <div className="md:col-span-2">
          <label
            htmlFor="value"
            className="block text-sm font-medium text-gray-600 mb-1"
          >
            Value
          </label>
          {formData.type === "TXT" && (
            <label className="flex items-center gap-2 mb-2 text-sm">
              <input
                type="checkbox"
                checked={formData.presentation}
                onChange={(event) =>
                  setFormData((current) => ({
                    ...current,
                    presentation: event.target.checked,
                  }))
                }
              />
              Quoted DNS presentation (supports binary escapes)
            </label>
          )}
          <textarea
            id="value"
            name="value"
            value={formData.value}
            onChange={handleChange}
            required={formData.type !== "TXT"}
            rows={3}
            placeholder={
              formData.type === "TXT" && formData.presentation
                ? '"\\000\\255"'
                : (VALUE_PLACEHOLDERS[formData.type] ?? "")
            }
            className="w-full"
          />
          {formData.type === "TXT" && !formData.presentation && (
            <p className="mt-1 text-xs text-gray-500">
              One TXT string per line.
            </p>
          )}
        </div>
        <div className={supportsPriority ? undefined : "md:col-span-2"}>
          <label
            htmlFor="ttl"
            className="block text-sm font-medium text-gray-600 mb-1"
          >
            TTL
          </label>
          <input
            type="number"
            min={0}
            max={MAX_TTL}
            step={1}
            id="ttl"
            name="ttl"
            value={formData.ttl}
            onChange={handleChange}
            className="w-full"
          />
        </div>
        {supportsPriority && (
          <div>
            <label
              htmlFor="priority"
              className="block text-sm font-medium text-gray-600 mb-1"
            >
              Priority
            </label>
            <input
              type="number"
              id="priority"
              name="priority"
              value={formData.priority}
              onChange={handleChange}
              placeholder="10"
              className="w-full"
            />
          </div>
        )}
        {!zoneName && !record && (
          <div className="md:col-span-2">
            <label
              htmlFor="zone_name"
              className="block text-sm font-medium text-gray-600 mb-1"
            >
              Zone
            </label>
            <select
              id="zone_name"
              name="zone_name"
              value={formData.zone_name}
              onChange={handleChange}
              required
              className="w-full"
            >
              <option value="">Select a zone</option>
              {writableZones.map((zone) => (
                <option key={zone.id} value={zone.name}>
                  {zone.name}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      <div className="flex justify-end space-x-2 pt-4">
        <button type="button" onClick={onCancel} className="btn-secondary">
          Cancel
        </button>
        <button type="submit" className="btn-primary">
          {record ? "Update Record" : "Create Record"}
        </button>
      </div>
    </form>
  );
}
