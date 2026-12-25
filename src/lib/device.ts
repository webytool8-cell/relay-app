"use client";

import { useSyncExternalStore } from "react";
import { formatTime, toDay } from "./dates";
import { allFollowups, dashboardStats } from "./logic";
import { clientLabel, FOLLOWUP_KIND_LABEL } from "./model";
import { getDb } from "./store";

/** Offers a file through the iOS share sheet, or downloads it elsewhere. */
export async function giveFile(name: string, type: string, content: string) {
  const file = new File([content], name, { type });
  if (navigator.maxTouchPoints > 0 && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return;
    } catch (error) {
      if ((error as Error).name === "AbortError") return;
    }
  }
  const url = URL.createObjectURL(file);
  const link = Object.assign(document.createElement("a"), { href: url, download: name });
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/* ---------- Preferences kept on this device ---------- */

export type Theme = "system" | "light" | "dark";
const THEME_KEY = "casehub.theme";
const REMINDERS_KEY = "casehub.reminders";
const NOTIFIED_KEY = "casehub.notified";

const listeners = new Set<() => void>();
const usePref = (key: string, fallback: string) =>
  useSyncExternalStore(
    (notify) => {
      listeners.add(notify);
      return () => void listeners.delete(notify);
    },
    () => localStorage.getItem(key) ?? fallback,
    () => fallback,
  );
const setPref = (key: string, value: string) => {
  localStorage.setItem(key, value);
  listeners.forEach((notify) => notify());
};

export const useTheme = () => usePref(THEME_KEY, "system") as Theme;
export function setTheme(theme: Theme) {
  setPref(THEME_KEY, theme);
  applyTheme();
}
export function applyTheme() {
  const theme = localStorage.getItem(THEME_KEY) ?? "system";
  const dark = theme === "dark" || (theme === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
}
/* ---------- Reminders ---------- */

const LEAD_MINUTES = 30;

export const useReminders = () => usePref(REMINDERS_KEY, "off") === "on";

/** Returns an error message, or null once reminders are on. */
export async function enableReminders(): Promise<string | null> {
  if (!("Notification" in window)) {
    return "Notifications aren't available here. On iPhone, add CaseHub to your Home Screen first.";
  }
  if ((await Notification.requestPermission()) !== "granted") {
    return "Notifications are blocked. Allow them for CaseHub in your device settings.";
  }
  setPref(REMINDERS_KEY, "on");
  checkReminders();
  return null;
}
export const disableReminders = () => setPref(REMINDERS_KEY, "off");

async function notify(title: string, body: string, tag: string) {
  const registration = await navigator.serviceWorker?.getRegistration();
  if (registration) await registration.showNotification(title, { body, tag, icon: "/icon-192.png" });
  else new Notification(title, { body, tag });
}

/** Notifies about follow-ups starting soon, once each, and updates the icon badge. */
export function checkReminders() {
  const db = getDb();
  const now = new Date();
  const today = toDay(now);
  const stats = dashboardStats(db, today);
  const waiting = stats.overdueTasks + stats.followupsDue;
  if ("setAppBadge" in navigator) navigator.setAppBadge(waiting).catch(() => {});

  if (localStorage.getItem(REMINDERS_KEY) !== "on" || !("Notification" in window)) return;
  if (Notification.permission !== "granted") return;
  const saved = JSON.parse(localStorage.getItem(NOTIFIED_KEY) ?? "[]") as string[];
  const notified = saved.filter((key) => key.startsWith(today));
  for (const f of allFollowups(db)) {
    if (f.status !== "pending" || f.date !== today) continue;
    const key = `${today}/${f.time}/${f.id}`;
    const minutes = (new Date(`${f.date}T${f.time}`).getTime() - now.getTime()) / 60_000;
    if (minutes > LEAD_MINUTES || notified.includes(key)) continue;
    notified.push(key);
    void notify(`${FOLLOWUP_KIND_LABEL[f.kind]} at ${formatTime(f.time)}`, clientLabel(f.clientId), key);
  }
  localStorage.setItem(NOTIFIED_KEY, JSON.stringify(notified));
}
