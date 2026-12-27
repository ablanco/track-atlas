export type AdminOverviewDay = {
  date: string;
  activeUsers: number;
  publicTracks: number;
};
export type AdminValue =
  | string
  | number
  | boolean
  | null
  | AdminValue[]
  | { [key: string]: AdminValue };
export type AdminRecord = {
  id: string;
  values: Record<string, AdminValue>;
  // Friendly labels are omitted for missing targets and identifier-only models.
  related: { field: string; model: string; id: string; label?: string }[];
  selectable: boolean;
};
export type AdminPage = {
  rows: AdminRecord[];
  total: number;
  page: number;
  pageSize: number;
};
export type AdminMutationRequest = {
  model: string;
  operation: "update" | "delete" | "revoke";
  ids: string[];
  values?: Record<string, AdminValue>;
};
export type AdminFieldErrorCode =
  "required" | "tooLong" | "invalid" | "future" | "duplicate";
export type AdminFieldErrors = Partial<Record<string, AdminFieldErrorCode>>;
export class AdminError extends Error {
  constructor(
    public code: "unauthorized" | "forbidden" | "invalidRequest" | "notFound",
    public fieldErrors?: AdminFieldErrors,
  ) {
    super(code);
  }
}
