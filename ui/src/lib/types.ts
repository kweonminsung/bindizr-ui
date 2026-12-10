/** Largest DNS TTL in seconds (unsigned 32-bit wire value). */
export const MAX_TTL = 2 ** 32 - 1;

export interface ZoneResponse {
  id: number | null;
  name: string;
  /** SOA MNAME: the primary nameserver. */
  mname: string;
  /** SOA RNAME: the admin email. */
  rname: string;
  default_ttl: number;
  serial: number;
  refresh: number;
  retry: number;
  expire: number;
  minimum_ttl: number;
  /** Whether the DNS plane serves the zone. A disabled one stays editable but
   * leaves the catalog and answers no transfer. */
  enabled: boolean;
  /** Free-text note for operators; Bindizr never reads it. */
  description: string | null;
  created_at: string | null;
}

/** Zone data returned by a read of a stored zone. */
export type StoredZoneResponse = ZoneResponse & {
  id: number;
  created_at: string;
};

export interface CreateZoneRequest {
  dry_run?: boolean;
  name: string;
  mname: string;
  rname: string;
  default_ttl: number;
  serial?: number | null;
  refresh?: number | null;
  retry?: number | null;
  expire?: number | null;
  minimum_ttl?: number | null;
  /** At most 255 characters; empty clears it. */
  description?: string | null;
  /** Create only: add apex NS naming MNAME (default true); otherwise start disabled. */
  apex_ns?: boolean;
}

/** An omitted field keeps its value; a different `name` renames the zone. */
export type UpdateZoneRequest = Partial<
  Omit<CreateZoneRequest, "serial" | "apex_ns">
> & {
  /** `false` stops the DNS plane serving the zone without deleting it. */
  enabled?: boolean | null;
};

export type RecordValue = string | string[] | { presentation: string };

export const RECORD_TYPES = [
  "A",
  "AAAA",
  "CAA",
  "CNAME",
  "DNAME",
  "DS",
  "MX",
  "NAPTR",
  "TXT",
  "NS",
  "SRV",
  "PTR",
  "SSHFP",
  "TLSA",
  "WKS",
] as const;

export type RecordType = (typeof RECORD_TYPES)[number];

/** Only MX and SRV carry a priority. */
export const PRIORITY_RECORD_TYPES: readonly RecordType[] = ["MX", "SRV"];

export interface Record {
  id: number;
  name: string;
  type: RecordType;
  value: RecordValue;
  zone_id: number;
  zone_name: string;
  /** Seconds, 0–4294967295 (RFC 8767). */
  ttl: number;
  priority?: number | null;
  /** The record actions this caller may take on it; empty on a derived row. */
  actions: Action[];
}

export interface CreateRecordRequest {
  dry_run?: boolean;
  name: string;
  type: RecordType;
  value: RecordValue;
  zone_name: string;
  /** Seconds, 0–4294967295; omitted values inherit the zone default. */
  ttl?: number | null;
  /** Only MX and SRV take one; omitted, it is served and compared as 10. */
  priority?: number | null;
}

/** An omitted field keeps its value; `value` is required when `type` changes. */
export interface UpdateRecordRequest {
  dry_run?: boolean;
  name?: string;
  type?: RecordType;
  value?: RecordValue;
  /** Seconds, 0–4294967295; omitted values keep the current TTL. */
  ttl?: number | null;
  priority?: number | null;
}

/** Types only the signer emits; they mark the derived rows. */
export const DERIVED_RECORD_TYPES = [
  "DNSKEY",
  "RRSIG",
  "NSEC",
  "NSEC3",
  "NSEC3PARAM",
  "CDS",
  "CDNSKEY",
] as const;

/** A row of the signed listing: user records plus derived DNSSEC rows. */
export interface RecordResponse {
  /** Absent on derived DNSSEC rows. */
  id?: number | null;
  name: string;
  /** A RecordType, or a derived DNSSEC type on derived rows. */
  type: string;
  value: RecordValue;
  zone_id: number;
  zone_name: string;
  /** Seconds, 0–4294967295 (RFC 8767). */
  ttl: number;
  priority?: number | null;
  /** The record actions this caller may take on it; empty on a derived row. */
  actions: Action[];
}

export const SORT_ORDERS = ["asc", "desc"] as const;

export type SortOrder = (typeof SORT_ORDERS)[number];

