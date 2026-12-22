"use client";

import { clsx } from "clsx";
import { addMonths, endOfMonth, parseISO, startOfMonth } from "date-fns";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { openSheet } from "@/components/overlay";
import { FollowupRow } from "@/components/rows";
import { Button, Card, Empty, IconButton, Page, Pills, Section } from "@/components/ui";
import { type Day, formatDay, relativeDay, shift, toDay, weekStartOf } from "@/lib/dates";
import { allFollowups, followupsDue } from "@/lib/logic";
import type { Followup } from "@/lib/model";
import { replace } from "@/lib/router";
import { useDb, useToday } from "@/lib/store";

const VIEWS = { day: "Day", week: "Week", month: "Month", due: "Due" };
type View = keyof typeof VIEWS;

const range = (start: Day, days: number) => Array.from({ length: days }, (_, i) => shift(start, i));

function List({ followups, hideDate, empty }: { followups: Followup[]; hideDate?: boolean; empty: string }) {
  return (
    <Card>
      {followups.length ? (
        <ul>
          {followups.map((f) => (
            <FollowupRow key={f.id} followup={f} hideDate={hideDate} />
          ))}
        </ul>
      ) : (
        <Empty>{empty}</Empty>
      )}
    </Card>
  );
}

export function CalendarView({ params }: { params: URLSearchParams }) {
  const db = useDb();
  const today = useToday();
  const requested = params.get("view") ?? "";
  const view = (requested in VIEWS ? requested : "week") as View;
  const given = params.get("date") ?? "";
  const date = /^\d{4}-\d{2}-\d{2}$/.test(given) && !isNaN(+parseISO(given)) ? given : today;
  const show = (nextView: View, nextDate: Day) => replace(`/calendar?view=${nextView}&date=${nextDate}`);

  const followups = allFollowups(db);
  const on = (day: Day) => followups.filter((f) => f.date === day);
  const due = followupsDue(db, today);
  const weekStart = weekStartOf(date);

  const step = (direction: 1 | -1) =>
    show(
      view,
      view === "month" ? toDay(addMonths(startOfMonth(parseISO(date)), direction)) : shift(date, direction * (view === "week" ? 7 : 1)),
    );
  const heading =
    view === "month"
      ? formatDay(date, "MMMM yyyy")
      : view === "week"
        ? `${formatDay(weekStart, "MMM d")} – ${formatDay(shift(weekStart, 6), "MMM d")}`
        : formatDay(date, "EEE, MMMM d");

  return (
    <Page
      title="Calendar"
      actions={
        <IconButton
          icon={Plus}
          label="Schedule follow-up"
          onClick={() => openSheet({ kind: "followup", date: view === "due" ? undefined : date < today ? today : date })}
        />
      }
    >
      <Pills
        label="View"
        options={(Object.keys(VIEWS) as View[]).map((value) => ({
          value,
          label: value === "due" && due.length ? `Due (${due.length})` : VIEWS[value],
        }))}
        value={view}
        onChange={(value) => show(value, date)}
      />

      {view !== "due" && (
        <div className="flex items-center">
          <IconButton icon={ChevronLeft} label="Previous" onClick={() => step(-1)} />
          <h2 className="flex-1 text-center font-semibold" aria-live="polite">
            {heading}
          </h2>
          <IconButton icon={ChevronRight} label="Next" onClick={() => step(1)} />
          <Button className="ml-2 min-h-11!" onClick={() => show(view, today)}>
            Today
          </Button>
        </div>
      )}

      {view === "due" && <List followups={due} empty="No follow-ups are due." />}
      {view === "day" && <List followups={on(date)} hideDate empty="Nothing scheduled." />}
      {view === "week" &&
        range(weekStart, 7).map((day) => (
          <Section
            key={day}
            title={`${formatDay(day)}${day === today ? " · Today" : ""}`}
            action={
              <IconButton
                icon={Plus}
                label={`Schedule on ${formatDay(day)}`}
                onClick={() => openSheet({ kind: "followup", date: day })}
              />
            }
          >
            {on(day).length > 0 && <List followups={on(day)} hideDate empty="" />}
          </Section>
        ))}
      {view === "month" && (
        <>
          <Month date={date} today={today} followups={followups} onPick={(day) => show("month", day)} />
          <Section title={relativeDay(date, today)}>
            <List followups={on(date)} hideDate empty="Nothing scheduled." />
          </Section>
        </>
      )}
    </Page>
  );
}

function Month({ date, today, followups, onPick }: { date: Day; today: Day; followups: Followup[]; onPick: (day: Day) => void }) {
  const first = weekStartOf(toDay(startOfMonth(parseISO(date))));
  const last = toDay(endOfMonth(parseISO(date)));
  const days = range(first, 42).filter((day, i) => i < 35 || shift(first, 35) <= last || day <= last);
  const counts = new Map<Day, number>();
  for (const f of followups) if (f.status !== "rescheduled") counts.set(f.date, (counts.get(f.date) ?? 0) + 1);
  return (
    <Card className="p-2">
      <div className="grid grid-cols-7 text-center text-xs text-muted" aria-hidden>
        {range(first, 7).map((day) => (
          <span key={day} className="py-1">
            {formatDay(day, "EEEEE")}
          </span>
        ))}
      </div>
      <div className="grid grid-cols-7">
        {days.map((day) => {
          const count = counts.get(day) ?? 0;
          const selected = day === date;
          return (
            <button
              key={day}
              type="button"
              onClick={() => onPick(day)}
              aria-pressed={selected}
              aria-label={`${formatDay(day, "MMMM d")}, ${count} scheduled`}
              className={clsx(
                "flex h-13 flex-col items-center justify-center rounded-xl text-sm",
                day.slice(0, 7) !== date.slice(0, 7) && "text-muted",
                selected && "bg-accent-soft font-semibold",
                day === today && "font-semibold text-accent-strong",
              )}
            >
              {Number(day.slice(8))}
              <span className="h-4 text-xs font-medium text-muted">{count > 0 && count}</span>
            </button>
          );
        })}
      </div>
    </Card>
  );
}
