import { differenceInCalendarDays, parseISO } from "date-fns";
import { type Day, dayOf, shift, weekStartOf } from "./dates";
import {
  type Assessment,
  assessmentId,
  type Attention,
  CATEGORIES,
  type Category,
  type Client,
  type Db,
  type Followup,
  type ItemStatus,
  type Review,
  type Task,
  TEMPLATE,
} from "./model";

/**
 * Everything the app calculates, as pure functions of the stored rows. Nothing
 * here is saved, so dashboard numbers and flags can never go stale.
 */

const live = <T extends { deleted?: boolean }>(table: Record<string, T>): T[] =>
  Object.values(table).filter((row) => !row.deleted);

const PRIORITY_RANK = { urgent: 0, high: 1, medium: 2, low: 3 };

/* ---------- Lists ---------- */

export const allClients = (db: Db): Client[] =>
  live(db.clients).sort((a, b) => a.id.localeCompare(b.id, undefined, { numeric: true }));

export const allTasks = (db: Db): Task[] =>
  live(db.tasks).sort(
    (a, b) =>
      a.dueDate.localeCompare(b.dueDate) ||
      PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] ||
      a.id.localeCompare(b.id),
  );

export const allFollowups = (db: Db): Followup[] =>
  live(db.followups).sort((a, b) => `${a.date}${a.time}${a.id}`.localeCompare(`${b.date}${b.time}${b.id}`));

/* ---------- Tasks ---------- */

export const isOpen = (task: Task) => task.status !== "completed";
export const isOverdue = (task: Task, today: Day) => isOpen(task) && task.dueDate < today;
export const isHigh = (task: Task) => task.priority === "high" || task.priority === "urgent";

export const TASK_FILTERS = {
  today: "Due today",
  week: "This week",
  overdue: "Overdue",
  high: "High priority",
  completed: "Completed",
  all: "All",
} as const;
export type TaskFilter = keyof typeof TASK_FILTERS;

export function filterTasks(tasks: Task[], filter: TaskFilter, today: Day): Task[] {
  const weekStart = weekStartOf(today);
  const weekEnd = shift(weekStart, 6);
  switch (filter) {
    case "today":
      return tasks.filter((t) => isOpen(t) && t.dueDate === today);
    case "week":
      return tasks.filter((t) => isOpen(t) && t.dueDate >= weekStart && t.dueDate <= weekEnd);
    case "overdue":
      return tasks.filter((t) => isOverdue(t, today));
    case "high":
      return tasks.filter((t) => isOpen(t) && isHigh(t));
    case "completed":
      return tasks
        .filter((t) => !isOpen(t))
        .sort((a, b) => (b.completedAt ?? "").localeCompare(a.completedAt ?? ""));
    case "all":
      return [...tasks.filter(isOpen), ...tasks.filter((t) => !isOpen(t))];
  }
}

/** Overdue, due today, or urgent. */
export const todaysPriorities = (db: Db, today: Day): Task[] =>
  allTasks(db).filter((t) => isOpen(t) && (t.dueDate <= today || t.priority === "urgent"));

/* ---------- Checklist and progress ---------- */

export interface ChecklistItem {
  id: string;
  category: Category;
  label: string;
  status: ItemStatus;
  custom: boolean;
  application: boolean;
}

/** The standard checklist with this client's saved statuses and custom items. */
export function checklist(db: Db, client: string): ChecklistItem[] {
  const standard = TEMPLATE.map((t): ChecklistItem => {
    const id = assessmentId(client, t);
    const row = db.assessments[id];
    return {
      id,
      category: t.category,
      label: t.label,
      application: t.application,
      custom: false,
      status: row && !row.deleted ? row.status : "not_started",
    };
  });
  const custom = live(db.assessments)
    .filter((row) => row.custom && row.clientId === client)
    .sort((a, b) => a.id.localeCompare(b.id))
    .map(
      (row): ChecklistItem => ({
        id: row.id,
        category: row.category,
        label: row.item,
        application: false,
        custom: true,
        status: row.status,
      }),
    );
  return [...standard, ...custom];
}

