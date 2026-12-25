"use client";

import { clsx } from "clsx";
import { CalendarDays, ClipboardCheck, House, ListTodo, type LucideIcon, Users } from "lucide-react";
import { useEffect } from "react";
import { applyTheme, checkReminders } from "@/lib/device";
import { type Route, useRoute, useScrollMemory } from "@/lib/router";
import { useStore } from "@/lib/store";
import { startSync } from "@/lib/sync";
import { AssessmentsView, AssessmentView } from "@/views/assessments";
import { CalendarView } from "@/views/calendar";
import { ClientsView, ClientView, NotFound } from "@/views/clients";
import { HomeView } from "@/views/home";
import { ReviewView } from "@/views/review";
import { SettingsView } from "@/views/settings";
import { TasksView } from "@/views/tasks";
import { OverlayHost } from "./overlay";
import { Link } from "./ui";

const TABS: { path: string; label: string; icon: LucideIcon }[] = [
  { path: "/", label: "Home", icon: House },
  { path: "/clients", label: "Clients", icon: Users },
  { path: "/assessments", label: "Assess", icon: ClipboardCheck },
  { path: "/tasks", label: "Tasks", icon: ListTodo },
  { path: "/calendar", label: "Calendar", icon: CalendarDays },
];

function Screen({ segments: [name, id], params }: Route) {
  switch (name) {
    case undefined:
      return <HomeView />;
    case "clients":
      return id ? <ClientView key={id} id={id} /> : <ClientsView params={params} />;
    case "assessments":
      return id ? <AssessmentView key={id} id={id} /> : <AssessmentsView params={params} />;
    case "tasks":
      return <TasksView params={params} />;
    case "calendar":
      return <CalendarView params={params} />;
    case "review":
      return <ReviewView params={params} />;
    case "settings":
      return <SettingsView />;
    default:
      return <NotFound />;
  }
}

export function App() {
  const store = useStore();
  const route = useRoute();
  useScrollMemory(route.hash.split("?")[0]);

  useEffect(() => {
    void navigator.storage?.persist?.();
    if (process.env.NODE_ENV === "production") {
      navigator.serviceWorker?.register("/sw.js", { updateViaCache: "none" }).catch(() => {});
    }
    const system = matchMedia("(prefers-color-scheme: dark)");
    system.addEventListener("change", applyTheme);
    checkReminders();
    const reminders = setInterval(checkReminders, 60_000);
    const stopSync = startSync();
    return () => {
      system.removeEventListener("change", applyTheme);
      clearInterval(reminders);
      stopSync();
    };
  }, []);

  if (!store) return <p className="p-6 text-muted">Loading…</p>;
  const current = `/${route.segments[0] ?? ""}`;
  return (
    <div className="md:pl-52">
      {store.saveFailed && (
        <p role="alert" className="bg-crit-soft px-4 pt-[calc(env(safe-area-inset-top)+12px)] pb-3 text-sm font-medium text-crit-ink">
          This device can’t save changes. Storage may be full or blocked by private browsing. Don’t close CaseHub until
          you’ve saved a backup in Settings.
        </p>
      )}
      <Screen {...route} />
      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-card pb-[env(safe-area-inset-bottom)] md:inset-y-0 md:right-auto md:w-52 md:border-t-0 md:border-r"
      >
        <ul className="mx-auto flex max-w-lg md:flex-col md:gap-1 md:p-3">
          {TABS.map(({ path, label, icon: Icon }) => (
            <li key={path} className="flex-1">
              <Link
                to={path}
                aria-current={current === path ? "page" : undefined}
                className={clsx(
                  "flex min-h-15 flex-col items-center justify-center gap-1 text-xs font-medium md:min-h-12 md:flex-row md:justify-start md:gap-3 md:rounded-xl md:px-3 md:text-base",
                  current === path ? "text-accent-strong md:bg-accent-soft" : "text-muted",
                )}
              >
                <Icon size={22} aria-hidden />
                {label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <OverlayHost />
    </div>
  );
}
