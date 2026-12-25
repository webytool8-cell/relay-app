import { generateKeyPairSync } from "node:crypto";
import { beforeEach, expect, it, vi } from "vitest";
import { createToken, tokenValid } from "../src/lib/server/auth";
import { syncWithSheet } from "../src/lib/server/sheets";
import { changes, client, followup, task } from "./helpers";

vi.mock("next/headers", () => ({ cookies: vi.fn() }));

/** An in-memory stand-in for the parts of the Sheets API the app uses. */
type Cell = string | number | boolean;
let tabs: Record<string, Cell[][]>;
let writes: number;

function fakeSheets(url: string, body: Record<string, unknown> | undefined): unknown {
  const path = decodeURIComponent(url.split("/spreadsheets/SHEET")[1]);
  if (path.startsWith("?fields")) return { sheets: Object.keys(tabs).map((title) => ({ properties: { title } })) };
  if (path === ":batchUpdate") {
    const requests = body!.requests as { addSheet?: { properties: { title: string } } }[];
    return {
      replies: requests.map(({ addSheet }, i) => {
        if (addSheet) tabs[addSheet.properties.title] = [];
        return { addSheet: { properties: { sheetId: i } } };
      }),
    };
  }
  if (path.startsWith("/values:batchGet")) {
    return { valueRanges: [...path.matchAll(/ranges='([^']+)'/g)].map(([, t]) => ({ values: structuredClone(tabs[t]) })) };
  }
  writes++;
  if (path === "/values:batchUpdate") {
    expect(body!.valueInputOption).toBe("RAW");
    for (const { range, values } of body!.data as { range: string; values: Cell[][] }[]) {
      const [, title, row] = range.match(/'(.+)'!A(\d+)/)!;
      tabs[title][Number(row) - 1] = values[0];
    }
    return {};
  }
  const append = path.match(/^\/values\/'(.+)'!A1:append\?valueInputOption=RAW/);
  if (append) return tabs[append[1]].push(...(body!.values as Cell[][]));
  throw new Error(`Unexpected request ${path}`);
}

beforeEach(() => {
  tabs = { Sheet1: [] };
  writes = 0;
  const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  vi.stubEnv("GOOGLE_SERVICE_ACCOUNT_EMAIL", "robot@example.com");
  vi.stubEnv("GOOGLE_PRIVATE_KEY", privateKey.export({ type: "pkcs8", format: "pem" }).toString().replace(/\n/g, "\\n"));
  vi.stubEnv("GOOGLE_SHEET_ID", "SHEET");
  vi.stubGlobal("fetch", async (url: string, init?: { body?: string }) =>
    Response.json(
      url.includes("oauth2")
        ? { access_token: "token", expires_in: 3600 }
        : fakeSheets(url, init?.body ? JSON.parse(init.body) : undefined),
    ),
  );
});

const later = "2026-12-23T09:00:00.000Z";

it("creates tabs, stores rows, and reads the same rows back", async () => {
  const sent = changes({ clients: [client({ name: "Test Person" })], tasks: [task()], followups: [followup()] });
  expect((await syncWithSheet(sent)).rows).toEqual(sent);
  expect(tabs.Tasks[0][0]).toBe("Task ID");
  expect(tabs.Clients[1]).toContain("2027-01-20 10:00");
  expect(await syncWithSheet(changes())).toEqual({ rows: sent, skipped: 0 });
});

it("writes nothing when nothing changed", async () => {
  await syncWithSheet(changes({ clients: [client()] }));
  writes = 0;
  await syncWithSheet(changes({ clients: [client()] }));
  expect(writes).toBe(0);
});

it("keeps the newest edit, updating in place", async () => {
  await syncWithSheet(changes({ tasks: [task(), task({ id: "t2" })] }));
  await syncWithSheet(changes({ tasks: [task({ status: "waiting", updatedAt: later })] }));
  const { rows } = await syncWithSheet(changes({ tasks: [task({ status: "in_progress" })] }));
  expect(rows.tasks.find((t) => t.id === "t1")?.status).toBe("waiting");
  expect(tabs.Tasks).toHaveLength(3);
});

it("carries deletions to other devices", async () => {
  await syncWithSheet(changes({ tasks: [task()] }));
  await syncWithSheet(changes({ tasks: [task({ deleted: true, updatedAt: later })] }));
  expect((await syncWithSheet(changes())).rows.tasks[0].deleted).toBe(true);
});

it("reads hand edits, and skips invalid ones without erasing them", async () => {
  await syncWithSheet(changes({ tasks: [task(), task({ id: "t2" })] }));
  tabs.Tasks[1][7] = "waiting";
  tabs.Tasks[2][2] = "Call 212-555-0199";
  const { rows, skipped } = await syncWithSheet(changes());
  expect(rows.tasks).toEqual([task({ status: "waiting" })]);
  expect(skipped).toBe(1);
  expect(tabs.Tasks[2][2]).toBe("Call 212-555-0199");
});

it("refuses to write if the columns were rearranged", async () => {
  await syncWithSheet(changes({ tasks: [task()] }));
  tabs.Tasks[0].reverse();
  await expect(syncWithSheet(changes({ tasks: [task({ updatedAt: later })] }))).rejects.toThrow(/headings/);
});

it("accepts only unexpired sessions signed with the current code", () => {
  const token = createToken("a-long-access-code", 0);
  expect(tokenValid(token, "a-long-access-code", 1000)).toBe(true);
  expect(tokenValid(token, "another-access-code", 1000)).toBe(false);
  expect(tokenValid(token, "a-long-access-code", 31 * 86_400_000)).toBe(false);
  expect(tokenValid(`9${token}`, "a-long-access-code", 1000)).toBe(false);
  expect(tokenValid(undefined, "a-long-access-code")).toBe(false);
});