/** Completed ÷ applicable, as a whole percentage. Null if nothing applies. */
export function percent(items: Pick<ChecklistItem, "status">[]): number | null {
  const applicable = items.filter((i) => i.status !== "not_applicable");
  if (!applicable.length) return null;
  const done = applicable.filter((i) => i.status === "completed").length;
  // Round down so 100% always means finished.
  return Math.floor((done / applicable.length) * 100);
}

export interface Progress {
  overall: number | null;
  byCategory: Record<Category, number | null>;
}
export function progress(items: ChecklistItem[]): Progress {
  const byCategory = {} as Record<Category, number | null>;
  for (const c of CATEGORIES) byCategory[c] = percent(items.filter((i) => i.category === c));
  return { overall: percent(items), byCategory };
}

const APPLICATION_IDS = new Set(TEMPLATE.filter((t) => t.application).map((t) => `${t.category}.${t.key}`));
const isApplication = (row: Assessment) => APPLICATION_IDS.has(row.id.slice(row.clientId.length + 1));

/** Applications under way or awaiting a response, for active clients. */
export const pendingApplications = (db: Db): Assessment[] =>
  live(db.assessments).filter(
    (row) =>
      isApplication(row) &&
      (row.status === "in_progress" || row.status === "awaiting") &&
      db.clients[row.clientId]?.active,
  );

/* ---------- Follow-ups ---------- */

export const clientFollowups = (db: Db, client: string) => allFollowups(db).filter((f) => f.clientId === client);

export const nextFollowup = (db: Db, client: string): Followup | null =>
  clientFollowups(db, client).find((f) => f.status === "pending") ?? null;

export const lastFollowup = (db: Db, client: string): Followup | null =>
  clientFollowups(db, client).findLast((f) => f.status === "completed") ?? null;

export const followupsDue = (db: Db, today: Day) =>
  allFollowups(db).filter((f) => f.status === "pending" && f.date <= today);

/** Missed, with nothing since: no later follow-up completed or booked. */
export function unresolvedMissed(followups: Followup[]): Followup[] {
  return followups.filter(
    (missed) =>
      missed.status === "missed" &&
      !followups.some(
        (f) =>
          f.clientId === missed.clientId &&
          (f.status === "completed" || f.status === "pending") &&
          `${f.date}${f.time}` > `${missed.date}${missed.time}`,
      ),
  );
}

/* ---------- Activity and attention ---------- */

/** Time of the most recent edit to a client or anything linked to them. */
export function lastActivity(db: Db, client: string): string | null {
  let latest = db.clients[client]?.updatedAt ?? "";
  for (const table of [db.assessments, db.tasks, db.followups]) {
    for (const row of Object.values(table)) {
      if (row.clientId === client && row.updatedAt > latest) latest = row.updatedAt;
    }
  }
  return latest > "1971" ? latest : null;
}

export const STALE_DAYS = 14;
export const DEADLINE_DAYS = 2;

