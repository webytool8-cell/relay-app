"use client";

import { useSyncExternalStore } from "react";
import { toDay } from "./dates";
import { applyRemote, pendingKey } from "./merge";
import {
  type Changes,
  clientId,
  clientTitle,
  type Db,
  emptyChanges,
  emptyDb,
  newClient,
  seedDb,
  TABLES,
  type TableName,
  type Tables,
} from "./model";
import { parseChanges } from "./validate";

/**
 * The device's copy of the data. Every edit is saved to this device first and
 * marked pending until the sheet confirms it, so the app works fully offline.
 */

const KEY = "casehub.db";
const DAMAGED_KEY = "casehub.db.damaged";

interface State {
  db: Db;
  /** Rows edited here but not yet confirmed by the sheet. */
  pending: ReadonlySet<string>;
  /** Set when the device refuses to save, e.g. storage is full. */
  saveFailed: boolean;
}

let state: State | null = null;
const listeners = new Set<() => void>();
const editListeners = new Set<() => void>();

const toChanges = (db: Db): Changes => {
  const changes = emptyChanges();
  for (const table of TABLES) (changes[table] as object[]) = Object.values(db[table]);
  return changes;
};
const allKeys = (db: Db) => new Set(TABLES.flatMap((t) => Object.keys(db[t]).map((id) => pendingKey(t, id))));

function read(): State | null {
  const saved = localStorage.getItem(KEY);
  if (!saved) return null;
  try {
    const parsed = JSON.parse(saved) as { rows: unknown; pending: string[] };
    const { changes } = parseChanges(parsed.rows);
    if (!changes.clients.length) throw new Error("No clients");
    return {
      db: applyRemote(emptyDb(), changes, new Set()),
      pending: new Set(parsed.pending),
      saveFailed: false,
    };
  } catch {
    // Never overwrite something unreadable: set it aside.
    localStorage.setItem(DAMAGED_KEY, saved);
    return null;
  }
}

function commit(db: Db, pending: ReadonlySet<string>) {
  let saveFailed = false;
  try {
    localStorage.setItem(KEY, JSON.stringify({ rows: toChanges(db), pending: [...pending] }));
  } catch {
    saveFailed = true;
  }
  state = { db, pending, saveFailed };
  listeners.forEach((notify) => notify());
}

function fresh() {
  const db = seedDb(new Date().toISOString());
  commit(db, allKeys(db));
}

function current(): State {
  if (!state) {
    state = read();
    if (!state) fresh();
  }
  return state!;
}

function subscribe(notify: () => void) {
  // Another tab saved something: pick it up.
  const onStorage = (event: StorageEvent) => {
    if (event.key !== KEY) return;
    state = read() ?? state;
    notify();
  };
  listeners.add(notify);
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(notify);
    window.removeEventListener("storage", onStorage);
  };
}

/** Null while the page is being prepared on the server. */
export const useStore = (): State | null => useSyncExternalStore(subscribe, current, () => null);

/** The data. Only for components rendered once the store has loaded. */
export function useDb(): Db {
  const store = useStore();
  if (!store) throw new Error("The store has not loaded");
  return store.db;
}
/** Labels a client by name and number. */
export function useClientTitle() {
  const db = useDb();
  return (id: string) => clientTitle(db, id);
}
export const getDb = () => current().db;
export const onEdit = (listener: () => void) => {
  editListeners.add(listener);
  return () => void editListeners.delete(listener);
};

/* ---------- Editing ---------- */

/** Saves a row, stamping it with the edit time. */
export function save<T extends TableName>(table: T, row: Omit<Tables[T], "updatedAt">) {
  const { db, pending } = current();
  const stamped = { ...row, updatedAt: new Date().toISOString() };
  commit(
    { ...db, [table]: { ...db[table], [row.id as string]: stamped } },
    new Set(pending).add(pendingKey(table, row.id as string)),
  );
  editListeners.forEach((notify) => notify());
}

export function remove<T extends "assessments" | "tasks" | "followups">(table: T, id: string) {
  const row = current().db[table][id] as Tables[T];
  save(table, { ...row, deleted: true });
}

export const newId = () => crypto.randomUUID();

export function addClient(): string {
  const highest = Math.max(0, ...Object.keys(getDb().clients).map((id) => Number(id.slice(1))));
  const id = clientId(highest + 1);
  save("clients", newClient(id, new Date().toISOString()));
  return id;
}

/* ---------- Sync, backup and reset ---------- */

export function pendingChanges(): Changes {
  const { db, pending } = current();
  const changes = emptyChanges();
  for (const table of TABLES) {
    (changes[table] as object[]) = Object.values(db[table]).filter((row) => pending.has(pendingKey(table, row.id)));
  }
  return changes;
}

/** Applies a sync reply; rows edited meanwhile, or refused, stay pending. */
export function finishSync(sent: Changes, remote: Changes, rejected: string[]) {
  const { db, pending } = current();
  const still = new Set(pending);
  const refused = new Set(rejected);
  for (const table of TABLES) {
    for (const row of sent[table]) {
      const unchanged = db[table][row.id]?.updatedAt === row.updatedAt;
      if (unchanged && !refused.has(row.id)) still.delete(pendingKey(table, row.id));
    }
  }
  commit(applyRemote(db, remote, still), still);
}

/** Queues everything, so a newly connected sheet receives the full caseload. */
export function markAllPending() {
  const { db } = current();
  commit(db, allKeys(db));
}

export const exportBackup = () =>
  JSON.stringify({ app: "casehub", version: 1, exportedAt: new Date().toISOString(), rows: toChanges(getDb()) }, null, 2);

/** Merges a backup in, newest edit winning. Returns an error message or null. */
export function importBackup(json: string): string | null {
  let rows: unknown;
  try {
    const parsed = JSON.parse(json) as { app?: string; rows?: unknown };
    if (parsed.app !== "casehub") return "That file isn't a CaseHub backup.";
    rows = parsed.rows;
  } catch {
    return "That file couldn't be read.";
  }
  const { changes, rejected } = parseChanges(rows);
  if (rejected.length) return `Nothing was restored: ${rejected.length} records in this file are damaged.`;
  const { db } = current();
  const merged = applyRemote(db, changes, allKeys(db));
  commit(merged, allKeys(merged));
  editListeners.forEach((notify) => notify());
  return null;
}

export function eraseDevice() {
  for (const key of Object.keys(localStorage)) if (key.startsWith("casehub.")) localStorage.removeItem(key);
  fresh();
}

/* ---------- Clock ---------- */

function subscribeClock(notify: () => void) {
  const timer = setInterval(notify, 30_000);
  document.addEventListener("visibilitychange", notify);
  return () => {
    clearInterval(timer);
    document.removeEventListener("visibilitychange", notify);
  };
}
/** Today's date, rolling over at midnight even if the app stays open. */
export const useToday = () => useSyncExternalStore(subscribeClock, () => toDay(new Date()), () => "1970-01-01");