export const ZONE_SORT_FIELDS = [
  "name",
  "serial",
  "default_ttl",
  "created_at",
] as const;

export type ZoneSortField = (typeof ZONE_SORT_FIELDS)[number];

export const RECORD_SORT_FIELDS = [
  "name",
  "type",
  "ttl",
  "priority",
  "created_at",
] as const;

export type RecordSortField = (typeof RECORD_SORT_FIELDS)[number];

export const RECORD_DIFF_CHANGES = ["added", "removed", "changed"] as const;

export type RecordDiffChange = (typeof RECORD_DIFF_CHANGES)[number];

/** One record on one side of a diff; rendering the rdata is left to the client. */
export interface RecordDiffValueResponse {
  value: RecordValue;
  /** Seconds, 0–4294967295 (RFC 8767). */
  ttl: number;
  priority?: number | null;
}

/** A name and type whose records differ. */
export interface RecordDiffEntryResponse {
  change: RecordDiffChange;
  name: string;
  type: string;
  /** Empty for `added`. */
  from: RecordDiffValueResponse[];
  /** Empty for `removed`. */
  to: RecordDiffValueResponse[];
}

export interface RecordDiffSummaryResponse {
  added: number;
  removed: number;
  changed: number;
}

export interface RecordDiffResponse {
  entries: RecordDiffEntryResponse[];
  summary: RecordDiffSummaryResponse;
}

/** A record a write reports back; a dry run writes nothing to carry an id. */
export interface WrittenRecord extends Omit<Record, "id"> {
  id?: number | null;
}

/** A record write: the record it left, and the change as a diff. */
export interface WriteRecordResponse {
  applied: boolean;
  dry_run: boolean;
  record: WrittenRecord;
  diff: RecordDiffResponse;
}

/** A record deletion or its preview. */
export interface DeleteRecordsResponse {
  /** Whether apply mode completed, including when it matched zero records. */
  applied: boolean;
  dry_run: boolean;
  /** Number of records selected for removal, including in a dry run. */
  deleted: number;
  records: WrittenRecord[];
  /** The removal preview. An applied operation returns an empty diff. */
  diff: RecordDiffResponse;
}

/** A zone write: its fields are the change, so there is no diff. */
export interface WriteZoneResponse {
  applied: boolean;
  dry_run: boolean;
  zone: ZoneResponse;
}

/** What deleting a zone takes with it; a dry run reports the counts only. */
export interface DeleteZoneResponse {
  applied: boolean;
  dry_run: boolean;
  zone: ZoneResponse;
  /** Counts of what goes with the zone, not the rows themselves. */
  records_deleted: number;
  versions_deleted: number;
}

export const IMPORT_MODES = ["append", "upsert", "replace"] as const;

export type ImportMode = (typeof IMPORT_MODES)[number];

export const IMPORT_MODE_DESCRIPTIONS: { [Mode in ImportMode]: string } = {
  append: "Only add records that do not exist yet.",
  upsert: "Add records and replace existing records of the same name and type.",
  replace: "Replace all non-protected records with the imported records.",
};

/** Exactly one of `content` (zone file text) and `from_server` (AXFR source). */
export interface ImportZoneRequest {
  content?: string;
  from_server?: string;
  mode?: ImportMode;
  dry_run?: boolean;
  /** Create the zone from the file's SOA; without it a miss is an error. */
  create?: boolean;
}

/** Counts of applied changes or the changes shown in a preview. */
export interface ImportZoneSummaryResponse {
  parsed: number;
  added: number;
  deleted: number;
  updated: number;
  unchanged: number;
  skipped: number;
}

export interface ImportZoneResponse {
  applied: boolean;
  changed: boolean;
  dry_run: boolean;
  summary: ImportZoneSummaryResponse;
  diff: RecordDiffResponse;
  errors: string[];
}

/** Exactly one of `zone_names` and `from_catalog` (the server's catalog
 * zone, RFC 9432) names the zones pulled over AXFR from `from_server`. */
export interface ImportZonesRequest {
  from_server: string;
  zone_names?: string[];
  from_catalog?: string;
  mode?: ImportMode;
  dry_run?: boolean;
  /** Create each missing zone from its SOA; needs zone:create. */
  create?: boolean;
}

/** The import ran, was rejected by validation, or never ran. */
export type ImportResult = "ok" | "rejected" | "failed";

