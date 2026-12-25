import {
  ATTENTION_LABEL,
  CATEGORY_LABEL,
  type Changes,
  emptyChanges,
  FOLLOWUP_KIND_LABEL,
  FOLLOWUP_STATUS_LABEL,
  GOAL_LABEL,
  ITEM_STATUS_LABEL,
  PRIORITY_LABEL,
  SITUATION_LABEL,
  TABLES,
  type TableName,
  type Tables,
  TASK_STATUS_LABEL,
} from "./model";
import { nameError, textError } from "./privacy";

/**
 * Checks rows arriving from outside the running app: the sheet, a device, a
 * backup file. Unknown fields are dropped, so nothing outside the model can be
 * stored; malformed rows, and rows that look like personal data, are refused.
 */
class Invalid extends Error {}

type Raw = Record<string, unknown>;

const check = (ok: boolean, field: string) => {
  if (!ok) throw new Invalid(field);
};

function str(raw: Raw, field: string, pattern: RegExp): string {
  const value = raw[field];
  check(typeof value === "string" && pattern.test(value), field);
  return value as string;
}
function oneOf<T extends string>(raw: Raw, field: string, map: Record<T, string>): T {
  const value = raw[field];
  check(typeof value === "string" && Object.hasOwn(map, value), field);
  return value as T;
}
function bool(raw: Raw, field: string): boolean {
  check(typeof raw[field] === "boolean", field);
  return raw[field] as boolean;
}
function count(raw: Raw, field: string): number {
  const value = raw[field];
  check(Number.isInteger(value) && (value as number) >= 0, field);
  return value as number;
}
function text(raw: Raw, field: string): string {
  const value = raw[field];
  check(typeof value === "string" && textError(value) === null, field);
  return (value as string).trim();
}

/** Absent in data saved before names were added. */
function clientName(raw: Raw): string {
  const value = raw.name ?? "";
  check(typeof value === "string" && nameError(value) === null, "name");
  return (value as string).trim();
}

const CLIENT_ID = /^C\d{3,5}$/;
const ROW_ID = /^[\w.-]{1,80}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

function day(raw: Raw, field: string): string {
  const value = str(raw, field, /^\d{4}-\d{2}-\d{2}$/);
  const parsed = new Date(`${value}T00:00:00Z`);
  check(!isNaN(+parsed) && parsed.toISOString().startsWith(value), field);
  return value;
}
/** Canonical ISO form only, because edit times are compared as strings. */
function stamp(raw: Raw, field: string): string {
  const value = str(raw, field, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
  check(!isNaN(Date.parse(value)), field);
  return value;
}
const optional = <T>(raw: Raw, field: string, read: (raw: Raw, field: string) => T): T | null =>
  raw[field] === null || raw[field] === undefined || raw[field] === "" ? null : read(raw, field);

const base = (raw: Raw, id: RegExp = ROW_ID) => ({
  id: str(raw, "id", id),
  updatedAt: stamp(raw, "updatedAt"),
  ...(raw.deleted === true ? { deleted: true } : {}),
});

const PARSERS: { [T in TableName]: (raw: Raw) => Tables[T] } = {
  clients: (raw) => ({
    ...base(raw, CLIENT_ID),
    name: clientName(raw),
    active: bool(raw, "active"),
    situation: oneOf(raw, "situation", SITUATION_LABEL),
    goal: oneOf(raw, "goal", GOAL_LABEL),
    priority: oneOf(raw, "priority", PRIORITY_LABEL),
    attentionOverride: optional(raw, "attentionOverride", (r, f) => oneOf(r, f, ATTENTION_LABEL)),
    createdAt: stamp(raw, "createdAt"),
  }),
  assessments: (raw) => ({
    ...base(raw),
    clientId: str(raw, "clientId", CLIENT_ID),
    category: oneOf(raw, "category", CATEGORY_LABEL),
    item: text(raw, "item"),
    custom: bool(raw, "custom"),
    status: oneOf(raw, "status", ITEM_STATUS_LABEL),
  }),
  tasks: (raw) => ({
    ...base(raw),
    clientId: str(raw, "clientId", CLIENT_ID),
    description: text(raw, "description"),
    category: oneOf(raw, "category", CATEGORY_LABEL),
    priority: oneOf(raw, "priority", PRIORITY_LABEL),
    createdAt: stamp(raw, "createdAt"),
    dueDate: day(raw, "dueDate"),
    status: oneOf(raw, "status", TASK_STATUS_LABEL),
    completedAt: optional(raw, "completedAt", stamp),
  }),
  followups: (raw) => ({
    ...base(raw),
    clientId: str(raw, "clientId", CLIENT_ID),
    date: day(raw, "date"),
    time: str(raw, "time", TIME),
    kind: oneOf(raw, "kind", FOLLOWUP_KIND_LABEL),
    category: oneOf(raw, "category", CATEGORY_LABEL),
    status: oneOf(raw, "status", FOLLOWUP_STATUS_LABEL),
    resolvedAt: optional(raw, "resolvedAt", stamp),
  }),
  reviews: (raw) => ({
    ...base(raw),
    weekStart: day(raw, "weekStart"),
    tasksCompleted: count(raw, "tasksCompleted"),
    assessmentsUpdated: count(raw, "assessmentsUpdated"),
    followupsCompleted: count(raw, "followupsCompleted"),
    applicationsProgressed: count(raw, "applicationsProgressed"),
    outstandingTasks: count(raw, "outstandingTasks"),
    completedAt: optional(raw, "completedAt", stamp),
  }),
};

export function parseRow<T extends TableName>(table: T, raw: unknown): Tables[T] | null {
  if (typeof raw !== "object" || raw === null) return null;
  try {
    return PARSERS[table](raw as Raw);
  } catch (error) {
    if (error instanceof Invalid) return null;
    throw error;
  }
}

/** Parses a whole set of rows, reporting the IDs of any that were refused. */
export function parseChanges(raw: unknown): { changes: Changes; rejected: string[] } {
  const changes = emptyChanges();
  const rejected: string[] = [];
  const source = (typeof raw === "object" && raw !== null ? raw : {}) as Raw;
  const collect = <T extends TableName>(table: T) => {
    const rows = source[table];
    if (!Array.isArray(rows)) return;
    for (const entry of rows) {
      const row = parseRow(table, entry);
      if (row) changes[table].push(row);
      else rejected.push(String((entry as Raw | null)?.id ?? "?").slice(0, 80));
    }
  };
  TABLES.forEach(collect);
  return { changes, rejected };
}
