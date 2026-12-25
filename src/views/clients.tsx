"use client";

import { ChevronRight, Pencil, Plus, Search, UserCheck } from "lucide-react";
import { type ReactNode, useState } from "react";
import { Checklist } from "@/components/checklist";
import { openSheet, toast } from "@/components/overlay";
import { FollowupRow, TaskRow } from "@/components/rows";
import { AttentionBadge, Button, Card, Collapsible, Empty, IconButton, Link, Page, Pills, PriorityTag, ProgressBar } from "@/components/ui";
import { logCheckIn } from "@/lib/actions";
import { dayOf, relativeDay } from "@/lib/dates";
import {
  allClients,
  allTasks,
  attention,
  checklist,
  clientFollowups,
  isOpen,
  lastActivity,
  lastFollowup,
  nextFollowup,
  progress,
} from "@/lib/logic";
import { type Category, CATEGORY_LABEL, type Client, clientLabel, clientTitle, GOAL_LABEL, PRIORITY_LABEL, SITUATION_LABEL, TRACKED } from "@/lib/model";
import { go, replace } from "@/lib/router";
import { addClient, useDb, useToday } from "@/lib/store";

const SHOW = { active: "Active", attention: "Needs attention", inactive: "Inactive", all: "All" };
type Show = keyof typeof SHOW;

export function SearchBox({ value, onChange, label }: { value: string; onChange: (value: string) => void; label: string }) {
  return (
    <div className="relative">
      <Search size={18} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-muted" aria-hidden />
      <input
        type="search"
        aria-label={label}
        placeholder={label}
        className="field pl-10!"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}

/** Matches the client number, name, situation or goal: "4", "004", "shelter". */
export function matchesClient(client: Client, query: string) {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const number = q.replace(/^client\s*/, "");
  if (/^\d+$/.test(number)) return client.id.slice(1).includes(number);
  return `${client.name} ${clientLabel(client.id)} ${SITUATION_LABEL[client.situation]} ${GOAL_LABEL[client.goal]}`.toLowerCase().includes(q);
}

export function ClientsView({ params }: { params: URLSearchParams }) {
  const db = useDb();
  const today = useToday();
  const [query, setQuery] = useState("");
  const requested = params.get("show") ?? "";
  const show = (requested in SHOW ? requested : "active") as Show;

  const rows = allClients(db)
    .map((client) => ({ client, flag: attention(db, client, today) }))
    .filter(({ client, flag }) => {
      if (show === "active" && !client.active) return false;
      if (show === "inactive" && client.active) return false;
      if (show === "attention" && (!client.active || flag.level === "green")) return false;
      return matchesClient(client, query);
    });

  return (
    <Page
      title="Clients"
      actions={
        <IconButton
          icon={Plus}
          label="Add client slot"
          onClick={() => {
            const id = addClient();
            toast(`${clientLabel(id)} added`);
            go(`/clients/${id}`);
          }}
        />
      }
    >
      <div className="space-y-3">
        <SearchBox label="Search name, number or goal" value={query} onChange={setQuery} />
        <Pills
          label="Show"
          options={(Object.keys(SHOW) as Show[]).map((value) => ({ value, label: SHOW[value] }))}
          value={show}
          onChange={(value) => replace(`/clients?show=${value}`)}
        />
      </div>
      <Card>
        {rows.length ? (
          <ul>
            {rows.map(({ client, flag }) => {
              const next = nextFollowup(db, client.id);
              const details = [
                client.situation !== "not_set" && SITUATION_LABEL[client.situation],
                client.goal !== "not_set" && `Goal: ${GOAL_LABEL[client.goal]}`,
                next ? `Next: ${relativeDay(next.date, today)}` : "No follow-up booked",
              ].filter(Boolean);
              return (
                <li key={client.id} className="border-line not-last:border-b">
                  <Link to={`/clients/${client.id}`} className="flex min-h-18 items-center gap-2 py-3 pr-3 pl-4">
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2 font-medium">
                        <span className="min-w-0 break-words">{clientTitle(db, client.id)}</span>
                        <PriorityTag priority={client.priority} />
                      </span>
                      <span className="mt-0.5 block text-sm text-muted">{details.join(" · ")}</span>
                    </span>
                    {client.active ? (
                      <AttentionBadge level={flag.level} />
                    ) : (
                      <span className="text-sm text-muted">Inactive</span>
                    )}
                    <ChevronRight size={18} className="shrink-0 text-muted" aria-hidden />
                  </Link>
                </li>
              );
            })}
          </ul>
        ) : (
          <Empty>{show === "attention" && !query ? "Everyone is up to date." : "No clients match."}</Empty>
        )}
      </Card>
    </Page>
  );
}

const PROGRESS_TITLE: Partial<Record<Category, string>> = {
  housing: "Housing progress",
  benefits: "Benefits progress",
  documentation: "Documentation progress",
  employment: "Employment progress",
  healthcare: "Healthcare & referral progress",
};

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="font-medium">{children}</dd>
    </div>
  );
}