/** An error answer's body. */
export interface ErrorResponse {
  error: string;
  code: ErrorCode;
}

/** One zone of a bulk import: its result with the import answer or the error. */
export interface ImportZonesItemResponse {
  zone_name: string;
  result: ImportResult;
  import?: ImportZoneResponse | null;
  error?: ErrorResponse | null;
}

export interface ImportZonesSummaryResponse {
  zones: number;
  ok: number;
  rejected: number;
  failed: number;
}

export interface ImportZonesResponse {
  dry_run: boolean;
  summary: ImportZonesSummaryResponse;
  zones: ImportZonesItemResponse[];
}

export const TSIG_ALGORITHMS = [
  "hmac-sha256",
  "hmac-sha384",
  "hmac-sha512",
  "hmac-sha1",
] as const;

export type TsigAlgorithm = (typeof TSIG_ALGORITHMS)[number];

export interface TsigKeyResponse {
  id: number;
  name: string;
  algorithm: TsigAlgorithm;
  /** The role whose grants decide what updates and transfers the key may sign. */
  role_name: string;
  created_at: string;
}

export interface SingleTsigKeyResponse {
  tsig_key: TsigKeyResponse;
  secret: string;
}

export interface TsigKeyWithSecret extends TsigKeyResponse {
  secret: string;
}

export interface CreateTsigKeyRequest {
  name: string;
  algorithm?: string | null;
  /** Existing base64 secret to import; omit to generate a random one. */
  secret?: string | null;
  role_name: string;
}

/** A registered secondary server. */
export interface SecondaryResponse {
  id: number;
  name: string;
  /** host[:port] */
  address: string;
  /** Disabled: no NOTIFY, no unsigned transfer, no probe. */
  enabled: boolean;
  /** TSIG key its NOTIFY is signed with, if any. */
  notify_tsig_key_name: string | null;
  created_at: string;
}

export interface CreateSecondaryRequest {
  name: string;
  address: string;
  notify_tsig_key_name?: string | null;
}

/** An omitted field keeps its value; an empty `notify_tsig_key_name` clears it. */
export interface UpdateSecondaryRequest {
  address?: string;
  enabled?: boolean;
  notify_tsig_key_name?: string;
}

export interface CheckNotifyResponse {
  address: string;
  error?: string | null;
}

/** What a secondary answered when checked. */
export interface CheckSecondaryResponse {
  secondary: SecondaryResponse;
  /** Socket addresses the registered address resolves to now. */
  addresses: string[];
  resolve_error?: string | null;
  catalog_zone_name: string;
  /** The serial Bindizr's own listener serves the catalog zone at; absent with `listener_error`. */
  catalog_serial?: number | null;
  listener_error?: string | null;
  catalog: SecondaryStatusResponse;
  notifies: CheckNotifyResponse[];
  /** How Bindizr served the secondary's transfers. */
  transfers: TransferSummaryResponse;
}

/** Which transfer a secondary asked Bindizr for. */
export type TransferKind = "axfr" | "ixfr";

/** Answered, refused, or allowed and then broken off by a failure. */
export const TRANSFER_RESULTS = ["ok", "refused", "failed"] as const;

export type TransferResult = (typeof TRANSFER_RESULTS)[number];

export type DnsTransport = "udp" | "tcp" | "tls";

/** One row of the transfer log: a transfer Bindizr answered, refused, or
 * failed for a client IP. */
export interface TransferLogResponse {
  client_ip: string;
  zone_name: string;
  kind: TransferKind;
  result: TransferResult;
  transport: DnsTransport;
  /** Whether the answer was a delta rather than the whole zone. */
  incremental: boolean;
  /** The serial the answer reached; absent when nothing was transferred. */
  serial?: number | null;
  created_at: string;
  /** Why the transfer was refused or failed. */
  error_code?: string | null;
}

/** How a secondary's zones were last served. */
export interface TransferSummaryResponse {
  zones: number;
  axfr: number;
  ixfr_full: number;
  ixfr_delta: number;
  refused: number;
  /** Allowed, then broken off by a failure. */
  failed: number;
}

