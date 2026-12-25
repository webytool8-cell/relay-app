"use client";

import { CalendarClock, CalendarPlus, Check, CircleSlash, RotateCcw, Trash2 } from "lucide-react";
import { type FormEvent, useState } from "react";
import { deleteRow, markFollowup, moveTask, rescheduleFollowup } from "@/lib/actions";
import { formatDay, formatTime, shift, toDay } from "@/lib/dates";
import { giveFile } from "@/lib/device";
import { followupToIcs } from "@/lib/ics";
import { allClients } from "@/lib/logic";
import {
  type Category,
  CATEGORY_OPTIONS,
  type Client,
  type Followup,
  FOLLOWUP_KIND_LABEL,
  FOLLOWUP_KIND_OPTIONS,
  FOLLOWUP_STATUS_LABEL,
  type FollowupKind,
  GOAL_OPTIONS,
  type Priority,
  PRIORITY_OPTIONS,
  SITUATION_OPTIONS,
  type Task,
  TASK_STATUS_OPTIONS,
  type TaskStatus,
} from "@/lib/model";
import { MAX_NAME, MAX_TEXT, nameError, textError } from "@/lib/privacy";
import { newId, save, useClientTitle, useDb, useToday } from "@/lib/store";
import { closeSheet, openSheet, toast } from "./overlay";
import { Button, Field, Pills, Select, Sheet } from "./ui";

const PRIVACY_HINT = "No dates of birth, contact details or diagnoses.";

const submit = (run: () => void) => (event: FormEvent) => {
  event.preventDefault();
  run();
};

function ClientSelect({ value, onChange }: { value: string; onChange: (id: string) => void }) {
  const title = useClientTitle();
  const clients = allClients(useDb()).filter((c) => c.active || c.id === value);
  return (
    <Field label="Client">
      <Select
        required
        value={value}
        onChange={onChange}
        options={[
          ...(value ? [] : [{ value: "", label: "Choose a client" }]),
          ...clients.map((c) => ({ value: c.id, label: title(c.id) })),
        ]}
      />
    </Field>
  );
}

function DatePicker({ label, value, onChange }: { label: string; value: string; onChange: (day: string) => void }) {
  const today = useToday();
  const quick = [
    { value: today, label: "Today" },
    { value: shift(today, 1), label: "Tomorrow" },
    { value: shift(today, 3), label: "3 days" },
    { value: shift(today, 7), label: "1 week" },
  ];
  return (
    <div className="space-y-2">
      <Field label={label}>
        <input type="date" required className="field" value={value} onChange={(e) => onChange(e.target.value)} />
      </Field>
      <Pills label={`${label} shortcuts`} options={quick} value={value} onChange={onChange} wrap />
    </div>
  );
}

const TASK_IDEAS = [
  "Collect documents",
  "Submit application",
  "Check application status",
  "Schedule appointment",
  "Complete recertification",
  "Make referral",
];

export function TaskSheet({ task, clientId }: { task?: Task; clientId?: string }) {
  const [client, setClient] = useState(task?.clientId ?? clientId ?? "");
  const [description, setDescription] = useState(task?.description ?? "");
  const [category, setCategory] = useState<Category>(task?.category ?? "housing");
  const [priority, setPriority] = useState<Priority>(task?.priority ?? "medium");
  const [dueDate, setDueDate] = useState(task?.dueDate ?? toDay(new Date()));
  const [status, setStatus] = useState<TaskStatus>(task?.status ?? "not_started");
  const [error, setError] = useState<string | null>(null);

  const onSubmit = submit(() => {
    const problem = textError(description);
    setError(problem);
    if (problem) return;
    const now = new Date().toISOString();
    save("tasks", {
      id: task?.id ?? newId(),
      clientId: client,
      description: description.trim(),
      category,
      priority,
      dueDate,
      status,
      createdAt: task?.createdAt ?? now,
      completedAt: status === "completed" ? (task?.completedAt ?? now) : null,
    });
    closeSheet();
    toast(task ? "Task saved" : "Task added");
  });

  return (
    <Sheet title={task ? "Edit task" : "Add task"} onClose={closeSheet}>
      <form onSubmit={onSubmit} className="space-y-4">
        <ClientSelect value={client} onChange={setClient} />
        <Field label="Task" error={error} hint={PRIVACY_HINT}>
          <input
            className="field"
            value={description}
            maxLength={MAX_TEXT}
            required
            autoComplete="off"
            onChange={(e) => {
              setDescription(e.target.value);
              setError(null);
            }}
          />
        </Field>
        {!task && !description && (
          <Pills
            label="Common tasks"
            options={TASK_IDEAS.map((idea) => ({ value: idea, label: idea }))}
            value={null}
            onChange={setDescription}
            wrap
          />
        )}
        <DatePicker label="Due date" value={dueDate} onChange={setDueDate} />
        <div>
          <p className="mb-1 text-sm font-medium">Priority</p>
          <Pills label="Priority" options={PRIORITY_OPTIONS} value={priority} onChange={setPriority} wrap />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Category">
            <Select value={category} onChange={setCategory} options={CATEGORY_OPTIONS} />
          </Field>
          <Field label="Status">
            <Select value={status} onChange={setStatus} options={TASK_STATUS_OPTIONS} />
          </Field>
        </div>
        {task && <p className="text-sm text-muted">Created {formatDay(toDay(new Date(task.createdAt)), "MMM d, yyyy")}</p>}
        <Button type="submit" kind="primary" className="w-full">
          {task ? "Save changes" : "Add task"}
        </Button>
        {task && (
          <Button kind="danger" icon={Trash2} className="w-full" onClick={() => deleteRow("tasks", task.id, "Task deleted")}>
            Delete task
          </Button>
        )}
      </form>
    </Sheet>
  );
}

