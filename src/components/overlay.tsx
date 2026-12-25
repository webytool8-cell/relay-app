"use client";

import { useSyncExternalStore } from "react";
import { type Category, type Client, type Followup, type Task } from "@/lib/model";
import { ChecklistItemSheet, ClientSheet, FollowupSheet, RescheduleSheet, TaskSheet } from "./sheets";

/** The one form or message showing over the app, opened from anywhere. */
type SheetSpec =
  | { kind: "task"; task?: Task; clientId?: string }
  | { kind: "followup"; followup?: Followup; clientId?: string; date?: string }
  | { kind: "reschedule"; task: Task }
  | { kind: "reschedule"; followup: Followup }
  | { kind: "client"; client: Client }
  | { kind: "checklistItem"; clientId: string; category?: Category };

interface ToastSpec {
  message: string;
  undo?: () => void;
}

interface Overlay {
  sheet: (SheetSpec & { uid: number }) | null;
  toast: ToastSpec | null;
}
const closed: Overlay = { sheet: null, toast: null };
let state = closed;
let uid = 0;
let toastTimer: ReturnType<typeof setTimeout>;
const listeners = new Set<() => void>();
const set = (patch: Partial<Overlay>) => {
  state = { ...state, ...patch };
  listeners.forEach((notify) => notify());
};
const subscribe = (notify: () => void) => {
  listeners.add(notify);
  return () => void listeners.delete(notify);
};

export const openSheet = (sheet: SheetSpec) => set({ sheet: { ...sheet, uid: ++uid } });
export const closeSheet = () => set({ sheet: null });
export function toast(message: string, undo?: () => void) {
  clearTimeout(toastTimer);
  set({ toast: { message, undo } });
  toastTimer = setTimeout(() => set({ toast: null }), 5000);
}

export function OverlayHost() {
  const { sheet, toast: message } = useSyncExternalStore(
    subscribe,
    () => state,
    () => closed,
  );
  return (
    <>
      {sheet?.kind === "task" && <TaskSheet key={sheet.uid} {...sheet} />}
      {sheet?.kind === "followup" && <FollowupSheet key={sheet.uid} {...sheet} />}
      {sheet?.kind === "reschedule" && (
        <RescheduleSheet key={sheet.uid} target={"task" in sheet ? { task: sheet.task } : { followup: sheet.followup }} />
      )}
      {sheet?.kind === "client" && <ClientSheet key={sheet.uid} client={sheet.client} />}
      {sheet?.kind === "checklistItem" && <ChecklistItemSheet key={sheet.uid} {...sheet} />}
      <div
        role="status"
        className="pointer-events-none fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+76px)] z-30 flex justify-center px-4 md:bottom-6"
      >
        {message && (
          <div className="pointer-events-auto flex min-h-12 items-center gap-2 rounded-xl bg-[#26282c] pr-2 pl-4 text-white shadow-lg">
            <span className="py-2 pr-2 text-sm">{message.message}</span>
            {message.undo && (
              <button
                type="button"
                className="min-h-11 rounded-lg px-3 text-sm font-semibold text-[#8cc0f8]"
                onClick={() => {
                  message.undo?.();
                  set({ toast: null });
                }}
              >
                Undo
              </button>
            )}
          </div>
        )}
      </div>
    </>
  );
}