/** One operation a role grant permits, spelled `<resource>:<action>`. */
export const ACTIONS = [
  "zone:read",
  "zone:create",
  "zone:update",
  "zone:delete",
  "zone:transfer",
  "record:read",
  "record:create",
  "record:update",
  "record:delete",
  "dnssec:read",
  "dnssec:manage",
  "secondary:read",
  "secondary:manage",
  "access:manage",
  "log:read",
] as const;

export type Action = (typeof ACTIONS)[number];

/** What each action permits, as the grant picker explains it. */
export const ACTION_DESCRIPTIONS: { [A in Action]: string } = {
  "zone:read": "Read a zone's status and version history.",
  "zone:create": "Create zones, and with zone:update rename one.",
  "zone:update":
    "Change zone settings (including nsupdate SOA) and send NOTIFY; with unnarrowed record:read, record:create and record:delete, roll back a version.",
  "zone:delete": "Delete zones.",
  "zone:transfer": "Answer a TSIG-signed AXFR/IXFR. TSIG keys only.",
  "record:read":
    "List and read records; with no name or type limit, also export the zone and read its versions and diffs.",
  "record:create":
    "Add records, including by import, nsupdate and ExternalDNS.",
  "record:update":
    "Change a record or its TTL. A rename or type change requires this action at both the original and resulting name and type. Without record:read on the record, the request must supply every field.",
  "record:delete":
    "Delete records, including by nsupdate and ExternalDNS; also required for nsupdate CNAME, DNAME, or matching WKS replacement.",
  "dnssec:read":
    "Read DNSSEC status and check the parent DS; in all zones, also read signing policies.",
  "dnssec:manage":
    "Enable, disable and re-sign, manage keys and rollovers; in all zones, also change signing policies.",
  "secondary:read": "List and read secondaries.",
  "secondary:manage": "Register, change, check and remove secondaries.",
  "access:manage":
    "Manage roles, API tokens and TSIG keys; equivalent to admin, since its holder can grant itself anything.",
  "log:read":
    "Read the activity, access, sync and transfer logs, including changes to DNS data, credentials, roles, grants and secondaries.",
};

/** Actions on something no zone owns, so only an all-zones grant carries them. */
export const ALL_ZONES_ACTIONS: readonly Action[] = [
  "zone:create",
  "secondary:read",
  "secondary:manage",
  "access:manage",
  "log:read",
];

/** A named set of grants that API tokens and TSIG keys authenticate into. */
export interface RoleResponse {
  id: number;
  name: string;
  description?: string | null;
  /** The built-in `admin` role. */
  builtin: boolean;
  grant_count: number;
  /** The API tokens authenticating into the role. */
  token_count: number;
  /** The TSIG keys authenticating into the role. */
  tsig_key_count: number;
  created_at: string;
}

export interface CreateRoleRequest {
  /** Letters, digits, `.`, `_`, and `-`: one URL path segment. */
  name: string;
  description?: string | null;
}

/** Actions in one zone, or in all zones when `zone_name` is null; the pattern
 * and types narrow its `record:*` actions only. */
export interface RoleGrantResponse {
  id: number;
  role_name: string;
  zone_name: string | null;
  actions: Action[];
  /** `*` any name, `@` apex, `*.sub` subtree, or an exact relative name. */
  record_name_pattern: string;
  /** `*` or a comma-separated list of record types. */
  record_types: string;
  created_at: string;
}

/** Omit `zone_name` to cover all zones; the pattern and types default to `*`. */
export interface CreateRoleGrantRequest {
  zone_name?: string | null;
  actions: Action[];
  record_name_pattern?: string | null;
  record_types?: string | null;
}

/** The request path that produced a change — the HTTP API, the daemon socket,
 * an RFC 2136 update — or `system`, the DNSSEC scheduler. */
export const CHANGE_SOURCES = ["api", "socket", "nsupdate", "system"] as const;

export type ChangeSource = (typeof CHANGE_SOURCES)[number];

/** The named credential a change was made under. */
export interface ChangeActor {
  kind: "token" | "tsig_key";
  name: string;
}

export const ACTIVITY_RESULTS = ["changed", "succeeded", "failed"] as const;

export type ActivityResult = (typeof ACTIVITY_RESULTS)[number];

export interface ActivityTarget {
  name?: string | null;
  zone_name?: string | null;
  record_id?: number | null;
  record_name?: string | null;
  record_type?: string | null;
}

