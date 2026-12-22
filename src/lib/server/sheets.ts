import { createSign } from "node:crypto";
import { lastActivity, nextFollowup } from "../logic";
import { isNewer } from "../merge";
import {
  type Changes,
  type Client,
  type Db,
  emptyChanges,
  emptyDb,
  TABLES,
  type TableName,
  type Tables,
} from "../model";
import { parseRow } from "../validate";

/**
 * Google Sheets storage: one tab per table, one row per record.
 *
 * To use another approved store, provide a function with the same signature as
 * `syncWithSheet`; nothing else in the app knows about Google.
 */

type Cell = string | number | boolean;

interface Tab {
  title: string;
  /** [model field, column heading], in sheet order. */
  columns: [string, string][];
}

const TABS: Record<TableName, Tab> = {
  clients: {
    title: "Clients",
    columns: [
      ["id", "Client ID"],
      ["name", "Name"],
      ["active", "Active"],
      ["situation", "General Situation"],
      ["goal", "Primary Goal"],
      ["priority", "Priority"],
      ["attentionOverride", "Attention Override"],
      ["createdAt", "Created"],
      ["updatedAt", "Last Updated"],
      ["deleted", "Deleted"],
      // Calculated on every sync for people reading the sheet; never read back.
      ["lastActivity", "Last Activity"],
      ["nextFollowup", "Next Follow-up"],
    ],
  },
  assessments: {
    title: "Assessments",
    columns: [
      ["id", "Assessment ID"],
      ["clientId", "Client ID"],
      ["category", "Category"],
      ["item", "Checklist Item"],
      ["status", "Status"],
      ["custom", "Custom Item"],
      ["updatedAt", "Last Updated"],
      ["deleted", "Deleted"],
    ],
  },
  tasks: {
    title: "Tasks",
    columns: [
      ["id", "Task ID"],
      ["clientId", "Client ID"],
      ["description", "Description"],
      ["category", "Category"],
      ["priority", "Priority"],
      ["createdAt", "Created"],
      ["dueDate", "Due Date"],
      ["status", "Status"],
      ["completedAt", "Completed"],
      ["updatedAt", "Last Updated"],
      ["deleted", "Deleted"],
    ],
  },
  followups: {
    title: "Followups",
    columns: [
      ["id", "Follow-up ID"],
      ["clientId", "Client ID"],
      ["date", "Date"],
      ["time", "Time"],
      ["kind", "Type"],
      ["category", "Category"],
      ["status", "Status"],
      ["resolvedAt", "Resolved"],
      ["updatedAt", "Last Updated"],
      ["deleted", "Deleted"],
    ],
  },
  reviews: {
    title: "Weekly Reviews",
    columns: [
      ["id", "Review ID"],
      ["weekStart", "Week"],
      ["tasksCompleted", "Tasks Completed"],
      ["assessmentsUpdated", "Assessments Updated"],
      ["followupsCompleted", "Follow-ups Completed"],
      ["applicationsProgressed", "Applications Progressed"],
      ["outstandingTasks", "Outstanding Tasks"],
      ["completedAt", "Review Completed"],
      ["updatedAt", "Last Updated"],
      ["deleted", "Deleted"],
    ],
  },
};

const BOOLEANS = new Set(["active", "custom", "deleted"]);
const NUMBERS = new Set([
  "tasksCompleted",
  "assessmentsUpdated",
  "followupsCompleted",
  "applicationsProgressed",
  "outstandingTasks",
]);

const headings = (table: TableName) => TABS[table].columns.map(([, heading]) => heading);

function encode(table: TableName, record: object): Cell[] {
  const fields = record as Record<string, Cell | null | undefined>;
  return TABS[table].columns.map(([field]) => fields[field] ?? "");
}
function decode<T extends TableName>(table: T, cells: Cell[]): Tables[T] | null {
  const raw: Record<string, unknown> = {};
  TABS[table].columns.forEach(([field], i) => {
    const cell = cells[i] ?? "";
    if (BOOLEANS.has(field)) raw[field] = String(cell).toUpperCase() === "TRUE";
    else if (NUMBERS.has(field)) raw[field] = cell === "" ? 0 : Number(cell);
    else raw[field] = String(cell);
  });
  return parseRow(table, raw);
}

/* ---------- Google API ---------- */

interface Config {
  email: string;
  key: string;
  sheetId: string;
}
function config(): Config | null {
  const email = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL;
  const key = process.env.GOOGLE_PRIVATE_KEY?.replace(/\\n/g, "\n");
  const sheetId = process.env.GOOGLE_SHEET_ID;
  return email && key && sheetId ? { email, key, sheetId } : null;
}
export const sheetConfigured = () => config() !== null;

const TOKEN_URL = "https://oauth2.googleapis.com/token";
let cachedToken: { value: string; expires: number } | null = null;

async function accessToken({ email, key }: Config): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  if (cachedToken && cachedToken.expires > now + 60) return cachedToken.value;
  const part = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const unsigned = `${part({ alg: "RS256", typ: "JWT" })}.${part({
    iss: email,
    scope: "https://www.googleapis.com/auth/spreadsheets",
    aud: TOKEN_URL,
    iat: now,
    exp: now + 3600,
  })}`;
  const signature = createSign("RSA-SHA256").update(unsigned).sign(key, "base64url");
  const response = await fetch(TOKEN_URL, {
    method: "POST",
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: `${unsigned}.${signature}`,
    }),
  });
  if (!response.ok) throw new Error(`Google sign-in failed (${response.status})`);
  const body = (await response.json()) as { access_token: string; expires_in: number };
  cachedToken = { value: body.access_token, expires: now + body.expires_in };
  return cachedToken.value;
}

