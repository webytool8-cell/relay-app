"use client";

import { useSyncExternalStore } from "react";
import { type Changes, TABLES } from "./model";
import { finishSync, markAllPending, onEdit, pendingChanges } from "./store";
import { parseChanges } from "./validate";

export interface SyncState {
  /** device: no sheet set up · signed_out: needs the access code · on: syncing */
  mode: "checking" | "device" | "signed_out" | "on" | "unreachable";
  busy: boolean;
  error: string | null;
  lastSynced: string | null;
  skipped: number;
}

const initial: SyncState = { mode: "checking", busy: false, error: null, lastSynced: null, skipped: 0 };
let state = initial;
const listeners = new Set<() => void>();
const set = (patch: Partial<SyncState>) => {
  state = { ...state, ...patch };
  listeners.forEach((notify) => notify());
};

export const useSync = () =>
  useSyncExternalStore(
    (notify) => {
      listeners.add(notify);
      return () => void listeners.delete(notify);
    },
    () => state,
    () => initial,
  );

const TIMEOUT = 30_000;
const request = (url: string, method: string, body?: object) =>
  fetch(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(TIMEOUT),
  });

async function connect() {
  try {
    const response = await request("/api/session", "GET");
    if (!response.ok) throw new Error();
    const session = (await response.json()) as { configured: boolean; signedIn: boolean };
    set({ mode: !session.configured ? "device" : session.signedIn ? "on" : "signed_out" });
  } catch {
    set({ mode: "unreachable" });
  }
}

export async function syncNow() {
  if (state.busy) return;
  set({ busy: true });
  try {
    if (state.mode === "checking" || state.mode === "unreachable") await connect();
    if (state.mode !== "on") return;
    const sent: Changes = pendingChanges();
    const response = await request("/api/sync", "POST", sent);
    const body = (await response.json().catch(() => ({}))) as {
      rows?: unknown;
      rejected?: string[];
      skipped?: number;
      error?: string;
    };
    if (response.status === 401) return set({ mode: "signed_out", error: null });
    if (!response.ok) return set({ error: body.error ?? "Sync failed" });
    const rejected = body.rejected ?? [];
    finishSync(sent, parseChanges(body.rows).changes, rejected);
    set({
      error: rejected.length ? `${rejected.length} records were refused by the server` : null,
      lastSynced: new Date().toISOString(),
      skipped: body.skipped ?? 0,
    });
  } catch {
    set({ error: navigator.onLine ? "Couldn't reach the server" : null });
  } finally {
    set({ busy: false });
  }
}

export async function signIn(code: string): Promise<string | null> {
  try {
    const response = await request("/api/session", "POST", { code });
    if (!response.ok) return "That code wasn't accepted.";
  } catch {
    return "Couldn't reach the server.";
  }
  markAllPending();
  set({ mode: "on", error: null });
  void syncNow();
  return null;
}

/** Returns false if the server couldn't be told, leaving the device signed in. */
export async function signOut(): Promise<boolean> {
  if (state.mode === "device" || state.mode === "signed_out") return true;
  try {
    const response = await request("/api/session", "DELETE");
    if (!response.ok) return false;
  } catch {
    return false;
  }
  set({ lastSynced: null, error: null });
  await connect();
  return true;
}

/** Syncs on launch, after edits, on reconnecting, and on returning to the app. */
export function startSync() {
  let timer: ReturnType<typeof setTimeout>;
  const soon = () => {
    clearTimeout(timer);
    timer = setTimeout(async () => {
      await syncNow();
      // Edits made while that sync was running still need sending.
      if (state.mode === "on" && !state.error && navigator.onLine && hasPending()) soon();
    }, 2000);
  };
  const onVisible = () => {
    if (document.visibilityState === "visible") void syncNow();
  };
  void syncNow();
  const stopEdits = onEdit(soon);
  const poll = setInterval(onVisible, 5 * 60_000);
  window.addEventListener("online", soon);
  document.addEventListener("visibilitychange", onVisible);
  return () => {
    clearTimeout(timer);
    clearInterval(poll);
    stopEdits();
    window.removeEventListener("online", soon);
    document.removeEventListener("visibilitychange", onVisible);
  };
}

const hasPending = () => {
  const changes = pendingChanges();
  return TABLES.some((table) => changes[table].length > 0);
};