export interface ActivityLog {
  id: number;
  operation: string;
  result: ActivityResult;
  target: ActivityTarget;
  source: ChangeSource;
  actor?: ChangeActor | null;
  created_at: string;
  detail?: string | null;
}

/** The front end a logged request arrived at. */
export const ACCESS_SOURCES = ["api", "nsupdate"] as const;

export type AccessSource = (typeof ACCESS_SOURCES)[number];

/** How a request ended: `denied` is HTTP 401 or 403, a rejected TSIG or
 * REFUSED; a zone the caller may not see answers 404 and is `failed`. */
export const ACCESS_RESULTS = ["ok", "denied", "failed"] as const;

export type AccessResult = (typeof ACCESS_RESULTS)[number];

/** One row of the access log: a management API request or nsupdate Bindizr
 * answered, who made it, and how it ended. */
export interface AccessLogResponse {
  source: AccessSource;
  /** The connection's peer IP; a proxy in front shows as itself. */
  client_ip: string;
  /** The HTTP method, or `UPDATE` for an nsupdate. */
  method: string;
  /** The request path without its query, or the zone an nsupdate named. */
  target: string;
  /** The HTTP status code, or the DNS RCODE. */
  response_code: string;
  result: AccessResult;
  /** The token or TSIG key that verified; null when none did, or with API
   * authentication off. */
  actor?: ChangeActor | null;
  error_code?: string | null;
  requested_at: string;
}

export interface ZoneVersionResponse {
  serial: number;
  mname: string;
  rname: string;
  default_ttl: number;
  refresh: number;
  retry: number;
  expire: number;
  minimum_ttl: number;
  source: ChangeSource;
  /** The API token or TSIG key it was made under; null for socket commands,
   * unauthenticated requests, unsigned updates, and background work. */
  actor?: ChangeActor | null;
  created_at: string;
}

/** A record at the requested serial, without a database id. */
export interface VersionRecordResponse {
  name: string;
  type: string;
  value: RecordValue;
  /** Seconds, 0–4294967295 (RFC 8767). */
  ttl: number;
  priority?: number | null;
}

export interface GetZoneVersionResponse {
  version: ZoneVersionResponse;
  records: VersionRecordResponse[];
}

export interface DiffZoneVersionsResponse {
  from_serial: number;
  to_serial: number;
  diff: RecordDiffResponse;
}

export interface RollbackZoneSummaryResponse {
  added: number;
  deleted: number;
  unchanged: number;
  soa_changed: boolean;
}

export interface RollbackZoneResponse {
  applied: boolean;
  dry_run: boolean;
  target_serial: number;
  new_serial: number;
  summary: RollbackZoneSummaryResponse;
}

export const DNSSEC_ALGORITHMS = [
  "ecdsap256sha256",
  "ecdsap384sha384",
  "ed25519",
  "ed448",
  "rsasha256",
  "rsasha512",
] as const;

export type DnssecAlgorithm = (typeof DNSSEC_ALGORITHMS)[number];

export const DNSSEC_DENIAL_MODES = ["nsec", "nsec3"] as const;

export type DnssecDenialMode = (typeof DNSSEC_DENIAL_MODES)[number];

/** Seeded at startup and refused for deletion. */
export const DEFAULT_DNSSEC_POLICY_NAME = "default";

export type DnssecKeyLayout = "csk" | "split";

/** A named bundle of signing parameters that zones sign under. */
export interface DnssecPolicyResponse {
  id: number;
  name: string;
  /** The built-in `default` policy, which cannot be deleted. */
  builtin: boolean;
  algorithm: DnssecAlgorithm;
  denial: DnssecDenialMode;
  /** A KSK/ZSK pair instead of one CSK, so the ZSK rolls without touching the parent DS. */
  key_layout: DnssecKeyLayout;
  signature_validity_days: number;
  signature_refresh_days: number;
  /** 0 disables scheduled ZSK rollovers. */
  zsk_lifetime_days: number;
  created_at: string;
}

/** The timing fields of a policy; the only ones an edit may touch. */
export interface DnssecPolicyTiming {
  signature_validity_days?: number | null;
  signature_refresh_days?: number | null;
  zsk_lifetime_days?: number | null;
}

/** Algorithm, denial and key layout are fixed once the policy exists. */
export interface CreateDnssecPolicyRequest extends DnssecPolicyTiming {
  name: string;
  algorithm?: DnssecAlgorithm | null;
  denial?: DnssecDenialMode | null;
  key_layout?: DnssecKeyLayout;
}