export function FollowupSheet({ followup, clientId, date }: { followup?: Followup; clientId?: string; date?: string }) {
  const title = useClientTitle();
  const [client, setClient] = useState(followup?.clientId ?? clientId ?? "");
  const [kind, setKind] = useState<FollowupKind>(followup?.kind ?? "followup");
  const [category, setCategory] = useState<Category>(followup?.category ?? "general");
  const [day, setDay] = useState(followup?.date ?? date ?? shift(toDay(new Date()), 7));
  const [time, setTime] = useState(followup?.time ?? "10:00");

  const onSubmit = submit(() => {
    save("followups", {
      id: followup?.id ?? newId(),
      clientId: client,
      kind,
      category,
      date: day,
      time,
      status: followup?.status ?? "pending",
      resolvedAt: followup?.resolvedAt ?? null,
    });
    closeSheet();
    toast(followup ? "Saved" : `${FOLLOWUP_KIND_LABEL[kind]} scheduled`);
  });
  const act = (run: () => void) => () => {
    closeSheet();
    run();
  };

  return (
    <Sheet title={followup ? FOLLOWUP_KIND_LABEL[followup.kind] : "Schedule follow-up"} onClose={closeSheet}>
      {followup && (
        <>
          <p className="text-muted">
            {title(followup.clientId)} · {formatDay(followup.date)} at {formatTime(followup.time)} ·{" "}
            <strong className="font-medium text-ink">{FOLLOWUP_STATUS_LABEL[followup.status]}</strong>
          </p>
          <div className="grid grid-cols-2 gap-2">
            {followup.status === "pending" ? (
              <>
                <Button icon={Check} onClick={act(() => markFollowup(followup, "completed"))}>
                  Completed
                </Button>
                <Button icon={CircleSlash} onClick={act(() => markFollowup(followup, "missed"))}>
                  Missed
                </Button>
              </>
            ) : (
              <Button icon={RotateCcw} onClick={act(() => markFollowup(followup, "pending"))}>
                Pending
              </Button>
            )}
            {(followup.status === "pending" || followup.status === "missed") && (
              <Button icon={CalendarClock} onClick={() => openSheet({ kind: "reschedule", followup })}>
                Reschedule
              </Button>
            )}
            {followup.status === "pending" && (
              <Button
                icon={CalendarPlus}
                onClick={() => void giveFile("follow-up.ics", "text/calendar", followupToIcs(followup))}
              >
                To calendar
              </Button>
            )}
          </div>
        </>
      )}
      <form onSubmit={onSubmit} className="space-y-4">
        <ClientSelect value={client} onChange={setClient} />
        <Pills label="Type" options={FOLLOWUP_KIND_OPTIONS} value={kind} onChange={setKind} wrap />
        <DatePicker label="Date" value={day} onChange={setDay} />
        <div className="grid grid-cols-2 gap-3">
          <Field label="Time">
            <input type="time" required className="field" value={time} onChange={(e) => setTime(e.target.value)} />
          </Field>
          <Field label="About">
            <Select value={category} onChange={setCategory} options={CATEGORY_OPTIONS} />
          </Field>
        </div>
        <Button type="submit" kind="primary" className="w-full">
          {followup ? "Save changes" : "Schedule"}
        </Button>
        {followup && (
          <Button
            kind="danger"
            icon={Trash2}
            className="w-full"
            onClick={() => deleteRow("followups", followup.id, "Follow-up deleted")}
          >
            Delete
          </Button>
        )}
      </form>
    </Sheet>
  );
}