export interface AttentionResult {
  level: Attention;
  suggested: Attention;
  overridden: boolean;
  /** Plain-language explanation, most serious first. */
  reasons: string[];
  flags: { overdueTasks: boolean; missedFollowups: boolean; inactive: boolean; highPriority: boolean };
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/**
 * Suggests which clients need the case manager's attention, based only on
 * outstanding work. It says nothing about eligibility, housing priority or
 * access to services, and a manual override always wins.
 */
export function attention(db: Db, client: Client, today: Day): AttentionResult {
  const open = allTasks(db).filter((t) => t.clientId === client.id && isOpen(t));
  const followups = clientFollowups(db, client.id);
  const pending = followups.filter((f) => f.status === "pending");

  const overdue = open.filter((t) => t.dueDate < today).length;
  const missed = unresolvedMissed(followups).length;
  const pastFollowups = pending.filter((f) => f.date < today).length;
  const urgent = open.filter((t) => t.priority === "urgent").length;

  const red = [
    overdue && plural(overdue, "overdue task"),
    missed && plural(missed, "missed follow-up"),
    pastFollowups && plural(pastFollowups, "follow-up past due", "follow-ups past due"),
    urgent && plural(urgent, "urgent task"),
  ].filter((r): r is string => !!r);

  const high = open.filter((t) => t.priority === "high").length;
  const soon = open.filter((t) => t.dueDate >= today && t.dueDate <= shift(today, DEADLINE_DAYS)).length;
  const followupToday = pending.filter((f) => f.date === today).length;
  const since = dayOf(lastActivity(db, client.id) ?? client.createdAt);
  const idle = differenceInCalendarDays(parseISO(today), parseISO(since));
  const inactive = idle >= STALE_DAYS;

  const yellow = [
    high && plural(high, "high-priority task"),
    soon && `${plural(soon, "task")} due soon`,
    followupToday && "follow-up today",
    inactive && `no update in ${idle} days`,
  ].filter((r): r is string => !!r);

  const suggested: Attention = red.length ? "red" : yellow.length ? "yellow" : "green";
  return {
    level: client.attentionOverride ?? suggested,
    suggested,
    overridden: client.attentionOverride !== null,
    reasons: [...red, ...yellow],
    flags: {
      overdueTasks: overdue > 0,
      missedFollowups: missed > 0,
      inactive,
      highPriority: high + urgent > 0,
    },
  };
}

export interface FlaggedClient {
  client: Client;
  attention: AttentionResult;
}
/** Active clients with their attention level, most serious first. */
export function rankedClients(db: Db, today: Day): FlaggedClient[] {
  const rank = { red: 0, yellow: 1, green: 2 };
  return allClients(db)
    .filter((c) => c.active)
    .map((client) => ({ client, attention: attention(db, client, today) }))
    .sort((a, b) => rank[a.attention.level] - rank[b.attention.level]);
}

/* ---------- Dashboard ---------- */

export function dashboardStats(db: Db, today: Day) {
  const tasks = allTasks(db);
  const ranked = rankedClients(db, today);
  return {
    activeClients: ranked.length,
    followupsDue: followupsDue(db, today).length,
    overdueTasks: tasks.filter((t) => isOverdue(t, today)).length,
    pendingApplications: pendingApplications(db).length,
    completedThisMonth: tasks.filter((t) => t.completedAt && dayOf(t.completedAt).slice(0, 7) === today.slice(0, 7))
      .length,
    needAttention: ranked.filter((r) => r.attention.level !== "green").length,
  };
}

/* ---------- Weekly review ---------- */

export type WeekActivity = Pick<
  Review,
  "tasksCompleted" | "assessmentsUpdated" | "followupsCompleted" | "applicationsProgressed" | "outstandingTasks"
>;

/** Activity from Monday to Sunday of the given week. */
export function weekActivity(db: Db, weekStart: Day): WeekActivity {
  const end = shift(weekStart, 6);
  const within = (timestamp: string | null) => {
    if (!timestamp) return false;
    const day = dayOf(timestamp);
    return day >= weekStart && day <= end;
  };
  const tasks = allTasks(db);
  const updated = live(db.assessments).filter((a) => within(a.updatedAt));
  return {
    tasksCompleted: tasks.filter((t) => within(t.completedAt)).length,
    assessmentsUpdated: updated.length,
    followupsCompleted: allFollowups(db).filter((f) => f.status === "completed" && within(f.resolvedAt)).length,
    applicationsProgressed: updated.filter(
      (a) => isApplication(a) && a.status !== "not_started" && a.status !== "not_applicable",
    ).length,
    outstandingTasks: tasks.filter(isOpen).length,
  };
}

export const reviewId = (weekStart: Day) => `R${weekStart}`;
