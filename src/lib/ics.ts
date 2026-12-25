import { addMinutes, format, parseISO } from "date-fns";
import { clientLabel, type Followup, FOLLOWUP_KIND_LABEL } from "./model";

/** A calendar file with a 30-minute alert, containing only the client number. */
export function followupToIcs(f: Followup): string {
  const start = parseISO(`${f.date}T${f.time}`);
  const local = (date: Date) => format(date, "yyyyMMdd'T'HHmmss");
  const title = `${clientLabel(f.clientId)} ${FOLLOWUP_KIND_LABEL[f.kind].toLowerCase()}`;
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//CaseHub//EN",
    "BEGIN:VEVENT",
    `UID:${f.id}@casehub`,
    `DTSTAMP:${f.updatedAt.replace(/[-:]|\.\d+/g, "")}`,
    `DTSTART:${local(start)}`,
    `DTEND:${local(addMinutes(start, 30))}`,
    `SUMMARY:${title}`,
    "BEGIN:VALARM",
    "ACTION:DISPLAY",
    "TRIGGER:-PT30M",
    `DESCRIPTION:${title}`,
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ].join("\r\n");
}
