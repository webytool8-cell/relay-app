import { addDays, format, parseISO, startOfWeek } from "date-fns";

/** Calendar days are "YYYY-MM-DD" strings in the device's time zone. */
export type Day = string;

export const toDay = (date: Date): Day => format(date, "yyyy-MM-dd");
/** The local calendar day of an ISO timestamp. */
export const dayOf = (timestamp: string): Day => toDay(new Date(timestamp));
export const shift = (day: Day, days: number): Day => toDay(addDays(parseISO(day), days));
export const weekStartOf = (day: Day): Day => toDay(startOfWeek(parseISO(day), { weekStartsOn: 1 }));
export const formatDay = (day: Day, pattern = "EEE, MMM d") => format(parseISO(day), pattern);
export const formatTime = (time: string) => format(parseISO(`2000-01-01T${time}`), "h:mm a");

export function relativeDay(day: Day, today: Day): string {
  if (day === today) return "Today";
  if (day === shift(today, 1)) return "Tomorrow";
  if (day === shift(today, -1)) return "Yesterday";
  return formatDay(day, day.slice(0, 4) === today.slice(0, 4) ? "MMM d" : "MMM d, yyyy");
}