export function RescheduleSheet({ target }: { target: { task: Task } | { followup: Followup } }) {
  const title = useClientTitle();
  const today = useToday();
  const [day, setDay] = useState(shift(today, 1));
  const [time, setTime] = useState("followup" in target ? target.followup.time : "");
  const row = "task" in target ? target.task : target.followup;
  const what = "task" in target ? target.task.description : FOLLOWUP_KIND_LABEL[target.followup.kind];
  return (
    <Sheet title="Reschedule" onClose={closeSheet}>
      <form
        className="space-y-4"
        onSubmit={submit(() => {
          closeSheet();
          if ("task" in target) moveTask(target.task, day);
          else rescheduleFollowup(target.followup, day, time);
        })}
      >
        <p className="text-muted">
          {title(row.clientId)} · {what}
        </p>
        <DatePicker label="New date" value={day} onChange={setDay} />
        {"followup" in target && (
          <Field label="Time">
            <input type="time" required className="field" value={time} onChange={(e) => setTime(e.target.value)} />
          </Field>
        )}
        <Button type="submit" kind="primary" className="w-full">
          Reschedule
        </Button>
      </form>
    </Sheet>
  );
}

export function ClientSheet({ client }: { client: Client }) {
  const title = useClientTitle();
  const [draft, setDraft] = useState(client);
  const [error, setError] = useState<string | null>(null);
  const set = (patch: Partial<Client>) => setDraft({ ...draft, ...patch });
  return (
    <Sheet title={`Edit ${title(client.id)}`} onClose={closeSheet}>
      <form
        className="space-y-4"
        onSubmit={submit(() => {
          const problem = nameError(draft.name);
          setError(problem);
          if (problem) return;
          save("clients", { ...draft, name: draft.name.trim() });
          closeSheet();
          toast("Client saved");
        })}
      >
        <Field label="Name (optional)" error={error}>
          <input
            className="field"
            autoComplete="off"
            maxLength={MAX_NAME}
            value={draft.name}
            onChange={(e) => {
              set({ name: e.target.value });
              setError(null);
            }}
          />
        </Field>
        <div>
          <p className="mb-1 text-sm font-medium">Status</p>
          <Pills
            label="Status"
            options={[
              { value: "active", label: "Active" },
              { value: "inactive", label: "Inactive" },
            ]}
            value={draft.active ? "active" : "inactive"}
            onChange={(v) => set({ active: v === "active" })}
            wrap
          />
        </div>
        <Field label="Current situation">
          <Select value={draft.situation} onChange={(situation) => set({ situation })} options={SITUATION_OPTIONS} />
        </Field>
        <Field label="Primary goal">
          <Select value={draft.goal} onChange={(goal) => set({ goal })} options={GOAL_OPTIONS} />
        </Field>
        <div>
          <p className="mb-1 text-sm font-medium">Priority</p>
          <Pills label="Priority" options={PRIORITY_OPTIONS} value={draft.priority} onChange={(priority) => set({ priority })} wrap />
        </div>
        <Field label="Attention indicator" hint="Automatic uses deadlines, follow-ups and recent activity.">
          <Select
            value={draft.attentionOverride ?? "auto"}
            onChange={(v) => set({ attentionOverride: v === "auto" ? null : v })}
            options={[
              { value: "auto", label: "Automatic" },
              { value: "green", label: "Green: up to date" },
              { value: "yellow", label: "Yellow: attention needed" },
              { value: "red", label: "Red: urgent action" },
            ]}
          />
        </Field>
        <Button type="submit" kind="primary" className="w-full">
          Save changes
        </Button>
      </form>
    </Sheet>
  );
}

export function ChecklistItemSheet({ clientId, category: initial }: { clientId: string; category?: Category }) {
  const title = useClientTitle();
  const [label, setLabel] = useState("");
  const [category, setCategory] = useState<Category>(initial ?? "general");
  const [error, setError] = useState<string | null>(null);
  return (
    <Sheet title="Add checklist item" onClose={closeSheet}>
      <form
        className="space-y-4"
        onSubmit={submit(() => {
          const problem = textError(label);
          setError(problem);
          if (problem) return;
          save("assessments", {
            id: `${clientId}.custom.${newId()}`,
            clientId,
            category,
            item: label.trim(),
            custom: true,
            status: "not_started",
          });
          closeSheet();
          toast("Item added");
        })}
      >
        <Field label="Item" error={error} hint={PRIVACY_HINT}>
          <input
            className="field"
            required
            autoComplete="off"
            maxLength={MAX_TEXT}
            value={label}
            onChange={(e) => {
              setLabel(e.target.value);
              setError(null);
            }}
          />
        </Field>
        <Field label="Category">
          <Select value={category} onChange={setCategory} options={CATEGORY_OPTIONS} />
        </Field>
        <Button type="submit" kind="primary" className="w-full">
          Add to {title(clientId)}
        </Button>
      </form>
    </Sheet>
  );
}
