"use client";

import { CalendarPlus, ClipboardCheck, ClipboardList, ListPlus, type LucideIcon, Settings, Users } from "lucide-react";
import { openSheet } from "@/components/overlay";
import { AttentionRow, TaskRow } from "@/components/rows";
import { SyncIndicator } from "@/components/sync-indicator";
import { Card, Empty, Link, Page, Section } from "@/components/ui";
import { formatDay, weekStartOf } from "@/lib/dates";
import { dashboardStats, rankedClients, reviewId, todaysPriorities } from "@/lib/logic";
import { useDb, useToday } from "@/lib/store";

const PREVIEW = 5;

function Stat({ label, value, to }: { label: string; value: number; to: string }) {
  return (
    <Link to={to} className="flex min-h-22 flex-col justify-between rounded-2xl border border-line bg-card p-3 active:opacity-70">
      <span className="text-sm leading-tight text-muted">{label}</span>
      <span className="text-2xl font-semibold">{value}</span>
    </Link>
  );
}

const actionClass =
  "flex min-h-14 w-full items-center gap-3 rounded-2xl border border-line bg-card px-4 text-left font-medium active:opacity-70";
function ActionContent({ icon: Icon, label }: { icon: LucideIcon; label: string }) {
  return (
    <>
      <Icon size={20} className="shrink-0 text-accent-strong" aria-hidden />
      <span className="leading-tight">{label}</span>
    </>
  );
}

export function HomeView() {
  const db = useDb();
  const today = useToday();
  const stats = dashboardStats(db, today);
  const priorities = todaysPriorities(db, today);
  const flagged = rankedClients(db, today).filter((c) => c.attention.level !== "green");
  const reviewed = !!db.reviews[reviewId(weekStartOf(today))]?.completedAt;

  return (
    <Page
      title="CaseHub"
      subtitle={formatDay(today, "EEEE, MMMM d")}
      actions={
        <>
          <SyncIndicator />
          <Link to="/settings" aria-label="Settings" className="-mr-2 grid size-11 place-items-center rounded-full text-accent-strong">
            <Settings size={22} />
          </Link>
        </>
      }
    >
      <section aria-label="Caseload overview" className="grid grid-cols-3 gap-2">
        <Stat label="Active clients" value={stats.activeClients} to="/clients" />
        <Stat label="Follow-ups due" value={stats.followupsDue} to="/calendar?view=due" />
        <Stat label="Overdue tasks" value={stats.overdueTasks} to="/tasks?filter=overdue" />
        <Stat label="Pending applications" value={stats.pendingApplications} to="/assessments?pending=1" />
        <Stat label="Tasks done this month" value={stats.completedThisMonth} to="/tasks?filter=completed" />
        <Stat label="Clients need attention" value={stats.needAttention} to="/clients?show=attention" />
      </section>

      <Section
        title="Today’s priorities"
        action={
          priorities.length > PREVIEW && (
            <Link to="/tasks?filter=all" className="grid min-h-11 place-items-center text-sm font-medium text-accent-strong">
              All tasks
            </Link>
          )
        }
      >
        <Card>
          {priorities.length ? (
            <ul>
              {priorities.slice(0, PREVIEW).map((task) => (
                <TaskRow key={task.id} task={task} />
              ))}
            </ul>
          ) : (
            <Empty>Nothing due today.</Empty>
          )}
        </Card>
      </Section>

      <Section title="Quick actions">
        <div className="grid grid-cols-2 gap-2">
          <button type="button" className={actionClass} onClick={() => openSheet({ kind: "task" })}>
            <ActionContent icon={ListPlus} label="Add task" />
          </button>
          <button type="button" className={actionClass} onClick={() => openSheet({ kind: "followup" })}>
            <ActionContent icon={CalendarPlus} label="Schedule follow-up" />
          </button>
          <Link to="/assessments" className={actionClass}>
            <ActionContent icon={ClipboardCheck} label="Update progress" />
          </Link>
          <Link to="/clients" className={actionClass}>
            <ActionContent icon={Users} label="View caseload" />
          </Link>
          <Link to="/review" className={`${actionClass} col-span-2`}>
            <ActionContent icon={ClipboardList} label={reviewed ? "View this week’s review" : "Start weekly review"} />
          </Link>
        </div>
      </Section>

      {flagged.length > 0 && (
        <Section
          title="Clients requiring attention"
          action={
            flagged.length > PREVIEW && (
              <Link to="/clients?show=attention" className="grid min-h-11 place-items-center text-sm font-medium text-accent-strong">
                All {flagged.length}
              </Link>
            )
          }
        >
          <Card>
            <ul>
              {flagged.slice(0, PREVIEW).map((c) => (
                <AttentionRow key={c.client.id} {...c} />
              ))}
            </ul>
          </Card>
        </Section>
      )}
    </Page>
  );
}