async function connect() {
  const settings = config();
  if (!settings) throw new Error("Google Sheets is not configured");
  const token = await accessToken(settings);
  return async <T>(path: string, body?: object): Promise<T> => {
    const response = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${settings.sheetId}${path}`, {
      method: body ? "POST" : "GET",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: body && JSON.stringify(body),
      cache: "no-store",
    });
    if (!response.ok) throw new Error(`Google Sheets request failed (${response.status})`);
    return (await response.json()) as T;
  };
}
type Api = Awaited<ReturnType<typeof connect>>;

/** Creates any missing tabs, formatted as text so dates stay as written. */
async function ensureTabs(api: Api) {
  const { sheets } = await api<{ sheets: { properties: { title: string } }[] }>("?fields=sheets.properties.title");
  const existing = new Set(sheets.map((s) => s.properties.title));
  const missing = TABLES.filter((t) => !existing.has(TABS[t].title));
  if (!missing.length) return;
  const { replies } = await api<{ replies: { addSheet: { properties: { sheetId: number } } }[] }>(":batchUpdate", {
    requests: missing.map((t) => ({
      addSheet: { properties: { title: TABS[t].title, gridProperties: { frozenRowCount: 1 } } },
    })),
  });
  await api(":batchUpdate", {
    requests: replies.map((reply) => ({
      repeatCell: {
        range: { sheetId: reply.addSheet.properties.sheetId },
        cell: { userEnteredFormat: { numberFormat: { type: "TEXT" } } },
        fields: "userEnteredFormat.numberFormat",
      },
    })),
  });
}

/* ---------- Sync ---------- */

export interface SyncResult {
  rows: Changes;
  /** Sheet rows ignored because they are malformed or look like personal data. */
  skipped: number;
}

/**
 * Writes the device's newer rows to the sheet and returns the sheet's full
 * contents. Rows are updated in place or appended, never cleared, so a failed
 * request cannot lose data, and repeating one is harmless.
 */
export async function syncWithSheet(incoming: Changes): Promise<SyncResult> {
  const api = await connect();
  await ensureTabs(api);

  const ranges = TABLES.map((t) => `ranges=${encodeURIComponent(`'${TABS[t].title}'`)}`).join("&");
  const { valueRanges } = await api<{ valueRanges: { values?: Cell[][] }[] }>(
    `/values:batchGet?${ranges}&valueRenderOption=UNFORMATTED_VALUE`,
  );

  const db: Db = emptyDb();
  const rowNumber = new Map<string, number>();
  const written = new Map<string, Cell[]>();
  const updates: { range: string; values: Cell[][] }[] = [];
  const appends: Partial<Record<TableName, Cell[][]>> = {};
  let skipped = 0;

  const load = <T extends TableName>(table: T, values: Cell[][]) => {
    const { title } = TABS[table];
    const expected = headings(table);
    if (!values.length) updates.push({ range: `'${title}'!A1`, values: [expected] });
    else if (expected.some((heading, i) => values[0][i] !== heading)) {
      throw new Error(`The column headings in the "${title}" tab have changed`);
    }
    const records = db[table] as Record<string, Tables[T]>;
    values.slice(1).forEach((cells, i) => {
      const id = String(cells[0] ?? "");
      if (!id) return;
      const record = decode(table, cells);
      if (!record) skipped++;
      else if (!isNewer(record, records[id])) return; // Older duplicate.
      else records[id] = record;
      rowNumber.set(`${table}/${id}`, i + 2);
      written.set(`${table}/${id}`, cells);
    });
  };
  TABLES.forEach((table, i) => load(table, valueRanges[i].values ?? []));

  const merge = <T extends TableName>(table: T) => {
    const records = db[table] as Record<string, Tables[T]>;
    for (const row of incoming[table]) if (isNewer(row, records[row.id])) records[row.id] = row;
  };
  TABLES.forEach(merge);

  for (const table of TABLES) {
    for (const record of Object.values(db[table])) {
      const cells = encode(table, table === "clients" ? withSummary(db, record as Client) : record);
      const key = `${table}/${record.id}`;
      const before = written.get(key);
      const row = rowNumber.get(key);
      if (before && cells.every((cell, i) => String(cell) === String(before[i] ?? ""))) continue;
      if (row) updates.push({ range: `'${TABS[table].title}'!A${row}`, values: [cells] });
      else (appends[table] ??= []).push(cells);
    }
  }

  // RAW input: text is stored exactly as typed and never run as a formula.
  if (updates.length) await api("/values:batchUpdate", { valueInputOption: "RAW", data: updates });
  for (const table of TABLES) {
    const values = appends[table];
    if (!values) continue;
    const range = encodeURIComponent(`'${TABS[table].title}'!A1`);
    await api(`/values/${range}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`, { values });
  }

  const rows = emptyChanges();
  for (const table of TABLES) (rows[table] as object[]) = Object.values(db[table]);
  return { rows, skipped };
}

const withSummary = (db: Db, client: Client) => {
  const next = nextFollowup(db, client.id);
  return {
    ...client,
    lastActivity: lastActivity(db, client.id) ?? "",
    nextFollowup: next ? `${next.date} ${next.time}` : "",
  };
};