/** An omitted field keeps its current value. */
export type UpdateDnssecPolicyRequest = DnssecPolicyTiming;

export type DnssecKeyRole = "csk" | "ksk" | "zsk";

/** Rollover lifecycle: pre-published, signing, or draining out of caches. */
export type DnssecKeyState = "published" | "active" | "retired";

/** A signing key's public half; the private key never leaves the server. */
export interface DnssecKeyResponse {
  id: number;
  role: DnssecKeyRole;
  state: DnssecKeyState;
  state_changed_at: string;
  algorithm: DnssecAlgorithm;
  key_tag: number;
  /** Apex DNSKEY RDATA in presentation form: `257 3 <alg> <public key>`. */
  dnskey: string;
  /** Promotion for `published`, removal for `retired`; absent for `active`. */
  eligible_at?: string | null;
  created_at: string;
}

/** A key's DS form for parent-zone registration. */
export interface DnssecDsResponse {
  key_tag: number;
  algorithm: number;
  digest_type: number;
  digest: string;
  /** Full presentation form: `<zone>. IN DS <tag> <alg> 2 <digest>`. */
  presentation: string;
}

/** `published` when the parent serves a DS for the zone, `hidden` when none. */
export type DnssecDsState = "published" | "hidden";

/** One of the zone's SEP keys against the parent's DS records. */
export interface DnssecDelegationKeyResponse {
  id: number;
  key_tag: number;
  role: Exclude<DnssecKeyRole, "zsk">;
  state: DnssecKeyState;
  /** Whether every parent server serves this key's DS (matched whole). */
  ds_published: boolean;
  /** Whether a parent serves the DS only in a digest type Bindizr cannot
   * compute, leaving `ds_published` undecided rather than answered. */
  ds_digest_unsupported: boolean;
  /** When a `published` key's hold-down ends. */
  eligible_at?: string | null;
}

/** What the parent zone's servers answered when asked for the zone's DS. */
export interface DnssecDelegationResponse {
  /** The nameservers asked, from the zone's `parent_ns_addrs`. */
  parent_ns_addrs: string[];
  ds_state: DnssecDsState;
  /** Key tags of the DS records the parent serves. */
  ds_key_tags: number[];
  /** The zone's SEP keys, each with whether the parent serves its DS. */
  keys: DnssecDelegationKeyResponse[];
  /** How long caches may keep serving the parent's DS once removed. */
  ds_ttl?: number | null;
  checked_at: string;
}

export interface DnssecStatusResponse {
  zone_name: string;
  enabled: boolean;
  /** Absent for an unsigned zone. */
  policy?: DnssecPolicyResponse | null;
  keys: DnssecKeyResponse[];
  ds_records: DnssecDsResponse[];
  /** Whether the RFC 8078 delete CDS/CDNSKEY pair asks the parent to drop the DS. */
  withdrawing: boolean;
  serial: number;
  earliest_signature_expires_at?: string | null;
  /** Signatures the zone serves. */
  signatures: number;
  /** Signatures already past their expiration; any at all mean resolvers are
   * failing to validate part of the zone. */
  expired_signatures: number;
  /** When the re-signer next has work; absent for an unsigned zone. */
  next_resign_at?: string | null;
  /** Configured parent nameservers; may also be set while unsigned. */
  parent_ns_addrs?: string[] | null;
  /** Present only when the status comes from a parent DS check. */
  delegation?: DnssecDelegationResponse | null;
}

export interface EnableDnssecRequest {
  /** Name of the policy to sign under; defaults to `default`. */
  policy_name?: string | null;
  /** Comma-separated `host[:port]` asked for the zone's DS by every later
   * check. Required: Bindizr does not discover the parent. */
  parent_ns_addrs: string[];
}

/** An omitted field keeps its value; `parent_ns_addrs` must name at least one server. */
export interface UpdateDnssecSettingsRequest {
  /** Must match the key layout; denial may change, and a new algorithm starts a rollover. */
  policy_name?: string | null;
  parent_ns_addrs?: string[] | null;
}

/** Which key to roll: required for split-key zones, omitted for CSK zones. */
export type DnssecRolloverRole = "ksk" | "zsk";