export function ClientView({ id }: { id: string }) {
  const db = useDb();
  const today = useToday();
  const client = db.clients[id];
  if (!client) return <NotFound />;

  const items = checklist(db, id);
  const { overall, byCategory } = progress(items);
  const flag = attention(db, client, today);
  const tasks = allTasks(db).filter((t) => t.clientId === id);
  const open = tasks.filter(isOpen);
  const done = tasks.filter((t) => !isOpen(t));
  const followups = clientFollowups(db, id);
  const upcoming = followups.filter((f) => f.status === "pending");
  const past = followups.filter((f) => f.status !== "pending").reverse();
  const next = nextFollowup(db, id);
  const last = lastFollowup(db, id);
  const activity = lastActivity(db, id);
  const pct = (value: number | null) => (value === null ? "N/A" : `${value}%`);

  return (
    <Page
      title={clientTitle(db, id)}
      subtitle={client.active ? "Active" : "Inactive"}
      back="/clients"
      actions={client.active && <AttentionBadge level={flag.level} />}
    >
      <div className="grid grid-cols-2 gap-2">
        <Button icon={Plus} onClick={() => openSheet({ kind: "task", clientId: id })}>
          Task
        </Button>
        <Button icon={Plus} onClick={() => openSheet({ kind: "followup", clientId: id })}>
          Follow-up
        </Button>
      </div>

      <Card>
        <div className="flex min-h-14 items-center justify-between border-b border-line pr-2 pl-4">
          <h2 className="font-semibold">General overview</h2>
          <IconButton icon={Pencil} label="Edit overview" onClick={() => openSheet({ kind: "client", client })} />
        </div>
        <dl className="grid grid-cols-2 gap-x-4 gap-y-3 p-4">
          <Fact label="Current situation">{SITUATION_LABEL[client.situation]}</Fact>
          <Fact label="Primary goal">{GOAL_LABEL[client.goal]}</Fact>
          <Fact label="Priority">{PRIORITY_LABEL[client.priority]}</Fact>
          <Fact label="Last activity">{activity ? relativeDay(dayOf(activity), today) : "None yet"}</Fact>
          <Fact label="Last follow-up">{last ? relativeDay(last.date, today) : "None yet"}</Fact>
          <Fact label="Next follow-up">{next ? relativeDay(next.date, today) : "Not booked"}</Fact>
        </dl>
        {(flag.reasons.length > 0 || flag.overridden) && (
          <p className="border-t border-line px-4 py-3 text-sm">
            {flag.reasons.length > 0 && <>Flagged for: {flag.reasons.join(", ")}. </>}
            {flag.overridden && <span className="text-muted">Indicator set manually.</span>}
          </p>
        )}
        <button
          type="button"
          onClick={() => logCheckIn(client)}
          className="flex min-h-12 w-full items-center justify-center gap-2 border-t border-line text-sm font-medium text-accent-strong active:bg-accent-soft"
        >
          <UserCheck size={18} aria-hidden /> Record check-in, no changes
        </button>
      </Card>

      <Card>
        <div className="space-y-4 p-4">
          <h2 className="font-semibold">Needs assessment</h2>
          <ProgressBar label="Overall" value={overall} large />
          <div className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
            {TRACKED.map(({ category, label }) => (
              <ProgressBar key={category} label={label} value={byCategory[category]} />
            ))}
          </div>
          <p className="text-sm text-muted">Shows administrative tasks completed, not client well-being.</p>
        </div>
        <Link
          to={`/assessments/${id}`}
          className="flex min-h-12 items-center justify-center border-t border-line text-sm font-medium text-accent-strong"
        >
          Open full assessment
        </Link>
      </Card>

      {TRACKED.map(({ category }) => (
        <Collapsible key={category} title={PROGRESS_TITLE[category] ?? CATEGORY_LABEL[category]} detail={pct(byCategory[category])}>
          <Checklist client={id} category={category} items={items} />
        </Collapsible>
      ))}

      <Collapsible title="Outstanding tasks" detail={open.length} open>
        {tasks.length ? (
          <ul>
            {[...open, ...done].map((task) => (
              <TaskRow key={task.id} task={task} hideClient />
            ))}
          </ul>
        ) : (
          <Empty>No tasks yet.</Empty>
        )}
      </Collapsible>

      <Collapsible title="Follow-up schedule" detail={upcoming.length} open>
        {followups.length ? (
          <ul>
            {[...upcoming, ...past].map((f) => (
              <FollowupRow key={f.id} followup={f} hideClient />
            ))}
          </ul>
        ) : (
          <Empty>No follow-ups yet.</Empty>
        )}
      </Collapsible>
    </Page>
  );
}

export function NotFound() {
  return (
    <Page title="Not found" back="/">
      <Card>
        <Empty>This page or client doesn’t exist on this device.</Empty>
      </Card>
    </Page>
  );
}
