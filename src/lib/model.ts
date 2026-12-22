/**
 * The CaseHub data model. Five tables, joined by ID only.
 *
 * PRIVACY: a client's optional name is the only identifying field. There is
 * deliberately nowhere to put a date of birth, contact detail, diagnosis or
 * case note. Situation and goal are fixed lists, and free text is screened by
 * `privacy.ts`. Names live only on the client row and are never copied into
 * notifications or calendar files. Keep it that way when adding fields.
 */

export interface Option<T extends string = string> {
  value: T;
  label: string;
}

const options = <T extends string>(map: Record<T, string>) =>
  (Object.keys(map) as T[]).map((value) => ({ value, label: map[value] }));

export const CATEGORY_LABEL = {
  housing: "Housing",
  benefits: "Benefits",
  documentation: "Documentation",
  employment: "Employment & Education",
  healthcare: "Healthcare & Referrals",
  general: "General Support",
} as const;
export type Category = keyof typeof CATEGORY_LABEL;
export const CATEGORIES = Object.keys(CATEGORY_LABEL) as Category[];
export const CATEGORY_OPTIONS = options<Category>(CATEGORY_LABEL);

/** The five categories tracked as separate progress bars. */
export const TRACKED: { category: Category; label: string }[] = [
  { category: "housing", label: "Housing" },
  { category: "benefits", label: "Benefits" },
  { category: "documentation", label: "Documentation" },
  { category: "employment", label: "Employment" },
  { category: "healthcare", label: "Healthcare" },
];

export const ITEM_STATUS_LABEL = {
  not_started: "Not Started",
  in_progress: "In Progress",
  completed: "Completed",
  awaiting: "Awaiting External Response",
  not_applicable: "Not Applicable",
} as const;
export type ItemStatus = keyof typeof ITEM_STATUS_LABEL;
export const ITEM_STATUS_OPTIONS = options<ItemStatus>(ITEM_STATUS_LABEL);

export const PRIORITY_LABEL = {
  low: "Low",
  medium: "Medium",
  high: "High",
  urgent: "Urgent",
} as const;
export type Priority = keyof typeof PRIORITY_LABEL;
export const PRIORITY_OPTIONS = options<Priority>(PRIORITY_LABEL);

export const TASK_STATUS_LABEL = {
  not_started: "Not Started",
  in_progress: "In Progress",
  waiting: "Waiting",
  completed: "Completed",
} as const;
export type TaskStatus = keyof typeof TASK_STATUS_LABEL;
export const TASK_STATUS_OPTIONS = options<TaskStatus>(TASK_STATUS_LABEL);

export const FOLLOWUP_STATUS_LABEL = {
  pending: "Pending",
  completed: "Completed",
  rescheduled: "Rescheduled",
  missed: "Missed",
} as const;
export type FollowupStatus = keyof typeof FOLLOWUP_STATUS_LABEL;

export const FOLLOWUP_KIND_LABEL = {
  followup: "Follow-up",
  appointment: "Appointment",
} as const;
export type FollowupKind = keyof typeof FOLLOWUP_KIND_LABEL;
export const FOLLOWUP_KIND_OPTIONS = options<FollowupKind>(FOLLOWUP_KIND_LABEL);

export const SITUATION_LABEL = {
  not_set: "Not set",
  shelter: "Shelter",
  transitional: "Transitional Housing",
  temporary: "Temporary Stay",
  unsheltered: "Unsheltered",
  supportive: "Supportive Housing",
  permanent: "Permanent Housing",
  other: "Other",
} as const;
export type Situation = keyof typeof SITUATION_LABEL;
export const SITUATION_OPTIONS = options<Situation>(SITUATION_LABEL);

export const GOAL_LABEL = {
  not_set: "Not set",
  permanent_housing: "Permanent Housing",
  housing_stability: "Housing Stability",
  benefits: "Benefits Access",
  documentation: "Documentation",
  employment: "Employment",
  education: "Education & Training",
  referrals: "Service Referrals",
  other: "Other",
} as const;
export type Goal = keyof typeof GOAL_LABEL;
export const GOAL_OPTIONS = options<Goal>(GOAL_LABEL);

export const ATTENTION_LABEL = {
  green: "Up to date",
  yellow: "Attention needed",
  red: "Urgent action",
} as const;
export type Attention = keyof typeof ATTENTION_LABEL;

/* ---------- Tables ---------- */

interface Row {
  id: string;
  /** ISO timestamp of the last edit; the newest edit wins when syncing. */
  updatedAt: string;
  /** Tombstone, so deletions reach other devices. */
  deleted?: boolean;
}

export interface Client extends Row {
  /** Optional; empty when the client is known by number only. */
  name: string;
  active: boolean;
  situation: Situation;
  goal: Goal;
  priority: Priority;
  /** Manual override of the suggested attention level; null = automatic. */
  attentionOverride: Attention | null;
  createdAt: string;
}

/** Only touched items are stored; an absent row means "Not Started". */
export interface Assessment extends Row {
  clientId: string;
  category: Category;
  item: string;
  custom: boolean;
  status: ItemStatus;
}

