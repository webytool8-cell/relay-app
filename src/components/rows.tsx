"use client";

import { clsx } from "clsx";
import { CalendarClock, Check, ChevronDown, ChevronRight, Trash2 } from "lucide-react";
import { deleteRow, markFollowup, setItemStatus, toggleTask } from "@/lib/actions";
import { formatTime, relativeDay } from "@/lib/dates";
import { type ChecklistItem, type FlaggedClient, isOverdue } from "@/lib/logic";
import {
  CATEGORY_LABEL,
  type Followup,
  FOLLOWUP_KIND_LABEL,
  FOLLOWUP_STATUS_LABEL,
  ITEM_STATUS_OPTIONS,
  type ItemStatus,
  type Task,
  TASK_STATUS_LABEL,
} from "@/lib/model";
import { useClientTitle, useToday } from "@/lib/store";
import { openSheet } from "./overlay";
import { AttentionBadge, IconButton, Link, PriorityTag, Select } from "./ui";

function CheckCircle({ checked, label, onClick }: { checked: boolean; label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      onClick={onClick}
      className="grid size-12 shrink-0 place-items-center"
    >
      <span
        className={clsx(
          "grid size-6 place-items-center rounded-full border-2",
          checked ? "border-accent bg-accent text-white" : "border-control",
        )}
      >
        {checked && <Check size={15} strokeWidth={3} aria-hidden />}
      </span>
    </button>
  );
}

const rowClass = "flex items-center border-line not-last:border-b";

export function TaskRow({ task, hideClient }: { task: Task; hideClient?: boolean }) {
  const today = useToday();
  const title = useClientTitle();
  const done = task.status === "completed";
  const overdue = isOverdue(task, today);
  return (
    <li className={rowClass}>
      <CheckCircle checked={done} label={`Complete: ${task.description}`} onClick={() => toggleTask(task)} />
      <button
        type="button"
        onClick={() => openSheet({ kind: "task", task })}
        className="min-h-16 min-w-0 flex-1 py-2.5 text-left"
      >
        <span className={clsx("block leading-snug font-medium break-words", done && "text-muted line-through")}>
          {task.description}
        </span>
        <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted">
          {!hideClient && <span className="text-ink">{title(task.clientId)}</span>}
          <span className={clsx(overdue && "font-medium text-crit-ink")}>
            {overdue ? "Overdue · " : ""}
            {relativeDay(task.dueDate, today)}
          </span>
          <PriorityTag priority={task.priority} />
          <span>{TASK_STATUS_LABEL[task.status]}</span>
        </span>
      </button>
      {!done && (
        <IconButton
          icon={CalendarClock}
          label={`Reschedule: ${task.description}`}
          onClick={() => openSheet({ kind: "reschedule", task })}
        />
      )}
    </li>
  );
}

export function FollowupRow({ followup, hideClient, hideDate }: { followup: Followup; hideClient?: boolean; hideDate?: boolean }) {
  const today = useToday();
  const title = useClientTitle();
  const pending = followup.status === "pending";
  const late = pending && followup.date < today;
  const kind = FOLLOWUP_KIND_LABEL[followup.kind];
  return (
    <li className={rowClass}>
      <CheckCircle
        checked={followup.status === "completed"}
        label={`Complete: ${kind}, ${title(followup.clientId)}`}
        onClick={() => markFollowup(followup, followup.status === "completed" ? "pending" : "completed")}
      />
      <button
        type="button"
        onClick={() => openSheet({ kind: "followup", followup })}
        className="flex min-h-16 min-w-0 flex-1 items-center gap-2 py-2.5 pr-3 text-left"
      >
        <span className="min-w-0 flex-1">
          <span className="block font-medium">{hideClient ? kind : `${title(followup.clientId)} · ${kind}`}</span>
          <span className="mt-0.5 block text-sm text-muted">
            <span className={clsx(late && "font-medium text-crit-ink")}>
              {late && "Past due · "}
              {!hideDate && `${relativeDay(followup.date, today)}, `}
              {formatTime(followup.time)}
            </span>
            {" · "}
            {CATEGORY_LABEL[followup.category]}
          </span>
        </span>
        <span
          className={clsx(
            "rounded-md px-1.5 py-0.5 text-xs font-medium",
            followup.status === "missed" ? "bg-crit-soft text-crit-ink" : "bg-bg text-muted",
          )}
        >
          {FOLLOWUP_STATUS_LABEL[followup.status]}
        </span>
      </button>
    </li>
  );
}

const SHORT_STATUS: Record<ItemStatus, string> = {
  not_started: "Not started",
  in_progress: "In progress",
  completed: "Completed",
  awaiting: "Awaiting",
  not_applicable: "N/A",
};

export function ChecklistRow({ client, item }: { client: string; item: ChecklistItem }) {
  const done = item.status === "completed";
  return (
    <li className={clsx(rowClass, "pr-3")}>
      <CheckCircle
        checked={done}
        label={`Complete: ${item.label}`}
        onClick={() => setItemStatus(client, item, done ? "not_started" : "completed")}
      />
      <span
        className={clsx("min-w-0 flex-1 py-3 pr-2 leading-snug break-words", item.status === "not_applicable" && "text-muted")}
      >
        {item.label}
      </span>
      {/* A short label over a native picker, which lists the full names. */}
      <span
        className={clsx(
          "relative my-1 flex min-h-12 w-32 shrink-0 items-center justify-between rounded-lg border border-line pr-2 pl-3 text-sm has-focus-visible:outline-2 has-focus-visible:outline-accent",
          item.status === "not_started" || item.status === "not_applicable" ? "text-muted" : "bg-accent-soft",
        )}
      >
        <span aria-hidden>{SHORT_STATUS[item.status]}</span>
        <ChevronDown size={16} className="text-muted" aria-hidden />
        <Select
          aria-label={`Status: ${item.label}`}
          value={item.status}
          options={ITEM_STATUS_OPTIONS}
          onChange={(status) => setItemStatus(client, item, status)}
          className="absolute inset-0 w-full bg-card text-base text-ink opacity-0"
        />
      </span>
      {item.custom && (
        <IconButton
          icon={Trash2}
          label={`Delete: ${item.label}`}
          onClick={() => deleteRow("assessments", item.id, "Item deleted")}
        />
      )}
    </li>
  );
}

export function AttentionRow({ client, attention }: FlaggedClient) {
  const title = useClientTitle();
  return (
    <li className={rowClass}>
      <Link to={`/clients/${client.id}`} className="flex min-h-16 min-w-0 flex-1 items-center gap-2 py-2.5 pr-3 pl-4">
        <span className="min-w-0 flex-1">
          <span className="block font-medium">{title(client.id)}</span>
          <span className="block text-sm text-muted">
            {attention.overridden ? "Set manually" : attention.reasons.join(", ")}
          </span>
        </span>
        <AttentionBadge level={attention.level} />
        <ChevronRight size={18} className="shrink-0 text-muted" aria-hidden />
      </Link>
    </li>
  );
}
