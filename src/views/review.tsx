"use client";

import { CheckCircle2, ChevronLeft, ChevronRight } from "lucide-react";
import { toast } from "@/components/overlay";
import { AttentionRow, FollowupRow, TaskRow } from "@/components/rows";
import { Button, Card, Empty, IconButton, Page, Section } from "@/components/ui";
import { dayOf, formatDay, shift, weekStartOf } from "@/lib/dates";
import { allFollowups, allTasks, isOpen, rankedClients, reviewId, weekActivity, type WeekActivity } from "@/lib/logic";
import { replace } from "@/lib/router";
import { save, useDb, useToday } from "@/lib/store";

const ACTIVITY: [keyof WeekActivity, string][] = [
  ["tasksCompleted", "Tasks completed"],
  ["assessmentsUpdated", "Assessment items updated"],
  ["followupsCompleted", "Follow-ups completed"],
  ["applicationsProgressed", "Applications progressed"],
  ["outstandingTasks", "Tasks outstanding"],
];

export function ReviewView({ params }: { params: URLSearchParams }) {
  const db = useDb();
  const today = useToday();
  const thisWeek = weekStartOf(today);
  const given = params.get("week") ?? "";
  const week = /^\d{4}-\d{2}-\d{2}$/.test(given) && given < thisWeek ? weekStartOf(given) : thisWeek;
  const isCurrent = week === thisWeek;
  const show = (day: string) => replace(`/review?week=${day}`);

  const id = reviewId(week);
  const saved = db.reviews[id];
  const completedAt = saved && !saved.deleted ? saved.completedAt : null;
  // A completed review keeps the numbers it was signed off with.
  const activity: WeekActivity = completedAt ? saved : weekActivity(db, week);

  const flagged = rankedClients(db, today);
  const groups = [
    { title: "Overdue tasks", clients: flagged.filter((c) => c.attention.flags.overdueTasks) },
    { title: "Missed follow-ups", clients: flagged.filter((c) => c.attention.flags.missedFollowups) },
    { title: "No recent activity", clients: flagged.filter((c) => c.attention.flags.inactive) },
    { title: "Unresolved high-priority tasks", clients: flagged.filter((c) => c.attention.flags.highPriority) },
  ].filter((g) => g.clients.length);

  const horizon = shift(today, 7);
  const upcoming = allFollowups(db).filter((f) => f.status === "pending" && f.date >= today && f.date <= horizon);
  const appointments = upcoming.filter((f) => f.kind === "appointment");
  const followups = upcoming.filter((f) => f.kind === "followup");
  const deadlines = allTasks(db).filter((t) => isOpen(t) && t.dueDate >= today && t.dueDate <= horizon);

  const setCompleted = (done: boolean) => {
    const numbers = weekActivity(db, week);
    save("reviews", { id, weekStart: week, ...numbers, completedAt: done ? new Date().toISOString() : null });
    if (done) toast("Weekly review completed");
  };

  return (
    <Page title="Weekly review" back="/">
      <div className="flex items-center">
        <IconButton icon={ChevronLeft} label="Previous week" onClick={() => show(shift(week, -7))} />
        <h2 className="flex-1 text-center font-semibold">
          {formatDay(week, "MMM d")} – {formatDay(shift(week, 6), "MMM d")}
          {isCurrent && <span className="block text-sm font-normal text-muted">This week</span>}
        </h2>
        <IconButton
          icon={ChevronRight}
          label="Next week"
          disabled={isCurrent}
          style={{ opacity: isCurrent ? 0.3 : 1 }}
          onClick={() => show(shift(week, 7))}
        />
      </div>

      <Section title="Weekly activity">
        <Card>
          <dl>
            {ACTIVITY.map(([key, label]) => (
              <div key={key} className="flex min-h-12 items-center justify-between border-line px-4 not-last:border-b">
                <dt>{key === "outstandingTasks" && !completedAt ? "Tasks outstanding now" : label}</dt>
                <dd className="text-lg font-semibold tabular-nums">{activity[key]}</dd>
              </div>
            ))}
          </dl>
        </Card>
        {!isCurrent && !completedAt && (
          <p className="mt-2 px-1 text-sm text-muted">
            Checklist items edited again since this week are counted in the later week.
          </p>
        )}
      </Section>

      {isCurrent && (
        <>
          <Section title="Clients requiring attention">
            {groups.length ? (
              <div className="space-y-3">
                {groups.map(({ title, clients }) => (
                  <Card key={title}>
                    <h3 className="border-b border-line px-4 py-3 text-sm font-semibold">
                      {title} ({clients.length})
                    </h3>
                    <ul>
                      {clients.map((c) => (
                        <AttentionRow key={c.client.id} {...c} />
                      ))}
                    </ul>
                  </Card>
                ))}
              </div>
            ) : (
              <Card>
                <Empty>No clients are flagged.</Empty>
              </Card>
            )}
          </Section>

          <Section title="Next 7 days">
            <div className="space-y-3">
              {[
                { title: "Appointments", rows: appointments.map((f) => <FollowupRow key={f.id} followup={f} />) },
                { title: "Follow-ups", rows: followups.map((f) => <FollowupRow key={f.id} followup={f} />) },
                { title: "Task deadlines", rows: deadlines.map((t) => <TaskRow key={t.id} task={t} />) },
              ].map(({ title, rows }) => (
                <Card key={title}>
                  <h3 className="border-b border-line px-4 py-3 text-sm font-semibold">
                    {title} ({rows.length})
                  </h3>
                  {rows.length ? <ul>{rows}</ul> : <Empty>None in the next 7 days.</Empty>}
                </Card>
              ))}
            </div>
          </Section>
        </>
      )}

      {completedAt ? (
        <Card className="flex items-center gap-3 p-4">
          <CheckCircle2 className="shrink-0 text-good" aria-hidden />
          <p className="flex-1 text-sm">Completed {formatDay(dayOf(completedAt))}</p>
          <Button onClick={() => setCompleted(false)}>Reopen</Button>
        </Card>
      ) : (
        <Button kind="primary" icon={CheckCircle2} className="w-full" onClick={() => setCompleted(true)}>
          Mark review completed
        </Button>
      )}
    </Page>
  );
}