export interface Task extends Row {
  clientId: string;
  description: string;
  category: Category;
  priority: Priority;
  createdAt: string;
  dueDate: string;
  status: TaskStatus;
  completedAt: string | null;
}

export interface Followup extends Row {
  clientId: string;
  date: string;
  time: string;
  kind: FollowupKind;
  category: Category;
  status: FollowupStatus;
  /** When it was marked completed, missed or rescheduled. */
  resolvedAt: string | null;
}

export interface Review extends Row {
  weekStart: string;
  tasksCompleted: number;
  assessmentsUpdated: number;
  followupsCompleted: number;
  applicationsProgressed: number;
  outstandingTasks: number;
  completedAt: string | null;
}

export interface Tables {
  clients: Client;
  assessments: Assessment;
  tasks: Task;
  followups: Followup;
  reviews: Review;
}
export type TableName = keyof Tables;
export const TABLES: TableName[] = ["clients", "assessments", "tasks", "followups", "reviews"];

export type Db = { [T in TableName]: Record<string, Tables[T]> };
/** A set of rows in transit between the device and the sheet. */
export type Changes = { [T in TableName]: Tables[T][] };

export const emptyDb = (): Db => ({
  clients: {},
  assessments: {},
  tasks: {},
  followups: {},
  reviews: {},
});
export const emptyChanges = (): Changes => ({
  clients: [],
  assessments: [],
  tasks: [],
  followups: [],
  reviews: [],
});

/* ---------- Client identifiers ---------- */

export const clientId = (n: number) => `C${String(n).padStart(3, "0")}`;
/** The number alone, for anything that leaves the app. */
export const clientLabel = (id: string) => `Client ${id.slice(1)}`;
/** The name with its number, or just the number when no name is set. */
export const clientTitle = (db: Db, id: string) => {
  const name = db.clients[id]?.name;
  return name ? `${name} (${id.slice(1)})` : clientLabel(id);
};

export const EPOCH = "1970-01-01T00:00:00.000Z";

export const newClient = (id: string, now: string, updatedAt = now): Client => ({
  id,
  updatedAt,
  name: "",
  active: true,
  situation: "not_set",
  goal: "not_set",
  priority: "medium",
  attentionOverride: null,
  createdAt: now,
});

/**
 * The starting caseload. Rows carry the oldest possible edit time so that
 * setting up a second device never overwrites real data already in the sheet.
 */
export function seedDb(now: string, count = 25): Db {
  const db = emptyDb();
  for (let n = 1; n <= count; n++) {
    const id = clientId(n);
    db.clients[id] = newClient(id, now, EPOCH);
  }
  return db;
}

/* ---------- Standard checklist ---------- */

export interface TemplateItem {
  key: string;
  category: Category;
  label: string;
  /** Counts toward "Pending Applications" / "Applications progressed". */
  application: boolean;
}

const item = (category: Category, key: string, label: string, application = false): TemplateItem => ({
  key,
  category,
  label,
  application,
});

/** Keys are part of stored IDs: relabel freely, but never change a key. */
export const TEMPLATE: TemplateItem[] = [
  item("housing", "eligibility", "Housing eligibility assessment"),
  item("housing", "cityfheps", "CityFHEPS", true),
  item("housing", "housing-connect", "Housing Connect", true),
  item("housing", "supportive", "Supportive Housing", true),
  item("housing", "search", "Apartment Search"),
  item("housing", "applications", "Housing Applications", true),
  item("housing", "rental-assistance", "Rental Assistance", true),

  item("benefits", "snap", "SNAP", true),
  item("benefits", "cash", "Cash Assistance", true),
  item("benefits", "ssi", "SSI", true),
  item("benefits", "ssdi", "SSDI", true),
  item("benefits", "medicaid", "Medicaid", true),
  item("benefits", "recert", "Benefits Recertification", true),

  item("documentation", "state-id", "State Identification"),
  item("documentation", "ss-card", "Social Security Card"),
  item("documentation", "birth-cert", "Birth Certificate"),
  item("documentation", "address", "Proof of Address"),
  item("documentation", "income", "Income Verification"),
  item("documentation", "supporting", "Supporting Documents"),

  item("employment", "resume", "Resume"),
  item("employment", "search", "Employment Search"),
  item("employment", "workforce1", "Workforce1 Registration"),
  item("employment", "training", "Job Training"),
  item("employment", "education", "Educational Opportunities"),

  item("healthcare", "primary-care", "Primary Care Referral"),
  item("healthcare", "mental-health", "Mental Health Referral"),
  item("healthcare", "appointment", "Medical Appointment"),
  item("healthcare", "medication", "Medication Access"),
  item("healthcare", "substance-use", "Substance Use Services"),

  item("general", "clothing", "Clothing Assistance"),
  item("general", "food", "Food Assistance"),
  item("general", "transportation", "Transportation"),
  item("general", "legal", "Legal Assistance"),
  item("general", "other", "Other Referrals"),
];

export const assessmentId = (client: string, t: Pick<TemplateItem, "category" | "key">) =>
  `${client}.${t.category}.${t.key}`;