/** An API token; the secret is only ever in the create response. */
export interface ApiTokenResponse {
  id: number;
  name: string;
  description?: string | null;
  /** The role whose grants decide what the token may do. */
  role_name: string;
  expires_at?: string | null;
  last_used_at?: string | null;
  created_at: string;
}

export interface CreateApiTokenRequest {
  /** Letters, digits, `.`, `_`, and `-`: one URL path segment. */
  name: string;
  /** At most 255 characters. */
  description?: string | null;
  /** 1 to 36500; omit for a token that never expires. */
  expires_in_days?: number | null;
  role_name: string;
}

/** The secret is shown this once. */
export interface CreateApiTokenResponse {
  token: ApiTokenResponse;
  secret: string;
}

export const SECONDARY_STATUSES = [
  "in_sync",
  "lagging",
  "ahead",
  "reachable",
  "unreachable",
] as const;

export type SecondaryStatus = (typeof SECONDARY_STATUSES)[number];

export const SECONDARY_STATUS_LABELS: { [Status in SecondaryStatus]: string } =
  {
    in_sync: "In sync",
    lagging: "Lagging",
    ahead: "Ahead",
    reachable: "Reachable",
    unreachable: "Unreachable",
  };

export interface SecondaryStatusResponse {
  address: string;
  status: SecondaryStatus;
  visible_serial?: number | null;
  error?: string | null;
  /** The latest transfer of this zone Bindizr served the address. */
  last_transfer?: TransferLogResponse | null;
}

export interface ZoneStatusResponse {
  zone_name: string;
  serial: number;
  secondaries: SecondaryStatusResponse[];
}

export interface PaginationResponse {
  limit: number;
  offset: number;
  total: number;
}

export interface ListResult<T> {
  items: T[];
  pagination: PaginationResponse;
  hasNext: boolean;
}

export interface PageQuery {
  limit?: number;
  offset?: number;
}

export interface ZoneVersionListQuery extends PageQuery {
  /** Also list signer-only versions (DNSSEC re-signs and rollovers), hidden by default. */
  include_signer_only_versions?: boolean;
}

export const ACTIVITY_LOG_SORT_FIELDS = [
  "created_at",
  "operation",
  "target",
] as const;

export type ActivityLogSortField = (typeof ACTIVITY_LOG_SORT_FIELDS)[number];

export interface ActivityLogListQuery extends PageQuery {
  entity?: string;
  operation?: string;
  result?: string;
  name?: string;
  zone_name?: string;
  record_name?: string;
  record_type?: string;
  /** RFC 3339; entries created at or after it. */
  since?: string;
  /** RFC 3339; entries created before it. */
  until?: string;
  sort?: ActivityLogSortField;
  /** Newest first by default. */
  order?: SortOrder;
}

export const ACCESS_LOG_SORT_FIELDS = [
  "requested_at",
  "source",
  "target",
  "response_code",
  "result",
  "client_ip",
] as const;

export type AccessLogSortField = (typeof ACCESS_LOG_SORT_FIELDS)[number];

export interface AccessLogListQuery extends PageQuery {
  source?: AccessSource;
  result?: AccessResult;
  actor_name?: string;
  client_ip?: string;
  /** RFC 3339; requests made at or after it. */
  since?: string;
  /** RFC 3339; requests made before it. */
  until?: string;
  sort?: AccessLogSortField;
  /** Newest first by default. */
  order?: SortOrder;
}

export const TRANSFER_LOG_SORT_FIELDS = [
  "created_at",
  "client_ip",
  "zone_name",
  "kind",
  "result",
] as const;

export type TransferLogSortField = (typeof TRANSFER_LOG_SORT_FIELDS)[number];

export interface TransferLogListQuery extends PageQuery {
  /** The IP addresses this secondary resolves to now. */
  secondary_name?: string;
  client_ip?: string;
  zone_name?: string;
  result?: TransferResult;
  /** RFC 3339; transfer log rows created at or after it. */
  since?: string;
  /** RFC 3339; transfer log rows created before it. */
  until?: string;
  sort?: TransferLogSortField;
  /** Newest first by default. */
  order?: SortOrder;
}

