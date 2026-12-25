"use client";

import { closeSheet, toast } from "@/components/overlay";
import { formatDay } from "./dates";
import type { Client, Followup, FollowupStatus, ItemStatus, Task } from "./model";
import type { ChecklistItem } from "./logic";
import { getDb, newId, remove, save } from "./store";

/** The edits shared by several screens, each with an Undo where it matters. */

export function toggleTask(task: Task) {
  if (task.status === "completed") {
    save("tasks", { ...task, status: "in_progress", completedAt: null });
    return;
  }
  save("tasks", { ...task, status: "completed", completedAt: new Date().toISOString() });
  toast("Task completed", () => save("tasks", task));
}

export function moveTask(task: Task, dueDate: string) {
  save("tasks", { ...task, dueDate });
  toast(`Moved to ${formatDay(dueDate)}`, () => save("tasks", task));
}

export function markFollowup(followup: Followup, status: Exclude<FollowupStatus, "rescheduled">) {
  save("followups", {
    ...followup,
    status,
    resolvedAt: status === "pending" ? null : new Date().toISOString(),
  });
  if (status !== "pending") toast(`Marked ${status}`, () => save("followups", followup));
}

/** Keeps the original as a "Rescheduled" record and books a new one. */
export function rescheduleFollowup(followup: Followup, date: string, time: string) {
  const id = newId();
  save("followups", { ...followup, status: "rescheduled", resolvedAt: new Date().toISOString() });
  save("followups", { ...followup, id, date, time, status: "pending", resolvedAt: null });
  toast(`Rescheduled to ${formatDay(date)}`, () => {
    remove("followups", id);
    save("followups", followup);
  });
}

export function setItemStatus(client: string, item: ChecklistItem, status: ItemStatus) {
  save("assessments", {
    id: item.id,
    clientId: client,
    category: item.category,
    item: item.label,
    custom: item.custom,
    status,
  });
}

export function deleteRow(table: "tasks" | "followups" | "assessments", id: string, message: string) {
  const before = getDb()[table][id];
  remove(table, id);
  closeSheet();
  toast(message, () => save(table, { ...before, deleted: undefined } as never));
}

/** Records that nothing changed but the client was looked at. */
export function logCheckIn(client: Client) {
  save("clients", client);
  toast("Check-in recorded");
}
