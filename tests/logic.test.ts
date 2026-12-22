import { describe, expect, it } from "vitest";
import {
  attention,
  checklist,
  dashboardStats,
  filterTasks,
  nextFollowup,
  percent,
  progress,
  weekActivity,
} from "../src/lib/logic";
import { applyRemote } from "../src/lib/merge";
import { type Changes, emptyDb, type ItemStatus, seedDb } from "../src/lib/model";
import { changes, client, followup, NOW, task, TODAY } from "./helpers";

const dbWith = (rows: Partial<Changes>) => applyRemote(emptyDb(), changes(rows), new Set());
const item = (key: string, status: ItemStatus, category = "housing" as const) => ({
  id: `C004.${category}.${key}`,
  clientId: "C004",
  category,
  item: key,
  custom: false,
  status,
  updatedAt: NOW,
});

describe("progress", () => {
  it("ignores Not Applicable items", () => {
    const s = (...all: ItemStatus[]) => all.map((status) => ({ status }));
    expect(percent(s("completed", "in_progress", "not_applicable"))).toBe(50);
    expect(percent(s("completed", "not_applicable"))).toBe(100);
    expect(percent(s("awaiting", "not_started"))).toBe(0);
    expect(percent(s("not_applicable"))).toBeNull();
  });
  it("tracks categories independently from saved rows", () => {
    const db = dbWith({ clients: [client()], assessments: [item("cityfheps", "completed"), item("search", "not_applicable")] });
    const result = progress(checklist(db, "C004"));
    expect(result.byCategory.housing).toBe(16); // 1 of 6
    expect(result.byCategory.benefits).toBe(0);
  });
});

describe("attention", () => {
  const level = (rows: Partial<Changes>, over = {}) => {
    const c = client(over);
    return attention(dbWith({ clients: [c], ...rows }), c, TODAY);
  };
  it("is green with nothing outstanding", () => expect(level({}).level).toBe("green"));
  it("is red for overdue tasks, but not completed ones", () => {
    expect(level({ tasks: [task({ dueDate: "2026-12-21" })] }).level).toBe("red");
    expect(level({ tasks: [task({ dueDate: "2026-12-21", status: "completed" })] }).level).toBe("green");
  });
  it("is red for a missed follow-up until another is booked after it", () => {
    const missed = followup({ status: "missed", date: "2026-12-20" });
    expect(level({ followups: [missed] }).level).toBe("red");
    expect(level({ followups: [missed, followup({ id: "f2" })] }).level).toBe("green");
  });
  it("is yellow for deadlines soon and high priority", () => {
    expect(level({ tasks: [task({ dueDate: "2026-12-24" })] }).level).toBe("yellow");
    expect(level({ tasks: [task({ dueDate: "2026-12-25" })] }).level).toBe("green");
    expect(level({ tasks: [task({ priority: "high" })] }).level).toBe("yellow");
  });
  it("is yellow after 14 days without an update", () => {
    const old = (d: string) => ({ updatedAt: `2026-12-${d}T15:00:00.000Z`, createdAt: "2026-11-01T15:00:00.000Z" });
    expect(level({}, old("08")).flags.inactive).toBe(true);
    expect(level({}, old("09")).level).toBe("green");
  });
  it("respects a manual override and keeps the suggestion", () => {
    const result = level({ tasks: [task({ dueDate: "2026-12-01" })] }, { attentionOverride: "green" });
    expect(result).toMatchObject({ level: "green", suggested: "red", overridden: true });
  });
});

it("starts with 25 active clients and nothing flagged", () => {
  expect(dashboardStats(seedDb(NOW), TODAY)).toEqual({
    activeClients: 25,
    followupsDue: 0,
    overdueTasks: 0,
    pendingApplications: 0,
    completedThisMonth: 0,
    needAttention: 0,
  });
});

it("filters tasks", () => {
  const tasks = [
    task({ id: "late", dueDate: "2026-12-21" }),
    task({ id: "today", dueDate: TODAY }),
    task({ id: "sunday", dueDate: "2026-12-27", priority: "urgent" }),
    task({ id: "monday", dueDate: "2026-12-28" }),
    task({ id: "done", dueDate: "2026-12-01", status: "completed", completedAt: NOW }),
  ];
  const ids = (f: Parameters<typeof filterTasks>[1]) => filterTasks(tasks, f, TODAY).map((t) => t.id);
  expect(ids("overdue")).toEqual(["late"]);
  expect(ids("today")).toEqual(["today"]);
  expect(ids("week")).toEqual(["late", "today", "sunday"]);
  expect(ids("high")).toEqual(["sunday"]);
  expect(ids("completed")).toEqual(["done"]);
  expect(ids("all")).toHaveLength(5);
});

it("counts weekly activity and pending applications", () => {
  const db = dbWith({
    clients: [client()],
    assessments: [item("cityfheps", "awaiting"), item("search", "in_progress")],
    tasks: [task(), task({ id: "t2", status: "completed", completedAt: NOW })],
    followups: [followup({ status: "completed", resolvedAt: NOW }), followup({ id: "f2" })],
  });
  expect(weekActivity(db, "2026-12-21")).toEqual({
    tasksCompleted: 1,
    assessmentsUpdated: 2,
    followupsCompleted: 1,
    applicationsProgressed: 1,
    outstandingTasks: 1,
  });
  expect(weekActivity(db, "2026-12-14").tasksCompleted).toBe(0);
  expect(dashboardStats(db, TODAY).pendingApplications).toBe(1);
  expect(nextFollowup(db, "C004")?.id).toBe("f2");
});