export interface ZoneListQuery extends PageQuery {
  search?: string;
  name?: string;
  id?: number;
  mname?: string;
  rname?: string;
  default_ttl?: number;
  min_default_ttl?: number;
  max_default_ttl?: number;
  serial?: number;
  /** `true` keeps the zones the DNS plane serves, `false` the disabled ones. */
  enabled?: boolean;
  /** `true` keeps the zones signing under a DNSSEC policy, `false` the rest. */
  dnssec_enabled?: boolean;
  min_serial?: number;
  max_serial?: number;
  /** RFC 3339; keeps zones created at or after it. */
  since?: string;
  /** RFC 3339; keeps zones created before it. */
  until?: string;
  sort?: ZoneSortField;
  order?: SortOrder;
}

export interface RecordListQuery extends PageQuery {
  zone_name?: string;
  search?: string;
  name?: string;
  /** A RecordType; generated DNSSEC records also accept a derived type. */
  type?: string;
  value?: string;
  ttl?: number;
  min_ttl?: number;
  max_ttl?: number;
  priority?: number;
  min_priority?: number;
  max_priority?: number;
  include_dnssec?: boolean;
  sort?: RecordSortField;
  order?: SortOrder;
}

/** The machine-readable classification every error payload carries. */
export const ERROR_CODES = [
  "INVALID_INPUT",
  "INVALID_ZONE_FIELD",
  "INVALID_RECORD_NAME",
  "INVALID_RECORD_VALUE",
  "INVALID_JSON_BODY",
  "ZONE_CONFLICT",
  "RECORD_CONFLICT",
  "TOKEN_CONFLICT",
  "ENDPOINT_NOT_FOUND",
  "METHOD_NOT_ALLOWED",
  "ZONE_NOT_FOUND",
  "RECORD_NOT_FOUND",
  "TOKEN_NOT_FOUND",
  "VERSION_NOT_FOUND",
  "SECONDARY_NOT_FOUND",
  "SECONDARY_CONFLICT",
  "TSIG_KEY_NOT_FOUND",
  "TSIG_KEY_CONFLICT",
  "TSIG_KEY_IN_USE",
  "ROLE_NOT_FOUND",
  "ROLE_CONFLICT",
  "ROLE_IN_USE",
  "ROLE_GRANT_NOT_FOUND",
  "DNSSEC_ALREADY_ENABLED",
  "DNSSEC_NOT_ENABLED",
  "DNSSEC_ROLLOVER_IN_PROGRESS",
  "DNSSEC_NO_ROLLOVER_IN_PROGRESS",
  "DNSSEC_DS_PUBLISHED",
  "DNSSEC_DS_NOT_PUBLISHED",
  "DNSSEC_DS_UNVERIFIED",
  "DNSSEC_POLICY_NOT_FOUND",
  "DNSSEC_POLICY_CONFLICT",
  "DNSSEC_POLICY_IN_USE",
  "DNSSEC_SIGNING_FAILED",
  "UNAUTHORIZED",
  "INVALID_TOKEN",
  "FORBIDDEN",
  "PAYLOAD_TOO_LARGE",
  "UNSUPPORTED_MEDIA_TYPE",
  "INTERNAL",
] as const;

export type ErrorCode = (typeof ERROR_CODES)[number];

/** Actions held, and record actions held with no name or type limit. */
export interface PermittedActionsResponse {
  actions: Action[];
  whole_zone: Action[];
}

export interface ZonePermissionsResponse extends PermittedActionsResponse {
  zone_name: string;
}

/** What the caller may do: `all_zones` for unlisted zones, `zones` where
 * zone grants add to it. */
export interface PermissionsResponse {
  all_zones: PermittedActionsResponse;
  zones: ZonePermissionsResponse[];
}

export const SYNC_LOG_STATES = ["open", "closed"] as const;
export type SyncLogState = (typeof SYNC_LOG_STATES)[number];

export interface SyncLogListQuery extends PageQuery {
  zone_name?: string;
  secondary_name?: string;
  state?: SyncLogState;
  since?: string;
  until?: string;
}

export interface SyncLog {
  id: number;
  zone_name: string;
  secondary_name: string;
  first_observed_at: string;
  opened_at: string;
  status: SecondaryStatus;
  expected_serial: number;
  visible_serial: number | null;
  error: string | null;
  notified_at: string | null;
  notify_result: "pending" | "accepted" | "failed" | null;
  notify_error: string | null;
  closed_at: string | null;
  close_reason: "recovered" | "withdrawn" | null;
  recovered_serial: number | null;
}
