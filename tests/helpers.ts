import { type Changes, type Client, type Followup, newClient, type Task } from "../src/lib/model";

export const NOW = "2026-12-22T15:00:00.000Z";
export const TODAY = "2026-12-22"; // A Tuesday.

export const client = (over: Partial<Client> = {}): Client => ({ ...newClient("C004", NOW), ...over });
export const task = (over: Partial<Task> = {}): Task => ({
  id: "t1",
  clientId: "C004",
  description: "Collect documents",
  category: "housing",
  priority: "medium",
  createdAt: NOW,
  dueDate: "2027-01-20",
  status: "not_started",
  completedAt: null,
  updatedAt: NOW,
  ...over,
});
export const followup = (over: Partial<Followup> = {}): Followup => ({
  id: "f1",
  clientId: "C004",
  date: "2027-01-20",
  time: "10:00",
  kind: "followup",
  category: "general",
  status: "pending",
  resolvedAt: null,
  updatedAt: NOW,
  ...over,
});
export const changes = (over: Partial<Changes> = {}): Changes => ({
  clients: [],
  assessments: [],
  tasks: [],
  followups: [],
  reviews: [],
  ...over,
});
