# CaseHub

A mobile-first caseload tracker for one case manager: 25 numbered client slots (more can be added), needs assessments, tasks, a follow-up calendar and a weekly review. It installs to the iPhone Home Screen and works offline.

It is a productivity tool, not a client record system. Client names are optional; there are no fields for dates of birth, contact details, diagnoses or notes. **If you enter names, this is identifiable client data: it is stored on the phone, in backup files (unencrypted) and in the Google Sheet if connected. Get your organization's approval first.** Notifications and calendar events use the client number only.

## Run it

```bash
npm install
npm run dev     # http://localhost:3000
npm test        # unit tests
npm run lint
npm run build
```

## Put it on an iPhone

1. Import the repository in Vercel and deploy. No settings are required.
2. Open the site in Safari, tap **Share → Add to Home Screen**.
3. Use the installed app from then on; it keeps its own data, separate from Safari.

## Where data lives

Every change is saved on the device first. Without a Google Sheet that is the **only** copy, so use **Settings → Save backup** regularly.

The data on the phone isn't separately encrypted or PIN-protected; the phone's own passcode protects it. The site's address is public, but it serves only the empty app. Reading or writing the sheet requires the access code.

## Connect Google Sheets (optional)

1. In Google Cloud, create a project, enable the **Google Sheets API**, create a **service account** and download a JSON key for it.
2. Create an empty Google Sheet and share it with the service account's email as **Editor**. Share it with nobody who shouldn't see the caseload.
3. In Vercel, add these environment variables and redeploy:

| Variable | Value |
| --- | --- |
| `CASEHUB_ACCESS_CODE` | A code you choose, 12+ characters. Make it random; it protects the sheet. |
| `GOOGLE_SHEET_ID` | The part of the sheet's URL between `/d/` and `/edit` |
| `GOOGLE_SERVICE_ACCOUNT_EMAIL` | `client_email` from the JSON key |
| `GOOGLE_PRIVATE_KEY` | `private_key` from the JSON key, including the BEGIN and END lines |

4. In CaseHub, open **Settings**, enter the access code, and sync.

CaseHub creates the tabs itself. Status values can be edited by hand in the sheet (use the same wording as existing cells, such as `in_progress`), but don't rename or reorder columns. If the same record is changed on two devices, the newest edit wins. "Last Activity" and "Next Follow-up" on the Clients tab are calculated and are overwritten on each sync.

## How things are calculated

- **Progress**: completed ÷ applicable checklist items. Not Applicable is left out. It measures paperwork, not well-being.
- **Pending applications**: application-type items in Housing and Benefits that are In Progress or Awaiting External Response.
- **Red**: an overdue or urgent task, a follow-up past its date, or a missed follow-up with nothing booked or completed since.
- **Yellow**: a high-priority task, a task due within 2 days, a follow-up today, or 14 days without an update.
- Any client's indicator can be set manually, which always wins.

Weeks run Monday to Sunday. Only the latest edit time of a checklist item is kept, so complete each review during its own week; its numbers are then frozen.

## Reminders

Notifications appear 30 minutes before a follow-up **while CaseHub is open**; iPhones don't let web apps schedule alerts for later. For an alert that always fires, open the follow-up and tap **To calendar**, which adds "Client 004 follow-up" to the phone's calendar. That calendar event doesn't change if the follow-up is later rescheduled.

## Code map

| Path | Purpose |
| --- | --- |
| `src/lib/model.ts` | Tables, options and the standard checklist |
| `src/lib/logic.ts` | Every calculation, as pure functions |
| `src/lib/privacy.ts`, `validate.ts` | Screens typed text; checks all incoming data |
| `src/lib/store.ts`, `sync.ts` | On-device data and syncing |
| `src/lib/server/` | Access code and Google Sheets. Replace `sheets.ts` to use another store |
| `src/views/`, `src/components/` | Screens and shared interface pieces |
| `public/sw.js` | Offline support |

Screens use the URL hash (`/#/clients/C004`) so the whole app is one page that opens offline.

`supabase/` is left over from the app this replaced and isn't used.
